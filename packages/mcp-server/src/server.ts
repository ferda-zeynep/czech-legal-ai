import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getProvision, JsonFileStore, ProvisionNotFoundError, type ProvisionStore } from "@czech-legal-ai/core";
import { z } from "zod";

export function createServer(store: ProvisionStore = new JsonFileStore()): McpServer {
  const server = new McpServer({ name: "czech-legal-ai", version: "0.1.0" });

  server.registerTool(
    "get_provision",
    {
      title: "Get a provision of a Czech law",
      description:
        "Returns the official Czech text of one provision (§, subsection, letter) of a law from the Collection of Laws (e-Sbírka), " +
        "in the version in force on the given date, with its citation and a link to e-Sbírka. " +
        "Example: law 326/1999 (Act on the Residence of Foreign Nationals), paragraph 9.",
      inputSchema: {
        law: z.string().describe('Law number and year, e.g. "326/1999" or "326/1999 Sb."'),
        paragraph: z.string().describe('Paragraph (§) number, e.g. "9" or "42a"'),
        subsection: z.number().int().positive().optional().describe("Subsection (odstavec) number, e.g. 1"),
        letter: z.string().optional().describe('Letter (písmeno), e.g. "a". Needs a subsection.'),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Date the text must be valid on, YYYY-MM-DD. Defaults to today."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) => {
      try {
        const r = await getProvision(store, input);
        const text = [
          `${r.citation}${r.heading ? ` (${r.heading})` : ""}`,
          `${r.title}`,
          `Version in force from ${r.versionDate}${r.validTo ? ` to ${r.validTo}` : ""}. Source: ${r.url}`,
          "",
          r.text,
          "",
          r.disclaimer,
        ].join("\n");
        return { content: [{ type: "text", text }] };
      } catch (err) {
        if (err instanceof ProvisionNotFoundError) {
          return { isError: true, content: [{ type: "text", text: err.message }] };
        }
        throw err;
      }
    },
  );

  return server;
}
