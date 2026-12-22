"""One function per source. Each returns a list of normalized projects."""
import csv, html, os, re, subprocess, sys, tempfile, urllib.error
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

from common import STATES, change_points, get, month_year, num, project, slug, soda, titlecase

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(os.environ.get("WMB_RAW_DIR") or ROOT / "data" / "raw")
MANUAL = ROOT / "data" / "manual"
csv.field_size_limit(sys.maxsize)


# ---------------------------------------------------------------- FHWA
FHWA_URL = "https://fhwaapps.fhwa.dot.gov/foisp/publicActive.do"


def fhwa():
    page = get(FHWA_URL).decode("latin-1")
    out = []
    for block in re.split(r"(?=<th[^>]*>\s*Project:)", page)[1:]:
        clean = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()
        name = clean(re.search(r"Project:(.*?)</th>", block, re.S)[1])
        cells = {}
        for label, body in re.findall(r"<label[^>]*>(.*?)</label>.*?</td>.*?<td[^>]*id='[^']*'[^>]*>(.*?)</td>", block, re.S):
            cells[clean(label).rstrip(": ")] = body
        pid = re.search(r"id\s*=\s*'location(\d+)'", block)[1]
        # The location cell also lists staff names and phone numbers. We drop them.
        place = clean(re.split(r"<br", cells["Location and Contacts"])[0]).rstrip(",")
        state = next((STATES[s] for s in sorted(STATES, key=len, reverse=True) if place.endswith(s)), None)

        def trio(label):
            text = clean(cells[label])
            m = re.search(r"Baseline:\s*(.*?)\s*Current:\s*(.*?)\s*Final:\s*(.*)$", text)
            return [x.strip() for x in m.groups()]
        money = lambda s: num(s) * 1_000_000 if num(s) else None
        c0, c1, c2 = map(money, trio("Total Cost (Millions)"))
        d0, d1, d2 = map(month_year, trio("Completion Dates"))
        fed = re.search(r"(?<!Non-)Federal Funding\s*:\s*\$([\d,]+)", clean(cells["Funding Sources (Millions)"]))
        notes = []
        if clean(cells.get("Phased Financial Plan", "")).startswith("Yes"):
            phase = clean(cells.get("Funded Phase Cost (Millions)", ""))
            notes.append(f"Only part of this project is funded so far ({phase} million funded phase).")
        site = clean(cells.get("Website Address", ""))
        if re.match(r"https?://\S+$", site):
            notes.append(f"Project website: {site}")
        out.append(project(
            id=f"fhwa-{pid}", source="fhwa", level="state", name=name,
            description=clean(cells.get("Project Description", "")) or None, category="Highways and bridges",
            agency="Federal Highway Administration", sponsor=clean(cells.get("Project Sponsors", "")).rstrip(".") or None,
            state=state, location=place,
            cost={"original": c0, "current": c2 or c1, "federal": num(fed[1]) * 1_000_000 if fed else None,
                  "basis": "Total project cost: baseline vs. current financial plan"},
            schedule={"original": d0, "current": d1, "actual": d2, "basis": "Project completion: baseline vs. current"},
            stage="complete" if d2 else None, stageLabel="Complete" if d2 else "Active (FHWA doesn't publish a stage)",
            notes=notes, sourceUrl=FHWA_URL, asOf=date.today().isoformat()))
    return out


# ---------------------------------------------------------------- USAspending contracts
AWARD_URL = "https://www.usaspending.gov/award/"  # the export's own permalink column points at localhost
KEEP = set("""award_id_piid action_date action_type assistance_award_unique_key award_id_fain awarding_agency_name
awarding_sub_agency_name base_and_all_options_value contract_award_unique_key initial_report_date
modification_number period_of_performance_current_end_date period_of_performance_potential_end_date
period_of_performance_start_date potential_total_value_of_award primary_place_of_performance_city_name
primary_place_of_performance_country_code primary_place_of_performance_country_name
primary_place_of_performance_state_code primary_place_of_performance_state_name
prime_award_base_transaction_description recipient_city_name recipient_name recipient_state_name
total_dollars_obligated total_obligated_amount total_outlayed_amount_for_overall_award transaction_description""".split())


def _rows(name):
    """Stream the export, keeping only the columns we use out of roughly 300."""
    files = sorted(RAW.glob(f"{name}_[0-9].csv"))
    if not files:
        raise FileNotFoundError(f"run ingest/usaspending_export.py first ({name})")
    for f in files:
        with open(f, encoding="utf-8-sig", newline="") as fh:
            for r in csv.DictReader(fh):
                yield {k: sys.intern(v) for k, v in r.items() if k in KEEP}


def _describe(s):
    s = re.sub(r"\b(IGF|TAS)::.*?::\s*(IGF|TAS)\b", " ", s or "")
    s = re.sub(r"\b(COR|CO|POC|CONTRACTING OFFICER)\s*:.*$", "", s, flags=re.I | re.S)  # staff names
    s = re.sub(r"^[\s\-:]*(COMMENTS?:)?[\s\-:]*", "", s)
    s = re.sub(r"^PLEASE RESUBMIT[^.]*\.?", "", s, flags=re.I)
    return re.sub(r"\s+", " ", s).strip()


def _short(s, n=110):
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(",;:-") + "…"


# Text that describes paperwork instead of the thing being built.
JUNK_NAME = re.compile(r"^(THIS|THE PURPOSE OF THIS) MODIFICATION|^\d{6}!|^CONTRACTOR SHALL|^THIS AWARD INCLUDES ALL", re.I)
PREAMBLE = re.compile(
    r"^((RFP|CONTRACT|TASK ORDER|NAVFAC WORK ORDER NUMBER|WON)\s+(?=\S*\d)[\w\-]+[\s,:]*|(?=[A-Z0-9\-]*\d{4})[A-Z0-9\-]{12,}\s*-\s*"
    r"|THE PURPOSE OF THIS [\w\- ]*?(AWARD|CONTRACT|BUILD) (IS|WILL BE) (FOR |TO PROVIDE )?(THE )?|(NEW )?AWARD OF (THE |A )?"
    r"|ADDITIONAL FUNDS TO REQ #\d+ - |CONSTRUCTION TASK ORDER FOR |CONSTRUCTION SERVICES FOR (A |THE )?)", re.I)


def _contract_name(desc):
    prev = None
    while prev != desc:
        prev, desc = desc, PREAMBLE.sub("", desc)
    name = titlecase(re.sub(r"\s+(CONTRACT AWARD|- BASE BID|BASE BID)\.?$", "", desc, flags=re.I)).rstrip(". ")
    return name[:1].upper() + name[1:]


def contracts():
    awards = defaultdict(list)
    for r in _rows("contracts"):
        awards[r["contract_award_unique_key"]].append(r)
    cutoff = (date.today() - timedelta(days=365)).isoformat()
    out = []
    for key, rows in awards.items():
        rows.sort(key=lambda r: (r["action_date"], r["initial_report_date"], r["modification_number"]))
        last = rows[-1]
        end = last["period_of_performance_potential_end_date"][:10] or last["period_of_performance_current_end_date"][:10]
        base = next((r for r in rows if r["modification_number"].strip("0") == ""), None)
        current = num(last["potential_total_value_of_award"])
        if not end or end < cutoff or not current or current < 100_000_000:
            continue
        notes, original, original_end = [], None, None
        if base is None:
            notes.append("The original award predates the available records, so there is no baseline to compare with.")
        else:
            original = num(base["base_and_all_options_value"])
            original_end = (base["period_of_performance_potential_end_date"] or base["period_of_performance_current_end_date"])[:10] or None
            # Many big jobs start as a small preconstruction award and get the real construction
            # price added later. Calling that a 10,000% overrun would be false, so don't compare.
            if not original or original < current * 0.5:
                original = original_end = None
                notes.append("The first award covered only an early phase, or was a placeholder, so original vs. current isn't a fair comparison.")
        points = []
        for r in rows:
            points.append({"date": r["action_date"], "cost": num(r["potential_total_value_of_award"]),
                           "completion": (r["period_of_performance_potential_end_date"] or r["period_of_performance_current_end_date"])[:10] or None,
                           "note": titlecase(r["action_type"]).capitalize() if r["action_type"] else ("Original award" if r is base else None)})
        if base is not None and original:
            points[rows.index(base)]["cost"] = original
        desc = _describe(last["prime_award_base_transaction_description"]) or _describe(rows[0]["transaction_description"])
        if JUNK_NAME.search(desc):
            desc = ""
        country = last["primary_place_of_performance_country_name"]
        domestic = last["primary_place_of_performance_country_code"] in ("USA", "")
        city = titlecase(last["primary_place_of_performance_city_name"])
        outlay = num(last["total_outlayed_amount_for_overall_award"])
        parent = key.split("_")[4]
        out.append(project(
            id=slug(f"contract-{last['award_id_piid']}" + ("" if parent == "-NONE-" else f"-{parent}")),
            source="usaspending-contracts", level="federal",
            name=_short(_contract_name(desc)) or f"{titlecase(last['recipient_name'])} contract{f' in {city}' if city else ''}", description=desc or None,
            category="Federal construction", agency=last["awarding_sub_agency_name"] or last["awarding_agency_name"],
            sponsor=last["awarding_agency_name"],
            state=last["primary_place_of_performance_state_code"] or None if domestic else None,
            location=", ".join(x for x in (city, last["primary_place_of_performance_state_code"] if domestic else titlecase(country)) if x) or None,
            contractors=[{"name": titlecase(last["recipient_name"]), "role": "Prime contractor"}],
            cost={"original": original, "current": current, "spent": outlay, "federal": num(last["total_dollars_obligated"]),
                  "basis": "Contract value including options: first award vs. today. Growth can be added scope, not only overruns"},
            schedule={"start": rows[0]["period_of_performance_start_date"][:10] or None, "original": original_end, "current": end,
                      "basis": "Contract end date including options: first award vs. today"},
            stageLabel="Contract period ended" if end < date.today().isoformat() else "Under contract",
            history=change_points(points), notes=notes, sourceUrl=AWARD_URL + key + "/",
            asOf=max(r["action_date"] for r in rows)))
    return out


# ---------------------------------------------------------------- FTA construction grants
GRANT_NAMES = {
    "NY-2024-015": "Hudson Tunnel Project (Gateway)", "NY-2023-106": "Second Avenue Subway, Phase 2",
    "IL-2025-001": "Red Line Extension", "CA-2024-136": "East San Fernando Valley Light Rail",
    "CA-2019-170": "Westside Purple Line (D Line) Extension, Section 3", "CA-2016-047": "Westside Purple Line (D Line) Extension, Section 2",
    "CA-2016-017": "Westside Purple Line (D Line) Extension, Section 1", "IL-2017-002": "Red and Purple Modernization, Phase 1",
    "MA-2018-004": "Green Line Extension", "MD-2016-005": "Purple Line Light Rail", "HI-03-0047": "Honolulu Rail (Skyline)",
    "CA-2020-047": "Transbay Corridor Core Capacity", "MN-2020-047": "Southwest Light Rail (Green Line Extension)",
    "NY-03-0344": "East Side Access", "CA-03-0767": "Central Subway",
    "AZ-2021-001": "South Central Light Rail Extension", "AZ-2021-056": "Northwest Light Rail Extension, Phase II",
    "CA-2016-021": "Mid-Coast Trolley Extension", "CA-2016-046": "Regional Connector", "CA-2017-014": "Caltrain Electrification",
    "CA-2023-025": "West Valley Connector Bus Rapid Transit", "CA-2026-166": "Vermont Avenue Bus Rapid Transit",
    "CO-2024-040": "East Colfax Avenue Bus Rapid Transit", "IN-2020-040": "West Lake Corridor", "IN-2021-002": "Double Track Northwest Indiana",
    "IN-2021-045": "IndyGo Purple Line Bus Rapid Transit", "IN-2025-002": "IndyGo Blue Line Bus Rapid Transit",
    "MN-2022-029": "METRO Gold Line Bus Rapid Transit", "MN-2025-001": "Rochester Link Bus Rapid Transit",
    "MO-2021-001": "KC Streetcar South Extension", "NC-03-0082": "LYNX Blue Line Extension", "NC-2016-001": "CityLYNX Gold Line, Phase 2",
    "NJ-2021-001": "Portal North Bridge", "NV-2024-008": "Maryland Parkway Bus Rapid Transit", "NY-03-0408": "Second Avenue Subway, Phase 1",
    "NY-2021-074": "Albany Washington-Western Bus Rapid Transit (Purple Line)", "OR-2021-036": "MAX Red Line Extension",
    "PA-2023-002": "Downtown-Uptown-Oakland Bus Rapid Transit", "TX-2017-001": "TEXRail", "TX-2019-029": "DART Red and Blue Line Platform Extensions",
    "TX-2025-005": "Advanced Rapid Transit North/South Corridor", "UT-2025-006": "Midvalley Express Bus Rapid Transit",
    "WA-2018-013": "Tacoma Link Extension", "WA-2019-001": "Lynnwood Link Extension", "WA-2020-001": "Federal Way Link Extension",
    "WA-2024-012": "RapidRide J Line", "WA-2025-001": "RapidRide I Line", "WI-2023-061": "Madison East-West Bus Rapid Transit",
}
# Relief money that topped up a project already listed, or a bundle of unrelated small works.
GRANT_SKIP = {"CA-2021-150", "CA-2021-223", "CA-2022-015", "CA-2022-138", "CA-2024-061", "MA-2023-033", "NJ-2022-007", "NY-2021-037"}


def transit_grants():
    awards = defaultdict(list)
    for r in _rows("transit_grants"):
        awards[r["assistance_award_unique_key"]].append(r)
    today, out = date.today().isoformat(), []
    for rows in awards.values():
        rows.sort(key=lambda r: (r["action_date"], r["modification_number"]))
        last, first = rows[-1], rows[0]
        end = last["period_of_performance_current_end_date"][:10]
        if not end or end < today:
            continue
        fain = last["award_id_fain"]
        if fain in GRANT_SKIP:
            continue
        desc = max((_describe(r["transaction_description"]) for r in rows), key=len)
        base_desc = _describe(last["prime_award_base_transaction_description"]) or desc
        name = GRANT_NAMES.get(fain) or _short(titlecase(re.sub(r"^APPLICATION PURPOSE:\s*(THE PURPOSE( OF THIS \w+)? IS TO )?", "", base_desc)), 90)
        points = [{"date": r["action_date"], "cost": None, "completion": r["period_of_performance_current_end_date"][:10] or None,
                   "note": None} for r in rows]
        total = num(last["total_obligated_amount"])
        out.append(project(
            id=slug(f"grant-{fain}"), source="fta-grants", level="local", name=name, description=titlecase(desc)[:1500],
            category="Transit", agency="Federal Transit Administration", sponsor=titlecase(last["recipient_name"]),
            state=last["primary_place_of_performance_state_name"] and STATES.get(titlecase(last["primary_place_of_performance_state_name"])) or STATES.get(titlecase(last["recipient_state_name"])),
            location=titlecase(last["recipient_city_name"]) or None,
            cost={"current": total, "federal": total, "spent": num(last["total_outlayed_amount_for_overall_award"]),
                  "basis": "Federal grant only. The full project costs more, and no single federal dataset publishes that total"},
            schedule={"start": first["period_of_performance_start_date"][:10] or None,
                      "original": first["period_of_performance_current_end_date"][:10] or None, "current": end,
                      "basis": "Grant end date, which usually falls after opening day"},
            stageLabel="Federal construction grant active", history=change_points(points),
            sourceUrl=AWARD_URL + last["assistance_award_unique_key"] + "/", asOf=last["action_date"]))
    return out


# ---------------------------------------------------------------- FTA pipeline (manual snapshot)
FTA_PAGE = "https://www.transit.dot.gov/funding/grants/grant-programs/capital-investments/capital-investment-grant-cig-dashboard"
FTA_FIX = {"Bi-State Developme": "Bi-State Development", "Spokane Transit Au": "Spokane Transit Authority"}


def fta_pipeline():
    """transit.dot.gov refuses automated requests, so this reads the newest committed text snapshot."""
    snap = sorted(MANUAL.glob("fta-cig-dashboard-*.txt"))[-1]
    as_of = re.search(r"(\d{4}-\d\d-\d\d)", snap.name)[1]
    out = []
    for line in snap.read_text().splitlines():
        m = re.match(r"^(\S.*?)\s{2,}(.*?)\s*\b([A-Z]{2}(?:-[A-Z]{2})?)\s*(PD|Eng)\s+([\d.]+)\s+(\S+)\s+(\S+?)\s*\$\s*(.*)$", line)
        if not m:
            continue
        name, who, state, phase, miles, _stations, _brt, money = m.groups()
        sponsor = re.split(r"\s{2,}", who)[0]
        for cut, full in FTA_FIX.items():
            if sponsor.startswith(cut):
                sponsor = full
        notes, rng = [], re.match(r"([\d,.]+)\s*-\s*\$?([\d,.]+)", money)
        cost = req = None
        if rng:
            notes.append(f"Published only as a range: ${rng[1]} to ${rng[2]} million.")
        else:
            cost = round(float(re.match(r"[\d,.]+", money)[0].replace(",", "")) * 1e6)
            r = re.search(r"\$\s*([\d,.]+)\s+\d+%", money)
            req = round(float(r[1].replace(",", "")) * 1e6) if r else None
        if "Withdrawn" in line:
            notes.append("A request to start work early (Letter of No Prejudice) was withdrawn.")
        out.append(project(
            id=f"fta-{slug(name)}", source="fta-pipeline", level="local", name=name, category="Transit",
            agency="Federal Transit Administration", sponsor=sponsor, state=state[:2],
            description=f"{miles}-mile transit project seeking a federal Capital Investment Grant.",
            cost={"current": cost, "federal": req, "basis": "Total estimated project cost; federal figure is the amount requested"},
            stage="design" if phase == "Eng" else "planning", stageLabel="Engineering" if phase == "Eng" else "Project development",
            notes=notes, sourceUrl=FTA_PAGE, asOf=as_of))
    return out


# ---------------------------------------------------------------- DOE
MONTHS = "january february march april may june july august september october november december".split()


def _doe_rows(text):
    """Names wrap above and below the money line, so attach stray lines to the nearest row."""
    lines = [l for l in text.splitlines()]
    row = re.compile(r"^\s*([A-Z]{2,4})\s{2,}(\S.*?)\s{2,}(.*?)\s*\$([\d,]+)\s+\$([\d,]+)\s+(Green|Yellow|Red)\s*$")
    for i, line in enumerate(lines):
        m = row.match(line)
        if not m:
            continue
        program, contractor, mid, b0, b1, rating = m.groups()
        parts = re.split(r"\s{2,}", mid.strip(), maxsplit=1)
        coded = re.match(r"^(\d\d-|OR-|TBD$|MIE$)", parts[0])
        num_ = parts[0] if coded and parts[0] not in ("TBD", "MIE") else None
        name = (parts[1] if len(parts) > 1 else "") if coded else mid.strip()
        if not name:
            stray = lambda s: s.strip() if s.strip() and "$" not in s and len(s) - len(s.lstrip()) > 30 else ""
            name = f"{stray(lines[i-1]) if i else ''} {stray(lines[i+1]) if i + 1 < len(lines) else ''}".strip()
        yield program, contractor, num_, re.sub(r"\s+", " ", name), num(b0), num(b1), rating


def doe():
    today, editions = date.today(), []
    for back in range(12):
        y, m = divmod(today.year * 12 + today.month - 1 - back, 12)
        url = f"https://www.energy.gov/documents/{MONTHS[m]}-{y}-pm-project-dashboard"
        try:
            pdf = get(url)
        except urllib.error.HTTPError:
            continue  # some editions are never posted
        if not pdf.startswith(b"%PDF"):
            continue
        with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
            f.write(pdf); f.flush()
            text = subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, text=True, check=True).stdout
        editions.append((date(y, m + 1, 1).isoformat(), url, list(_doe_rows(text))))
    if not editions:
        raise RuntimeError("no DOE dashboards found")
    editions.sort()
    key = lambda r: slug(f"{r[2] or ''} {r[3]}")[:80].strip("-")  # DOE reuses numbers across subprojects
    hist = defaultdict(list)
    for month, _, rows in editions:
        for r in rows:
            hist[key(r)].append({"date": month, "cost": r[5], "completion": None, "rating": r[6], "note": f"Rated {r[6]}"})
    month, url, rows = editions[-1]
    return [project(
        id=f"doe-{key(r)}", source="doe", level="federal", name=r[3], category="Energy and science",
        agency="Department of Energy", sponsor={"NA": "National Nuclear Security Administration", "SC": "Office of Science", "EM": "Office of Environmental Management"}.get(r[0], f"DOE program office {r[0]}"),
        contractors=[{"name": r[1], "role": "Contractor (as abbreviated by DOE)"}],
        cost={"original": r[4], "current": r[5], "basis": "Original project budget vs. current approved budget"},
        schedule={"basis": "DOE's public dashboard doesn't include completion dates"},
        stageLabel="Post CD-2 (baseline approved)", rating=r[6], history=change_points(hist[key(r)]),
        notes=["DOE rates against the current baseline, so a project can be Green after its budget was raised."] if r[5] > r[4] and r[6] == "Green" else [],
        sourceUrl=url, asOf=month) for r in rows]


# ---------------------------------------------------------------- NYC
NYC_STAGE = {"pre-design": "planning", "design": "design", "construction procurement": "procurement",
             "construction": "construction", "close-out": "closeout", "design built": "construction", "design build": "construction"}
NYC_AGENCY = {"DDC": "NYC Department of Design and Construction", "DEP": "NYC Department of Environmental Protection",
              "DOT": "NYC Department of Transportation", "DPR": "NYC Parks", "EDC": "NYC Economic Development Corporation",
              "HHC": "NYC Health + Hospitals", "DSNY": "NYC Department of Sanitation"}


def nyc():
    latest = soda("fb86-vt7u", select="max(reporting_period) as p")[0]["p"]
    rows = soda("fb86-vt7u", where=f"reporting_period='{latest}' and total_budget>=100000000", order="fms_id,pid")
    groups = defaultdict(list)
    for r in rows:
        r["_stage"] = NYC_STAGE.get(r.get("current_phase", "").strip("()").lower())
        if r["_stage"]:  # drops lump sums, holding codes, cancelled and completed lines
            groups[r["fms_id"]].append(r)
    quoted = ",".join("'" + i.replace("'", "''") + "'" for i in groups)
    budgets, schedules = defaultdict(list), defaultdict(list)
    for r in soda("qj5n-h5qp", where=f"fms_id in({quoted})", order="year_month_reported,fms_id"):
        budgets[r["fms_id"]].append(r)
    pids = ",".join(f"'{r['pid']}'" for g in groups.values() for r in g if r.get("pid"))
    for r in soda("95tx-snak", where=f"pid in({pids})", order="reporting_period,pid"):
        schedules[r["pid"]].append(r)
    ym = lambda s: f"{s[:4]}-{s[4:6]}-01"
    out = []
    for fms, g in groups.items():
        # The city budgets by FMS ID but schedules by sub-project. Follow the one that finishes last.
        lead = max(g, key=lambda r: r.get("forecast_completion") or "")
        b = budgets[fms]
        sched = [s for s in schedules.get(lead.get("pid"), []) if s.get("completion_date")]
        # If an unfinished sub-project has no forecast, the dates we do have (often just the
        # demolition) don't describe the whole job. Publish no schedule rather than a wrong one.
        blind = [r for r in g if not r.get("forecast_completion") and r["_stage"] != "closeout"]
        if len(g) > 1 and blind:
            sched, lead = [], {**blind[0], "forecast_completion": None}
        points = [{"date": ym(x["year_month_reported"]), "cost": num(x["total_budget"]), "completion": None, "note": None} for x in b if x.get("total_budget")]
        by_date = {p["date"]: p for p in points}
        for s in sched:
            d = ym(s["reporting_period"])
            by_date.setdefault(d, {"date": d, "cost": None, "completion": None, "note": None})
            by_date[d]["completion"] = s["completion_date"][:10]
            by_date[d]["note"] = (s.get("reason_for_forecast_completion_change") or "").capitalize() or None
        points, cost, comp = [by_date[d] for d in sorted(by_date)], None, None
        for p in points:  # carry the last known value forward so gaps don't look like changes
            cost = p["cost"] = p["cost"] or cost
            comp = p["completion"] = p["completion"] or comp
        spent, budget = num(lead.get("spend_to_date")), num(lead["total_budget"])
        first = b[0] if b else None
        original = num(first["total_budget"]) if first else None
        name = titlecase(lead["fms_project_name"])
        done = sched and sched[-1].get("completion_date_type") == "Actual"
        notes = []
        if len(g) > 1 and blind:
            notes.append(f"The city publishes no finish date for part of this project: {blind[0].get('agency_project_name')}.")
        elif len(g) > 1:
            notes.append(f"Budget covers {len(g)} sub-projects. Schedule follows the last to finish: {lead.get('agency_project_name')}.")
        if original is not None and budget and original < budget * 0.25:
            original = None
            notes.append("The first published budget covered only an early phase, or was a placeholder, so original vs. current isn't a fair comparison. See the history for every published figure.")
        out.append(project(
            id=f"nyc-{slug(fms)}", source="nyc", level="local", name=name,
            description=next((x for x in (lead.get("agency_project_description"), lead.get("agency_project_name")) if x and x != "<blank>"), None),
            category=titlecase(lead.get("ten_year_plan_category") or "City capital project"),
            agency=NYC_AGENCY.get(lead["managing_agency"], f"NYC {lead['managing_agency']}"), sponsor="City of New York", state="NY",
            location=lead.get("borough"),
            cost={"original": original, "current": budget, "spent": spent,
                  "basis": f"First budget the city published ({ym(first['year_month_reported'])[:7]}) vs. today" if first else "Current budget"},
            schedule={"start": (lead.get("actual_design_start") or "")[:10] or None,
                      "original": sched[0]["completion_date"][:10] if sched else None,
                      "current": (lead.get("forecast_completion") or "")[:10] or (sched[-1]["completion_date"][:10] if sched else None),
                      "actual": sched[-1]["completion_date"][:10] if done else None,
                      "basis": f"First forecast published ({ym(sched[0]['reporting_period'])[:7]}) vs. today. Earlier slips aren't captured" if sched else "No forecast published"},
            stage=lead["_stage"], stageLabel=lead["current_phase"].strip("()"),
            history=change_points(points), notes=notes,
            sourceUrl=f"https://data.cityofnewyork.us/resource/fb86-vt7u.json?fms_id={fms.replace(' ', '%20')}", asOf=ym(latest)))
    return out


from local_sources import LOCAL_SOURCES  # noqa: E402  (they reuse the helpers in common.py)
from state_sources import STATE_SOURCES  # noqa: E402

SOURCES = {"fhwa": fhwa, "usaspending-contracts": contracts, "fta-grants": transit_grants,
           "fta-pipeline": fta_pipeline, "doe": doe, "nyc": nyc,
           **STATE_SOURCES, **LOCAL_SOURCES}
