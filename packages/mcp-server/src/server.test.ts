import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { JsonFileStore } from "@czech-legal-ai/core";
import { createServer } from "./server.js";

async function connect() {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer(new JsonFileStore()).connect(serverSide);
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientSide);
  return client;
}

test("lists the tools", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((t) => t.name),
    ["get_provision", "search_provisions"],
  );
  await client.close();
});

test("get_provision returns § 9 odst. 1 of 326/1999 Sb.", async () => {
  const client = await connect();
  const res = await client.callTool({
    name: "get_provision",
    arguments: { law: "326/1999", paragraph: "9", subsection: 1, date: "2026-12-14" },
  });
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  assert.equal(res.isError, undefined);
  assert.match(text, /^§ 9 odst\. 1 zákona č\. 326\/1999 Sb\. \(Odepření vstupu na území\)/);
  assert.match(text, /https:\/\/e-sbirka\.gov\.cz\/sb\/1999\/326\/2026-06-12#par_9/);
  assert.match(text, /j\) nesplňuje požadavky/);
  await client.close();
});

test("get_provision reports a missing paragraph as a tool error", async () => {
  const client = await connect();
  const res = await client.callTool({ name: "get_provision", arguments: { law: "326/1999", paragraph: "999" } });
  assert.equal(res.isError, true);
  await client.close();
});

test("search_provisions finds § 9 of 326/1999 Sb. for refused entry", async () => {
  const client = await connect();
  const res = await client.callTool({
    name: "search_provisions",
    arguments: { query: "odepření vstupu na území", date: "2026-12-14" },
  });
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  assert.equal(res.isError, undefined);
  assert.match(text, /§ 9 zákona č\. 326\/1999 Sb\. \(Odepření vstupu na území\)/);
  assert.match(text, /https:\/\/e-sbirka\.gov\.cz\/sb\/1999\/326\/2026-06-12#par_9/);
  await client.close();
});

test("search_provisions says so when nothing matches", async () => {
  const client = await connect();
  // A made-up word: real Czech words may share a 5-letter stem with something in the laws
  // ("kryptoměna" -> "krypt" matches "kryptoaktiv" in 89/2012).
  const res = await client.callTool({ name: "search_provisions", arguments: { query: "xyzqwvb" } });
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  assert.match(text, /^No paragraphs found/);
  await client.close();
});

test("search_provisions handles an English question", async () => {
  const client = await connect();
  const res = await client.callTool({
    name: "search_provisions",
    arguments: { query: "refused entry at the border", law: "326/1999", date: "2026-12-14" },
  });
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  assert.match(text, /§ 9 zákona č\. 326\/1999 Sb\./);
  await client.close();
});
