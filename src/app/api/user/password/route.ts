import { passwordRequest } from "@/lib/password-service";

export function POST(request: Request) {
  return passwordRequest(request, "change");
}
