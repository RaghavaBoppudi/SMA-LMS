import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const SITE = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Simple branded HTML email. `lines` are plain text (escaped); `cta` is a button. */
export function layout(title: string, lines: string[], cta?: { label: string; path: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Inter,Segoe UI,Arial,sans-serif;color:#18181b">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;border:1px solid #e4e4e7">
<tr><td style="padding:28px 32px 8px"><div style="font-weight:700;font-size:15px">SMATech <span style="color:#4f46e5">LMS</span></div></td></tr>
<tr><td style="padding:8px 32px 28px">
<h1 style="font-size:20px;margin:8px 0 12px">${esc(title)}</h1>
${lines.map((l) => `<p style="font-size:14px;line-height:1.6;margin:0 0 10px;color:#3f3f46;white-space:pre-line">${esc(l)}</p>`).join("")}
${cta ? `<p style="margin:20px 0 0"><a href="${SITE()}${cta.path}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:14px;font-weight:600">${esc(cta.label)}</a></p>` : ""}
</td></tr></table>
<p style="font-size:12px;color:#a1a1aa;margin-top:16px">You get this email because you're part of SMATech LMS.</p>
</td></tr></table></body></html>`;
}

export interface Recipient { email: string; id?: string | null }

/**
 * Send one email per recipient. `kind` + `entityId` make it idempotent: the same email
 * is never sent twice to the same person (recorded in notification_log).
 * Without RESEND_API_KEY it only logs to the server console (local development).
 */
export async function sendEmail(opts: { to: Recipient[]; subject: string; html: string; kind: string; entityId: string }) {
  const db = createAdminClient();
  const unique = [...new Map(opts.to.filter((r) => r.email).map((r) => [r.email.toLowerCase(), r])).values()];
  if (!unique.length) return 0;

  const { data: already } = await db
    .from("notification_log")
    .select("email")
    .eq("kind", opts.kind)
    .eq("entity_id", opts.entityId)
    .in("email", unique.map((r) => r.email.toLowerCase()));
  const pending = unique.filter((r) => !already?.some((a) => a.email === r.email.toLowerCase()));
  if (!pending.length) return 0;

  if (!emailConfigured()) {
    console.log(`[email:not-configured] ${opts.kind} → ${pending.map((p) => p.email).join(", ")} : ${opts.subject}`);
    return 0;
  }

  let sent = 0;
  // Resend batch endpoint: up to 100 per call, one email per recipient (no shared To/CC).
  for (let i = 0; i < pending.length; i += 100) {
    const chunk = pending.slice(i, i + 100);
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(chunk.map((r) => ({ from: process.env.EMAIL_FROM, to: [r.email], subject: opts.subject, html: opts.html }))),
    });
    if (!res.ok) {
      console.error("[email] send failed", res.status, await res.text());
      continue;
    }
    await db.from("notification_log").upsert(
      chunk.map((r) => ({ kind: opts.kind, entity_id: opts.entityId, user_id: r.id ?? null, email: r.email.toLowerCase() })),
      { onConflict: "kind,entity_id,email", ignoreDuplicates: true },
    );
    sent += chunk.length;
  }
  return sent;
}
