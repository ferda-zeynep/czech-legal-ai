"""Build the §9 fixture for Act 326/1999 Sb. from the LawCodex Markdown copy.

Usage: python3 -I gen_fixture.py <326.md> <out.json>
"""
import json
import re
import sys

src, out = sys.argv[1], sys.argv[2]
lines = open(src, encoding="utf-8").read().splitlines()

start = next(i for i, l in enumerate(lines) if l.startswith("#### § 9 –"))
end = next(i for i in range(start + 1, len(lines)) if lines[i].startswith("#### "))
heading = lines[start].split("–", 1)[1].strip()
body = [l for l in lines[start + 1:end] if l.strip()]

ACT = "sb/1999/326"
VERSION = "2026-06-12"
BASE = "cast_1/hlava_2"


def clean(t):
    t = re.sub(r"<sup>[^<]*</sup>\)", "", t)  # footnote markers like <sup>5a</sup>)
    t = t.replace("\\.", ".")
    return t.strip()


nodes = []
order = 0


def add(anchor, parent, typ, label, text, heading=None):
    global order
    order += 1
    n = {
        "anchor": anchor,
        "path": f"{BASE}/{anchor}",
        "parentAnchor": parent,
        "order": order,
        "type": typ,
        "label": label,
        "text": text,
    }
    if heading:
        n["heading"] = heading
    nodes.append(n)


add("par_9", None, "Paragraf", "§ 9", "", heading)
odst = None
pism = None
for raw in body:
    t = clean(raw)
    m = re.match(r"^\((\d+)\)\s*(.*)$", t)
    if m:
        odst = f"par_9/odst_{m.group(1)}"
        pism = None
        add(odst, "par_9", "Odstavec_Dc", f"({m.group(1)})", m.group(2))
        continue
    m = re.match(r"^([a-z])\)\s*(.*)$", t)
    if m and odst:
        pism = f"{odst}/pism_{m.group(1)}"
        add(pism, odst, "Pismeno_Lb", f"{m.group(1)})", m.group(2))
        continue
    m = re.match(r"^(\d+)\.\s*(.*)$", t)
    if m and pism:
        # Points (body) are kept inside their letter's text: their e-Sbírka
        # anchor name has not been checked yet.
        target = next(n for n in nodes if n["anchor"] == pism)
        target["text"] += f"\n{m.group(1)}. {m.group(2)}"
        continue
    raise SystemExit(f"unparsed line: {t[:80]}")

fixture = {
    "_source": "Fixture for tests. Text of § 9 taken from LawCodex/cz (Markdown export of e-Sbírka, retrieved 2026-10-11); the anchors of § 9, odst_1 and pism_a–c were checked against the e-Sbírka fragment API on 2026-12-14.",
    "act": {
        "id": ACT,
        "title": "Zákon č. 326/1999 Sb., o pobytu cizinců na území České republiky a o změně některých zákonů",
        "shortTitle": "zákon o pobytu cizinců",
        "latestVersion": VERSION,
    },
    "versions": [
        {
            "effectiveFrom": VERSION,
            "type": "KONSOL",
            "eli": f"/eli/cz/sb/1999/326/{VERSION}",
            "provisions": nodes,
        }
    ],
}
json.dump(fixture, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(len(nodes), "nodes")
