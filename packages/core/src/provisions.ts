import type { Act, ActId, ActVersion, LegalSource, Provision, ProvisionStore } from "./types.js";

export interface GetProvisionInput {
  /** "326/1999", "326/1999 Sb." or "sb/1999/326" */
  law: string;
  /** "9", "§ 9" or "9a" */
  paragraph: string;
  /** Odstavec number, e.g. 1 */
  subsection?: number;
  /** Písmeno, e.g. "a" */
  letter?: string;
  /** Date the text must be valid on, YYYY-MM-DD. Defaults to today. */
  date?: string;
}

export interface ProvisionResult extends LegalSource {
  actId: ActId;
  anchor: string;
  heading?: string;
  versionDate: string;
}

export class ProvisionNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProvisionNotFoundError";
  }
}

export const ESBIRKA_BASE_URL = "https://e-sbirka.gov.cz";

export const CONSOLIDATED_TEXT_DISCLAIMER =
  "Consolidated text from e-Sbírka, for information only. The legally binding text is the one promulgated in the Collection of Laws. This is legal information, not legal advice.";

/** "326/1999", "326/1999 Sb.", "zákon č. 326/1999 Sb." or "sb/1999/326" -> "sb/1999/326" */
export function parseActId(law: string): ActId {
  const s = law.trim().toLowerCase();
  const eli = s.match(/^(sb|sm)\/(\d{4})\/(\d+)$/);
  if (eli) return `${eli[1]}/${eli[2]}/${Number(eli[3])}`;
  const cite = s.match(/(\d+)\s*\/\s*(\d{4})(?:\s*sb\.?)?/);
  if (cite) return `sb/${cite[2]}/${Number(cite[1])}`;
  throw new ProvisionNotFoundError(`Cannot read the law "${law}". Use the form 326/1999.`);
}

/** Builds the lookup anchor, e.g. "par_9/odst_1/pism_a". */
export function buildAnchor(input: Pick<GetProvisionInput, "paragraph" | "subsection" | "letter">): string {
  const par = input.paragraph.replace(/§/g, "").trim().toLowerCase();
  if (!/^\d+[a-z]*$/.test(par)) throw new ProvisionNotFoundError(`Cannot read the paragraph "${input.paragraph}".`);
  let anchor = `par_${par}`;
  if (input.subsection !== undefined) anchor += `/odst_${input.subsection}`;
  if (input.letter !== undefined) {
    if (input.subsection === undefined) throw new ProvisionNotFoundError("A letter needs a subsection.");
    const letter = input.letter.replace(/\)/g, "").trim().toLowerCase();
    if (!/^[a-z]$/.test(letter)) throw new ProvisionNotFoundError(`Cannot read the letter "${input.letter}".`);
    anchor += `/pism_${letter}`;
  }
  return anchor;
}

/** The version in force on `date`: the latest one that started on or before it. */
export function pickVersion(versions: ActVersion[], date: string): ActVersion | undefined {
  return versions
    .filter((v) => v.effectiveFrom <= date && (!v.effectiveTo || date <= v.effectiveTo))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}

/** "§ 9 odst. 1 písm. a) zákona č. 326/1999 Sb." */
export function formatCitation(act: Act, anchor: string): string {
  const parts = anchor.split("/").map((seg) => {
    const [kind, value] = seg.split("_");
    if (kind === "par") return `§ ${value}`;
    if (kind === "odst") return `odst. ${value}`;
    if (kind === "pism") return `písm. ${value})`;
    return seg;
  });
  const [, year, number] = act.id.split("/");
  const kind = /^zákon\b/i.test(act.title) ? "zákona" : "předpisu";
  return `${parts.join(" ")} ${kind} č. ${number}/${year} Sb.`;
}

/** Joins a node and its descendants into readable text, in document order. */
export function renderSubtree(nodes: Provision[], rootAnchor: string): string {
  const inTree = nodes
    .filter((n) => n.anchor === rootAnchor || n.anchor.startsWith(`${rootAnchor}/`))
    .sort((a, b) => a.order - b.order);
  const rootDepth = rootAnchor.split("/").length;
  return inTree
    .map((n) => {
      const depth = n.anchor.split("/").length - rootDepth;
      const head = [n.label, n.heading].filter(Boolean).join(" ");
      const line = [head, n.text].filter(Boolean).join(n.heading ? "\n" : " ");
      return line
        .split("\n")
        // continuation lines (e.g. numbered points inside a letter) sit one level deeper
        .map((l, i) => "  ".repeat(depth + (i > 0 && !n.heading ? 1 : 0)) + l)
        .join("\n");
    })
    .join("\n");
}

export async function getProvision(store: ProvisionStore, input: GetProvisionInput): Promise<ProvisionResult> {
  const actId = parseActId(input.law);
  const anchor = buildAnchor(input);
  const date = input.date ?? new Date().toISOString().slice(0, 10);

  const act = await store.getAct(actId);
  if (!act) throw new ProvisionNotFoundError(`Law ${input.law} is not in the database yet.`);

  const version = pickVersion(await store.getVersions(actId), date);
  if (!version) throw new ProvisionNotFoundError(`No version of ${input.law} in force on ${date} is in the database.`);

  const nodes = await store.getProvisions(actId, version.effectiveFrom);
  const root = nodes.find((n) => n.anchor === anchor);
  if (!root) throw new ProvisionNotFoundError(`${anchor} was not found in ${input.law} (version ${version.effectiveFrom}).`);

  const [, year, number] = actId.split("/");
  const parAnchor = anchor.split("/")[0];
  return {
    id: `${actId}#${anchor}`,
    kind: "law",
    actId,
    anchor,
    title: act.title,
    heading: nodes.find((n) => n.anchor === parAnchor)?.heading,
    citation: formatCitation(act, anchor),
    url: `${ESBIRKA_BASE_URL}/sb/${year}/${number}/${version.effectiveFrom}#${parAnchor}`,
    date: version.effectiveFrom,
    validTo: version.effectiveTo,
    versionDate: version.effectiveFrom,
    publisher: "Ministerstvo vnitra ČR, e-Sbírka",
    text: renderSubtree(nodes, anchor),
    disclaimer: CONSOLIDATED_TEXT_DISCLAIMER,
  };
}
