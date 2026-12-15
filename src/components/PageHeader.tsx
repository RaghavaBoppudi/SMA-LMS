import type { ReactNode } from "react";
import { TopBar } from "./client";

/**
 * Every page's header, in one place so every title sits at the same height:
 * the sticky top bar (with an optional back link) and the title block, whose
 * subtitle line is always there, empty or not, so nothing below it moves.
 * `bar={false}` leaves out the top bar, for pages outside the app shell.
 */
export function Hd({ t, s, eye, back, bar }: { t: ReactNode; s?: ReactNode; eye?: ReactNode; back?: { href: string; label: string }; bar?: string | false }) {
  const parts = [eye, s].filter(Boolean);
  return (
    <>
      {bar !== false && <TopBar back={back} title={bar || (typeof t === "string" ? t : undefined)} />}
      <div className="hd">
        <h1>{t}</h1>
        <p>{parts.length ? parts.map((p, i) => <span key={i}>{i ? " · " : ""}{p}</span>) : " "}</p>
      </div>
    </>
  );
}
