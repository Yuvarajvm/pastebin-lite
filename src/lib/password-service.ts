import { z } from "zod";
import { noStoreHeaders } from "@/lib/api";
import { auth, authBaseUrl } from "@/lib/neon-auth/server";
import { trustedRequest } from "@/lib/neon-auth/origin";
import { allowed } from "@/lib/password-limit";

const credentials = {
  newPassword: z.string().min(8).max(128),
  confirmPassword: z.string()
};
const form = z.discriminatedUnion("method", [
  z.object({ ...credentials, method: z.literal("current_password"), currentPassword: z.string().min(1) }).strict(),
  z.object({ ...credentials, method: z.literal("email_otp"), otpCode: z.string().regex(/^\d{6}$/) }).strict()
]).refine(data => data.newPassword === data.confirmPassword);

function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers: noStoreHeaders });
}
function rejected(status?: number) {
  if (status === 429) return error(429, "Too many attempts. Please wait before retrying.");
  if (status === 400 || status === 401 || status === 422)
    return error(400, "Check your password or verification code and try again.");
  return error(502, "Could not confirm the operation with Neon Auth. Check your sign-in before retrying.");
}

// Use the Better Auth reset endpoint directly. The installed Neon SDK's
// server-side emailOtp.resetPassword maps to a different path.
async function otp(path: "send-verification-otp" | "reset-password", origin: string, body: Record<string, string>) {
  const result = await fetch(authBaseUrl + "/email-otp/" + path, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json", origin },
    body: JSON.stringify(body)
  });
  if (!result.ok || (await result.json())?.success !== true) return rejected(result.status);
}

export async function passwordRequest(request: Request, action: "send" | "change") {
  if (!trustedRequest(request)) return error(403, "Untrusted origin.");
  try {
    // The pinned SDK compares the wire value with the string "true" before serializing.
    const session = await auth.getSession({ query: { disableCookieCache: "true" as unknown as boolean } });
    const user = session.data?.user;
    if (!user?.id || !user.email) return error(401, "Sign in to change your password.");
    const email = user.email;
    const origin = new URL(request.url).origin;
    if (action === "send") {
      if (!await allowed(user.id, action)) return rejected(429);
      const failed = await otp("send-verification-otp", origin, { email, type: "forget-password" });
      return failed ?? Response.json({ success: true, message: "Check your inbox for the verification code." }, { headers: noStoreHeaders });
    }

    const parsed = form.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return error(400, "Check your credentials and matching passwords (8–128 characters).");
    if (!await allowed(user.id, action)) return rejected(429);
    const data = parsed.data;
    if (data.method === "email_otp") {
      const failed = await otp("reset-password", origin, { email, otp: data.otpCode, password: data.newPassword });
      if (failed) return failed;
    } else {
      const result = await auth.changePassword({
        currentPassword: data.currentPassword, newPassword: data.newPassword, revokeOtherSessions: true
      });
      if (result.error || !result.data?.user) return rejected(result.error?.status);
    }
    // A failed cleanup must never prompt the user to repeat a completed reset.
    let revoked = false;
    try {
      const result = await auth.revokeSessions();
      revoked = !result.error && result.data?.status === true;
    } catch { /* report partial completion below */ }
    return Response.json({ success: true, revoked }, { headers: noStoreHeaders });
  } catch {
    return error(503, "Unable to confirm the request. Check your sign-in before retrying.");
  }
}
