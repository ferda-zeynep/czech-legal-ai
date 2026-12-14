import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getProvision, JsonFileStore } from "@czech-legal-ai/core";
import { anchorOf, buildActFile, fragmentsToProvisions, splitLabel, xhtmlToText } from "./convert.js";
import { fetchFragments, type Fetcher } from "./esbirka-api.js";
import { FRAGMENTS, META } from "./fixture-fragments.js";

test("xhtmlToText drops footnote markers and tags, keeps link text", () => {
  assert.equal(
    xhtmlToText('občanem České republiky<a data-odkaz-id="1" href="#" class="int_odkaz"><sup>1a</sup>)</a>, včetně'),
    "občanem České republiky, včetně",
  );
  assert.equal(xhtmlToText('je <czechvoc-termin koncept-id="2">osobou</czechvoc-termin> (<a href="#">§ 154</a>),'), "je osobou (§ 154),");
  assert.equal(xhtmlToText("a&nbsp;b &amp; c&#160;d"), "a b & c d");
});

test("splitLabel", () => {
  assert.deepEqual(splitLabel("<var>(1)</var> Text."), { label: "(1)", text: "Text." });
  assert.deepEqual(splitLabel("<var>§ 9</var>"), { label: "§ 9", text: "" });
  assert.deepEqual(splitLabel("Bez čísla"), { label: "", text: "Bez čísla" });
});

test("anchorOf starts at the paragraph", () => {
  assert.equal(anchorOf("cast_1/hlava_2/par_9/odst_1/pism_a"), "par_9/odst_1/pism_a");
  assert.equal(anchorOf("cast_1/hlava_2"), undefined);
});

test("fragments become provisions", () => {
  const { provisions, skippedNotInForce } = fragmentsToProvisions(FRAGMENTS);
  const by = new Map(provisions.map((p) => [p.anchor, p]));

  // structure above paragraphs is left out
  assert.ok(provisions.every((p) => /^par_/.test(p.anchor)));
  // heading comes from Nadpis_pod
  assert.equal(by.get("par_1")?.heading, "Předmět úpravy");
  assert.equal(by.get("par_1")?.label, "§ 1");
  assert.equal(by.get("par_1")?.path, "cast_1/hlava_1/par_1");
  // footnote markers are gone
  assert.equal(by.get("par_1/odst_2")?.text, "Cizincem se rozumí fyzická osoba, která není státním občanem České republiky, včetně občana Evropské unie.");
  // points are nodes of their own
  const bod = by.get("par_1/odst_4/pism_b/bod_1");
  assert.equal(bod?.label, "1.");
  assert.equal(bod?.parentAnchor, "par_1/odst_4/pism_b");
  assert.equal(bod?.type, "Bod_Dd");
  assert.equal(bod?.sourceFragmentId, 4254385);
  // unnumbered subsection merges into its paragraph
  assert.equal(by.get("par_2")?.heading, "Působnost zákona");
  assert.equal(by.get("par_2")?.text, "Tento zákon se nevztahuje na cizince, který");
  assert.equal(by.get("par_2/pism_a")?.parentAnchor, "par_2");
  assert.ok(![...by.keys()].some((a) => a.includes("frag_")));
  // links keep their text
  assert.equal(by.get("par_9/odst_1/pism_f")?.text, "je nežádoucí osobou (§ 154),");
  assert.match(by.get("par_9/odst_2")?.text ?? "", /odstavci 1 písm\. a\), b\), f\) až j\)\.$/);
  // text not in force is left out, with what is under it
  assert.equal(by.has("par_9/odst_8"), false);
  assert.equal(by.has("par_9/odst_8/pism_a"), false);
  assert.equal(skippedNotInForce, 2);
  // order follows the document
  assert.deepEqual(provisions.map((p) => p.order), provisions.map((_, i) => i + 1));
});

test("--only keeps one paragraph", () => {
  const { provisions } = fragmentsToProvisions(FRAGMENTS, { only: "par_2" });
  assert.deepEqual(provisions.map((p) => p.anchor), ["par_2", "par_2/pism_a"]);
});

test("the act file works with JsonFileStore and getProvision", async () => {
  const { provisions } = fragmentsToProvisions(FRAGMENTS);
  const file = buildActFile("sb/1999/326", META, provisions, { retrievedAt: "2026-12-14", shortTitle: "zákon o pobytu cizinců" });
  const dir = await mkdtemp(join(tmpdir(), "ingest-"));
  await writeFile(join(dir, "sb-1999-326.json"), JSON.stringify(file));
  const r = await getProvision(new JsonFileStore(dir), { law: "326/1999", paragraph: "2", date: "2026-12-14" });
  assert.equal(r.citation, "§ 2 zákona č. 326/1999 Sb.");
  assert.equal(r.heading, "Působnost zákona");
  assert.equal(r.url, "https://e-sbirka.gov.cz/sb/1999/326/2026-06-12#par_2");
  assert.match(r.text, /^§ 2 Působnost zákona\nTento zákon se nevztahuje na cizince, který\n {2}a\) je žadatelem/);
});

test("fetchFragments reads every page in order", async () => {
  const urls: string[] = [];
  const fetcher: Fetcher = {
    async getJson<T>(url: string) {
      urls.push(url);
      const page = Number(new URL(url).searchParams.get("cisloStranky"));
      return { seznam: [FRAGMENTS[page]], pocetStranek: 3 } as T;
    },
  };
  const all = await fetchFragments("sb/1999/326", "2026-06-12", fetcher);
  assert.deepEqual(all.map((f) => f.id), FRAGMENTS.slice(0, 3).map((f) => f.id));
  assert.equal(urls[0], "https://e-sbirka.gov.cz/sbr-cache/dokumenty-sbirky/%2Fsb%2F1999%2F326%2F2026-06-12/fragmenty?cisloStranky=0");
});
