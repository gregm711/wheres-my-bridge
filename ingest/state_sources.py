"""State-run capital programs. One function per source, each returning normalized projects."""
import json
import re
from collections import defaultdict
from datetime import date, timedelta

from common import change_points, get, num, project, slug, titlecase

MIN_COST, MAX_PER_SOURCE = 10_000_000, 400


def _day(s):
    """'2026-03-01T00:00:00...' -> '2026-03-01'."""
    return (s or "")[:10] or None


def _year_ago():
    return (date.today() - timedelta(days=365)).isoformat()


def _largest(projects):
    size = lambda p: p["cost"]["current"] or p["cost"]["original"] or 0
    return sorted(projects, key=size, reverse=True)[:MAX_PER_SOURCE]


def _socrata(domain, resource, **params):
    """Read every row of a Socrata query, a page at a time."""
    rows, size = [], 5_000
    while True:
        q = {f"${k}": v for k, v in params.items()} | {"$limit": size, "$offset": len(rows)}
        page = json.loads(get(f"https://{domain}/resource/{resource}.json", q))
        rows += page
        if len(page) < size:
            return rows


# ---------------------------------------------------------------- Texas DOT contracts
TX_FIELDS = ("contract_number,contractor,contract_status,county,district_division,highway,type_of_work,"
             "contract_limits_from,contract_limits_to,original_contract_bid_price,revised_bid_price,"
             "total_amount_paid_to,percent_complete,percent_time_used,time_begin_date,work_begin_date,"
             "substantial_work_completed,date_work_accepted,estimate_approval_date")


def txdot():
    # The dataset repeats each contract once per subcontractor, so group on the contract-level columns.
    rows = _socrata("data.texas.gov", "h3h6-qwdh", select=TX_FIELDS, group=TX_FIELDS, order="contract_number",
                    where=f"original_contract_bid_price>=25000000 OR revised_bid_price>=25000000")
    latest = {}
    for r in sorted(rows, key=lambda r: r.get("estimate_approval_date") or ""):
        latest[r["contract_number"]] = r
    out = []
    for cid, r in latest.items():
        as_of = _day(r.get("estimate_approval_date"))
        accepted = _day(r.get("date_work_accepted"))
        # No payment estimate for a year means the figures are stale.
        if not as_of or as_of < _year_ago() or (accepted and accepted < _year_ago()):
            continue
        original, current = num(r.get("original_contract_bid_price")), num(r.get("revised_bid_price"))
        notes = []
        if original and current and original < current * 0.5:
            original = None
            notes.append("The first contract price covered less than half of today's, likely an early phase, so the two aren't compared.")
        county = titlecase((r.get("county") or "").upper())
        work = titlecase((r.get("type_of_work") or "Highway work").upper())
        road = r.get("highway") or "Road work"
        limits = " to ".join(titlecase(x.strip()) for x in (r.get("contract_limits_from"), r.get("contract_limits_to")) if x)
        finished = accepted or _day(r.get("substantial_work_completed"))
        pct, used = num(r.get("percent_complete")), num(r.get("percent_time_used"))
        if pct is not None and used is not None:
            notes.append(f"TxDOT reports {pct}% of the contract paid and {used}% of allowed working days used.")
        out.append(project(
            id=f"txdot-{slug(cid)}", source="txdot", level="state",
            name=f"{road}: {work} ({county} County)",
            description=f"{work} on {road}" + (f", {limits}" if limits else "") + ".",
            category="Highways and bridges", agency="Texas Department of Transportation", sponsor="State of Texas",
            state="TX", location=f"{county} County",
            contractors=[{"name": titlecase(r["contractor"]), "role": "Prime contractor"}] if r.get("contractor") else [],
            cost={"original": original, "current": current, "spent": num(r.get("total_amount_paid_to")),
                  "basis": "One construction contract: winning bid at signing vs. contract price today. Excludes design, land and other contracts"},
            schedule={"start": _day(r.get("work_begin_date") or r.get("time_begin_date")), "actual": finished,
                      "basis": "TxDOT counts allowed working days and doesn't publish a completion date in this data"},
            stage="complete" if accepted else "closeout" if finished else "construction",
            stageLabel="Work accepted" if accepted else "Substantially complete" if finished else
                       "Contract pending" if r.get("contract_status") == "PEND" else "Active contract",
            notes=notes, sourceUrl=f"https://data.texas.gov/resource/h3h6-qwdh.json?contract_number={cid}", asOf=as_of))
    return _largest(out)


# ---------------------------------------------------------------- MTA (New York State)
MTA_IN_HOUSE = ("NEW YORK CITY TRANSIT", "LONG ISLAND RAIL", "METRO-NORTH", "METRO NORTH", "MTA ", "TRIBOROUGH")


def mta():
    details = _socrata("data.ny.gov", "9hy6-8j6t", order="project_id", select=(
        "project_id,title,stage,phase,description,agencies,asset_categories,prime_contractor,start_date,"
        "goal_completion_date,estimated_actual_completion_date,goal_project_cost,estimated_actual_project_cost"))
    budgets = defaultdict(lambda: defaultdict(lambda: [0, 0]))  # project -> month -> [budget, spent]
    for r in _socrata("data.ny.gov", "f6fd-xfps", where="task='Total'", group="project_id,update_date",
                      select="project_id,update_date,sum(current_budget) as budget,sum(expenditures) as spent",
                      order="project_id,update_date"):
        budgets[r["project_id"]][_day(r["update_date"])] = [num(r.get("budget")), num(r.get("spent"))]
    as_of = max(d for months in budgets.values() for d in months)
    out = []
    for r in details:
        original, current = num(r.get("goal_project_cost")), num(r.get("estimated_actual_project_cost"))
        goal, est = _day(r.get("goal_completion_date")), _day(r.get("estimated_actual_completion_date"))
        stage = {"Construction": "construction", "Procurement": "procurement", "Complete": "complete"}.get(r.get("stage"))
        if max(original or 0, current or 0) < MIN_COST or (stage == "complete" and (not est or est < _year_ago())):
            continue
        notes, points, spent = [], [], None
        if original and current and original < current * 0.5:
            original = None
            notes.append("The first budget was less than half of today's, likely an early phase, so the two aren't compared.")
        months = budgets.get(r["project_id"], {})
        if months:
            budget, paid = months[max(months)]
            # Only use the line-item file where it reconciles with the headline cost.
            if current and budget and abs(budget - current) <= current * 0.05:
                spent = paid
                points = [{"date": d, "cost": b, "completion": None, "note": None} for d, (b, _) in sorted(months.items()) if b]
        name = r.get("prime_contractor")
        in_house = bool(name) and name.upper().startswith(MTA_IN_HOUSE)
        if in_house:
            notes.append("MTA lists its own agency as the builder, so this is in-house work.")
        out.append(project(
            id=f"mta-{slug(r['project_id'])}", source="mta", level="state", name=r["title"],
            description=r.get("description"), category="Transit",
            agency="Metropolitan Transportation Authority", sponsor="State of New York", state="NY",
            contractors=[{"name": titlecase(name), "role": "Prime contractor"}] if name and not in_house else [],
            cost={"original": original, "current": current, "spent": spent,
                  "basis": "MTA's goal budget set at project start vs. its current estimate at completion"},
            schedule={"start": _day(r.get("start_date")), "original": goal, "current": est,
                      "actual": est if stage == "complete" else None,
                      "basis": "MTA's goal completion date set at project start vs. current estimate"},
            stage=stage, stageLabel=r.get("phase") or r.get("stage"), history=change_points(points), notes=notes,
            sourceUrl=f"https://data.ny.gov/resource/9hy6-8j6t.json?project_id={r['project_id']}", asOf=as_of))
    return _largest(out)


# ---------------------------------------------------------------- MTA capital program dashboard (New York State)
MTA_DASH_FIELDS = ("proj_num,capital_plan,loaddate,agency_name,proj_description,scope_objective,phase,original_budget,"
                   "current_budget,original_completion_yyyy,original_completion_mm,current_completion_yyyy,"
                   "current_completion_mm,percentage_complete,scope_change,mega_project")


# Accounting lines (reserves, insurance, management overhead) that aren't things being built.
MTA_OVERHEAD = re.compile(r"reserve\b|insurance|\bocip\b|support|real estate|management|force account|mentoring|engineering consultant", re.I)


def _month(year, month):
    """First of the published month. A year without a month is left blank rather than guessed."""
    y, m = str(year or ""), str(month or "")
    if not (y.isdigit() and m.isdigit() and 1990 <= int(y) <= 2060 and 1 <= int(m) <= 12):
        return None  # includes "TBD"
    return f"{int(y):04d}-{int(m):02d}-01"


def mta_dashboard():
    """The MTA's older element-level dashboard. Skips anything already covered by mta()."""
    covered = {p["id"].removeprefix("mta-") for p in mta()}
    lines = _socrata("data.ny.gov", "f6fd-xfps", select="project_id,acep", group="project_id,acep",
                     order="project_id,acep")
    skip = {r.get("acep") for r in lines if r["project_id"] in covered}
    latest = _socrata("data.ny.gov", "ehz8-ag3n", select="max(loaddate) as d")[0]["d"]
    as_of = f"{latest[:4]}-{latest[4:6]}-{latest[6:]}"
    rows = _socrata("data.ny.gov", "ehz8-ag3n", select=MTA_DASH_FIELDS, order="proj_num",
                    where=f"loaddate='{latest}' and phase in('Design','Construction','Complete')")
    out = []
    for r in rows:
        original, current = num(r.get("original_budget")) or None, num(r.get("current_budget")) or None
        planned = _month(r.get("original_completion_yyyy"), r.get("original_completion_mm"))
        now = _month(r.get("current_completion_yyyy"), r.get("current_completion_mm"))
        done = r["phase"] == "Complete"
        if MTA_OVERHEAD.search(r.get("proj_description") or "") or r["proj_num"] in skip or (current or 0) < 25_000_000 or (done and (not now or now < _year_ago())):
            continue
        notes = ["This MTA dashboard's latest quarter is " + as_of + ", so newer changes aren't shown."]
        if original and original < current * 0.5:
            original = None
            notes.append("The first approved budget was less than half of today's, likely a placeholder or early phase, so the two aren't compared.")
        if r.get("scope_change") and r["scope_change"] != "No Scope Change":
            notes.append(f"MTA flags a scope change: {r['scope_change']}.")
        if r.get("percentage_complete"):
            notes.append(f"MTA reports {num(r['percentage_complete'])}% of the budget spent.")
        name = r.get("proj_description") or r["proj_num"]
        if r.get("mega_project"):
            name = f"{r['mega_project']}: {name}"
        out.append(project(
            id=f"mta-dashboard-{slug(r['proj_num'])}", source="mta-dashboard", level="state", name=titlecase(name),
            description=r.get("scope_objective"), category="Transit",
            agency="Metropolitan Transportation Authority", sponsor=f"MTA {r.get('agency_name') or ''}".strip(), state="NY",
            cost={"original": original, "current": current,
                  "basis": "First budget approved by the MTA board for this line item vs. its current budget"},
            schedule={"original": planned, "current": now, "actual": now if done and now <= as_of else None,
                      "basis": "Original vs. current completion month (when the work is usable)"},
            stage="complete" if done else r["phase"].lower(), stageLabel=r["phase"], notes=notes,
            sourceUrl=f"https://data.ny.gov/resource/ehz8-ag3n.json?proj_num={r['proj_num']}&loaddate={latest}",
            asOf=as_of))
    return _largest(out)


# ---------------------------------------------------------------- Utah DOT contracts
UDOT_URL = "https://services.arcgis.com/pA2nEVnB6tquxgOW/arcgis/rest/services/All_Projects/FeatureServer"
# Ask only for these columns. The layer also carries staff names, emails and phone numbers.
UDOT_FIELDS = ("pin,project_id,pin_desc,pin_stat_nm,prime,orig_cntrct_amt,change_order_amt,project_value,"
               "pct_complete,est_compl_dat,fnlest_accpt_dat,substantially_complete_date,proceed_dat,"
               "current_mod_date,cnty_name,abandoned_flag")


def _arcgis(layer, **params):
    """Read every row of an ArcGIS query."""
    rows = []
    while True:
        q = {"f": "json", "returnGeometry": "false", "returnDistinctValues": "true",
             "resultOffset": len(rows)} | params
        page = json.loads(get(f"{UDOT_URL}/{layer}/query", q))
        if "error" in page:
            raise RuntimeError(page["error"])
        rows += [f["attributes"] for f in page["features"]]
        if not page.get("exceededTransferLimit"):
            return rows


def udot():
    # Newer records hold a company number instead of a name. Older records in the same layer pair the two.
    names = defaultdict(set)
    for r in _arcgis(1, where="awrdd_cntrctr_company_emp_id IS NOT NULL", outFields="awrdd_cntrctr_company_emp_id,prime"):
        n = (r["prime"] or "").strip()
        if n and not n.isdigit() and "do not use" not in n.lower():
            names[str(r["awrdd_cntrctr_company_emp_id"])].add(n)
    contracts = {}
    for layer in (0, 1):
        for r in _arcgis(layer, where=f"orig_cntrct_amt>={MIN_COST}", outFields=UDOT_FIELDS):
            contracts[r["project_id"]] = r
    out = []
    for r in contracts.values():
        start = _day(r["proceed_dat"])
        # Completion stamps dated before work began are data errors.
        finished = max((d for d in map(_day, (r["substantially_complete_date"], r["fnlest_accpt_dat"]))
                        if d and (not start or d >= start)), default=None)
        est = _day(r["est_compl_dat"])
        if est and start and est < start:
            est = None
        status = r["pin_stat_nm"]
        working = status in ("Under Construction", "Awarded")
        touched = _day(r["current_mod_date"])
        if r["abandoned_flag"] == "Y" or not touched or (finished and finished < _year_ago()):
            continue
        # Some records stay "Under Construction" for years. Require recent signs of life.
        if not finished and (status in ("Closed", "Close Out", "Contract Closed Out", "Abandoned")
                             or touched < _year_ago() or (est and est < _year_ago())):
            continue
        original = num(r["orig_cntrct_amt"])
        change = r["change_order_amt"]
        current = None if change is None else original + round(change)
        notes = []
        if current and original < current * 0.5:
            original = None
            notes.append("The first contract price covered less than half of today's, likely an early phase, so the two aren't compared.")
        if r["pct_complete"] is not None:
            notes.append(f"UDOT reports the contract {round(r['pct_complete'] * 100)}% complete.")
        total = num(r["project_value"])
        if total and total > (current or original or 0):
            notes.append(f"UDOT values the whole project, beyond this contract, at ${total / 1e6:,.0f} million.")
        prime = (r["prime"] or "").strip()
        if prime.isdigit():
            prime = names[prime].copy().pop() if len(names.get(prime, ())) == 1 else None
        county = titlecase(r["cnty_name"] or "")
        actual = finished if finished and not working else None
        out.append(project(
            id=f"udot-{r['pin']}", source="udot", level="state", name=titlecase(r["pin_desc"]),
            category="Highways and bridges", agency="Utah Department of Transportation", sponsor="State of Utah",
            state="UT", location=None if county in ("", "Various") else f"{county} County",
            contractors=[{"name": titlecase(prime), "role": "Prime contractor"}] if prime else [],
            cost={"original": original, "current": current,
                  "basis": "Main construction contract: original amount vs. original plus change orders"},
            schedule={"start": start, "current": est, "actual": actual,
                      "basis": "UDOT's estimated completion date. No original date is published"},
            stage="construction" if working else "closeout" if actual else None, stageLabel=status, notes=notes,
            sourceUrl=f"{UDOT_URL}/1/query?where=pin%3D{r['pin']}&outFields={UDOT_FIELDS}&returnGeometry=false&f=html",
            asOf=touched))
    return _largest(out)


STATE_SOURCES = {"txdot": txdot, "mta": mta, "mta-dashboard": mta_dashboard, "udot": udot}
