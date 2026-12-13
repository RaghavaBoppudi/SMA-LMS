// Appearance: Light, Dark or Automatic (follows the device).
// Loaded in <head> so the right theme is applied before anything paints.
const THEME = (() => {
  const KEY = "smelearn-theme";
  const mq = matchMedia("(prefers-color-scheme: dark)");
  let pref = "dark";
  try { pref = localStorage.getItem(KEY) || "dark"; } catch (_) {}
  const apply = () => {
    const dark = pref === "dark" || (pref === "system" && mq.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  };
  const set = v => {
    pref = v;
    try { localStorage.setItem(KEY, v); } catch (_) {}
    apply();
  };
  mq.addEventListener("change", apply);
  apply();
  return { get: () => pref, set };
})();

// Settings row, shared by every role
const APPEARANCE = () => `<h2>Appearance</h2>${LIST([ROW({ t: "Theme", s: "Automatic follows your device", chev: false,
  rt: `<div class="seg" role="group" aria-label="Theme">${[["light", "Light"], ["dark", "Dark"], ["system", "Automatic"]].map(([v, l]) =>
    `<button type="button" data-theme-set="${v}" aria-pressed="${THEME.get() === v}">${l}</button>`).join("")}</div>` })])}`;

document.addEventListener("click", e => {
  const b = e.target.closest("[data-theme-set]");
  if (!b) return;
  THEME.set(b.dataset.themeSet);
  b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
});
