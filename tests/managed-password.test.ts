import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { emailOTP } from "better-auth/plugins";
import { expect, it, vi } from "vitest";
import { POST as send } from "@/app/api/user/password/request-otp/route";
import { POST as change } from "@/app/api/user/password/route";

vi.mock("@/lib/password-limit", () => ({ allowed: async () => true }));
vi.mock("@/lib/neon-auth/server", () => ({
  authBaseUrl: "https://auth.invalid/api/auth",
  auth: {
    getSession: async () => ({ data: { user: { id: "test", email: "test+otp@example.org" } } }),
    revokeSessions: async () => ({ data: { status: true } })
  }
}));

it("resets a real in-memory Better Auth credential and rejects replay without sending mail", async () => {
  let code = "";
  const origin = "http://localhost:3000";
  const provider = betterAuth({
    baseURL: "https://auth.invalid", trustedOrigins: [origin],
    secret: randomBytes(32).toString("hex"),
    database: memoryAdapter({ user: [], session: [], verification: [], account: [] }),
    emailAndPassword: { enabled: true },
    plugins: [emailOTP({ sendVerificationOTP: async ({ otp }) => { code = otp; } })]
  });
  const email = "test+otp@example.org";
  const password = "before-reset-test";
  const newPassword = "after-reset-test";
  await provider.api.signUpEmail({ body: { email, name: "Test", password } });
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => provider.handler(new Request(url, init)));
  const request = () => new Request(origin + "/api/user/password", {
    method: "POST", headers: { origin },
    body: JSON.stringify({ method: "email_otp", otpCode: code, newPassword, confirmPassword: newPassword })
  });
  try {
    expect((await send(request())).status).toBe(200);
    expect(code).toMatch(/^\d{6}$/);
    expect((await change(request())).status).toBe(200);
    expect((await change(request())).status).toBe(400);
    await expect(provider.api.signInEmail({ body: { email, password } })).rejects.toThrow();
    const login = await provider.api.signInEmail({ body: { email, password: newPassword } });
    expect(login.user.email).toBe(email);
  } finally {
    vi.unstubAllGlobals();
  }
});
