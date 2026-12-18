import { createNeonAuth } from "@neondatabase/auth/next/server";

const url = new URL(process.env.NEON_AUTH_BASE_URL || "");
if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
  throw new Error("Set a valid HTTPS NEON_AUTH_BASE_URL.");
}
export const authBaseUrl = url.href.replace(/\/+$/, "");
const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
if (!secret || secret.length < 32) throw new Error("Set NEON_AUTH_COOKIE_SECRET (32+ random characters).");

export const auth = createNeonAuth({
  baseUrl: authBaseUrl,
  cookies: { secret, sessionDataTtl: 30 }
});
export const neonAuth = auth;
