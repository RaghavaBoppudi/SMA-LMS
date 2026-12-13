// Makes bad/too_big.ipynb (21 MB), to test the 20 MB limit. Not committed, to keep the repo small.
import { writeFileSync } from "node:fs";
const pad = "x".repeat(21 * 1024 * 1024);
writeFileSync(new URL("./bad/too_big.ipynb", import.meta.url), JSON.stringify({ cells: [{ cell_type: "markdown", metadata: {}, source: [pad] }], metadata: {}, nbformat: 4, nbformat_minor: 5 }));
console.log("wrote test-files/bad/too_big.ipynb (21 MB)");
