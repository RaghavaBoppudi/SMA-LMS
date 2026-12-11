import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Google Drive with the non-sensitive drive.file scope: the portal only sees folders/files it created.
// Setup: plan doc section 6. Env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET.
export const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.file", "openid", "email"];
const KEY = "google_drive";
const SUBFOLDERS = ["Notes", "Recordings", "Assignments"] as const;
type Sub = Lowercase<(typeof SUBFOLDERS)[number]>;

export const driveClientConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const googleRedirectUri = () => `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/api/google/callback`;

interface DriveState { refresh_token: string; email?: string; root_folder_id?: string; connected_at?: string }

export async function getDriveState(): Promise<DriveState | null> {
  const { data } = await createAdminClient().from("integrations").select("data").eq("key", KEY).maybeSingle();
  return (data?.data as DriveState) ?? null;
}

async function saveDriveState(state: DriveState) {
  await createAdminClient().from("integrations").upsert({ key: KEY, data: state, updated_at: new Date().toISOString() });
}

export async function disconnectDrive() {
  await createAdminClient().from("integrations").delete().eq("key", KEY);
}

export function googleAuthUrl(state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: DRIVE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

/** Exchange the OAuth code, store the refresh token and create the root "SMATech LMS" folder. */
export async function completeGoogleConnect(code: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  const tok = (await res.json()) as { refresh_token?: string; access_token?: string; id_token?: string; error_description?: string };
  if (!res.ok || !tok.refresh_token) throw new Error(tok.error_description ?? "Google didn't return a refresh token. Try connecting again.");
  let email: string | undefined;
  if (tok.id_token) {
    try {
      email = JSON.parse(Buffer.from(tok.id_token.split(".")[1], "base64url").toString()).email;
    } catch {}
  }
  const prev = await getDriveState();
  const state: DriveState = { refresh_token: tok.refresh_token, email, connected_at: new Date().toISOString(), root_folder_id: prev?.email === email ? prev?.root_folder_id : undefined };
  await saveDriveState(state);
  if (!state.root_folder_id) {
    state.root_folder_id = await createFolder("SMATech LMS");
    await saveDriveState(state);
  }
  return state;
}

let cached: { token: string; exp: number } | null = null;
async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const state = await getDriveState();
  if (!state) throw new Error("Google Drive isn't connected. An admin can connect it in Settings.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: state.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const tok = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !tok.access_token) throw new Error(`Google Drive connection expired (${tok.error ?? res.status}). Reconnect it in Settings.`);
  cached = { token: tok.access_token, exp: Date.now() + (tok.expires_in ?? 3600) * 1000 };
  return cached.token;
}

async function gapi<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Drive API ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data as T;
}

async function createFolder(name: string, parent?: string) {
  const f = await gapi<{ id: string }>("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", ...(parent ? { parents: [parent] } : {}) }),
  });
  return f.id;
}

/** Make sure the batch has its Drive folder with Notes/Recordings/Assignments. Returns folder ids. */
export async function ensureBatchFolder(batchId: string) {
  const db = createAdminClient();
  const { data: b } = await db.from("batches").select("id, name, drive_folder_id, drive_folders").eq("id", batchId).single();
  if (!b) throw new Error("Batch not found");
  if (b.drive_folder_id && b.drive_folders) return { root: b.drive_folder_id as string, ...(b.drive_folders as Record<Sub, string>) };
  const state = await getDriveState();
  if (!state) throw new Error("Google Drive isn't connected yet.");
  const root = b.drive_folder_id ?? (await createFolder(b.name, state.root_folder_id));
  const subs = {} as Record<Sub, string>;
  for (const s of SUBFOLDERS) subs[s.toLowerCase() as Sub] = await createFolder(s, root);
  await db.from("batches").update({ drive_folder_id: root, drive_folders: subs }).eq("id", batchId);
  // share with already-approved students
  const { data: enr } = await db.from("enrollments").select("id").eq("batch_id", batchId).eq("status", "approved");
  await syncDriveAccess((enr ?? []).map((e) => e.id));
  return { root, ...subs };
}

/**
 * Bring Drive sharing in line with enrollment state: approved + active students get Viewer on
 * the batch folder; anyone else loses it. Never throws (Drive problems must not block approvals).
 */
export async function syncDriveAccess(enrollmentIds: string[]) {
  if (!enrollmentIds.length || !(await getDriveState())) return;
  const db = createAdminClient();
  const { data } = await db
    .from("enrollments")
    .select("id, status, drive_permission_id, batches(drive_folder_id), profiles!enrollments_student_id_fkey(email, status)")
    .in("id", enrollmentIds)
    .returns<{ id: string; status: string; drive_permission_id: string | null; batches: { drive_folder_id: string | null }; profiles: { email: string; status: string } }[]>();
  for (const e of data ?? []) {
    const folder = e.batches?.drive_folder_id;
    if (!folder) continue;
    const shouldHave = e.status === "approved" && e.profiles.status === "active";
    try {
      if (shouldHave && !e.drive_permission_id) {
        const p = await gapi<{ id: string }>(
          `https://www.googleapis.com/drive/v3/files/${folder}/permissions?sendNotificationEmail=false&fields=id`,
          { method: "POST", body: JSON.stringify({ type: "user", role: "reader", emailAddress: e.profiles.email }) },
        );
        await db.from("enrollments").update({ drive_permission_id: p.id }).eq("id", e.id);
      } else if (!shouldHave && e.drive_permission_id) {
        await gapi(`https://www.googleapis.com/drive/v3/files/${folder}/permissions/${e.drive_permission_id}`, { method: "DELETE" }).catch((err) => {
          if (!String(err).includes("404")) throw err;
        });
        await db.from("enrollments").update({ drive_permission_id: null }).eq("id", e.id);
      }
    } catch (err) {
      console.error("[drive] sharing failed for enrollment", e.id, err);
      await db.from("activity_log").insert({ action: "drive_share_failed", entity: "enrollments", entity_id: e.id, details: { error: String(err) } });
    }
  }
}

/**
 * Start a resumable upload into the batch's sub-folder. The browser then PUTs the file
 * straight to Google (so 1 GB recordings never pass through our server).
 */
export async function startResumableUpload(batchId: string, sub: Sub, name: string, mimeType: string, size: number) {
  const folders = await ensureBatchFolder(batchId);
  const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").origin;
  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mimeType || "application/octet-stream",
      "X-Upload-Content-Length": String(size),
      Origin: origin, // lets the browser upload to the session URL (CORS)
    },
    body: JSON.stringify({ name, parents: [folders[sub]] }),
  });
  if (!res.ok) throw new Error(`Drive upload could not start: ${res.status} ${await res.text()}`);
  return res.headers.get("location")!;
}

export async function fileInfo(fileId: string) {
  return gapi<{ id: string; name: string; webViewLink: string; parents?: string[] }>(
    `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,webViewLink,parents`,
  );
}
