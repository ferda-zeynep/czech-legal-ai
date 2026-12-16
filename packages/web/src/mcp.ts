import { createServer } from "@czech-legal-ai/mcp-server/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { search, store } from "./data.js";

/** Public address of the remote MCP server (custom connector URL in Claude) */
export const MCP_PATH = "/mcp";

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

const ABOUT =
  "This is the Czech Legal AI MCP server (Streamable HTTP).\n" +
  "Add https://czechlegalai.com/mcp to Claude as a custom connector (Settings > Connectors).\n" +
  "Tools: search_provisions, get_provision. Legal information, not legal advice.\n";

/**
 * Remote MCP endpoint (Streamable HTTP, stateless): the same tools as the local stdio server,
 * answered inside the Worker from the bundled laws. No sessions and no server-to-client stream,
 * so every POST gets a plain JSON reply and nothing is kept between requests.
 * No Anthropic API key is used here: the user's own Claude does the reasoning.
 */
export async function handleMcp(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (request.method !== "POST") {
    // A browser opening the URL, or a client asking for a notification stream we do not offer
    return withCors(
      new Response(ABOUT, { status: 405, headers: { allow: "POST, OPTIONS", "content-type": "text/plain; charset=utf-8" } }),
    );
  }

  // A new server and transport per request (stateless mode); the search index is shared.
  const server = createServer(store, search);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(request));
  } finally {
    await server.close();
  }
}
