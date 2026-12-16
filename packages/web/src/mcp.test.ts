import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import worker, { type Env } from "./worker.js";

const env: Env = {
  ASSETS: { fetch: async () => new Response("static site", { status: 200 }) },
};
const ctx = { waitUntil() {} };

/** fetch that goes straight into the Worker instead of the network */
const workerFetch = (input: string | URL | Request, init?: RequestInit) => worker.fetch(new Request(input, init), env, ctx);

async function connect() {
  const transport = new StreamableHTTPClientTransport(new URL("https://czechlegalai.com/mcp"), { fetch: workerFetch });
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

function textOf(res: Awaited<ReturnType<Client["callTool"]>>): string {
  return (res.content as Array<{ type: string; text: string }>)[0].text;
}

test("/mcp: a real MCP client connects and lists both tools", async () => {
  const client = await connect();
  assert.equal(client.getServerVersion()?.name, "czech-legal-ai");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["get_provision", "search_provisions"]);
  await client.close();
});

test("/mcp: search_provisions finds residence permit refusal in 326/1999", async () => {
  const client = await connect();
  const res = await client.callTool({ name: "search_provisions", arguments: { query: "zamítnutí povolení k pobytu", limit: 5 } });
  assert.equal(res.isError, undefined);
  assert.match(textOf(res), /326\/1999/);
  assert.match(textOf(res), /https:\/\/e-sbirka\.gov\.cz\/sb\/1999\/326\//);
  await client.close();
});

test("/mcp: get_provision returns § 9 of 326/1999 with source link and disclaimer", async () => {
  const client = await connect();
  const res = await client.callTool({ name: "get_provision", arguments: { law: "326/1999", paragraph: "9", subsection: 1 } });
  assert.equal(res.isError, undefined);
  assert.match(textOf(res), /^§ 9 odst\. 1 zákona č\. 326\/1999 Sb\./);
  assert.match(textOf(res), /#par_9/);
  assert.match(textOf(res), /not legal advice/i);
  await client.close();
});

test("/mcp: a missing paragraph is a tool error, not a crash", async () => {
  const client = await connect();
  const res = await client.callTool({ name: "get_provision", arguments: { law: "326/1999", paragraph: "99999" } });
  assert.equal(res.isError, true);
  await client.close();
});

test("/mcp: plain JSON-RPC without a session (how Claude's connector calls it)", async () => {
  const res = await workerFetch("https://czechlegalai.com/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "curl", version: "0" } },
    }),
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /application\/json/);
  assert.equal(res.headers.get("mcp-session-id"), null);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  const body = (await res.json()) as { result: { serverInfo: { name: string }; capabilities: { tools?: unknown } } };
  assert.equal(body.result.serverInfo.name, "czech-legal-ai");
  assert.ok(body.result.capabilities.tools);
});

test("/mcp: GET explains the endpoint, OPTIONS answers CORS preflight", async () => {
  const get = await workerFetch("https://czechlegalai.com/mcp");
  assert.equal(get.status, 405);
  assert.match(await get.text(), /custom connector/);
  const options = await workerFetch("https://czechlegalai.com/mcp", { method: "OPTIONS" });
  assert.equal(options.status, 204);
  assert.match(options.headers.get("access-control-allow-headers") ?? "", /mcp-protocol-version/);
});

test("other paths still go to the static site", async () => {
  const res = await workerFetch("https://czechlegalai.com/");
  assert.equal(await res.text(), "static site");
});
