import assert from "node:assert/strict";
import { test } from "node:test";
import { JsonFileStore } from "./json-store.js";
import { buildAnchor, getProvision, parseActId, pickVersion, ProvisionNotFoundError } from "./provisions.js";

const store = new JsonFileStore();
const DATE = "2026-12-14";

test("parseActId reads the usual citation forms", () => {
  assert.equal(parseActId("326/1999"), "sb/1999/326");
  assert.equal(parseActId("326/1999 Sb."), "sb/1999/326");
  assert.equal(parseActId("zákon č. 326/1999 Sb."), "sb/1999/326");
  assert.equal(parseActId("sb/1999/326"), "sb/1999/326");
});

test("buildAnchor", () => {
  assert.equal(buildAnchor({ paragraph: "§ 9" }), "par_9");
  assert.equal(buildAnchor({ paragraph: "9", subsection: 1, letter: "a)" }), "par_9/odst_1/pism_a");
  assert.throws(() => buildAnchor({ paragraph: "9", letter: "a" }), ProvisionNotFoundError);
});

test("pickVersion takes the latest version in force on the date", () => {
  const v = (from: string, to?: string) => ({ actId: "x", effectiveFrom: from, effectiveTo: to, type: "KONSOL" as const, eli: "" });
  const versions = [v("2020-01-01", "2025-12-31"), v("2026-01-01")];
  assert.equal(pickVersion(versions, "2024-05-01")?.effectiveFrom, "2020-01-01");
  assert.equal(pickVersion(versions, "2026-12-14")?.effectiveFrom, "2026-01-01");
  assert.equal(pickVersion(versions, "2019-01-01"), undefined);
});

test("§ 9 of 326/1999 Sb. comes back whole, with heading and citation", async () => {
  const r = await getProvision(store, { law: "326/1999", paragraph: "9", date: DATE });
  assert.equal(r.citation, "§ 9 zákona č. 326/1999 Sb.");
  assert.equal(r.heading, "Odepření vstupu na území");
  assert.equal(r.versionDate, "2026-06-12");
  assert.equal(r.url, "https://e-sbirka.gov.cz/sb/1999/326/2026-06-12#par_9");
  assert.match(r.text, /^§ 9 Odepření vstupu na území\n/);
  assert.match(r.text, /\(1\) Policie odepře cizinci vstup na území, jestliže/);
  assert.match(r.text, /\(7\) Cizinec uvedený v odstavci 6/);
  assert.ok(r.disclaimer);
});

test("§ 9 odst. 1 písm. a) returns only that letter", async () => {
  const r = await getProvision(store, { law: "326/1999 Sb.", paragraph: "9", subsection: 1, letter: "a", date: DATE });
  assert.equal(r.citation, "§ 9 odst. 1 písm. a) zákona č. 326/1999 Sb.");
  assert.equal(r.text, "a) nemá platný cestovní doklad,");
});

test("unknown law, paragraph and date give clear errors", async () => {
  await assert.rejects(getProvision(store, { law: "999/2099", paragraph: "1" }), /not in the database/);
  await assert.rejects(getProvision(store, { law: "326/1999", paragraph: "999", date: DATE }), /par_999 was not found/);
  await assert.rejects(getProvision(store, { law: "326/1999", paragraph: "9", date: "2001-01-01" }), /No version/);
});
