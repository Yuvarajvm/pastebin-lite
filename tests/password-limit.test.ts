import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";

it.skipIf(!process.env.TEST_DATABASE_URL)("serializes concurrent requests across connections", async () => {
  process.env.DATABASE_URL_POOLED = process.env.TEST_DATABASE_URL;
  const { allowed } = await import("@/lib/password-limit");
  const id = randomUUID();
  const sends = await Promise.all(Array.from({ length: 4 }, () => allowed(id, "send")));
  expect(sends.filter(Boolean)).toHaveLength(1);
  const changes = await Promise.all(Array.from({ length: 7 }, () => allowed(id, "change")));
  expect(changes.filter(Boolean)).toHaveLength(5);
});
