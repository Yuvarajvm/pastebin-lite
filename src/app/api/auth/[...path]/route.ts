import { auth } from "@/lib/neon-auth/server";
import { trustedRequest } from "@/lib/neon-auth/origin";

const handlers = auth.handler();
function guard(method: keyof typeof handlers) {
  return async (...args: Parameters<typeof handlers.GET>) => {
    if (!trustedRequest(args[0])) return new Response(null, { status: 403 });
    return handlers[method](...args);
  };
}
export const GET = guard("GET");
export const POST = guard("POST");
export const PUT = guard("PUT");
export const DELETE = guard("DELETE");
export const PATCH = guard("PATCH");
