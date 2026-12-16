"use client";
// Interactive pieces from the prototype: toasts, sheets, confirm dialogs,
// action buttons, switches, the theme picker and the top bar.

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { markSeen, updateTimeZone, type Result } from "@/lib/actions";
import { I } from "./ui";
import { normTz } from "@/lib/format";

/** Inside a Link: marks it at once when clicked, until the new page is ready. */
export function LinkBusy() {
  const { pending } = useLinkStatus();
  return <span className="lb" data-on={pending || undefined} aria-hidden="true" />;
}

// ---------------- toasts ----------------
type ToastMsg = { msg: string; icon?: string; link?: { href: string; label: string } };
export const toast = (msg: string, icon?: string, link?: ToastMsg["link"]) =>
  window.dispatchEvent(new CustomEvent<ToastMsg>("smelearn:toast", { detail: { msg, icon, link } }));

export function Toaster() {
  const [t, setT] = useState<(ToastMsg & { k: number; in: boolean }) | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      const d = (e as CustomEvent<ToastMsg>).detail;
      const k = Date.now();
      setT({ ...d, k, in: false });
      requestAnimationFrame(() => requestAnimationFrame(() => setT((x) => (x && x.k === k ? { ...x, in: true } : x))));
      clearTimeout(timer);
      timer = setTimeout(() => {
        setT((x) => (x && x.k === k ? { ...x, in: false } : x));
        setTimeout(() => setT((x) => (x && x.k === k ? null : x)), 300);
      }, d.link ? 9000 : 3800);
    };
    window.addEventListener("smelearn:toast", on);
    const flash = sessionStorage.getItem("smelearn:flash");
    if (flash) { sessionStorage.removeItem("smelearn:flash"); setTimeout(() => toast(flash), 50); }
    return () => window.removeEventListener("smelearn:toast", on);
  }, []);
  return (
    <div className="toasts" aria-live="polite">
      {t && (
        <div className={`toast${t.in ? " in" : ""}`}>
          <I n={t.icon ?? "checkmark_circle"} />
          <span>{t.msg}</span>
          {t.link && <a href={t.link.href} style={{ color: "var(--inverse-acc)", fontWeight: 600 }}>{t.link.label}</a>}
        </div>
      )}
    </div>
  );
}

/** Show a result: toast its message or error. Returns true on success. */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (p: () => Promise<Result>, o: { go?: boolean; then?: (r: Result) => void; quiet?: boolean } = {}) =>
    new Promise<Result>((resolve) =>
      start(async () => {
        const r = await p();
        if (!r.ok) toast(r.error, "exclamationmark_circle");
        else {
          if (o.go && typeof r.data === "string") {
            router.push(r.data);
            if (r.message) toast(r.message);
          } else if (r.message && !o.quiet) toast(r.message);
          o.then?.(r);
        }
        resolve(r);
      }),
    );
  return { act, pending };
}

// ---------------- overlays ----------------
function Layer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setShown(true));
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className={`scrim${shown ? " in" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>{children}</div>,
    document.body,
  );
}

/**
 * A dialog (a bottom sheet on phones). The title sits in the header with a close
 * button; the actions sit in a footer that stays in view however long the form
 * is: Cancel on the left, the main action on the right. `cancel={false}` leaves
 * out Cancel (info sheets with a single Done).
 */
export function Sheet({ title, ok, onOk, onClose, children, danger, disabled, busy, cancel = "Cancel" }: {
  title: string; ok: string; onOk: () => void; onClose: () => void; children: ReactNode; danger?: boolean; disabled?: boolean; busy?: boolean; cancel?: string | false;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setTimeout(() => (box.current?.querySelector(".sb input:not([readonly]):not([type=hidden]),.sb select,.sb textarea") as HTMLElement | null)?.focus(), 60);
  }, []);
  return (
    <Layer onClose={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="sh">
          <b>{title}</b>
          <button type="button" className="x" aria-label="Close" onClick={onClose}><I n="xmark" /></button>
        </div>
        <div className="sb">{children}</div>
        <div className="sf">
          {cancel !== false && <button className="btn s" type="button" onClick={onClose}>{cancel}</button>}
          <button className={`btn ${danger ? "dd" : "p"}`} type="button" onClick={onOk} disabled={disabled || busy}>
            <BusyLabel busy={busy}>{ok}</BusyLabel>
          </button>
        </div>
      </div>
    </Layer>
  );
}

export function Confirm({ title, msg, ok, red = true, onOk, onClose }: { title: string; msg: string; ok: string; red?: boolean; onOk: () => void; onClose: () => void }) {
  return (
    <Layer onClose={onClose}>
      <div className="sheet alert" role="alertdialog" aria-modal="true" aria-label={title}>
        <div className="sb"><h3>{title}</h3><p>{msg}</p></div>
        <div className="ab">
          <button type="button" onClick={onClose} autoFocus>Cancel</button>
          <button type="button" className={red ? "red" : ""} onClick={onOk}>{ok}</button>
        </div>
      </div>
    </Layer>
  );
}

/** Warning before deleting an account or an assignment with work in it: what goes, that it can't be undone, and typing DELETE to confirm. */
export function DeleteWarning({ title, items, keeps, ok = "Delete account", onOk, onClose }: { title: string; items: string[]; keeps?: string; ok?: string; onOk: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const ready = typed.trim().toUpperCase() === "DELETE";
  return (
    <Layer onClose={onClose}>
      <div className="sheet alert" role="alertdialog" aria-modal="true" aria-label={title}>
        <div className="sb" style={{ textAlign: "left" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--red)", fontWeight: 600, marginBottom: 6 }}>
            <I n="exclamationmark_triangle" /> Warning
          </div>
          <h3 style={{ textAlign: "left" }}>{title}</h3>
          <p style={{ margin: "6px 0 4px" }}>This permanently deletes:</p>
          <ul style={{ margin: "0 0 8px", paddingLeft: 18 }}>{items.map((x) => <li key={x}>{x}</li>)}</ul>
          {keeps && <p style={{ margin: "0 0 8px" }}>{keeps}</p>}
          <p style={{ margin: "0 0 10px" }}><b>This can’t be undone.</b></p>
          <label className="fl" style={{ margin: 0 }}>
            <span>Type DELETE to confirm</span>
            <input className="inp" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" aria-label="Type DELETE to confirm" />
          </label>
        </div>
        <div className="ab">
          <button type="button" onClick={onClose} autoFocus>Cancel</button>
          <button type="button" className="red" disabled={!ready} style={ready ? undefined : { opacity: 0.4, cursor: "not-allowed" }} onClick={() => ready && onOk()}>{ok}</button>
        </div>
      </div>
    </Layer>
  );
}

type Trigger = { label: ReactNode; cls?: string; icon?: string; aria?: string };
/** A button's label that keeps its width while busy: the spinner sits on top instead of replacing it. */
const BusyLabel = ({ busy, children }: { busy?: boolean; children: ReactNode }) => (
  <><span className={busy ? "lbl hide" : "lbl"}>{children}</span>{busy && <span className="spin abs" />}</>
);

const TriggerBtn = ({ t, onClick, busy }: { t: Trigger; onClick: () => void; busy?: boolean }) => (
  <button type="button" className={`btn ${t.cls ?? "p"}`} onClick={onClick} aria-label={t.aria} disabled={busy}>
    <BusyLabel busy={busy}>{t.icon && <I n={t.icon} />}{t.label}</BusyLabel>
  </button>
);

/** A button that opens a sheet holding a form; Save sends the form to a Server Action. */
export function SheetForm({ trigger, title, ok, action, children, danger, go, row, cancel }: {
  trigger: Trigger; title: string; ok: string; action: (f: FormData) => Promise<Result>; children: ReactNode; danger?: boolean; go?: boolean; row?: ReactNode; cancel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const { act, pending } = useAct();
  const submit = async () => {
    const f = form.current!;
    f.querySelectorAll(".bad").forEach((x) => x.classList.remove("bad"));
    f.querySelectorAll("[data-err]").forEach((x) => (x.innerHTML = ""));
    setErr("");
    const r = await new Promise<Result>((res) => {
      act(() => action(new FormData(f)), { go, quiet: false }).then(res);
    });
    if (r.ok) return setOpen(false);
    const el = r.field ? (f.querySelector(`[name="${r.field}"]`) as HTMLElement | null) : null;
    if (el) {
      el.classList.add("bad");
      const e = f.querySelector(`[data-err="${r.field}"]`);
      if (e) e.textContent = r.error;
      el.focus();
    } else setErr(r.error);
  };
  return (
    <>
      {row ? <span onClick={() => setOpen(true)} style={{ display: "contents" }}>{row}</span> : <TriggerBtn t={trigger} onClick={() => setOpen(true)} />}
      {open && (
        <Sheet title={title} ok={ok} danger={danger} cancel={cancel} busy={pending} onOk={submit} onClose={() => setOpen(false)}>
          <form ref={form} className="form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
            {err && <div className="err">{err}</div>}
            {children}
            <button type="submit" hidden />
          </form>
        </Sheet>
      )}
    </>
  );
}

/** A button that runs a Server Action, optionally after a confirm dialog. */
export function ActBtn({ action, label, cls = "p", icon, confirm, go, disabled }: {
  action: () => Promise<Result>; label: ReactNode; cls?: string; icon?: string; go?: boolean; disabled?: boolean;
  confirm?: { title: string; msg: string; ok: string; red?: boolean };
}) {
  const [ask, setAsk] = useState(false);
  const { act, pending } = useAct();
  const run = () => { setAsk(false); act(action, { go }); };
  return (
    <>
      <button type="button" className={`btn ${cls}`} disabled={disabled || pending} onClick={() => (confirm ? setAsk(true) : run())}>
        <BusyLabel busy={pending}>{icon && <I n={icon} />}{label}</BusyLabel>
      </button>
      {ask && confirm && <Confirm {...confirm} onOk={run} onClose={() => setAsk(false)} />}
    </>
  );
}

/** Info sheet with a Done button. */
export function InfoSheet({ trigger, title, children, row }: { trigger?: Trigger; title: string; children: ReactNode; row?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {row ? <span onClick={() => setOpen(true)} style={{ display: "contents" }}>{row}</span> : <TriggerBtn t={trigger!} onClick={() => setOpen(true)} />}
      {open && <Sheet title={title} ok="Done" cancel={false} onOk={() => setOpen(false)} onClose={() => setOpen(false)}>{children}</Sheet>}
    </>
  );
}

// ---------------- small controls ----------------
export function Switch({ on, label, action, disabled }: { on: boolean; label: string; action: (v: boolean) => Promise<Result>; disabled?: boolean }) {
  const [v, setV] = useState(on);
  const { act } = useAct();
  return <button type="button" className="sw" role="switch" aria-checked={v} aria-label={label} disabled={disabled} onClick={() => { setV(!v); act(() => action(!v)); }} />;
}

export function SelectSave({ value, options, action, label, style }: { value: string; options: [string, string][]; action: (v: string) => Promise<Result>; label: string; style?: React.CSSProperties }) {
  const { act } = useAct();
  return (
    <select className="inp sm" aria-label={label} defaultValue={value} style={style} onChange={(e) => act(() => action(e.target.value))}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

/**
 * Keeps times local without asking for location: the browser's own time zone (Intl) is written to a cookie by
 * the root layout, and the server renders every time in it. This re-renders once when that cookie was just set,
 * and quietly saves the zone to the profile when it differs, so emails use it too.
 */
export function DeviceTimeZone({ saved }: { saved: string }) {
  const router = useRouter();
  useEffect(() => {
    const w = window as unknown as { __tzNew?: number };
    const tz = normTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    if (tz && tz !== saved) updateTimeZone(tz).then(() => router.refresh(), () => {});
    else if (w.__tzNew) router.refresh();
    w.__tzNew = 0;
  }, [saved, router]);
  return null;
}

/** Re-applies the theme after client-side navigation, so sign-in always follows the device and the app follows the saved choice. */
export function ThemeSync() {
  const path = usePathname();
  useEffect(() => { (window as unknown as { __smTheme?: () => void }).__smTheme?.(); }, [path]);
  return null;
}

export function ThemeSeg() {
  const [pref, setPref] = useState<string>("system");
  useEffect(() => { try { setPref(localStorage.getItem("smelearn-theme") || "system"); } catch {} }, []);
  const set = (v: string) => {
    setPref(v);
    try { localStorage.setItem("smelearn-theme", v); } catch {}
    const dark = v === "dark" || (v === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  };
  return (
    <div className="seg" role="group" aria-label="Theme">
      {[["light", "Light"], ["dark", "Dark"], ["system", "Automatic"]].map(([v, l]) => (
        <button key={v} type="button" aria-pressed={pref === v} onClick={() => set(v)}>{l}</button>
      ))}
    </div>
  );
}

/** Sticky top bar: back link and a title that fades in on scroll. */
export function TopBar({ back, title }: { back?: { href: string; label: string }; title?: string }) {
  const [sc, setSc] = useState(false);
  useEffect(() => {
    const on = () => setSc(scrollY > 40);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <div className={`top${sc ? " sc" : ""}`}>
      {back && <Link className="back" href={back.href}><I n="chevron_left" />{back.label}</Link>}
      <span className="tt">{title}</span>
      <span className="sp" />
    </div>
  );
}

export type NavItem = { href: string; icon: string; label: string; count?: number; dot?: string; match?: string[]; section?: boolean };

/** Sidebar and mobile tab bar links; highlights the current page. */
export function NavLinks({ items, variant }: { items: NavItem[]; variant: "side" | "tab" }) {
  const path = usePathname();
  const best = items
    .map((it, i) => ({ i, len: it.section ? -1 : [it.href, ...(it.match ?? [])].filter((m) => (m === "/" ? path === "/" : path === m || path.startsWith(m + "/"))).reduce((a, m) => Math.max(a, m.length), -1) }))
    .sort((a, b) => b.len - a.len)[0];
  const cur = best && best.len >= 0 ? best.i : -1;
  return (
    <>
      {items.map((it, i) =>
        it.section ? (
          <div key={"s" + i} className="lab">{it.label}</div>
        ) : variant === "side" ? (
          <Link key={it.href + i} href={it.href} className="ni" aria-current={i === cur ? "page" : undefined}>
            {it.dot ? <span className="dot" style={{ background: it.dot }} /> : <I n={it.icon} />}
            {it.label}
            {it.count ? <span className="nb" aria-label={`${it.count} new`}>{it.count > 99 ? "99+" : it.count}</span> : null}
          </Link>
        ) : (
          <Link key={it.href + i} href={it.href} aria-current={i === cur ? "page" : undefined}>
            <I n={it.icon} />{it.label}
            {it.count ? <span className="nb" aria-label={`${it.count} new`}>{it.count > 99 ? "99+" : it.count}</span> : null}
          </Link>
        ),
      )}
    </>
  );
}

/** Live search box that updates ?q= in the address. */
export function SearchBox({ placeholder, value }: { placeholder: string; value: string }) {
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => {
      const u = new URL(location.href);
      if (q) u.searchParams.set("q", q); else u.searchParams.delete("q");
      if (u.search !== location.search) router.replace(path + u.search, { scroll: false });
    }, 200);
    return () => clearTimeout(t);
  }, [q, path, router]);
  return (
    <label style={{ position: "relative", display: "block", marginBottom: 14 }}>
      <span className="vh">Search people</span>
      <i className="f7-icons" style={{ position: "absolute", left: 14, top: 12, fontSize: 18, color: "var(--ink3)" }}>search</i>
      <input className="inp" style={{ paddingLeft: 40 }} placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
    </label>
  );
}

/** Records that the viewer opened a course section, which clears its red count. */
export function MarkSeen({ courseId, sections }: { courseId: string; sections: ("assignments" | "files" | "announcements" | "grades" | "sessions")[] }) {
  const key = sections.join(",");
  useEffect(() => { markSeen(courseId, key.split(",") as typeof sections); }, [courseId, key]);
  return null;
}

/**
 * The current time, ticking. It starts from the server's time (`at`) so the first
 * render matches the server's HTML; a mismatch would make React rebuild the page
 * and reset the saved theme.
 */
function useNow(at: number, every: number) {
  const [now, setNow] = useState(at);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0), t = setInterval(tick, every);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [every]);
  return now;
}

/** Live label for a class: "Starting in 8 minutes", "Started 5 minutes ago", or the fallback; refreshes every 20 seconds. */
export function SessionWhen({ start, minutes, fallback, at }: { start: string; minutes: number; fallback: string; at: number }) {
  const now = useNow(at, 20_000);
  const s = Date.parse(start), e = s + minutes * 60_000;
  const ago = Math.floor((now - s) / 60_000), until = Math.max(1, Math.ceil((s - now) / 60_000));
  const label = now >= e ? "Ended" : now >= s ? (ago < 1 ? "Started just now" : `Started ${ago} minute${ago === 1 ? "" : "s"} ago`) : s - now < 60 * 60_000 ? `Starting in ${until} minute${until === 1 ? "" : "s"}` : fallback;
  const live = label !== fallback || fallback === "Today";
  return <div className="when">{live && label !== "Ended" ? <span className="live" /> : null}{label}</div>;
}

/** The "Open Zoom" link. It goes through /join/<session>, which checks the time window and records the press. */
export function ZoomLink({ href, label }: { href: string; label: string }) {
  return <a className="btn p l w" href={href} target="_blank" rel="noopener">{label}</a>;
}

/**
 * Shows its children only while joining is open: from `openMin` minutes before
 * the start until the end. Before that it shows `before` (or nothing); after the
 * end, nothing. It flips over by itself while the page stays open. The server
 * enforces the same window.
 */
export function JoinGate({ start, minutes, openMin, at, before = null, children }: { start: string; minutes: number; openMin: number; at: number; before?: ReactNode; children: ReactNode }) {
  const now = useNow(at, 15_000);
  const s = Date.parse(start), opens = s - openMin * 60_000, e = s + minutes * 60_000;
  if (now > e) return null;
  if (now < opens) return <>{before}</>;
  return <>{children}</>;
}
