/**
 * Shared shape for every source the assistant cites: laws, court decisions
 * and official pages.
 */
export interface LegalSource {
  /** Stable id, e.g. "sb/1999/326#par_9/odst_1" */
  id: string;
  kind: "law" | "court_decision" | "official_page";
  /** Human title, e.g. the act's full name */
  title: string;
  /** Official citation, e.g. "§ 9 odst. 1 zákona č. 326/1999 Sb." */
  citation: string;
  /** Link to the official source */
  url: string;
  /** Date the cited text is valid from (for laws: the version's effective date) */
  date: string;
  /** Last day the cited text is valid, when known */
  validTo?: string;
  /** When we fetched the data */
  retrievedAt?: string;
  publisher: string;
  /** Plain text of the cited part */
  text: string;
  /** Notes the answer must show next to the text */
  disclaimer?: string;
}

/** "sb/1999/326": collection / year / number */
export type ActId = string;

export interface Act {
  id: ActId;
  title: string;
  shortTitle?: string;
  /** Effective date of the latest consolidated version, YYYY-MM-DD */
  latestVersion: string;
  repealedOn?: string;
}

export interface ActVersion {
  actId: ActId;
  /** The date in the version's ELI: the day it took effect */
  effectiveFrom: string;
  /** Last day in force; open-ended when missing */
  effectiveTo?: string;
  /** KONSOL = consolidated text, VYHLZNE = text as promulgated */
  type: "KONSOL" | "VYHLZNE";
  eli: string;
}

/** One node of a version's document tree (paragraph, subsection, letter...). */
export interface Provision {
  actId: ActId;
  versionDate: string;
  /** Lookup key without the part/chapter prefix, e.g. "par_9/odst_1/pism_a" */
  anchor: string;
  /** Full path under /dokument/norma/, e.g. "cast_1/hlava_2/par_9/odst_1/pism_a" */
  path: string;
  parentAnchor: string | null;
  /** Position in the tree, for ordering */
  order: number;
  /** e-Sbírka fragment type: Paragraf, Odstavec_Dc, Pismeno_Lb ... */
  type: string;
  /** "§ 9", "(1)", "a)" */
  label: string;
  heading?: string;
  text: string;
  /** e-Sbírka's numeric fragment id, kept only as a reference */
  sourceFragmentId?: number;
}

/** Where provisions come from: a JSON fixture today, SQLite/D1 later. */
export interface ProvisionStore {
  /** Every act the store holds */
  listActIds(): Promise<ActId[]>;
  getAct(actId: ActId): Promise<Act | undefined>;
  getVersions(actId: ActId): Promise<ActVersion[]>;
  getProvisions(actId: ActId, versionDate: string): Promise<Provision[]>;
}
