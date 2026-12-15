import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DbError, type Db } from "./db";
import type { Contact } from "./types";

// The same read asked for twice in one request (sidebar and page) goes out once,
// until a write function runs. These functions only read:
const READ_RPCS = new Set<string>(["seat_counts", "outbox_stuck_count", "invite_lookup", "attendance_roster"]);

// Every read goes through the per-request client, so Postgres row-level
// security decides what comes back. Every write is a Postgres function
// (supabase/migrations/0002_functions.sql) whose parameters are p_<name>.
export function supabaseDb(sb: SupabaseClient, uid: string | null): Db {
  const fail = (e: { message: string; hint?: string | null; details?: string | null }) => {
    // Our functions raise user-facing messages with errcode P0001; hint carries the form field.
    throw new DbError(e.message, e.hint ?? undefined);
  };
  const reads = new Map<string, Promise<unknown[]>>();
  return {
    mode: "supabase",
    uid,
    async select(table, where) {
      const key = table + JSON.stringify(where ?? {}, (_, v) => (Array.isArray(v) ? [...v].sort() : v));
      const hit = reads.get(key);
      if (hit) return [...(await hit)] as never; // a copy: callers sort in place
      const read = (async () => {
        let q = sb.from(table).select("*");
        for (const [k, v] of Object.entries(where ?? {})) {
          if (v === undefined) continue;
          if (Array.isArray(v)) q = q.in(k, v.length ? v : ["00000000-0000-0000-0000-000000000000"]);
          else if (v === null) q = q.is(k, null);
          else q = q.eq(k, v as string);
        }
        const { data, error } = await q;
        if (error) fail(error);
        return (data ?? []) as unknown[];
      })();
      reads.set(key, read);
      return [...(await read)] as never;
    },
    async rpc(name, args) {
      const writes = !READ_RPCS.has(name);
      if (writes) reads.clear();
      const params = Object.fromEntries(Object.entries(args as object).map(([k, v]) => ["p_" + k, v]));
      const { data, error } = await sb.rpc(name, params);
      if (writes) reads.clear();
      if (error) fail(error);
      return data as never;
    },
    async myContact() {
      const { data, error } = await sb.rpc("my_contact");
      if (error) fail(error);
      return ((data as Contact[] | null)?.[0] ?? null) as Contact | null;
    },
    async staffContacts() {
      const { data, error } = await sb.rpc("admin_staff_contacts");
      if (error) fail(error);
      return (data ?? []) as Contact[];
    },
  };
}
