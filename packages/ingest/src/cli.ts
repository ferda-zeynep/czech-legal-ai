#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { actFileName, DEFAULT_DATA_DIR, parseActId } from "@czech-legal-ai/core";
import { buildActFile, fragmentsToProvisions, type EsbirkaActMeta, type EsbirkaFragment } from "./convert.js";
import { fetchActMeta, fetchFragments, type FragmentPage } from "./esbirka-api.js";

/** Short names we show next to the full title. Add an entry when adding an act. */
const SHORT_TITLES: Record<string, string> = {
  "sb/1999/326": "zákon o pobytu cizinců",
  "sb/2012/89": "občanský zákoník",
  "sb/2016/250": "zákon o odpovědnosti za přestupky",
  "sb/2006/262": "zákoník práce",
  "sb/2004/435": "zákon o zaměstnanosti",
  "sb/1997/48": "zákon o veřejném zdravotním pojištění",
  "sb/1992/586": "zákon o daních z příjmů",
  "sb/1992/589": "zákon o pojistném na sociální zabezpečení",
  "sb/1991/455": "živnostenský zákon",
  "sb/2004/500": "správní řád",
  "sb/2013/186": "zákon o státním občanství",
  "sb/1999/325": "zákon o azylu",
};

const USAGE = `Usage: czech-legal-ai-ingest <law>... [options]

Downloads the current consolidated text of each law from e-Sbírka and writes
packages/core/data/acts/<id>.json.

  <law>            "326/1999", "326/1999 Sb." or "sb/1999/326"
  --only <anchor>  keep only this part, e.g. par_9 (for test fixtures)
  --out <dir>      output folder (default: packages/core/data/acts)
  --raw <dir>      also save the raw API answers there
  --from-raw <dir> read the raw API answers from there instead of the network

Example: pnpm ingest 326/1999 --only par_9`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      only: { type: "string" },
      out: { type: "string" },
      raw: { type: "string" },
      "from-raw": { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help || positionals.length === 0) {
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
  }
  const outDir = values.out ? resolve(values.out) : DEFAULT_DATA_DIR;
  await mkdir(outDir, { recursive: true });

  for (const law of positionals) {
    const actId = parseActId(law);
    const rawDir = values["from-raw"] ?? values.raw;
    const rawPrefix = rawDir ? join(resolve(rawDir), actId.replaceAll("/", "-")) : undefined;
    if (values.raw) await mkdir(resolve(values.raw), { recursive: true });

    let meta: EsbirkaActMeta;
    let fragments: EsbirkaFragment[];
    if (values["from-raw"]) {
      meta = JSON.parse(await readFile(`${rawPrefix}.meta.json`, "utf8"));
      fragments = [];
      for (let page = 0, pages = 1; page < pages; page++) {
        const data: FragmentPage = JSON.parse(await readFile(`${rawPrefix}.page-${page}.json`, "utf8"));
        pages = data.pocetStranek;
        fragments.push(...data.seznam);
      }
    } else {
      console.error(`${actId}: reading metadata...`);
      meta = await fetchActMeta(actId);
      if (values.raw) await writeFile(`${rawPrefix}.meta.json`, JSON.stringify(meta));
      fragments = await fetchFragments(actId, meta.datumUcinnostiZneniOd, undefined, async (page, pages, data) => {
        console.error(`${actId}: page ${page + 1}/${pages} (${data.seznam.length} fragments)`);
        if (values.raw) await writeFile(`${rawPrefix}.page-${page}.json`, JSON.stringify(data));
      });
    }

    const { provisions, skippedNotInForce } = fragmentsToProvisions(fragments, { only: values.only });
    if (provisions.length === 0) throw new Error(`${actId}: no provisions${values.only ? ` under ${values.only}` : ""}`);
    const file = buildActFile(actId, meta, provisions, {
      retrievedAt: new Date().toISOString().slice(0, 10),
      shortTitle: SHORT_TITLES[actId],
      only: values.only,
    });
    const outPath = join(outDir, actFileName(actId));
    await writeFile(outPath, `${JSON.stringify(file, null, 2)}\n`);
    console.error(
      `${actId}: version ${meta.datumUcinnostiZneniOd}, ${fragments.length} fragments -> ${provisions.length} provisions` +
        (skippedNotInForce ? `, ${skippedNotInForce} not in force left out` : "") +
        ` -> ${outPath}`,
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
