import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { answerQuestion, describeToolCall, runTool, type AskEvent, type Source } from "./assistant.js";
import { search, store } from "./data.js";
import worker from "./worker.js";

test("search_provisions finds residence permit refusal in 326/1999", async () => {
  const r = await runTool("search_provisions", { query: "zamítnutí povolení k pobytu" }, { store, search, sources: new Map() });
  assert.ok(!r.isError);
  assert.match(r.text, /326\/1999/);
  assert.match(r.text, /https:\/\/e-sbirka\.gov\.cz\/sb\/1999\/326\//);
});

test("get_provision returns text and records the source", async () => {
  const sources = new Map<string, Source>();
  const r = await runTool("get_provision", { law: "326/1999", paragraph: "9" }, { store, search, sources });
  assert.ok(!r.isError);
  assert.match(r.text, /§ 9/);
  assert.equal(sources.size, 1);
  assert.match([...sources.values()][0].url, /#par_9$/);
});

test("get_provision for a missing paragraph is a tool error, not a crash", async () => {
  const r = await runTool("get_provision", { law: "326/1999", paragraph: "99999" }, { store, search, sources: new Map() });
  assert.equal(r.isError, true);
});

test("describeToolCall gives readable progress lines", () => {
  assert.equal(describeToolCall("get_provision", { law: "326/1999 Sb.", paragraph: "§ 9", subsection: 1 }), "Reading § 9 (1) of Act 326/1999 Sb.");
});

/** A fake client that plays back scripted model responses */
function fakeClient(responses: Array<Partial<Anthropic.Beta.BetaMessage>>, seen: unknown[]): Anthropic {
  let i = 0;
  return {
    beta: {
      messages: {
        create: async (params: unknown) => {
          seen.push(structuredClone(params));
          return responses[i++];
        },
      },
    },
  } as unknown as Anthropic;
}

test("answerQuestion runs the tools, then emits the answer with the sources read", async () => {
  const seen: unknown[] = [];
  const client = fakeClient(
    [
      {
        stop_reason: "tool_use",
        content: [{ type: "tool_use", id: "t1", name: "get_provision", input: { law: "326/1999", paragraph: "9" } } as Anthropic.Beta.BetaContentBlock],
      },
      { stop_reason: "end_turn", content: [{ type: "text", text: "Short answer.", citations: null } as Anthropic.Beta.BetaContentBlock] },
    ],
    seen,
  );
  const events: AskEvent[] = [];
  await answerQuestion({ client, store, search, question: "What is a short-term visa?", emit: (e) => void events.push(e) });

  assert.deepEqual(events[0], { type: "status", text: "Reading § 9 of Act 326/1999 Sb." });
  const answer = events.at(-1);
  assert.equal(answer?.type, "answer");
  assert.ok(answer?.type === "answer" && answer.text === "Short answer." && answer.sources.length === 1);
  // Second call carries the tool result
  const second = seen[1] as { messages: Array<{ role: string; content: unknown }> };
  assert.equal(second.messages.length, 3);
  assert.equal((second.messages[2].content as Array<{ type: string }>)[0].type, "tool_result");
});

test("answerQuestion reports a refusal as an error event", async () => {
  const client = fakeClient([{ stop_reason: "refusal", content: [] }], []);
  const events: AskEvent[] = [];
  await answerQuestion({ client, store, search, question: "something", emit: (e) => void events.push(e) });
  assert.equal(events.at(-1)?.type, "error");
});

const ctx = { waitUntil() {} };
const assets = { fetch: async () => new Response("site") };

test("/api/ask rejects an empty question and works without a key only up to the key check", async () => {
  const ask = (body: unknown) =>
    worker.fetch(new Request("https://x/api/ask", { method: "POST", body: JSON.stringify(body) }), { ASSETS: assets }, ctx);
  assert.equal((await ask({ question: "" })).status, 400);
  assert.equal((await ask({ question: "x".repeat(2000) })).status, 400);
  assert.equal((await ask({ question: "Can my landlord keep my deposit?" })).status, 503);
});

test("other paths go to the static site", async () => {
  const res = await worker.fetch(new Request("https://x/"), { ASSETS: assets }, ctx);
  assert.equal(await res.text(), "site");
});
