import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as send } from "@/app/api/user/password/request-otp/route";
import { POST as change } from "@/app/api/user/password/route";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), changePassword: vi.fn(), revokeSessions: vi.fn(), limit: vi.fn(), provider: vi.fn()
}));
vi.mock("@/lib/neon-auth/server", () => ({ auth: mocks, authBaseUrl: "https://auth.invalid/auth" }));
vi.mock("@/lib/password-limit", () => ({ allowed: mocks.limit }));

const origin = "http://localhost:3000";
const email = "a.b+tag@example.org";
const form = { method: "email_otp", otpCode: "012345", newPassword: "example123", confirmPassword: "example123" };
function request(body: unknown = form, source = origin) {
  return new Request(origin + "/api/user/password", {
    method: "POST", headers: { origin: source }, body: JSON.stringify(body)
  });
}

describe("profile password routes", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("fetch", mocks.provider);
    mocks.getSession.mockResolvedValue({ data: { user: { id: "1", email } } });
    mocks.limit.mockResolvedValue(true);
    mocks.provider.mockImplementation(() => Response.json({ success: true }));
    mocks.revokeSessions.mockResolvedValue({ data: { status: true } });
  });
  it("preserves the registered address and never echoes the code", async () => {
    const response = await send(request({ email: "other@example.org" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Object.keys(await response.json())).toEqual(["success", "message"]);
    expect(mocks.provider).toHaveBeenCalledWith("https://auth.invalid/auth/email-otp/send-verification-otp",
      expect.objectContaining({ body: JSON.stringify({ email, type: "forget-password" }) }));
  });
  it("consumes the code and changes the managed password in one request", async () => {
    expect(await (await change(request())).json()).toEqual({ success: true, revoked: true });
    expect(mocks.provider).toHaveBeenCalledTimes(1);
    expect(mocks.provider).toHaveBeenCalledWith("https://auth.invalid/auth/email-otp/reset-password",
      expect.objectContaining({ body: JSON.stringify({ email, otp: form.otpCode, password: form.newPassword }) }));
  });
  it("uses managed current-password verification", async () => {
    mocks.changePassword.mockResolvedValue({ data: { user: { id: "1" } } });
    const result = await change(request({ ...form, method: "current_password", otpCode: undefined, currentPassword: "old" }));
    expect(result.status).toBe(200);
    expect(mocks.changePassword).toHaveBeenCalledWith({ currentPassword: "old", newPassword: form.newPassword, revokeOtherSessions: true });
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("blocks cross-site, signed-out and throttled requests", async () => {
    for (const route of [send, change]) {
      expect((await route(request(form, "https://foreign.invalid"))).status).toBe(403);
      mocks.getSession.mockResolvedValueOnce({ data: null });
      expect((await route(request())).status).toBe(401);
      mocks.limit.mockResolvedValueOnce(false);
      expect((await route(request())).status).toBe(429);
    }
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("rejects invalid fields before dispatch", async () => {
    for (const patch of [{ otpCode: "abc123" }, { confirmPassword: "mismatch" }, { method: "wrong" }, { email }]) {
      expect((await change(request({ ...form, ...patch }))).status).toBe(400);
    }
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("fails closed on invalid, expired or reused codes and ambiguous responses", async () => {
    for (const status of [400, 429, 500, 200]) {
      mocks.provider.mockResolvedValueOnce(Response.json({ success: false, message: "private" }, { status }));
      const result = await change(request());
      expect(result.ok).toBe(false);
      expect(await result.text()).not.toContain("private");
    }
    expect(mocks.revokeSessions).not.toHaveBeenCalled();
  });
  it("distinguishes revocation failure from a failed reset", async () => {
    mocks.revokeSessions.mockRejectedValueOnce(new Error());
    expect(await (await change(request())).json()).toEqual({ success: true, revoked: false });
  });
});
