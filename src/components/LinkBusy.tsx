"use client";
import { useLinkStatus } from "next/link";

/** Inside a Link: marks it at once when clicked, until the new page is ready. */
export function LinkBusy() {
  const { pending } = useLinkStatus();
  return <span className="lb" data-on={pending || undefined} aria-hidden="true" />;
}
