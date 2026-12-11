import "server-only";
import crypto from "node:crypto";
import type { Participant } from "@/lib/attendance";

// Server-to-Server OAuth app credentials (SMATech's Zoom admin creates the app; see the plan doc, section 5).
const env = () => ({
  accountId: process.env.ZOOM_ACCOUNT_ID,
  clientId: process.env.ZOOM_CLIENT_ID,
  clientSecret: process.env.ZOOM_CLIENT_SECRET,
  webhookSecret: process.env.ZOOM_WEBHOOK_SECRET_TOKEN,
});

export const zoomConfigured = () => {
  const e = env();
  return Boolean(e.accountId && e.clientId && e.clientSecret);
};

let cached: { token: string; exp: number } | null = null;

async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const { accountId, clientId, clientSecret } = env();
  const res = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId!)}`,
    {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}` },
      cache: "no-store",
    },
  );
  if (!res.ok) throw new Error(`Zoom auth failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, exp: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

/** Meeting UUIDs that start with "/" or contain "//" must be double-encoded. */
function encodeUuid(uuid: string) {
  return uuid.startsWith("/") || uuid.includes("//") ? encodeURIComponent(encodeURIComponent(uuid)) : encodeURIComponent(uuid);
}

/** Participant report for one meeting instance (needs a paid Zoom plan). */
export async function fetchParticipants(meetingUuid: string): Promise<Participant[]> {
  const token = await accessToken();
  const out: Participant[] = [];
  let next = "";
  do {
    const url = `https://api.zoom.us/v2/report/meetings/${encodeUuid(meetingUuid)}/participants?page_size=300${next ? `&next_page_token=${next}` : ""}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) throw new Error(`Zoom report failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as {
      participants: { name: string; user_email?: string; duration: number }[];
      next_page_token?: string;
    };
    for (const p of data.participants ?? []) {
      out.push({ name: p.name, email: p.user_email || null, minutes: Math.round((p.duration ?? 0) / 60) });
    }
    next = data.next_page_token ?? "";
  } while (next);
  return out;
}

/** Verify Zoom's webhook signature (x-zm-signature = v0=HMAC_SHA256(secret, `v0:${ts}:${body}`)). */
export function verifyWebhook(body: string, ts: string | null, signature: string | null) {
  const secret = env().webhookSecret;
  if (!secret || !ts || !signature) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = `v0=${crypto.createHmac("sha256", secret).update(`v0:${ts}:${body}`).digest("hex")}`;
  return expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

/** Response to Zoom's endpoint.url_validation event. */
export function urlValidationResponse(plainToken: string) {
  const encryptedToken = crypto.createHmac("sha256", env().webhookSecret!).update(plainToken).digest("hex");
  return { plainToken, encryptedToken };
}
