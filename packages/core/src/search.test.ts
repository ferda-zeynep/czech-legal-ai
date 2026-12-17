import assert from "node:assert/strict";
import { test } from "node:test";
import { JsonFileStore } from "./json-store.js";
import { fold, ProvisionSearch, tokenize, tokenizeQuery } from "./search.js";
import type { Act, ActVersion, Provision, ProvisionStore } from "./types.js";

const DATE = "2026-12-14";

test("fold and tokenize drop diacritics, stopwords and endings", () => {
  assert.equal(fold("Zamítnutí ŽÁDOSTI"), "zamitnuti zadosti");
  assert.deepEqual(tokenize("zamítnutí žádosti o povolení k pobytu"), ["zamit", "zados", "povol", "pobyt"]);
  assert.deepEqual(tokenize("pobyt pobytu pobytem"), ["pobyt", "pobyt", "pobyt"]);
  assert.deepEqual(tokenize("karta karty kartu"), ["kart", "kart", "kart"]);
  assert.deepEqual(tokenize("§ 46 odst. 2"), ["46", "odst"]);
});

test("fold works where Unicode normalization does nothing (as seen in the Cloudflare Worker)", () => {
  const normalize = String.prototype.normalize;
  String.prototype.normalize = function (this: string) {
    return String(this);
  };
  try {
    assert.equal(fold("Zamítnutí ŽÁDOSTI o povolení, řízení, dítě, ůčet"), "zamitnuti zadosti o povoleni, rizeni, dite, ucet");
    assert.deepEqual(tokenize("zamítnutí žádosti o povolení k pobytu"), ["zamit", "zados", "povol", "pobyt"]);
  } finally {
    String.prototype.normalize = normalize;
  }
});

test("fold keeps Czech text the same length, so snippet positions line up", () => {
  const text = "Ministerstvo žádost o povolení k dlouhodobému pobytu zamítne";
  assert.equal(fold(text).length, text.length);
});

test("refusal verbs and irregular stems count as one word", () => {
  assert.deepEqual(tokenize("zamítnutí neudělí nevydá neprodlouží"), ["zamit", "zamit", "zamit", "zamit"]);
  assert.deepEqual(tokenize("neprodleně"), ["nepro"]); // "without delay", not a refusal
  assert.deepEqual(tokenize("nájem nájmu vízum víza dítě děti"), ["najem", "najem", "vizum", "vizum", "dite", "dite"]);
});

test("English questions turn into Czech stems", () => {
  assert.deepEqual(tokenizeQuery("My residence permit was refused"), ["pobyt", "povol", "zamit"]);
  assert.deepEqual(tokenizeQuery("long-term visa appeal"), ["dlouh", "vizum", "odvol"]);
  assert.deepEqual(tokenizeQuery("zamítnutí žádosti"), ["zamit", "zados"]);
});

test("'security' is state security unless it is a security deposit", () => {
  assert.deepEqual(tokenizeQuery("security"), ["bezpe"]);
  assert.deepEqual(tokenizeQuery("landlord kept my security deposit"), tokenizeQuery("landlord kept my deposit"));
  assert.ok(tokenizeQuery("Security-deposits").includes("jisto"));
});

test("tax and trade licence phrases map to Czech", () => {
  assert.deepEqual(tokenizeQuery("tax return deadline"), tokenizeQuery("daňové přiznání lhůta"));
  assert.deepEqual(tokenizeQuery("do I need a zivno"), tokenizeQuery("živnostenské oprávnění"));
  assert.deepEqual(tokenizeQuery("Trade licence"), tokenizeQuery("živnostenské oprávnění"));
  assert.ok(tokenizeQuery("flat-rate expenses").includes("pausa"));
  // Czech words starting with "živno" are left alone
  assert.deepEqual(tokenizeQuery("živnostník"), tokenize("živnostník"));
});

/** Two tiny made-up laws, enough to check ranking and filters */
class MemoryStore implements ProvisionStore {
  private acts: Record<string, Act> = {
    "sb/2000/1": { id: "sb/2000/1", title: "Zákon č. 1/2000 Sb., o pobytu", latestVersion: "2026-01-01" },
    "sb/2000/2": { id: "sb/2000/2", title: "Zákon č. 2/2000 Sb., o řízení", latestVersion: "2026-01-01" },
  };
  private nodes: Record<string, Array<Omit<Provision, "actId" | "versionDate" | "path" | "parentAnchor" | "order" | "type">>> = {
    "sb/2000/1": [
      { anchor: "par_1", label: "§ 1", heading: "Předmět úpravy", text: "" },
      { anchor: "par_1/odst_1", label: "(1)", text: "Tento zákon upravuje vstup cizinců na území." },
      { anchor: "par_2", label: "§ 2", heading: "Zamítnutí žádosti o povolení k pobytu", text: "" },
      { anchor: "par_2/odst_1", label: "(1)", text: "Ministerstvo žádost o povolení k dlouhodobému pobytu zamítne, jestliže cizinec nesplňuje podmínky." },
      { anchor: "par_2/odst_2", label: "(2)", text: "Proti rozhodnutí lze podat odvolání." },
      { anchor: "par_3", label: "§ 3", text: "Cizinec je povinen hlásit změnu pobytu." },
    ],
    "sb/2000/2": [
      { anchor: "par_10", label: "§ 10", heading: "Odvolání", text: "" },
      { anchor: "par_10/odst_1", label: "(1)", text: "Odvolání se podává do 15 dnů ode dne oznámení rozhodnutí." },
    ],
  };

  async listActIds() {
    return Object.keys(this.acts);
  }
  async getAct(actId: string) {
    return this.acts[actId];
  }
  async getVersions(actId: string): Promise<ActVersion[]> {
    return this.acts[actId] ? [{ actId, effectiveFrom: "2026-01-01", type: "KONSOL", eli: "" }] : [];
  }
  async getProvisions(actId: string, versionDate: string): Promise<Provision[]> {
    return (this.nodes[actId] ?? []).map((n, i) => ({
      ...n,
      actId,
      versionDate,
      path: n.anchor,
      parentAnchor: n.anchor.includes("/") ? n.anchor.split("/")[0] : null,
      order: i,
      type: n.anchor.includes("/") ? "Odstavec_Dc" : "Paragraf",
    }));
  }
}

test("ranks the paragraph that matches most words, with heading weight", async () => {
  const search = new ProvisionSearch(new MemoryStore());
  const r = await search.search({ query: "zamítnutí povolení k pobytu", date: DATE });
  assert.equal(r.hits[0].citation, "§ 2 zákona č. 1/2000 Sb.");
  assert.equal(r.hits[0].heading, "Zamítnutí žádosti o povolení k pobytu");
  assert.equal(r.hits[0].snippetAnchor, "par_2/odst_1");
  assert.match(r.hits[0].snippet, /zamítne/);
  assert.equal(r.hits[0].url, "https://e-sbirka.gov.cz/sb/2000/1/2026-01-01#par_2");
  assert.ok(r.disclaimer);
});

test("searches across laws, or one law when asked", async () => {
  const search = new ProvisionSearch(new MemoryStore());
  const all = await search.search({ query: "odvolání", date: DATE });
  assert.deepEqual(all.hits.map((h) => h.actId).sort(), ["sb/2000/1", "sb/2000/2"]);
  assert.equal(all.hits[0].actId, "sb/2000/2"); // heading "Odvolání" wins

  const one = await search.search({ query: "odvolání", law: "1/2000", date: DATE });
  assert.deepEqual(one.hits.map((h) => h.anchor), ["par_2"]);
});

test("no hits for an empty query, unknown words or a date before every version", async () => {
  const search = new ProvisionSearch(new MemoryStore());
  assert.equal((await search.search({ query: "a o k", date: DATE })).hits.length, 0);
  assert.equal((await search.search({ query: "kryptoměna", date: DATE })).hits.length, 0);
  assert.equal((await search.search({ query: "pobyt", date: "2020-01-01" })).hits.length, 0);
});

test("limit caps the hits", async () => {
  const search = new ProvisionSearch(new MemoryStore());
  assert.equal((await search.search({ query: "cizinec pobyt odvolání", limit: 1, date: DATE })).hits.length, 1);
});

test("finds § 9 of 326/1999 Sb. in the real data for refused entry", async () => {
  const search = new ProvisionSearch(new JsonFileStore());
  const r = await search.search({ query: "odepření vstupu na území", date: DATE });
  const hit = r.hits.find((h) => h.actId === "sb/1999/326" && h.anchor === "par_9");
  assert.ok(hit, "§ 9 should be among the hits");
  assert.equal(hit.heading, "Odepření vstupu na území");
});
