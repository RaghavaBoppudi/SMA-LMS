import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import type { Db } from "./db";

export const DEMO_COOKIE = "smelearn_demo";

/** Mock mode until Supabase env is set (or forced with SMELEARN_DATA=mock). */
export const isMock = () => !process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SMELEARN_DATA === "mock";

/** The data source for this request, acting as the signed-in user. */
export const getDb = cache(async (): Promise<Db> => {
  if (isMock()) {
    const { mockDb } = await import("./mock");
    const uid = (await cookies()).get(DEMO_COOKIE)?.value ?? null;
    return mockDb(uid);
  }
  const { createClient } = await import("@/lib/supabase/server");
  const { supabaseDb } = await import("./supabase");
  const sb = await createClient();
  // Verified signature, checked locally. Postgres checks the same token again on every query.
  const { data } = await sb.auth.getClaims();
  return supabaseDb(sb, data?.claims.sub ?? null);
});

export { DbError } from "./db";
export type { Db } from "./db";
