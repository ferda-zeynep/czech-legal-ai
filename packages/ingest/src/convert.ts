import type { Act, ActId, ActVersion, Provision } from "@czech-legal-ai/core";

/** One fragment as e-Sbírka's web API returns it (only the fields we use). */
export interface EsbirkaFragment {
  id: number;
  /** "/eli/cz/sb/1999/326/2026-06-12/dokument/norma/cast_1/hlava_2/par_9/odst_1" */
  eli: string;
  /** Paragraf, Odstavec_Dc, Pismeno_Lb, Bod_Dd, Nadpis_pod, Hlava ... */
  kodTypuFragmentu: string;
  hloubka: number;
  xhtml?: string;
  /** false for text that is not in force in this version */
  jeUcinny?: boolean;
}

/** Act metadata from /sbr-cache/dokumenty-sbirky/{eli} */
export interface EsbirkaActMeta {
  /** Effective date of the current consolidated version, YYYY-MM-DD */
  datumUcinnostiZneniOd: string;
  /** "Zákon č. 326/1999 Sb., o pobytu cizinců ..." */
  uplnaCitace: string;
  /** "/eli/cz/sb/1999/326/2026-06-12" */
  eli: string;
  typZneni?: string;
}

/** The format of packages/core/data/acts/*.json (read by JsonFileStore). */
export interface ActFile {
  _source: string;
  act: Act;
  versions: Array<{
    effectiveFrom: string;
    effectiveTo?: string;
    type: ActVersion["type"];
    eli: string;
    provisions: Array<Omit<Provision, "actId" | "versionDate">>;
  }>;
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/**
 * Fragment XHTML -> plain text. Footnote markers ("<sup>1a</sup>)") are dropped,
 * the text of links and glossary terms is kept.
 */
export function xhtmlToText(xhtml: string): string {
  return decodeEntities(
    xhtml
      .replace(/<a\b[^>]*>\s*<sup>[^<]*<\/sup>\s*\)\s*<\/a>/gi, "")
      .replace(/<sup>[^<]*<\/sup>\)/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

/** Splits "<var>(1)</var> text" into the label "(1)" and the rest. */
export function splitLabel(xhtml: string): { label: string; text: string } {
  const m = xhtml.match(/^\s*<var>([\s\S]*?)<\/var>\s*/);
  if (!m) return { label: "", text: xhtmlToText(xhtml) };
  return { label: xhtmlToText(m[1]), text: xhtmlToText(xhtml.slice(m[0].length)) };
}

/** Path under /dokument/norma/, e.g. "cast_1/hlava_2/par_9/odst_1"; undefined outside the norm. */
export function normPath(eli: string): string | undefined {
  const i = eli.indexOf("/dokument/norma/");
  return i < 0 ? undefined : eli.slice(i + "/dokument/norma/".length);
}

/** Lookup anchor: the path from the paragraph (or article) on, e.g. "par_9/odst_1". */
export function anchorOf(path: string): string | undefined {
  const segs = path.split("/");
  const start = segs.findIndex((s) => /^(par|cl)_/.test(s));
  return start < 0 ? undefined : segs.slice(start).join("/");
}

export interface ConvertOptions {
  /** Keep only this anchor and what is under it, e.g. "par_9" */
  only?: string;
}

export interface ConvertResult {
  provisions: ActFile["versions"][number]["provisions"];
  /** Fragments left out because e-Sbírka marks them as not in force */
  skippedNotInForce: number;
}

/**
 * Turns the flat fragment list of one version (in document order) into provisions.
 * - Parts, chapters and other structure above a paragraph are left out.
 * - A heading fragment (Nadpis_*) right under a paragraph becomes its heading.
 * - An unnumbered text fragment ("frag_123") is merged into its parent when the
 *   parent has no text and no children yet (e.g. "§ 2 Tento zákon se nevztahuje...");
 *   otherwise it stays a node of its own, so the document order is kept.
 */
export function fragmentsToProvisions(fragments: EsbirkaFragment[], opts: ConvertOptions = {}): ConvertResult {
  const out: ConvertResult["provisions"] = [];
  const byAnchor = new Map<string, ConvertResult["provisions"][number]>();
  const hasChildren = new Set<string>();
  const skipped: string[] = [];
  let skippedNotInForce = 0;

  const inScope = (a: string) => !opts.only || a === opts.only || a.startsWith(`${opts.only}/`);
  const underSkipped = (a: string) => skipped.some((s) => a.startsWith(`${s}/`));

  for (const f of fragments) {
    const path = normPath(f.eli);
    if (!path) continue;
    const anchor = anchorOf(path);
    if (!anchor || !inScope(anchor)) continue;
    if (f.jeUcinny === false || underSkipped(anchor)) {
      skippedNotInForce++;
      skipped.push(anchor);
      continue;
    }

    const segs = anchor.split("/");
    const parentAnchor = segs.length > 1 ? segs.slice(0, -1).join("/") : null;
    const parent = parentAnchor ? byAnchor.get(parentAnchor) : undefined;
    const isUnnamed = /^frag_\d+$/.test(segs[segs.length - 1]);
    const xhtml = f.xhtml ?? "";

    if (isUnnamed && parent) {
      if (/^Nadpis/.test(f.kodTypuFragmentu)) {
        const heading = xhtmlToText(xhtml);
        if (!parent.heading && !parent.text && !hasChildren.has(parentAnchor!)) {
          parent.heading = heading;
          continue;
        }
        // a heading further down (e.g. above a group of subsections) stays a node of its own
      }
      if (!parent.text && !hasChildren.has(parentAnchor!)) {
        parent.text = xhtmlToText(xhtml);
        continue;
      }
    }

    const { label, text } = splitLabel(xhtml);
    const node: ConvertResult["provisions"][number] = {
      anchor,
      path,
      parentAnchor: parentAnchor && byAnchor.has(parentAnchor) ? parentAnchor : null,
      order: out.length + 1,
      type: f.kodTypuFragmentu,
      label,
      text,
      sourceFragmentId: f.id,
    };
    if (parentAnchor) hasChildren.add(parentAnchor);
    out.push(node);
    byAnchor.set(anchor, node);
  }
  return { provisions: out, skippedNotInForce };
}

/** "sb/1999/326" -> "/sb/1999/326" (the act's ELI without the "/eli/cz" prefix) */
export function actPath(actId: ActId): string {
  return `/${actId}`;
}

export function buildActFile(
  actId: ActId,
  meta: EsbirkaActMeta,
  provisions: ConvertResult["provisions"],
  opts: { retrievedAt: string; shortTitle?: string; only?: string },
): ActFile {
  const version = meta.datumUcinnostiZneniOd;
  const scope = opts.only ? ` Only ${opts.only} is included (test fixture).` : "";
  return {
    _source: `Consolidated text from e-Sbírka (https://e-sbirka.gov.cz${actPath(actId)}/${version}), retrieved ${opts.retrievedAt} by packages/ingest.${scope}`,
    act: {
      id: actId,
      title: meta.uplnaCitace,
      ...(opts.shortTitle ? { shortTitle: opts.shortTitle } : {}),
      latestVersion: version,
    },
    versions: [{ effectiveFrom: version, type: "KONSOL", eli: meta.eli, provisions }],
  };
}
