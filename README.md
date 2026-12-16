# czech-legal-ai
AI-powered legal research for Czech legal information, grounded in official sources.

## Packages

- `packages/core`: shared types (`LegalSource`, `Act`, `Provision`) and `getProvision()`. Test data: `data/acts/sb-1999-326.json` (§ 9 of 326/1999 Sb.).
- `packages/mcp-server`: MCP server with two tools, `search_provisions` and `get_provision` (stdio for local use).
- `packages/web`: Cloudflare Worker behind czechlegalai.com: the demo Q&A (`/ask`) and the public remote MCP server (`/mcp`).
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

## Use it in Claude (remote MCP connector)

The same tools run publicly at `https://czechlegalai.com/mcp` (Streamable HTTP, stateless, no sign-in).
In Claude: Settings > Connectors > Add custom connector, and paste that URL.

## Updating law texts

```bash
pnpm build
pnpm ingest 326/1999               # whole act
pnpm ingest 326/1999 --only par_9  # one paragraph (the test fixture)
```

The ingest reads e-Sbírka's own web API (`/sbr-cache/dokumenty-sbirky/...`, no key), which returns one version as a list of fragments with ELI paths. The nightly Open Data dumps hold the same data but one file is over 1 GB, so they are not used yet. e-Sbírka may block servers outside the EU: run the ingest from a machine in Europe.

Law texts are consolidated texts from e-Sbírka, for information only. This project gives legal information, not legal advice.
