import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

// PostgreSQL serializes conflicting writes across Vercel instances.
export async function allowed(userId: string, action: "send" | "change") {
  const key = action + ":" + userId;
  const seconds = action === "send" ? 60 : 600;
  const limit = action === "send" ? 1 : 5;
  const expired = sql`password_limits.window_start <= now() - make_interval(secs => ${seconds})`;
  const rows = await getDb().execute(sql`
    INSERT INTO password_limits (key, window_start, attempts) VALUES (${key}, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN ${expired} THEN 1 ELSE password_limits.attempts + 1 END,
      window_start = CASE WHEN ${expired} THEN now() ELSE password_limits.window_start END
    WHERE ${expired} OR password_limits.attempts < ${limit}
    RETURNING attempts
  `);
  return rows.length === 1;
}
