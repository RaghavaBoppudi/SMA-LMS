// Prints an HTML file to PDF with the installed Google Chrome, after Mermaid diagrams finish drawing.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const [html, out] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const page = await browser.newPage();
page.on("console", (m) => m.type() === "error" && console.error("page:", m.text()));
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto("file://" + html);
await page.waitForSelector("body[data-ready='1']", { state: "attached", timeout: 60000 });
if (process.env.SHOT) {
  await page.setViewportSize({ width: 820, height: 1100 });
  const els = await page.$$("pre.mermaid, figure");
  for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: `${process.env.SHOT}-${i}.png` });
}
await page.pdf({ path: out, format: "A4", printBackground: true, margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" },
  displayHeaderFooter: true, headerTemplate: "<span></span>",
  footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#777"><span class="title"></span> · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
await browser.close();
console.log("wrote", out);
