// Rough check before adding laws: how long the Worker's startup work takes
// (loading the bundled laws and building the search index) and how big the law data is.
// Run after `pnpm build`:  node packages/web/scripts/measure-startup.mjs
// Cloudflare allows about 1 s of startup CPU and a 3 MB (gzip) Worker on the free plan;
// keep the time here well under 500 ms and the data under about 2.4 MB (the code adds ~0.5 MB).
// The exact Worker size: `npx wrangler deploy --dry-run` -> "Total Upload: ... / gzip: ..." must stay under 3 MB.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const actsDir = new URL("../../core/data/acts/", import.meta.url);
let gz = 0;
for (const name of readdirSync(actsDir).filter((n) => n.endsWith(".json"))) {
  const size = gzipSync(readFileSync(new URL(name, actsDir))).length;
  gz += size;
  console.log(`${name.padEnd(18)} ${(size / 1e6).toFixed(2)} MB gzip`);
}
console.log(`all laws            ${(gz / 1e6).toFixed(2)} MB gzip`);

const t0 = performance.now();
const { store } = await import("../dist/data.js");
const ms = performance.now() - t0;
let n = 0;
for (const v of store.versions()) n += v.provisions.length;
console.log(`startup (load + index) ${ms.toFixed(0)} ms, ${n} provisions`);
