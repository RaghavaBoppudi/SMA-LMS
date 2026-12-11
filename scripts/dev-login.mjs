// Local testing only: prints a one-time sign-in link for an email WITHOUT sending any email.
// Creates the user if needed. Usage:  node --env-file=.env.local scripts/dev-login.mjs someone@example.com
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.toLowerCase();
if (!email) {
  console.error("Usage: node --env-file=.env.local scripts/dev-login.mjs <email>");
  process.exit(1);
}
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(site)) {
  console.error("Refusing: dev-login is for localhost only.");
  process.exit(1);
}
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { error: createErr } = await admin.auth.admin.createUser({ email, email_confirm: true });
if (createErr && !/already/i.test(createErr.message)) throw createErr;

const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
if (error) throw error;
console.log(`${site}/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
