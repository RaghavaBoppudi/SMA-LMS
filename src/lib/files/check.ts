// Server-side checks on an uploaded file, run after the browser has sent it to
// Storage. Nothing the browser said about the file is trusted.

export interface CheckResult {
  ok: boolean;
  note: string | null;
  zip_listing: { name: string; size: number }[] | null;
}

const MAX_ZIP_ENTRIES = 500;
const MAX_ZIP_UNPACKED = 100 * 1_048_576;
const BLOCKED_IN_ZIP = /\.(zip|jar|war|7z|rar|tar|gz|tgz|bz2|xz|exe|dll|bat|cmd|com|msi|scr|ps1|vbs|app|dmg|apk|sh)$/i;

export const BLOCKED_EXT = new Set(["exe", "msi", "bat", "cmd", "com", "scr", "dll", "app", "dmg", "pkg", "apk", "jar", "vbs", "ps1"]);
const ok = (zip_listing: CheckResult["zip_listing"] = null): CheckResult => ({ ok: true, note: null, zip_listing });
const bad = (note: string): CheckResult => ({ ok: false, note, zip_listing: null });

export function checkFile(name: string, bytes: Uint8Array, expectedSize: number): CheckResult {
  if (bytes.length !== expectedSize) return bad("The upload didn’t finish. Try again.");
  if (!bytes.length) return bad("This file is empty");
  const ext = (name.split(".").pop() || "").toLowerCase();
  const head = (n: number) => Buffer.from(bytes.subarray(0, n)).toString("latin1");
  // Programs are never accepted, whatever the assignment allows.
  if (BLOCKED_EXT.has(ext) || head(2) === "MZ" || head(4) === "\x7fELF") return bad("Programs can’t be uploaded.");
  switch (ext) {
    case "pdf":
      return head(5) === "%PDF-" ? ok() : bad("This isn’t a real PDF. Export it again as PDF.");
    case "docx": {
      if (head(2) !== "PK") return bad("This isn’t a real .docx file.");
      const z = readZip(bytes);
      if ("error" in z) return bad("This .docx file is damaged.");
      return z.entries.some((e) => e.name === "[Content_Types].xml") ? ok() : bad("This isn’t a real .docx file.");
    }
    case "zip": {
      if (head(2) !== "PK") return bad("This isn’t a real .zip file.");
      const z = readZip(bytes);
      if ("error" in z) return bad(z.error);
      if (z.entries.length > MAX_ZIP_ENTRIES) return bad(`More than ${MAX_ZIP_ENTRIES} files inside. Remove what isn’t needed.`);
      if (z.entries.some((e) => e.encrypted)) return bad("Password-protected zips can’t be checked. Zip it again without a password.");
      if (z.entries.some((e) => e.name.includes("..") || e.name.startsWith("/") || /^[a-z]:/i.test(e.name))) return bad("This zip has unsafe paths inside.");
      const nested = z.entries.find((e) => BLOCKED_IN_ZIP.test(e.name));
      if (nested) return bad(`${nested.name} isn’t allowed inside a zip.`);
      if (z.entries.reduce((s, e) => s + e.size, 0) > MAX_ZIP_UNPACKED) return bad("Unzipped, this is over 100 MB.");
      return ok(z.entries.filter((e) => !e.name.endsWith("/")).map((e) => ({ name: e.name, size: e.size })));
    }
    case "ipynb": {
      const t = utf8(bytes);
      if (t === null) return bad("This notebook isn’t valid text.");
      try {
        const j = JSON.parse(t);
        return typeof j.nbformat === "number" && Array.isArray(j.cells) ? ok() : bad("This isn’t a Jupyter notebook.");
      } catch {
        return bad("This notebook is damaged. Save it again from Jupyter.");
      }
    }
    case "csv":
    case "py":
    case "sql":
    case "txt":
    case "md":
      return utf8(bytes) === null ? bad(`This .${ext} file isn’t plain UTF-8 text.`) : ok();
    default:
      return ok();
  }
}

function utf8(b: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return null;
  }
}

/** Read a zip's central directory without unpacking anything. */
export function readZip(b: Uint8Array): { entries: { name: string; size: number; encrypted: boolean }[] } | { error: string } {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return { error: "This zip is damaged." };
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || p === 0xffffffff) return { error: "Zip64 archives aren’t supported. Make a smaller zip." };
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) return { error: "This zip is damaged." };
    const flags = dv.getUint16(p + 8, true);
    const size = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const name = Buffer.from(b.subarray(p + 46, p + 46 + nl)).toString("utf8");
    entries.push({ name, size, encrypted: (flags & 1) === 1 });
    p += 46 + nl + el + cl;
  }
  return { entries };
}
