"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * App-wide form helpers, no per-form wiring needed:
 * - a submit button with data-confirm="..." asks before submitting (destructive actions)
 * - while a form is submitting, its buttons are disabled-looking and the clicked one shows a spinner
 */
export function FormEnhancer() {
  const path = usePathname();
  const params = useSearchParams();

  useEffect(() => {
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      const btn = e.submitter as HTMLElement | null;
      const msg = btn?.dataset.confirm ?? form.dataset.confirm;
      if (msg && !window.confirm(msg)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (form.method === "get" && !form.getAttribute("action")?.startsWith("/auth")) return;
      form.dataset.pending = "1";
      btn?.setAttribute("data-submitting", "1");
      window.setTimeout(() => clear(form), 15000); // safety net
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  // Every action ends in a navigation or refresh: clear pending state when the URL changes.
  useEffect(() => {
    document.querySelectorAll<HTMLFormElement>("form[data-pending]").forEach(clear);
  }, [path, params]);

  return null;
}

function clear(form: HTMLFormElement) {
  delete form.dataset.pending;
  form.querySelectorAll("[data-submitting]").forEach((b) => b.removeAttribute("data-submitting"));
}
