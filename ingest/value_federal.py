"""Who does the most with the least: federal agencies, programs and divisions.

Returns raw numbers and per-unit numbers only; scoring happens elsewhere. Each league compares one
thing measured one way. Downloads land in $WMB_RAW_DIR/value-federal (default data/raw/value-federal).
The first buildings run unpacks a 1.3 GB spreadsheet and takes a few minutes.
"""
import csv, os, re, statistics, subprocess, zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

from common import get, num

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(os.environ.get("WMB_RAW_DIR") or ROOT / "data" / "raw") / "value-federal"
XL = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def _file(sub, name, url):
    path = RAW / sub / name
    if not path.exists() or not path.stat().st_size:
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(".part")
        part.write_bytes(get(url))
        part.replace(path)
    return path


def _xlsx_rows(path, sheet="xl/worksheets/sheet1.xml"):
    """Stream one worksheet as {column letter: text}."""
    with zipfile.ZipFile(path) as z:
        shared = []
        with z.open("xl/sharedStrings.xml") as f:
            for _, e in ET.iterparse(f):
                if e.tag == XL + "si":
                    shared.append("".join(t.text or "" for t in e.iter(XL + "t")))
                    e.clear()
        with z.open(sheet) as f:
            data = None
            for event, e in ET.iterparse(f, events=("start", "end")):
                if event == "start":
                    if e.tag == XL + "sheetData":
                        data = e
                elif e.tag == XL + "row":
                    row = {}
                    for c in e.findall(XL + "c"):
                        v = c.find(XL + "v")
                        if v is not None:
                            row[re.sub(r"\d", "", c.get("r"))] = shared[int(v.text)] if c.get("t") == "s" else v.text
                    yield row
                    data.clear()


def _per(amount, base, scale=1, digits=2):
    return round(amount / base * scale, digits) if amount is not None and base else None


def _result(key, year, teams, sources, notes):
    return {"key": key, "level": "federal", "year": year, "teams": teams, "sources": sources, "notes": notes}


# ---------------------------------------------------------------- Payment accuracy
PAY_URL = "https://paymentaccuracy.gov/assets/files/FY2026_Dataset.xlsx"
PAY_PAGE = "https://paymentaccuracy.gov/resources"
AGENCIES = {
    "CNCS": "AmeriCorps", "DHS": "Department of Homeland Security", "DOL": "Department of Labor",
    "DOT": "Department of Transportation", "DOW": "Department of Defense", "ED": "Department of Education",
    "FCC": "Federal Communications Commission", "HHS": "Department of Health and Human Services",
    "HUD": "Department of Housing and Urban Development", "OPM": "Office of Personnel Management",
    "SBA": "Small Business Administration", "SSA": "Social Security Administration",
    "TREASURY": "Department of the Treasury", "USDA": "Department of Agriculture",
    "VA": "Department of Veterans Affairs",
}
PEERS = [
    ("travel pay", r"Travel Pay"), ("refundable tax credits", r"Tax Credit(?!.*APTC)"),
    ("health coverage", r"Medicare|Medicaid|Children's Health|Premium Tax Credit|Health Benefits"),
    ("retirement and disability benefits", r"OASI|\(DI\)|SSI|Retirement|VA.*Compensation|Pension|Retired|Annuitant|Employees' Compensation"),
    ("loans and guarantees", r"Loan"), ("food assistance", r"Nutrition|School|Food|Lunch"),
    ("rental assistance", r"Rental|Voucher"),
]
PAY_COLS = {"outlays": "D", "improper": "G", "unknown": "I", "both": "K",
            "over_in_control": "N", "over": "O", "under": "Q", "technical": "S"}


def _payment_rows():
    rows = []
    for r in _xlsx_rows(_file("pa", "FY2026_Dataset.xlsx", PAY_URL)):
        if r.get("C") != "2026" or not r.get("D"):
            continue
        money = {k: float(r[col]) * 1e6 if r.get(col) not in (None, "") else None for k, col in PAY_COLS.items()}
        end = date(1899, 12, 30) + timedelta(days=int(float(r["W"]))) if r.get("W") else None
        rows.append({"agency": AGENCIES.get(r["A"].strip(), r["A"].strip()), "code": r["A"].strip(),
                     "program": " ".join(r["B"].split()), "sample_end_year": end.year if end else None, **money})
    return rows


def _payment_metrics(m):
    out = {f"{k}_usd": round(v) if v is not None else None for k, v in (
        ("outlays", m["outlays"]), ("improper", m["improper"]), ("unknown", m["unknown"]),
        ("improper_and_unknown", m["both"]))}
    for name, key in (("improper_and_unknown_per_100_usd", "both"), ("improper_per_100_usd", "improper"),
                      ("unknown_per_100_usd", "unknown"), ("overpaid_per_100_usd", "over"),
                      ("overpaid_within_agency_control_per_100_usd", "over_in_control"),
                      ("underpaid_per_100_usd", "under"), ("technically_improper_per_100_usd", "technical")):
        out[name] = _per(m[key], m["outlays"], 100, 3)
    return out


PAY_NOTES = [
    "FY 2026 reporting year. The sampled payments are mostly from 2024-2026; school meals sample 2017-18; "
    "see sample_end_year.",
    "Lower is better. 'Improper' includes underpayments and correct amounts that broke a rule; 'unknown' means "
    "documentation could not show whether it was right. Neither is the same as fraud.",
    "Only programs that OMB rules flag as risk-susceptible report. Missing programs are not error-free.",
    "Programs differ enormously in difficulty (income-tested tax credits vs. Social Security checks). "
    "Compare within a peer group, not across the whole list.",
    "Estimates are statistical samples designed by each agency; methods and margins of error differ.",
]
PAY_SOURCES = [{"name": "PaymentAccuracy.gov annual improper payment dataset, FY 2026", "url": PAY_URL, "year": "2026"}]


def payments():
    teams = []
    for r in _payment_rows():
        peer = next((name for name, pat in PEERS if re.search(pat, f"{r['code']} {r['program']}", re.I)), None)
        teams.append({"name": r["program"], "parent": r["agency"], "group": peer,
                      "metrics": _payment_metrics(r) | {"sample_end_year": r["sample_end_year"]},
                      "sourceUrls": [PAY_PAGE, PAY_URL]})
    return _result("federal-payments", "2026", teams, PAY_SOURCES, PAY_NOTES)


def payments_agencies():
    groups = defaultdict(list)
    for r in _payment_rows():
        groups[r["agency"]].append(r)
    teams = []
    for agency, rows in groups.items():
        total = {}
        for k in PAY_COLS:
            vals = [r[k] for r in rows if r[k] is not None]
            total[k] = sum(vals) if vals else None
        teams.append({"name": agency, "parent": None,
                      "metrics": _payment_metrics(total) | {
                          "programs_reported": len(rows),
                          "largest_program_share_pct": _per(max(r["outlays"] for r in rows), total["outlays"], 100, 1)},
                      "sourceUrls": [f"https://paymentaccuracy.gov/agency/{rows[0]['code']}", PAY_URL]})
    return _result("federal-payments-agencies", "2026", teams, PAY_SOURCES, PAY_NOTES + [
        "Agency totals mostly reflect which programs the agency runs. The program league is fairer."])


# ---------------------------------------------------------------- National park units
NPS_URL = "https://www.doi.gov/sites/default/files/documents/2024-03/fy2025-508-nps-greenbook_2.pdf"
PARK_TYPES = [
    ("group of units", r"(NP|NM|NHS|NRA|NPres|NSR|Parkway)(&Pres)?(,| & (?!Pres|Preserve|Historic|Ellis))| Group|Manhattan Sites|Parks-East|Area Parks|Arctic|& Middle|^Christiansted"), ("national park", r"\bNP\b"),
    ("seashore or lakeshore", r"\b(NS|NL)$"), ("recreation area", r"\bNRA\b"), ("preserve or river", r"NPres|\bNR\b|River|NSR|Riverway"),
    ("parkway", r"Parkway|Pkwy"), ("trail", r"\bNST\b"), ("battlefield or military park", r"\b(NB|NBP|NMP|NBS)\b|Battlefield"),
    ("national monument", r"\bNM\b"), ("historical park", r"\bNHP\b"), ("historic site", r"\bNHS\b"),
    ("memorial", r"NMem|Memorial"),
]
NOT_PARKS = r"Liaison|Hqtrs"


def _nps_tables():
    pdf = _file("nps", "fy2025greenbook.pdf", NPS_URL)
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, check=True).stdout.decode()
    lines = text.split("\n")
    n = lambda s: int(re.sub(r"[^\d-]", "", s))
    header = r"National Park Service|Overview -|Park and Program|Park Visitation|Fiscal Year|Dollars in|FY 20|Operation of|Park Base|PARK BASE|Request|Fixed|Costs|Transfers|Calendar|Recreational\s+(Acreage|Federal)|Visitation11|Park Areas|^\s*Parks\s*$|^\s*$"

    def table(start, stop, row, bare):
        """Long names wrap onto the line above their numbers."""
        out, pending = {}, []
        for line in lines[start + 1:stop + 1]:
            m, b = row.match(line), bare.match(line) if bare else None
            if b and pending:
                out[" ".join(pending)] = b.groups()
                pending = []
            elif m:
                out[" ".join(pending + [m[1]])] = m.groups()[1:]
                pending = []
            elif not re.search(header, line):
                pending.append(line.strip())
        return {re.sub(r"\s*\d+$", "", " ".join(k.split())): v for k, v in out.items()}

    start = next(i for i, l in enumerate(lines) if "PARK BASE UNITS" in l)
    stop = next(i for i, l in enumerate(lines) if "Subtotal, Park Units" in l)
    cell = r"\[?-?[\d,]+\]?"
    budget = table(start, stop - 1, re.compile(r"^\s*(\S.*?)\s{2,}" + r"\s+".join([f"({cell})"] * 7) + r"\s*$"), None)
    control = n(re.findall(r"[\d,]{3,}", lines[stop])[2])  # published subtotal of FY 2023 actual, $000
    got = sum(n(v[2]) for v in budget.values())
    if got != control:
        raise ValueError(f"park budgets sum to {got}, the book says {control}")

    start = [i for i, l in enumerate(lines) if "Park Visitation and Acreage" in l][1]
    stop = next(i for i in range(start, len(lines)) if "Grand Total" in lines[i])
    acres = r"([\d,]+\.\d\d)"
    visits = table(start, stop, re.compile(rf"^\s*(\S.*?)\s+([\d,]+)\s+{acres}\s+{acres}\s*$"),
                   re.compile(rf"^\s*([\d,]+)\s+{acres}\s+{acres}\s*$"))
    total = n(visits.pop("Grand Total")[0])
    if sum(n(v[0]) for v in visits.values()) != total:
        raise ValueError("park visitation does not add up to the published total")
    return budget, visits


def _park_key(name):
    key = re.sub(r"[^a-z]", "", name.lower().replace(" and ", " & "))
    return PARK_ALIASES.get(key, key)


PARK_ALIASES = {  # budget table spelling -> visitation table spelling
    "daytonaviationnhp": "daytonaviationheritagenhp",
    "kniferiverindianvillagenhs": "kniferiverindianvillagesnhs",
    "weirfarmnhp": "weirfarmnhs",
    "christianstednhsbuckislandreefnmsaltriverbaynhpecologicalpreserve":
        "christianstednhsbuckislandreefnmsaltriverbaynhpepres",
    "williamjeffersonclintonbirthplacehomenhs": "presidentwilliamjeffersonclintonbirthplacehomenhs",
    "johndrockefellerjrmemorialparkway": "johndrockefellerjrmempkwy",
}


def parks():
    budget, visits = _nps_tables()
    by_key = {_park_key(k): v for k, v in visits.items()}
    teams = []
    for name, row in budget.items():
        if re.search(NOT_PARKS, name):
            continue
        base_fte, fte, actual = (int(re.sub(r"[^\d-]", "", x)) for x in row[:3])
        dollars = actual * 1000
        v = by_key.get(_park_key(name))
        count = int(v[0].replace(",", "")) or None if v else None
        acres = float(v[2].replace(",", "")) or None if v else None
        own = fte > 0  # no staff on the books means a neighbouring park runs it, so ratios would mislead
        teams.append({
            "name": name, "parent": "National Park Service",
            "group": next((g for g, pat in PARK_TYPES if re.search(pat, name)), "other"),
            "metrics": {"park_base_spending_usd": dollars, "total_fte": fte, "park_base_fte": base_fte,
                        "recreation_visits": count, "gross_acres": round(acres) if acres else None,
                        "spending_per_visit_usd": _per(dollars, count) if own else None,
                        "spending_per_acre_usd": _per(dollars, acres) if own else None,
                        "visits_per_fte": _per(count, fte, digits=0)},
            "sourceUrls": [NPS_URL]})
    return _result("federal-parks", "2023", teams, [
        {"name": "NPS FY 2025 Budget Justifications: park and program table, park visitation and acreage",
         "url": NPS_URL, "year": "2023"}], [
        "FY 2023 actual park base spending and calendar 2023 recreation visits, the newest park-by-park "
        "figures published: the FY 2027 budget book dropped the table.",
        "Park base only. Excludes fee revenue, construction and repair projects, concessions, donations and Park Police.",
        "Parks protect resources as well as serving visitors. Remote, very large or cultural-resource units cost "
        "more per visit by design; compare parks of the same type and similar size.",
        "No park-by-park quality measure is included. Visit counting methods differ between parks.",
        "Some rows are several units managed together (group = 'group of units').",
        "Units with no staff of their own are run by a neighbouring park, so no per-visit or per-acre figure is given.",
    ])


# ---------------------------------------------------------------- Office buildings
FRPP_URL = ("https://inventory.data.gov/dataset/f9c6364b-7d88-4621-b649-f1282a9132f6/resource/"
            "ab42c97a-445f-42d1-81c7-bc8fc92f5407/download/frpp_public_dataset_fy25_final.xlsx")
FRPP_PAGE = "https://catalog.data.gov/dataset/fy-2025-federal-real-property-profile-frpp-public-dataset"
FIELDS = {
    "agency": "Reporting Agency", "bureau": "Reporting Bureau", "country": "US/Foreign",
    "interest": "Legal Interest Indicator", "status": "Asset Status", "sqft": "Square Feet (Buildings)",
    "unit": "Square Feet Unit of Measure", "ops": "Owned and Otherwise Managed Annual Operations Cost",
    "mx": "Owned and Otherwise Managed Annual Maintenance Cost", "rent": "Lease Annual Rent to Lessor",
    "lops": "Leased Annual Operations Costs", "lmx": "Leased Annual Maintenance Costs", "ci": "Condition Index",
}
PLAUSIBLE = (0.5, 200)  # $ per square foot per year; outside this is almost always a data entry error
MIN_ASSETS, MIN_SQFT = 10, 50_000


def _offices():
    """Office buildings only, cached as a small CSV."""
    source = _file("frpp", "frpp_fy25.xlsx", FRPP_URL)
    cache = source.with_name("frpp_fy25_offices.csv")
    if not cache.exists():
        rows = _xlsx_rows(source)
        head = {v: k for k, v in next(rows).items()}
        part = cache.with_suffix(".part")
        with open(part, "w", newline="") as fh:
            out = csv.DictWriter(fh, FIELDS)
            out.writeheader()
            for r in rows:
                if r.get(head["Real Property Type"]) == "Building" and r.get(head["Real Property Use"]) == "Office":
                    out.writerow({k: r.get(head[v], "") for k, v in FIELDS.items()})
        part.replace(cache)
    with open(cache, newline="") as fh:
        return [r for r in csv.DictReader(fh) if r["status"] != "Disposed" and r["country"] != "FOREIGN COUNTRIES"]


def _building_metrics(rows):
    out, reported = {}, 0
    for side, interest, cols in (("owned", "Owned", ("ops", "mx")), ("leased", "Leased", ("rent", "lops", "lmx"))):
        mine = [(num(r["sqft"]) or 0, sum(num(r[c]) or 0 for c in cols), r) for r in rows if r["interest"] == interest]
        sized = [x for x in mine if x[0] > 0]
        costed = [x for x in sized if x[1] > 0]
        good = [x for x in costed if PLAUSIBLE[0] <= x[1] / x[0] <= PLAUSIBLE[1]]
        sqft, cost = sum(x[0] for x in good), sum(x[1] for x in good)
        rates = [x[1] / x[0] for x in good]
        shared = _per(Counter(round(x, 2) for x in rates).most_common(1)[0][1], len(rates), 100, 1) if good else None
        enough = len(good) >= MIN_ASSETS and sqft >= MIN_SQFT and shared <= ONE_RATE_PCT
        label = "owned_om" if side == "owned" else "leased_rent_om"
        out |= {
            f"{side}_offices": len(mine),
            f"{side}_offices_costed": len(good),
            f"{side}_sqft_all": sum(x[0] for x in sized),
            f"{side}_sqft_costed": sqft,
            f"{label}_cost_usd": cost if good else None,
            f"{label}_per_sqft_usd": _per(cost, sqft) if enough else None,
            f"{label}_median_per_sqft_usd": round(statistics.median(rates), 2) if enough else None,
            f"{side}_implausible_excluded": len(costed) - len(good),
            f"{side}_pct_sharing_one_rate": shared,
            f"{side}_pct_sqft_gross_measure": _per(sum(x[0] for x in good if x[2]["unit"].startswith("Gross")),
                                                   sqft, 100, 1),
        }
        reported += out[f"{label}_per_sqft_usd"] is not None
    ci = [float(r["ci"].replace(",", "")) for r in rows if r["interest"] == "Owned" and r["ci"]]
    out["owned_condition_index_median"] = round(statistics.median(ci), 1) if len(ci) >= MIN_ASSETS else None
    return out, reported


BUILDING_NAMES = {
    "AGRICULTURE": "Department of Agriculture", "COMMERCE": "Department of Commerce", "ENERGY": "Department of Energy",
    "HEALTH AND HUMAN SERVICES": "Department of Health and Human Services", "LABOR": "Department of Labor",
    "HOMELAND SECURITY": "Department of Homeland Security", "JUSTICE": "Department of Justice",
    "TRANSPORTATION": "Department of Transportation", "VETERANS AFFAIRS": "Department of Veterans Affairs",
    "CENTER FOR DISEASE CONTROL": "Centers for Disease Control and Prevention",
    "NATIONAL INSTITUTE OF HEALTH": "National Institutes of Health", "FEMA HEADQUARTERS": "FEMA Headquarters",
}
ONE_RATE_PCT = 50  # one $/sqft across more buildings than this is an allocation, not a measurement


def _agency_name(s):
    if s.strip(". ") in BUILDING_NAMES:
        return BUILDING_NAMES[s.strip(". ")]
    s = s.strip(". ")
    text = s.title().replace(" And ", " and ").replace(" Of ", " of ").replace(" For ", " for ").replace(" The ", " the ")
    return re.sub(r"\((\w+)\)", lambda m: f"({m[1].upper()})", text).replace("Dc ", "DC ")


BUILDING_NOTES = [
    "FY 2025 self-reported data, offices only, in the US and territories. Lower cost per square foot is better "
    "only at similar condition and location.",
    "The public file has no Department of Defense offices here, and GSA (the largest office landlord) and "
    "Interior publish no costs in it, so they cannot be ranked.",
    "Owned cost is operations plus maintenance (no capital or depreciation). Leased cost is rent plus any separate "
    "operations and maintenance. Never compare owned with leased.",
    "Agencies mix gross, rentable and usable square feet, and many report estimated or averaged costs. Where one "
    f"rate covers over {ONE_RATE_PCT}% of buildings (TVA, NOAA and others) no cost per square foot is given.",
    "The FY 2025 public file's costs are not reconciled to a published government-wide total.",
    f"Buildings outside ${PLAUSIBLE[0]}-{PLAUSIBLE[1]} per square foot are left out. A side needs "
    f"{MIN_ASSETS}+ buildings and {MIN_SQFT:,}+ square feet. No adjustment for local rent levels.",
]


def _buildings(key, level):
    groups = defaultdict(list)
    for r in _offices():
        groups[(r["agency"], r["bureau"] if level == "bureau" else None)].append(r)
    teams = []
    for (agency, bureau), rows in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1] or "")):
        metrics, reported = _building_metrics(rows)
        if reported:
            teams.append({"name": _agency_name(bureau or agency),
                          "parent": _agency_name(agency) if bureau else None,
                          "metrics": metrics, "sourceUrls": [FRPP_PAGE, FRPP_URL]})
    return _result(key, "2025", teams, [
        {"name": "Federal Real Property Profile FY 2025 public dataset (GSA)", "url": FRPP_URL, "year": "2025"}],
        BUILDING_NOTES)


def buildings():
    return _buildings("federal-buildings", "agency")


def buildings_bureaus():
    return _buildings("federal-buildings-bureaus", "bureau")


VALUE_SOURCES = {
    "federal-payments": payments,
    "federal-payments-agencies": payments_agencies,
    "federal-parks": parks,
    "federal-buildings": buildings,
    "federal-buildings-bureaus": buildings_bureaus,
}
