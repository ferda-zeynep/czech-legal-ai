# Czech Legal AI — project context

## The project

- An open-source AI legal information assistant for foreigners living in Czechia (rent, residence/visa, fines, etc.). Answers in English.
- Architecture: one shared TypeScript core, two outputs:
  1. An MCP server (can be added to Claude as a connector via a URL)
  2. A Next.js web assistant at czechlegalai.com
- Inspiration: the Turkish yargi-mcp project (Python). We use TypeScript.
- GitHub: https://github.com/ferda-zeynep/czech-legal-ai

## Sources

- e-Sbírka (laws): start with the Open Data, no registration needed. The REST API needs registration.
- MV ČR pages for foreigners (residence, visas)
- NALUS (Constitutional Court): nalus.usoud.cz
- NSS (Supreme Administrative Court): vyhledavac.nssoud.cz

## First topic packs

- Rent / housing: Civil Code 89/2012 Sb.
- Residence of foreigners: 326/1999 Sb.
- Offences / fines: 250/2016 Sb.
- Work: Labour Code 262/2006 Sb., Employment Act 435/2004 Sb. (work permits)
- Health insurance: 48/1997 Sb.
- Tax and self-employment: Income Tax Act 586/1992 Sb., social security contributions 589/1992 Sb., Trade Licensing Act 455/1991 Sb.
- Procedure, citizenship, asylum: 500/2004 Sb., 186/2013 Sb., 325/1999 Sb.

## Tech stack

TypeScript, Node.js (v24), @modelcontextprotocol/sdk, Zod, Next.js, Tailwind.

## Rules

- Never claim "zero hallucinations". Every answer must cite its official source (link + date).
- The product gives legal information, not legal advice. For serious cases, refer users to a lawyer or a support organisation.
- Never guess a website's structure (URLs, HTML selectors). Inspect the real page first.
- Respect each site's terms of use; keep request rates low.
- Shared data type `LegalSource`: laws, court decisions and official pages use the same shape.
