# Czech Legal AI

**Czech law in plain English, quoted from the official text.** Website: [czechlegalai.com](https://czechlegalai.com)

An open-source MCP server that lets Claude (or any MCP client) search Czech laws that matter to foreigners living in Czechia and quote the exact paragraph, with a link to the official Collection of Laws ([e-Sbírka](https://e-sbirka.gov.cz)).

Laws covered (full current consolidated text):

| Law | Name | Topics |
| --- | --- | --- |
| 326/1999 Sb. | Act on the Residence of Foreign Nationals (zákon o pobytu cizinců) | visas, residence permits, employee cards, expulsion |
| 435/2004 Sb. | Employment Act (zákon o zaměstnanosti) | work permits, employing foreigners |
| 262/2006 Sb. | Labour Code (zákoník práce) | contracts, notice periods, working hours, holidays |
| 89/2012 Sb. | Civil Code (občanský zákoník) | renting, deposits, contracts, family |
| 48/1997 Sb. | Public Health Insurance Act (zákon o veřejném zdravotním pojištění) | who is insured, when insurance starts |
| 250/2016 Sb. | Act on Liability for Offences (zákon o odpovědnosti za přestupky) | minor offences, fines |
| 586/1992 Sb. | Income Tax Act (zákon o daních z příjmů) | tax returns, tax residency, allowances, flat-rate expenses |
| 589/1992 Sb. | Social Security Contributions Act (zákon o pojistném na sociální zabezpečení) | contributions of employees and the self-employed |
| 455/1991 Sb. | Trade Licensing Act (živnostenský zákon) | trade licence (živnostenský list), conditions, kinds of trades |
| 500/2004 Sb. | Administrative Procedure Code (správní řád) | proceedings, deadlines, appeals, inaction of authorities |
| 186/2013 Sb. | Act on Czech Citizenship (zákon o státním občanství) | naturalisation, conditions, exams |
| 325/1999 Sb. | Asylum Act (zákon o azylu) | asylum, subsidiary protection |

Not covered yet: court decisions, decrees, ministry guidelines, older versions of laws.

## Use it in Claude (remote MCP connector)

The tools run publicly at `https://czechlegalai.com/mcp` (Streamable HTTP, stateless, no sign-in).

1. In Claude, open Settings > Connectors (or [claude.ai/customize/connectors](https://claude.ai/customize/connectors)).
2. Click **Add**, then **Add custom connector**. Name it "Czech Legal AI" and paste `https://czechlegalai.com/mcp`.
3. Click **Add** (no sign-in needed), start a new chat and ask, for example: "I have an employee card. Can I change my employer?"

The Free plan allows one custom connector.

## Packages

- `packages/core`: shared types (`LegalSource`, `Act`, `Provision`), `getProvision()` and the search index. Law data: `data/acts/*.json`.
- `packages/mcp-server`: MCP server with two tools, `search_provisions` and `get_provision` (stdio for local use).
- `packages/web`: Cloudflare Worker behind czechlegalai.com: the public remote MCP server (`/mcp`) and the demo Q&A (`/ask`, needs an Anthropic API key with credit). The landing page is `site/index.html`.
- `packages/ingest`: downloads the current consolidated text of a law from e-Sbírka and writes `packages/core/data/acts/<id>.json`.

## Development

Needs Node.js 22+ and pnpm (`corepack enable` or `npm i -g pnpm`).

```bash
pnpm install
pnpm build
pnpm test
```

Try the MCP server with the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node packages/mcp-server/dist/index.js
```

Or add it to Claude Desktop / Claude Code as a stdio server: `node <repo>/packages/mcp-server/dist/index.js`.

## Updating law texts

```bash
pnpm build
pnpm ingest 326/1999               # whole act
pnpm ingest 326/1999 --only par_9  # one paragraph (the test fixture)
```

The ingest reads e-Sbírka's own web API (`/sbr-cache/dokumenty-sbirky/...`, no key), which returns one version as a list of fragments with ELI paths. The nightly Open Data dumps hold the same data but one file is over 1 GB, so they are not used yet. e-Sbírka may block servers outside the EU: run the ingest from a machine in Europe.

## Disclaimer

Law texts are consolidated texts from e-Sbírka, for information only; the legally binding text is the one promulgated in the Collection of Laws. This project gives legal information, not legal advice.

Contact: hello@czechlegalai.com
