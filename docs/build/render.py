"""Renders docs/*.md to PDF: Markdown -> HTML (Mermaid diagrams drawn in the browser) -> PDF via pdf.mjs.
Usage: python3 docs/build/render.py <input.md> <output.pdf>
Needs Python 'markdown', Google Chrome, and playwright-core reachable from Node (NODE_PATH)."""
import html, re, subprocess, sys, tempfile, pathlib, markdown
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
text = src.read_text()
title = re.search(r"^# (.+)$", text, re.M).group(1)
blocks = []
def keep(m):
    blocks.append(m.group(1)); return f"\n\nMERMAIDBLOCK{len(blocks)-1}\n\n"
text = re.sub(r"```mermaid\n(.*?)```", keep, text, flags=re.S)
body = markdown.markdown(text, extensions=["tables", "fenced_code", "md_in_html", "sane_lists"], tab_length=3, lazy_ol=False)
for i, b in enumerate(blocks):
    body = body.replace(f"<p>MERMAIDBLOCK{i}</p>", f'<pre class="mermaid">{html.escape(b)}</pre>')
css = (pathlib.Path(__file__).parent / "print.css").read_text()
page = f"""<!doctype html><html><head><meta charset="utf-8"><base href="{src.resolve().parent.as_uri()}/"><title>{html.escape(title)}</title><style>{css}</style>
<script type="module">
import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
mermaid.initialize({{ startOnLoad: false, theme: "neutral", fontFamily: "Helvetica, Arial, sans-serif", flowchart: {{ useMaxWidth: true }}, sequence: {{ useMaxWidth: true }} }});
try {{ await mermaid.run(); }} catch (e) {{ console.error("mermaid: " + e.message); }}
document.body.dataset.ready = "1";
</script></head><body>{body}</body></html>"""
tmp = pathlib.Path(tempfile.mkdtemp()) / "doc.html"
tmp.write_text(page)
subprocess.run(["node", str(pathlib.Path(__file__).parent / "pdf.mjs"), str(tmp), str(out.resolve())], check=True)
