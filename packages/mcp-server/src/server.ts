import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  getProvision,
  JsonFileStore,
  ProvisionNotFoundError,
  ProvisionSearch,
  type ProvisionStore,
} from "@czech-legal-ai/core";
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

  const search = new ProvisionSearch(store);

  server.registerTool(
    "search_provisions",
    {
      title: "Search Czech laws for relevant paragraphs",
      description:
        "Keyword search over the paragraphs (§) of the Czech laws in the database: " +
        "326/1999 (residence of foreign nationals), 89/2012 (Civil Code) and 250/2016 (liability for minor offences). " +
        "The laws are in Czech, so turn the user's question into Czech legal keywords first: " +
        'e.g. "my residence permit was refused" -> "zamítnutí žádosti povolení k pobytu"; ' +
        '"appeal" -> "odvolání"; "permanent residence" -> "trvalý pobyt". Diacritics and word endings do not matter. ' +
        "Try a few different keyword sets if the first one finds little. " +
        "Returns ranked paragraphs with citation, heading, a short excerpt and an e-Sbírka link. " +
        "Then read the full text of the relevant ones with get_provision before answering.",
      inputSchema: {
        query: z.string().min(1).describe('Czech keywords, e.g. "zamítnutí žádosti o povolení k dlouhodobému pobytu"'),
        law: z.string().optional().describe('Only search this law, e.g. "326/1999". Searches all laws when omitted.'),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Date the text must be valid on, YYYY-MM-DD. Defaults to today."),
        limit: z.number().int().min(1).max(30).optional().describe("Most results to return, default 10."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) => {
      try {
        const r = await search.search(input);
        if (!r.hits.length) {
          return {
            content: [
              {
                type: "text",
                text: `No paragraphs found for "${r.query}" (searched for: ${r.terms.join(", ") || "nothing"}). Try other Czech keywords.`,
              },
            ],
          };
        }
        const lines = r.hits.map((h, i) =>
          [
            `${i + 1}. ${h.citation}${h.heading ? ` (${h.heading})` : ""} — ${h.actTitle}`,
            `   ${h.url}`,
            `   ${h.snippetAnchor.replaceAll("_", " ").replace("par ", "§ ").replace("/odst ", " odst. ")}: ${h.snippet}`,
          ].join("\n"),
        );
        const text = [`Results for "${r.query}" (searched for: ${r.terms.join(", ")}):`, "", lines.join("\n\n"), "", r.disclaimer].join("\n");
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
