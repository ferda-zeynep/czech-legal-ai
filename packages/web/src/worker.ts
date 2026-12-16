import Anthropic from "@anthropic-ai/sdk";
import { answerQuestion, MAX_QUESTION_LENGTH, type AskEvent } from "./assistant.js";
import { search, store } from "./data.js";
import { handleMcp, MCP_PATH } from "./mcp.js";

/** Bindings from wrangler.jsonc and secrets set with `wrangler secret put` */
export interface Env {
  /** The static site in site/ */
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Secret: set with `npx wrangler secret put ANTHROPIC_API_KEY` */
  ANTHROPIC_API_KEY?: string;
  /** Optional: another Claude model id */
  MODEL?: string;
  /** Requests per visitor per minute (Cloudflare rate limiting binding) */
  ASK_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

/** POST /api/ask {"question": "..."} -> NDJSON stream of AskEvent */
export async function handleAsk(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  let question = "";
  try {
    const body = (await request.json()) as { question?: unknown };
    if (typeof body.question === "string") question = body.question.trim();
  } catch {
    return json({ error: "Send JSON: {\"question\": \"...\"}" }, 400);
  }
  if (question.length < 5) return json({ error: "Please write a question." }, 400);
  if (question.length > MAX_QUESTION_LENGTH) return json({ error: `Please keep the question under ${MAX_QUESTION_LENGTH} characters.` }, 400);

  if (env.ASK_LIMITER) {
    const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
    const { success } = await env.ASK_LIMITER.limit({ key: ip });
    if (!success) return json({ error: "Too many questions in a short time. Please wait a minute." }, 429);
  }
  if (!env.ANTHROPIC_API_KEY) return json({ error: "The demo is not configured yet (missing API key)." }, 503);

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const stream = new TransformStream<Uint8Array, Uint8Array>();
  const writer = stream.writable.getWriter();
  const encoder = new TextEncoder();
  const emit = (e: AskEvent) => writer.write(encoder.encode(JSON.stringify(e) + "\n"));

  const work = (async () => {
    try {
      await emit({ type: "status", text: "Reading your question…" });
      await answerQuestion({ client, model: env.MODEL, store, search, question, emit });
    } catch (err) {
      console.error("ask failed", err);
      const busy = err instanceof Anthropic.RateLimitError || (err instanceof Anthropic.APIError && err.status === 529);
      await emit({
        type: "error",
        text: busy ? "The service is busy right now. Please try again in a minute." : "Something went wrong. Please try again.",
      }).catch(() => {});
    } finally {
      await writer.close().catch(() => {});
    }
  })();
  ctx.waitUntil(work);

  return new Response(stream.readable, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/ask") return handleAsk(request, env, ctx);
    if (url.pathname === MCP_PATH || url.pathname === `${MCP_PATH}/`) return handleMcp(request);
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
