import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  getProvision,
  ProvisionNotFoundError,
  ProvisionSearch,
  type ProvisionStore,
} from "@czech-legal-ai/core/portable";
import { z } from "zod";

/**
 * The MCP server with its tools. Runs without Node.js (no file system), so the same code serves
 * the local stdio server (index.ts) and the public endpoint czechlegalai.com/mcp (packages/web).
 * Pass a ready search index to reuse it across requests.
 */
export function createServer(store: ProvisionStore, search: ProvisionSearch = new ProvisionSearch(store)): McpServer {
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

  server.registerTool(
    "search_provisions",
    {
      title: "Search Czech laws for relevant paragraphs",
      description:
        "Keyword search over the paragraphs (§) of the Czech laws in the database: " +
        "326/1999 (residence of foreign nationals: visas, residence permits, employee cards, expulsion), " +
        "89/2012 (Civil Code: rent, contracts, family, property), 250/2016 (minor offences and fines), " +
        "262/2006 (Labour Code: employment contracts, wages, working hours, holidays, dismissal), " +
        "435/2004 (Employment Act: work permits, employment of foreigners, job seekers, unemployment benefits), " +
        "48/1997 (public health insurance: who is insured, contributions, covered care), " +
        "586/1992 (Income Tax Act: tax returns, tax residency, allowances, flat-rate expenses), " +
        "589/1992 (social security contributions, including for the self-employed), " +
        "455/1991 (Trade Licensing Act: trade licence / živnostenský list), " +
        "500/2004 (Administrative Procedure Code: proceedings, deadlines, appeals, inaction of authorities), " +
        "186/2013 (Czech citizenship: naturalisation, conditions, language and civics exam) and " +
        "325/1999 (Asylum Act: asylum and subsidiary protection). " +
        "The laws are in Czech. Users usually ask in English: translate the question into Czech legal keywords " +
        "before calling this tool, and leave out filler words. Examples: " +
        '"my residence permit was refused" -> "zamítnutí povolení k pobytu"; ' +
        '"long-term visa refused" -> "neudělení dlouhodobého víza"; ' +
        '"can my landlord keep my deposit" -> "pronajímatel jistota nájem"; ' +
        '"appeal against the decision" -> "odvolání rozhodnutí"; "fine from the police" -> "pokuta přestupek policie". ' +
        "Diacritics and word endings do not matter, and refusal words (zamítnutí, neudělení, nevydání, neprodloužení, odepření) " +
        "are treated as one. Common English words are also mapped to Czech as a fallback, but Czech keywords give better results. " +
        "If the first search finds little, try two or three other keyword sets (synonyms, narrower or broader terms). " +
        "Returns ranked paragraphs with citation, heading, a short excerpt and an e-Sbírka link. " +
        "Then read the full text of the relevant ones with get_provision before answering, and cite them.",
      inputSchema: {
        query: z.string().min(1).describe('Czech keywords, e.g. "zamítnutí žádosti o povolení k dlouhodobému pobytu" (English works as a fallback)'),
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
