import type { EsbirkaActMeta, EsbirkaFragment } from "./convert.js";

// Real fragments of 326/1999 Sb., version 2026-06-12, copied from
// https://e-sbirka.gov.cz/sbr-cache/dokumenty-sbirky/%2Fsb%2F1999%2F326%2F2026-06-12/fragmenty?cisloStranky=0
// on 2026-12-14 (unused fields left out). The last one is made up, to test text not in force.
const E = "/eli/cz/sb/1999/326/2026-06-12/dokument";

export const META: EsbirkaActMeta = {
  datumUcinnostiZneniOd: "2026-06-12",
  uplnaCitace: "Zákon č. 326/1999 Sb., o pobytu cizinců na území České republiky a o změně některých zákonů",
  eli: "/eli/cz/sb/1999/326/2026-06-12",
  typZneni: "AKTUALNI",
};

export const FRAGMENTS: EsbirkaFragment[] = [
  { id: 4237545, eli: E, kodTypuFragmentu: "Virtual_Document", hloubka: 0, jeUcinny: true },
  { id: 4237549, eli: `${E}/prefix/frag_4237549`, kodTypuFragmentu: "Prefix_Number", hloubka: 2, xhtml: "326", jeUcinny: true },
  { id: 4237559, eli: `${E}/norma`, kodTypuFragmentu: "Virtual_Norma", hloubka: 1, jeUcinny: true },
  { id: 4237561, eli: `${E}/norma/cast_1`, kodTypuFragmentu: "Cast", hloubka: 2, xhtml: "<var>ČÁST PRVNÍ</var>", jeUcinny: true },
  { id: 4237563, eli: `${E}/norma/cast_1/frag_4237563`, kodTypuFragmentu: "Nadpis_pod", hloubka: 3, xhtml: "POBYT CIZINCŮ NA ÚZEMÍ ČESKÉ REPUBLIKY", jeUcinny: true },
  { id: 4237565, eli: `${E}/norma/cast_1/hlava_1`, kodTypuFragmentu: "Hlava", hloubka: 3, xhtml: "<var>HLAVA I</var>", jeUcinny: true },
  { id: 4251693, eli: `${E}/norma/cast_1/hlava_1/par_1`, kodTypuFragmentu: "Paragraf", hloubka: 4, xhtml: "<var>§ 1</var>", jeUcinny: true },
  { id: 4251695, eli: `${E}/norma/cast_1/hlava_1/par_1/frag_4251695`, kodTypuFragmentu: "Nadpis_pod", hloubka: 5, xhtml: "Předmět úpravy", jeUcinny: true },
  {
    id: 4251699, eli: `${E}/norma/cast_1/hlava_1/par_1/odst_2`, kodTypuFragmentu: "Odstavec_Dc", hloubka: 5, jeUcinny: true,
    xhtml: '<var>(2)</var> <czechvoc-termin koncept-id="256727">Cizincem</czechvoc-termin> se rozumí fyzická osoba, která není státním občanem České republiky<a data-odkaz-id="28862521" href="#" class="int_odkaz"><sup>1a</sup>)</a>, včetně občana Evropské unie<a data-odkaz-id="28862555" href="#" class="int_odkaz"><sup>1b</sup>)</a>.',
  },
  { id: 4254379, eli: `${E}/norma/cast_1/hlava_1/par_1/odst_4`, kodTypuFragmentu: "Odstavec_Dc", hloubka: 5, jeUcinny: true,
    xhtml: "<var>(4)</var> V souladu s částí druhou Dohody o vystoupení Spojeného království Velké Británie a Severního Irska z Evropské unie a Evropského společenství pro atomovou energii (dále jen „výstupová dohoda“) se ustanovení tohoto zákona vztahující se na" },
  { id: 4254383, eli: `${E}/norma/cast_1/hlava_1/par_1/odst_4/pism_b`, kodTypuFragmentu: "Pismeno_Lb", hloubka: 6, jeUcinny: true,
    xhtml: '<var>b)</var> <czechvoc-termin koncept-id="268911">rodinného příslušníka občana Evropské unie</czechvoc-termin> podle' },
  {
    id: 4254385, eli: `${E}/norma/cast_1/hlava_1/par_1/odst_4/pism_b/bod_1`, kodTypuFragmentu: "Bod_Dd", hloubka: 7, jeUcinny: true,
    xhtml: '<var>1.</var> <a data-odkaz-id="29022259" href="#" class="int_odkaz">§ 15a odst. 1</a> použijí i na rodinného příslušníka občana Spojeného království podle § 15b odst. 1, který splňuje podmínku uvedenou v § 15b odst. 3 písm. a), nebo',
  },
  { id: 4237587, eli: `${E}/norma/cast_1/hlava_1/par_2`, kodTypuFragmentu: "Paragraf", hloubka: 4, xhtml: "<var>§ 2</var>", jeUcinny: true },
  { id: 4237589, eli: `${E}/norma/cast_1/hlava_1/par_2/frag_4237589`, kodTypuFragmentu: "Nadpis_pod", hloubka: 5, xhtml: "Působnost zákona", jeUcinny: true },
  { id: 4237591, eli: `${E}/norma/cast_1/hlava_1/par_2/frag_4237591`, kodTypuFragmentu: "Odstavec_Dc", hloubka: 5, xhtml: "Tento zákon se nevztahuje na cizince, který", jeUcinny: true },
  {
    id: 4250711, eli: `${E}/norma/cast_1/hlava_1/par_2/pism_a`, kodTypuFragmentu: "Pismeno_Lb", hloubka: 6, jeUcinny: true,
    xhtml: '<var>a)</var> je žadatelem o udělení mezinárodní ochrany, <czechvoc-termin koncept-id="256727">cizincem</czechvoc-termin>, který je strpěn na území, azylantem nebo osobou požívající doplňkové ochrany<a data-odkaz-id="28522529" href="#" class="int_odkaz"><sup>2</sup>)</a>, nestanoví-li tento zákon nebo zvláštní právní předpis jinak,',
  },
  { id: 4237605, eli: `${E}/norma/cast_1/hlava_2`, kodTypuFragmentu: "Hlava", hloubka: 3, xhtml: "<var>HLAVA II</var>", jeUcinny: true },
  {
    id: 4249773, eli: `${E}/norma/cast_1/hlava_2/par_9/odst_1/pism_f`, kodTypuFragmentu: "Pismeno_Lb", hloubka: 6, jeUcinny: true,
    xhtml: '<var>f)</var> je <czechvoc-termin koncept-id="263445">nežádoucí osobou</czechvoc-termin> (<a data-odkaz-id="28858821" href="#" class="int_odkaz">§ 154</a>),',
  },
  {
    id: 4237869, eli: `${E}/norma/cast_1/hlava_2/par_9/odst_2`, kodTypuFragmentu: "Odstavec_Dc", hloubka: 5, jeUcinny: true,
    xhtml: '<var>(2)</var> <czechvoc-termin koncept-id="256727">Cizinci</czechvoc-termin>, kterému bylo uděleno vízum k pobytu nad 90 dnů za účelem převzetí povolení k dlouhodobému pobytu nebo povolení k trvalému pobytu, může <czechvoc-termin koncept-id="266075">policie</czechvoc-termin> odepřít vstup na území z důvodu uvedeného v <a data-odkaz-id="29086093" href="#" class="int_odkaz">odstavci 1 písm. a)</a>, <a data-odkaz-id="29086187" href="#" class="int_odkaz">b)</a>, <a data-odkaz-id="29086281" href="#" class="int_odkaz">f) až j)</a>.',
  },
  // made up: a subsection that is not in force yet, with a letter under it
  { id: 1, eli: `${E}/norma/cast_1/hlava_2/par_9/odst_8`, kodTypuFragmentu: "Odstavec_Dc", hloubka: 5, xhtml: "<var>(8)</var> Budoucí text.", jeUcinny: false },
  { id: 2, eli: `${E}/norma/cast_1/hlava_2/par_9/odst_8/pism_a`, kodTypuFragmentu: "Pismeno_Lb", hloubka: 6, xhtml: "<var>a)</var> budoucí písmeno", jeUcinny: true },
];
