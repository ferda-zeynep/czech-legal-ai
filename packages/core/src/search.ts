import { CONSOLIDATED_TEXT_DISCLAIMER, ESBIRKA_BASE_URL, formatCitation, parseActId, pickVersion, renderSubtree } from "./provisions.js";
import type { Act, ActId, Provision, ProvisionStore } from "./types.js";

export interface SearchInput {
  /** Words to look for, best in Czech, e.g. "zamítnutí žádosti o povolení k pobytu" */
  query: string;
  /** Only search this law ("326/1999"); all laws when missing */
  law?: string;
  /** Date the text must be valid on, YYYY-MM-DD. Defaults to today. */
  date?: string;
  /** Most hits to return. Default 10. */
  limit?: number;
}

export interface SearchHit {
  actId: ActId;
  /** Paragraph anchor, e.g. "par_9" */
  anchor: string;
  /** "§ 9 zákona č. 326/1999 Sb." */
  citation: string;
  heading?: string;
  actTitle: string;
  url: string;
  versionDate: string;
  score: number;
  /** Query words (folded stems) found in the paragraph */
  matched: string[];
  /** The subsection that matches best, shortened */
  snippet: string;
  /** Anchor of the snippet's subsection, for a follow-up get_provision */
  snippetAnchor: string;
}

export interface SearchResult {
  query: string;
  /** Query stems actually searched for */
  terms: string[];
  hits: SearchHit[];
  disclaimer: string;
}

// ---------------------------------------------------------------- text

/** Common Czech words that carry no meaning for search (already without diacritics). */
const STOPWORDS = new Set(
  (
    "a aby aj ale ani ano asi az bez bude budou by byl byla byli bylo byt ci co coz da do ho i jak jake jako je jeho jej jeji jejich jen jenz " +
    "ji jich jim jine jiz jsem jsou k kde kdo kdy kdyz ke ktera ktere kteri ktery kterou ma maji mezi mi mit mu na nad nebo neni nez ni nic " +
    "o od on ona oni ono pak po pod podle pokud pouze pri pro proti s se si sice svuj ta tak take tam te tedy ten tento teto tim tito to " +
    "tohoto tom tomto toto tu ty u uz v ve vsak z za ze zda zde"
  ).split(" "),
);

/**
 * Czech (and Slovak) letters with diacritics -> plain letters. An explicit table, because Unicode
 * normalization did not fold "í" in the Cloudflare Worker runtime (search split "zamítnutí" into "zam", "tnut").
 * One letter for one letter, so positions in the folded text match the original (snippets rely on it).
 */
const FOLD_TABLE: Record<string, string> = {
  á: "a", ä: "a", č: "c", ď: "d", é: "e", ě: "e", í: "i", ĺ: "l", ľ: "l", ň: "n", ó: "o", ô: "o", ö: "o",
  ŕ: "r", ř: "r", š: "s", ť: "t", ú: "u", ů: "u", ü: "u", ý: "y", ž: "z",
};

/** Lower case, no diacritics: "Zamítnutí" -> "zamitnuti" */
export function fold(text: string): string {
  const folded = text.toLowerCase().replace(/[^\x00-\x7f]/g, (c) => FOLD_TABLE[c] ?? c);
  // Fallback for letters outside the table, where normalization works (skipped for plain text: it is slow)
  return /[^\x00-\x7f]/.test(folded) ? folded.normalize("NFD").replace(/[̀-ͯ]/g, "") : folded;
}

/**
 * Word starts (folded) that mean the same thing for search, mapped to one stem.
 * The law says "refuse" in several ways: zamítnout (reject), neudělit (not grant),
 * nevydat (not issue), neprodloužit (not extend), odepřít (deny, e.g. entry). Some words also change their stem
 * when inflected (nájem -> nájmu, vízum -> víza, dítě -> děti).
 * Checked in order; the first match wins.
 */
const SYNONYMS: Array<[prefix: string, stem: string]> = [
  ["zamit", "zamit"],
  ["neudel", "zamit"],
  ["odepr", "zamit"],
  ["nevyda", "zamit"],
  ["nevydan", "zamit"],
  ["neprodlouz", "zamit"],
  ["neprodluz", "zamit"],
  ["najm", "najem"],
  ["vizum", "vizum"],
  ["viza", "vizum"],
  ["vizem", "vizum"],
  ["vizov", "vizum"],
  ["dite", "dite"],
  ["deti", "dite"],
  ["detem", "dite"],
  ["detmi", "dite"],
  ["prestup", "prestup"],
];

/**
 * Czech inflects word endings. The stem is the word without its final vowels, cut to 5 letters:
 * "pobytu", "pobytem" -> "pobyt"; "karta", "karty" -> "kart".
 */
const STEM_LENGTH = 5;

/** Word -> stem, remembered: the same few thousand words repeat across all laws, so indexing stays fast. */
const stemCache = new Map<string, string>();

function stem(word: string): string {
  let s = stemCache.get(word);
  if (s === undefined) stemCache.set(word, (s = computeStem(word)));
  return s;
}

function computeStem(word: string): string {
  if (/^\d/.test(word)) return word;
  for (const [prefix, s] of SYNONYMS) if (word.startsWith(prefix)) return s;
  const bare = word.replace(/[aeiouy]+$/, "");
  return (bare.length >= 2 ? bare : word).slice(0, STEM_LENGTH);
}

/** Text -> search stems, stopwords and one-letter words left out. */
export function tokenize(text: string): string[] {
  const words = fold(text).match(/[a-z0-9]+/g) ?? [];
  return words.filter((w) => w.length > 1 && !STOPWORDS.has(w)).map(stem);
}

/** English words that carry no meaning for search */
const ENGLISH_STOPWORDS = new Set(
  (
    "a an the my me i im ive we our you your he she they it its is are was were be been being am do does did done have has had " +
    "of to in on at for with from by about into as or and but if not no can could should would will shall may might must " +
    "what when where which who whom why how that this these those there here so than then too very just also get got need needs want"
  ).split(" "),
);

/**
 * Common English words in foreigners' questions -> Czech legal words.
 * The model calling the tool should translate the question itself; this is a safety net
 * for English that reaches the tool anyway.
 */
const ENGLISH_TO_CZECH: Record<string, string> = {
  residence: "pobyt", resident: "pobyt", stay: "pobyt",
  permit: "povolení", permission: "povolení", license: "povolení", licence: "povolení",
  refused: "zamítnutí", refusal: "zamítnutí", refuse: "zamítnutí", rejected: "zamítnutí", rejection: "zamítnutí",
  reject: "zamítnutí", denied: "zamítnutí", denial: "zamítnutí", deny: "zamítnutí", declined: "zamítnutí",
  visa: "vízum", visas: "vízum",
  appeal: "odvolání", appeals: "odvolání", appealed: "odvolání",
  fine: "pokuta", fined: "pokuta", fines: "pokuta", penalty: "pokuta", penalties: "pokuta", sanction: "pokuta",
  offence: "přestupek", offense: "přestupek", offences: "přestupek", offenses: "přestupek", misdemeanor: "přestupek",
  rent: "nájem", rental: "nájem", rented: "nájem", renting: "nájem", lease: "nájem", tenancy: "nájem",
  landlord: "pronajímatel", tenant: "nájemce",
  // "security" alone is usually state security in 326/1999; "security deposit" is joined in tokenizeQuery
  deposit: "jistota", security: "bezpečnost",
  notice: "výpověď", termination: "výpověď", terminate: "výpověď", terminated: "výpověď", eviction: "výpověď", evicted: "výpověď",
  contract: "smlouva", agreement: "smlouva",
  apartment: "bytu bydlení", flat: "bytu bydlení", housing: "bydlení", accommodation: "ubytování",
  employment: "zaměstnání", job: "zaměstnání", work: "zaměstnání", working: "zaměstnání",
  employee: "zaměstnanec", employer: "zaměstnavatel", card: "karta",
  business: "podnikání", entrepreneur: "podnikání", selfemployed: "podnikání", trade: "živnost",
  study: "studium", studies: "studium", student: "studium", studying: "studium",
  family: "rodina", reunification: "soužití rodiny",
  marriage: "manželství", married: "manželství", spouse: "manžel", wife: "manželka", husband: "manžel",
  child: "dítě", children: "dítě", kid: "dítě", kids: "dítě",
  divorce: "rozvod", divorced: "rozvod",
  permanent: "trvalý", temporary: "přechodný", longterm: "dlouhodobý", long: "dlouhodobý",
  expulsion: "vyhoštění", expelled: "vyhoštění", deport: "vyhoštění", deported: "vyhoštění", deportation: "vyhoštění",
  asylum: "azyl", refugee: "azyl",
  citizen: "občan", citizenship: "občanství",
  application: "žádost", apply: "žádost", applied: "žádost", request: "žádost",
  extension: "prodloužení", extend: "prodloužení", renew: "prodloužení", renewal: "prodloužení",
  cancel: "zrušení", cancelled: "zrušení", canceled: "zrušení", cancellation: "zrušení", revoked: "zrušení", revocation: "zrušení",
  entry: "vstup", enter: "vstup", border: "vstup",
  police: "policie", ministry: "ministerstvo",
  foreigner: "cizinec", foreigners: "cizinec", foreign: "cizinec", alien: "cizinec",
  insurance: "pojištění", health: "zdravotní",
  passport: "cestovní doklad", document: "doklad", documents: "doklad",
  deadline: "lhůta", time: "lhůta", days: "dnů",
  damage: "škoda", damages: "škoda", compensation: "náhrada",
  inheritance: "dědictví", property: "vlastnictví", debt: "dluh", loan: "zápůjčka",
  decision: "rozhodnutí", court: "soud",
  // work (Labour Code 262/2006, Employment Act 435/2004)
  salary: "mzda plat", wage: "mzda", wages: "mzda", payslip: "mzda",
  overtime: "přesčas", hours: "pracovní doba", shift: "směna",
  vacation: "dovolená", holiday: "dovolená", holidays: "dovolená", leave: "dovolená",
  dismissal: "výpověď", dismissed: "výpověď", fired: "výpověď", resign: "výpověď", quit: "výpověď",
  probation: "zkušební doba", probationary: "zkušební doba",
  unemployed: "uchazeč o zaměstnání", unemployment: "podpora v nezaměstnanosti", benefit: "podpora", benefits: "podpora",
  agency: "agentura práce", office: "úřad",
  // health insurance (48/1997)
  insured: "pojištěnec", premium: "pojistné", contribution: "pojistné", contributions: "pojistné",
  doctor: "lékař", hospital: "lůžková péče", treatment: "zdravotní péče", care: "péče",
  sick: "nemoc", illness: "nemoc", pregnancy: "těhotenství", pregnant: "těhotenství",
  // income tax (586/1992)
  tax: "daň", taxes: "daň", taxed: "daň", taxable: "daň", taxation: "daň",
  income: "příjem", incomes: "příjmy", earnings: "příjem", earned: "příjem",
  taxreturn: "daňové přiznání", declaration: "přiznání",
  deduction: "odpočet", deductions: "odpočet", deductible: "odpočet",
  allowance: "sleva", discount: "sleva", credit: "sleva", relief: "sleva", bonus: "bonus",
  expenses: "výdaje", expense: "výdaje", costs: "výdaje", flatrate: "paušální",
  withholding: "srážková", withheld: "srážková", dividend: "dividenda", dividends: "dividenda",
  interest: "úrok", mortgage: "úvěr", pension: "důchod", pensions: "důchod", retirement: "důchod",
  nonresident: "daňový nerezident", taxresident: "daňový rezident",
  // social security (589/1992)
  social: "sociální", socialsecurity: "sociální zabezpečení",
  // trade licence (455/1991)
  freelance: "živnost", freelancer: "živnost", freelancing: "živnost", tradelicence: "živnostenské oprávnění",
  craft: "řemeslná", qualification: "způsobilost", bankruptcy: "insolvence",
  // administrative procedure (500/2004)
  procedure: "řízení", proceedings: "řízení", delay: "nečinnost", delayed: "nečinnost", inaction: "nečinnost",
  objection: "námitka", complaint: "stížnost", inspection: "nahlížení do spisu",
  representative: "zmocněnec", lawyer: "zmocněnec", interpreter: "tlumočník", translation: "překlad",
  // citizenship (186/2013), asylum (325/1999)
  naturalization: "udělení státního občanství", naturalisation: "udělení státního občanství",
  exam: "zkouška", test: "zkouška", language: "jazyk",
  protection: "ochrana", subsidiary: "doplňková ochrana", persecution: "pronásledování",
};

/** English phrases whose meaning differs from their words, read as one word before mapping */
const ENGLISH_PHRASES: Array<[RegExp, string]> = [
  [/long[- ]term/gi, "longterm"],
  [/self[- ]employed/gi, "selfemployed"],
  [/security[- ]deposits?/gi, "deposit"],
  [/tax[- ]returns?/gi, "taxreturn"],
  [/tax[- ]residen(?:t|ts|cy|ce)/gi, "taxresident"],
  [/non[- ]residents?/gi, "nonresident"],
  [/flat[- ]rate/gi, "flatrate"],
  [/social[- ]security/gi, "socialsecurity"],
  [/trade[- ]licen[cs]es?/gi, "tradelicence"],
  [/(?<!\p{L})(?:živno|zivno)(?!\p{L})/giu, "tradelicence"],
];

/**
 * Query -> search stems. English words found in ENGLISH_TO_CZECH are swapped for Czech,
 * other English filler words are dropped, anything else is read as Czech.
 */
export function tokenizeQuery(query: string): string[] {
  const joined = ENGLISH_PHRASES.reduce((q, [pattern, word]) => q.replace(pattern, word), query);
  const words = fold(joined).match(/[a-z0-9]+/g) ?? [];
  const czech = words.map((w) => ENGLISH_TO_CZECH[w] ?? (ENGLISH_STOPWORDS.has(w) ? "" : w)).join(" ");
  return [...new Set(tokenize(czech))];
}

// ---------------------------------------------------------------- index

interface Doc {
  actId: ActId;
  act: Act;
  versionDate: string;
  anchor: string;
  heading?: string;
  /** Term -> weighted count; heading words count more */
  tf: Map<string, number>;
  length: number;
  /** The paragraph's provisions, for building snippet parts when the paragraph is a hit */
  nodes: Provision[];
  /** Subsections (or the paragraph itself) for snippets; built on first use, not at startup */
  parts?: Array<{ anchor: string; text: string; terms: Set<string> }>;
}

const HEADING_WEIGHT = 3;
const BM25_K1 = 1.2;
const BM25_B = 0.75;

function buildDocs(act: Act, versionDate: string, nodes: Provision[]): Doc[] {
  const byPar = new Map<string, Provision[]>();
  for (const n of nodes) {
    const top = n.anchor.split("/")[0];
    let list = byPar.get(top);
    if (!list) byPar.set(top, (list = []));
    list.push(n);
  }
  const docs: Doc[] = [];
  for (const [anchor, list] of byPar) {
    const root = list.find((n) => n.anchor === anchor);
    const tf = new Map<string, number>();
    let length = 0;
    const add = (term: string, w: number) => {
      tf.set(term, (tf.get(term) ?? 0) + w);
      length += w;
    };
    if (root?.heading) for (const t of tokenize(root.heading)) add(t, HEADING_WEIGHT);
    for (const n of list) for (const t of tokenize(n.text)) add(t, 1);
    if (length === 0) continue;
    docs.push({ actId: act.id, act, versionDate, anchor, heading: root?.heading, tf, length, nodes: list });
  }
  return docs;
}

/** Snippet parts: each direct child (subsection), or the paragraph itself when it has none */
function partsOf(doc: Doc): NonNullable<Doc["parts"]> {
  if (doc.parts) return doc.parts;
  const list = doc.nodes;
  const childAnchors = [...new Set(list.filter((n) => n.anchor !== doc.anchor).map((n) => n.anchor.split("/").slice(0, 2).join("/")))];
  const partAnchors = childAnchors.length ? childAnchors : [doc.anchor];
  doc.parts = partAnchors.map((a) => {
    const text = renderSubtree(list, a).replace(/\s+/g, " ").trim();
    return { anchor: a, text, terms: new Set(tokenize(text)) };
  });
  return doc.parts;
}

function shorten(text: string, terms: string[], max = 320): string {
  if (text.length <= max) return text;
  // Start near the first matching word, so the hit is visible
  const folded = fold(text);
  let pos = Math.min(...terms.map((t) => folded.search(new RegExp(`\\b${t}`))).filter((i) => i >= 0), text.length);
  if (pos === text.length || pos < max / 3) pos = 0;
  else pos = Math.max(0, text.lastIndexOf(" ", pos - 60) + 1);
  const cut = text.slice(pos, pos + max);
  return `${pos > 0 ? "… " : ""}${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : cut.length)} …`;
}

/**
 * Keyword search over paragraphs (§) of the stored laws, ranked with BM25.
 * Indexes are built on first use and kept for the life of the object.
 */
export class ProvisionSearch {
  private docsCache = new Map<string, Promise<Doc[]>>();

  constructor(private readonly store: ProvisionStore) {}

  /**
   * Builds the index for one law version now, synchronously, from provisions already in memory.
   * The web Worker calls this at startup, so the first question does not pay for indexing.
   */
  preload(act: Act, versionDate: string, nodes: Provision[]): void {
    this.docsCache.set(`${act.id}@${versionDate}`, Promise.resolve(buildDocs(act, versionDate, nodes)));
  }

  private docsFor(act: Act, versionDate: string): Promise<Doc[]> {
    const key = `${act.id}@${versionDate}`;
    let p = this.docsCache.get(key);
    if (!p) {
      p = this.store.getProvisions(act.id, versionDate).then((nodes) => buildDocs(act, versionDate, nodes));
      this.docsCache.set(key, p);
    }
    return p;
  }

  async search(input: SearchInput): Promise<SearchResult> {
    const date = input.date ?? new Date().toISOString().slice(0, 10);
    const limit = Math.max(1, Math.min(input.limit ?? 10, 50));
    const terms = tokenizeQuery(input.query);
    const result: SearchResult = { query: input.query, terms, hits: [], disclaimer: CONSOLIDATED_TEXT_DISCLAIMER };
    if (!terms.length) return result;

    const actIds = input.law ? [parseActId(input.law)] : await this.store.listActIds();
    const docs: Doc[] = [];
    for (const actId of actIds) {
      const act = await this.store.getAct(actId);
      if (!act) continue;
      const version = pickVersion(await this.store.getVersions(actId), date);
      if (version) docs.push(...(await this.docsFor(act, version.effectiveFrom)));
    }
    if (!docs.length) return result;

    // BM25 across all searched laws together
    const avgLength = docs.reduce((s, d) => s + d.length, 0) / docs.length;
    const idf = new Map(
      terms.map((t) => {
        const df = docs.filter((d) => d.tf.has(t)).length;
        return [t, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))];
      }),
    );

    const scored = docs
      .map((doc) => {
        let score = 0;
        const matched: string[] = [];
        for (const t of terms) {
          const f = doc.tf.get(t);
          if (!f) continue;
          matched.push(t);
          score += (idf.get(t)! * f * (BM25_K1 + 1)) / (f + BM25_K1 * (1 - BM25_B + (BM25_B * doc.length) / avgLength));
        }
        // Paragraphs that contain more of the query's words rank higher
        score *= 0.5 + matched.length / terms.length;
        return { doc, score, matched };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    result.hits = scored.map(({ doc, score, matched }) => {
      const best = partsOf(doc)
        .map((p) => ({ p, n: matched.reduce((c, t) => c + (p.terms.has(t) ? 1 : 0), 0) }))
        .sort((a, b) => b.n - a.n)[0].p;
      const [, year, number] = doc.actId.split("/");
      return {
        actId: doc.actId,
        anchor: doc.anchor,
        citation: formatCitation(doc.act, doc.anchor),
        heading: doc.heading,
        actTitle: doc.act.shortTitle ?? doc.act.title,
        url: `${ESBIRKA_BASE_URL}/sb/${year}/${number}/${doc.versionDate}#${doc.anchor}`,
        versionDate: doc.versionDate,
        score: Math.round(score * 100) / 100,
        matched,
        snippet: shorten(best.text, matched),
        snippetAnchor: best.anchor,
      };
    });
    return result;
  }
}
