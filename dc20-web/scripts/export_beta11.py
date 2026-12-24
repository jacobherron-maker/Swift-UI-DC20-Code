"""Generate structured 0.11 records from the supplied core book using PyMuPDF 1.26.6."""

from pathlib import Path
import json, re, hashlib, sys
import fitz

root = Path(__file__).resolve().parents[1]
pdf = Path(sys.argv[1])
assert (
    hashlib.sha256(pdf.read_bytes()).hexdigest()
    == "9f2e0f8c328d3204457c3e2654f360cbb19bb77f387fd95e0b7eaa9cd3699347"
)
d = fitz.open(pdf)


def get(name):
    return json.loads((root / "public/data" / (name + ".json")).read_text())


def headings(n, size):
    return [
        "".join(s["text"] for s in l["spans"]).strip()
        for b in d[n - 1].get_text("dict", flags=0)["blocks"]
        for l in b["lines"]
        if round(l["spans"][0]["size"]) == size
    ]


def entries(pages, size):
    return [dict(name=name, page=n) for n in pages for name in headings(n, size)]


def catalog(key, pages, renames):
    old = {x["name"]: x for x in get("Beta" + key)[key.lower()]}
    result = []
    for row in entries(pages, 14):
        name, n = row["name"], row["page"]
        if name == "Summon Traits":
            continue
        prior = old.get(renames.get(name, name))
        row["previousName"] = prior["name"] if prior else None
        body = d[n - 1].get_text().split(name + "\n", 1)[1]
        if key == "Spells":
            fields = re.match(
                r"(?:Source|Spell List): (.*?)\n(?:Spell )?School: ([^\n]+)\n(?:Spell )?Tags:(.*?)\nCost: (.*?)\nRange: (.*?)\n(?:Duration: (.*?)\n)?",
                body,
                re.S,
            )
            assert fields, name
            values = {
                k: " ".join(v.split()) if v else None
                for k, v in zip(
                    ("source", "school", "tags", "cost", "range", "duration"),
                    fields.groups(),
                )
            }
        else:
            cost = re.search(r"•\s*Cost: (.+)", body)
            values = {"cost": cost[1].strip() if cost else None}
        row["header"] = values
        row["previousValuesWhereDifferent"] = {
            k: prior.get(k)
            for k, v in values.items()
            if prior and (v or "") != (prior.get(k) or "")
        }
        result.append(row)
    assert len(set(x["name"] for x in result)) == len(result)
    assert {x["previousName"] for x in result if x["previousName"]} == set(old)
    return result


spells = catalog("Spells", range(71, 148), {})
moves = catalog(
    "Maneuvers",
    range(52, 61),
    {"Heroic Tumble": "Heroic Pass Through", "Heroic Throw Creature": "Throw Creature"},
)
oldClasses = {x["name"]: x for x in get("CharacterReference")["classes"]}
classes = []
pages = [222, 226, 231, 235, 240, 244, 249, 255, 259, 263, 267, 274, 280]
for n, end in zip(pages, pages[1:] + [285]):
    name = d[n - 1].get_text().split()[0]
    old = oldClasses["Barbarian" if name == "Berserker" else name]
    words = d[n - 1].get_text("words")
    y = next(z[1] for z in words if z[4] == "Might" and 90 < z[0] < 125)
    first = [z for z in words if abs(z[1] - y) < 1.5 and z[0] < 460 and z[4].isdigit()]
    columns = ["level", "hp", "skills", "trades"]
    if int(first[1][4]) >= 8:
        columns += ["stamina", "maneuvers"]
    if int(first[1][4]) <= 8:
        columns += ["mana", "spells"]
    assert len(columns) == len(first)
    coords = {key: word[0] for key, word in zip(columns, first)}
    coords["attributes"] = coords["hp"] + 44
    rows = []
    for level in range(1, 11):
        line = next(
            z[1]
            for z in words
            if z[4] == str(level) and abs(z[0] - coords["level"]) < 4 and z[1] >= y - 1
        )
        row = {}
        for w in words:
            if (
                abs(w[1] - line) > 1.5
                or not re.fullmatch(r"\+?\d+", w[4])
                or w[0] > max(coords.values()) + 12
            ):
                continue
            k = min(coords, key=lambda k: abs(coords[k] - w[0]))
            assert abs(coords[k] - w[0]) < 9 and k not in row, (n, w, k)
            row[k] = int(w[4])
        assert row["level"] == level and "hp" in row
        rows.append(row)
    subs = [
        x
        for x in entries(range(n, end), 16)
        if not x["name"].startswith("Level")
        and x["name"] not in ["Feature", "Features"]
        and x["page"]
        >= next(p for p in range(n, end) if "Subclasses" in headings(p, 23))
    ]
    classes.append(
        dict(
            name=name,
            page=n,
            previousName=old["name"],
            previousBaseHP=old["baseHP"],
            previousSubclassesExcludingParagon=[
                s for s in old["subclasses"] if s != "Paragon"
            ],
            subclasses=subs,
            progression=rows,
        )
    )
    assert len(subs) == 2
    assert all(
        row.get("skills", 0) == expected
        for row, expected in zip(rows, [4, 0, 1, 0, 2, 1, 0, 1, 0, 2])
    )
    assert all(
        row.get("attributes", 0)
        == row.get("trades", 0)
        == int(row["level"] in [3, 5, 8, 10])
        for row in rows[1:]
    )
    assert all(len(v or "") < 100 for x in spells for v in x["header"].values())
assert len(spells) == 160 and len(moves) == 31
assert [x["name"] for x in spells if x["header"]["duration"] == None] == [
    "Dispel Magic"
]
assert [x["name"] for x in moves if not x["header"]["cost"]] == ["Heroic Tumble"]
assert [x["name"] for x in spells if "school" in x["previousValuesWhereDifferent"]] == [
    "Unholy Aura"
]
index = {
    "edition": "DC20 Beta 0.11",
    "source": pdf.name,
    "sha256": hashlib.sha256(pdf.read_bytes()).hexdigest(),
    "skills": entries([14, 15], 14)[:9],
    "trades": entries(range(16, 20), 14)[:-1],
    "conditions": entries([177, 178], 16),
    "ancestries": [
        x for x in entries(range(209, 220), 16) if x["name"] != "Beast Ancestries"
    ],
    "generalTalents": entries([191], 14),
    "epicBoons": entries([203, 204], 14),
    "classes": classes,
    "spells": spells,
    "maneuvers": moves,
}

# Use the book's reading order. Keep references under their chapter, subheading and page.
chapters = {
    p: title for level, title, p in d.get_toc() if level == 1 and 10 <= p <= 285
}
powers = {(x["page"], x["name"]): x for x in spells + moves}
refs = []


def lines(n, merge_tables=False):
    row = None
    for block in d[n - 1].get_text("dict", flags=0)["blocks"]:
        for line in block["lines"]:
            x, y, *_ = line["bbox"]
            text = " ".join("".join(s["text"] for s in line["spans"]).split())
            if y < 754 and text:
                span = line["spans"][0]
                # Table cells are emitted in column order within each row.
                # The line spacing also occurs between adjacent rows, so use
                # the return to the leftmost column to delimit records.
                if (merge_tables and span["size"] in (8.5, 10.5)
                        and span["font"].startswith("FreightSans")):
                    if row and (span["size"] != row[2] or
                                (x < row[4] - 3 and x <= row[0] + 3)):
                        yield (*row[:2], 0, row[3])
                        row = None
                    if row:
                        row[3] += (" · " if x > row[4] + 6 else " ") + text
                        row[4] = x
                    else:
                        row = [x, y, span["size"], text, x]
                    continue
                if row:
                    yield (*row[:2], 0, row[3])
                    row = None
                yield x, y, round(span["size"]), text
    if row:
        yield (*row[:2], 0, row[3])


def record(title, n):
    return dict(title=title, chapter=chapter, page=n, paragraphs=[])


for n in range(11, 288):
    if n in chapters and n != 285:
        continue
    chapter = chapters[max(i for i in chapters if i <= n)]
    table = False
    prev = None
    for x, y, size, t in lines(n, merge_tables=True):
        if n in pages and t.endswith("Class Table"):
            table = True
        if n in pages and t.startswith("DC Tip: You add"):
            table = False
        if (
            table
            or n in (170, 171)
            or (n == 165 and x > 311 and y >= 157)
            or (n == 166 and y > 450 and x < 309)
            or (n == 167 and x > 311 and y >= 25)
        ):
            continue
        if size >= 13:
            if (
                prev
                and prev[2] == size
                and abs(x - prev[0]) < 6
                and 0 < y - prev[1] < size * 1.4
                and not refs[-1]["paragraphs"]
            ):
                refs[-1]["title"] += " " + t
            else:
                refs.append(record(t, n))
        else:
            if not refs or refs[-1]["chapter"] != chapter:
                refs.append(record(chapter, n))
            paras = refs[-1]["paragraphs"]
            if (
                paras
                and prev
                and size and prev[2]
                and (
                    6 < y - prev[1] < 14
                    # Justified text can become one PDF line per word.
                    or (size >= 9 and abs(y - prev[1]) < 2 and x > prev[0]
                        and (x < 310) == (prev[0] < 310))
                    # Keep continuations across a column or page break.
                    or (y < 100 and prev[1] > 660 and t[0].islower())
                )
                and not t.startswith(
                    (
                        "•",
                        "DC Tip:",
                        "Example:",
                        "Martial Enhancements",
                        "Magical Enhancements",
                    )
                )
                and prev[3] not in ("Magical Enhancements", "Martial Enhancements")
            ):
                paras[-1] += ("" if paras[-1].endswith("-") else " ") + t
            else:
                paras.append(t)
        prev = (x, y, size, t)

traits = []
ancestry = ""
level = 1
subclass = None
for r in refs:
    title = r["title"]
    key = (r["page"], title)
    if key in powers:
        powers[key]["paragraphs"] = r["paragraphs"]
        continue
    if 209 <= r["page"] <= 219:
        if (
            title in [a["name"] for a in index["ancestries"]]
            or title == "General Beast Traits"
        ):
            ancestry = title
        # Wide letter spacing can split a trait across several PDF text blocks.
        # Keep bullet points and continuations with their parent trait.
        parts = re.split(r"(?=\([−-]?\d+\) [^:]{1,65}:)", " ".join(r["paragraphs"]))
        r["paragraphs"] = [p.strip() for p in parts if p.strip()]
        for paragraph in r["paragraphs"]:
            match = re.match(r"^\(([−-]?\d+)\) ([^:]{1,65}):", paragraph)
            if match:
                traits.append(
                    dict(
                        name=match[2],
                        points=int(match[1].replace("−", "-")),
                        ancestry=ancestry,
                        description=paragraph[match.end() :].strip(),
                        page=r["page"],
                        default=title == "Default Traits",
                    )
                )
        if title in ["Default Traits", "Expanded Traits"]:
            r["title"] = ancestry + " • " + title
    if 222 <= r["page"] <= 284:
        owner = next(c for c in reversed(classes) if c["page"] <= r["page"])
        if r["page"] == owner["page"]:
            level, subclass = 1, None
        if title in [sub["name"] for sub in owner["subclasses"]]:
            level, subclass = 3, title
        match = re.search(r"(?:^|\()Level (\d+)", title)
        if match:
            level = int(match[1])
        r["group"] = owner["name"]
        r["level"] = level
        if subclass:
            r["subclass"] = subclass
    if r["page"] == 201 and ("Paragon" in title or title == "Jack of one Trade (Flavor Feature)"):
        r["subclass"] = "Paragon"
        r["level"] = {"Expert Paragon": 7, "Master Paragon": 10}.get(title, 3)
    if title == "Healing Potions" and r["page"] == 172:
        assert all(f"{i} · {2*i} HP · {price}" in r["paragraphs"] for i, price in enumerate([10, 25, 40, 60, 100], 1)), r
        r["paragraphs"] = r["paragraphs"][:3] + [
            f"Tier {i} · {2*i} HP · Price {price}"
            for i, price in enumerate([10, 25, 40, 60, 100], 1)
        ]
    if 192 <= r["page"] <= 200:
        r["group"] = "Class talents"
    if title == "Player Character Progression Table":
        r["paragraphs"] = [
            "Class features at 1, 5 and 9. Subclass features at 3, 7 and 10. Talent and path at 2, 4, 6 and 8.",
            "Attributes and trades gain 1 point each at 3, 5, 8 and 10. Skills gain 1 at 3, 6 and 8 and 2 at 5 and 10. Gain 2 ancestry points at 5.",
        ]
    if title == "Prestige Table":
        r["paragraphs"] = [
            "Level 11 grants 2 HP plus Might and 1 skill point. Add 1 HP at each level from 12 through 20.",
            "Add one attribute and trade point at 13, 15, 18 and 20. Add one skill point at 13, 16 and 18 and two at 15 and 20.",
            "Each level grants path progression and a talent, with an Epic Boon replacing the talent at 15 and 20.",
        ]
for ancestry in index["ancestries"][:10]:
    assert (
        sum(
            t["points"]
            for t in traits
            if t["ancestry"] == ancestry["name"] and t["default"]
        )
        == 5
    )
index["traits"] = traits
index["rules"] = [
    r for r in refs if (r["page"], r["title"]) not in powers and r["paragraphs"]
]
index["classTalents"] = entries(range(192, 201), 14)
for power in powers.values():
    assert power.get("paragraphs"), power["name"]

# Read equipment tables by column so empty defense cells remain zero.
gear = []


def add(name, kind, page, detail, pd=0, ad=0):
    gear.append(dict(name=name, kind=kind, page=page, detail=detail, pd=pd, ad=ad))


for kind, rows in [
    (
        "Light armor",
        [
            ("Defensive", 1, 1),
            ("Deflecting", 2, 0),
            ("Fortified", 0, 2),
            ("Insulated", 0, 0),
        ],
    ),
    (
        "Heavy armor",
        [
            ("Defensive Deflecting", 2, 1),
            ("Defensive Fortified", 1, 2),
            ("Defensive Insulated", 1, 0),
            ("Fortified Insulated", 0, 1),
            ("Tempered", 0, 0),
        ],
    ),
]:
    for name, pd, ad in rows:
        detail = (
            "Limited elemental resistance. "
            if "Insulated" in name
            else "Limited physical resistance. "
            if name == "Tempered"
            else ""
        )
        add(
            name + " " + kind.lower(),
            kind,
            165,
            detail + ("DisADV on Agility saves." if kind == "Heavy armor" else ""),
            pd,
            ad,
        )
for name, pd, ad, prop in [
    ("Heater Shield", 1, 1, ""),
    ("Buckler", 2, 0, ""),
    ("Tower Shield", 0, 2, ""),
    ("Crescent Shield", 1, 0, "Grasp"),
    ("Round Shield", 0, 1, "Toss"),
    ("Kite Shield", 1, 0, "Mounted"),
]:
    add(name, "Shield", 166, prop, pd, ad)
for n in (167, 170, 171):
    rows = []
    for x, y, size, t in lines(n):
        if n == 167:
            if x < 311 or y < 80 or size != 8:
                continue
            cols = [325, 421]
        else:
            if y < (70 if n == 170 else 82):
                continue
            cols = [56, 134, 246, 295, 499] if n == 170 else [64, 142, 254, 302, 507]
        if t in ("Two-Handed", "One-Handed", "Versatile"):
            continue
        col = min(range(len(cols)), key=lambda i: abs(cols[i] - x))
        if col == 0:
            rows.append([""] * len(cols))
        rows[-1][col] = (rows[-1][col] + " " + t).strip()
    for row in rows:
        if n == 167:
            add(row[0], "Focus", 167, row[1])
        else:
            style, name, damage, props, distance = row
            add(
                name,
                "Melee" if n == 170 else "Ranged",
                n,
                f"{style} · {damage} · Range {distance} · {props}",
            )
for name in ["Healing Potions", "Survival Kit", "Net"]:
    add(
        name,
        "Supply",
        172,
        next(
            "\n\n".join(r["paragraphs"]) for r in refs if r["title"] == name and r["page"] == 172
        ),
    )
assert all(g["name"] for g in gear)
assert sum(g["kind"] == "Focus" for g in gear) == 16
index["gear"] = gear
# Compare each indexed paragraph with the source text independently of the
# layout parser. Ignore whitespace and separators added between table cells.
# These three tables have explicit, human-readable row labels above.
def compact(text):
    return re.sub(r"[\s·]+", "", text)


source_pages = [""] + [
    compact(page.get_text("text", clip=fitz.Rect(0, 0, page.rect.width, 754)))
    for page in d
]
for item in [*index["rules"], *spells, *moves, *traits]:
    page = item["page"]
    title = item.get("title", item.get("name"))
    if (page, title) in {
        (172, "Healing Potions"),
        (189, "Player Character Progression Table"),
        (202, "Prestige Table"),
    }:
        continue
    source_text = "".join(source_pages[page : page + 4])
    for paragraph in item.get("paragraphs", [item.get("description")]):
        assert paragraph and compact(paragraph) in source_text, (page, title, paragraph[:60])

for spell in spells:
    header = spell["header"]
    assert spell["paragraphs"][0].endswith(header["duration"] or header["range"]), spell["name"]

out = root / "public/data/0.11/Core.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n")
print({k: len(v) for k, v in index.items() if isinstance(v, list)})
