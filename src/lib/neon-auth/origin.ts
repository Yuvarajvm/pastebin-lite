export function trustedRequest(request: Request) {
  const origin = request.headers.get("origin");
  const expected = process.env.NEON_AUTH_TRUSTED_ORIGIN?.replace(/\/+$/, "") ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
  return !!expected && new URL(request.url).origin === expected &&
    (origin === expected || (!origin && ["GET", "HEAD"].includes(request.method)));
}
