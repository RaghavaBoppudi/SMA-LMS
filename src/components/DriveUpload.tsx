"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { registerDriveUpload } from "@/app/batches/session-actions";

type Sess = { id: string; label: string };

export function DriveUpload({ batchId, sessions }: { batchId: string; sessions: Sess[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [type, setType] = useState("note");
  const [sessionId, setSessionId] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return setMsg({ err: "Choose a file first." });
    setMsg({});
    setProgress(0);
    try {
      const start = await fetch("/api/drive/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batch_id: batchId, name: file.name, mime: file.type, size: file.size, sub: type === "recording" ? "recordings" : "notes" }),
      });
      const { url, error } = await start.json();
      if (!start.ok) throw new Error(error ?? "Upload could not start");

      const fileId = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgress(Math.round((ev.loaded / ev.total) * 100));
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(JSON.parse(xhr.responseText).id) : reject(new Error(`Drive said ${xhr.status}`)));
        xhr.onerror = () => reject(new Error("Network error during upload. Try again."));
        xhr.send(file);
      });

      const r = await registerDriveUpload({ batch_id: batchId, file_id: fileId, title: title || file.name, type, session_id: sessionId || null });
      if ("error" in r && r.error) throw new Error(r.error);
      setMsg({ ok: `Uploaded "${title || file.name}". Students can open it now.` });
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (err) {
      setMsg({ err: (err as Error).message });
    } finally {
      setProgress(null);
    }
  }

  return (
    <form onSubmit={upload} className="space-y-3">
      <div><label className="label">File</label><input ref={fileRef} type="file" className="block w-full" required /></div>
      <div><label className="label">Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="Defaults to the file name" /></div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">Type</label>
          <select value={type} onChange={(e) => setType(e.target.value)} className="input"><option value="note">Note</option><option value="recording">Recording</option><option value="other">Other</option></select>
        </div>
        <div>
          <label className="label">Session</label>
          <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="input">
            <option value="">General</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
      </div>
      {progress !== null && (
        <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div className="h-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {msg.err && <p className="text-sm text-red-600 dark:text-red-400">{msg.err}</p>}
      {msg.ok && <p className="text-sm text-emerald-600 dark:text-emerald-400">{msg.ok}</p>}
      <button className="btn w-full" disabled={progress !== null}>{progress !== null ? `Uploading… ${progress}%` : "Upload to Drive"}</button>
    </form>
  );
}
