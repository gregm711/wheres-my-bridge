"""City, county, regional and extra federal sources. Each function returns a list of projects."""
import csv
import io
import json
import re
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date, timedelta

from common import UA, get, num, project, slug, titlecase

MIN_COST = 10_000_000
MAX_ROWS = 400


def _soda(domain, resource, **params):
    """Page through a Socrata query."""
    rows, size = [], 5_000
    while True:
        q = {f"${k}": v for k, v in params.items()} | {"$limit": size, "$offset": len(rows)}
        page = json.loads(get(f"https://{domain}/resource/{resource}.json", q))
        rows += page
        if len(page) < size:
            return rows


def _day(s):
    return s[:10] if s else None


def _recent():
    return (date.today() - timedelta(days=365)).isoformat()


def _largest(projects):
    size = lambda p: p["cost"]["current"] or p["cost"]["original"] or 0
    return sorted(projects, key=lambda p: (-size(p), p["id"]))[:MAX_ROWS]


# ---------------------------------------------------------------- Federal Permitting Dashboard
PERMITS = "data.permits.performance.gov"


def permitting():
    """Schedule here is the federal environmental review and permitting finish date, not construction.

    A project is kept only if every one of its uncancelled reviews has a final milestone with both an
    original and a current date, so the two project-level dates cover the same set of reviews.
    """
    projects = _soda(PERMITS, "mcm3-xbid", order="project_id",
                     where="project_canonical=true AND total_estimated_project_cost IS NOT NULL "
                           "AND project_field_project_status in('In Progress','Planned','Paused','Complete')",
                     select="project_id,project_title,project_field_project_status,total_estimated_project_cost,"
                            "project_field_project_lead_agency,project_field_project_lead_agency_bureau,"
                            "project_field_project_sponsor_agency,project_sector,project_field_location_state,"
                            "project_field_location_other,project_url,last_data_fetched")
    actions = defaultdict(set)
    for r in _soda(PERMITS, "mcm3-xbid", group="project_id,action_id", order="project_id,action_id",
                   where="action_status!='Cancelled'", select="project_id,action_id"):
        actions[r["project_id"]].add(r.get("action_id"))
    finals = defaultdict(list)
    for r in _soda(PERMITS, "mcm3-xbid", order="project_id,milestone_id",
                   where="action_milestone_final_milestone=true AND action_status!='Cancelled'",
                   select="project_id,action_id,milestone_id,action_milestone_na,action_milestone_baseline_target,"
                          "action_milestone_completion_target,action_milestone_completion_actual"):
        if str(r.get("action_milestone_na", "")).lower() not in ("true", "1", "yes"):
            finals[r["project_id"]].append(r)
    out = []
    for r in projects:
        cost = num(r["total_estimated_project_cost"])
        f = finals.get(r["project_id"], [])
        if not cost or cost < MIN_COST or not f or actions[r["project_id"]] - {x.get("action_id") for x in f}:
            continue
        base = [_day(x.get("action_milestone_baseline_target")) for x in f]
        now = [_day(x.get("action_milestone_completion_actual") or x.get("action_milestone_completion_target")) for x in f]
        if not all(base) or not all(now):
            continue
        original, current = max(base), max(now)
        status = r["project_field_project_status"]
        complete = status == "Complete"
        decided = all(x.get("action_milestone_completion_actual") for x in f)
        # Finished reviews on a project still listed as open (or the reverse) are not a usable finish date.
        if complete != decided or (complete and current < _recent()):
            continue
        sponsor = (r.get("project_field_project_sponsor_agency") or "").strip() or None
        notes = ["These dates are when federal environmental review and permitting finish. They are not "
                 "construction dates."]
        if (sponsor and re.search(r"\b(LLC|L\.L\.C|Inc|Corp|Corporation|Company|LP|L\.P|Limited|Ltd)\b", sponsor, re.I)
                and not re.search(r"Transit|Authority|Passenger|Amtrak|County|City of|District|Port", sponsor, re.I)):
            notes.append(f"The listed sponsor, {sponsor.rstrip('.')}, appears to be a company, so this may be privately "
                         "funded. The dashboard doesn't state funding.")
        else:
            notes.append("The dashboard doesn't state who is paying for this project.")
        if status == "Paused":
            notes.append("The dashboard lists this project's permitting as paused.")
        state = (r.get("project_field_location_state") or "").strip()
        out.append(project(
            id=f"permits-{r['project_id']}", source="permitting", level="federal", name=r["project_title"].strip(),
            category=r.get("project_sector") or "Federal permitting",
            agency=r.get("project_field_project_lead_agency_bureau") or r.get("project_field_project_lead_agency"),
            sponsor=sponsor, state=state if len(state) == 2 else None,
            location=r.get("project_field_location_other") or state or None,
            cost={"current": cost, "basis": "Estimated total project cost listed on the Permitting Dashboard. "
                                            "No original estimate is published"},
            schedule={"original": original, "current": current, "actual": current if complete else None,
                      "basis": "Federal permitting finish date, not construction: originally planned vs. "
                               "current or actual date of the last review's final decision"},
            stageLabel="Federal permitting complete" if complete else f"Federal permitting {status.lower()}",
            notes=notes, sourceUrl=(r.get("project_url") or {}).get("url")
            or f"https://{PERMITS}/resource/mcm3-xbid.json?project_id={r['project_id']}",
            asOf=_day(r["last_data_fetched"])))
    return _largest(out)


# ---------------------------------------------------------------- San Francisco general obligation bonds
def sf_bonds():
    base = "https://data.sf.gov/resource/m793-kis4.json"
    year = _soda("data.sf.gov", "m793-kis4", select="max(fiscal_year) as y")[0]["y"]
    rows = _soda("data.sf.gov", "m793-kis4", where=f"fiscal_year='{year}' AND revisedbudget>={MIN_COST}",
                 order=":id", select="bondprogram,year,component_programitem,subcomponent,managing_department,"
                                     "bondauthamount,revisedbudget,expended,originalenddate,projectedenddate,"
                                     "actualenddate,data_as_of")
    out = []
    for r in rows:
        item, sub = r.get("component_programitem") or "", r.get("subcomponent")
        if any(w in item for w in ("Oversight", "Issuance", "Program Labor", "Advisory")):
            continue  # overhead lines, not things that get built
        actual = _day(r.get("actualenddate"))
        if actual and (actual < _recent() or actual > date.today().isoformat()):
            continue
        original, current = num(r.get("bondauthamount")), num(r["revisedbudget"])
        notes = ["This is one line of a voter-approved bond program, which can cover several sites. Money from "
                 "other sources isn't included."]
        if original and original < current * 0.5:
            original = None
            notes.append("The bond amount first allocated to this line is less than half of today's budget, "
                         "so the two aren't compared.")
        key = "|".join(x or "" for x in (r["bondprogram"], r.get("year"), item, sub, r.get("managing_department")))
        query = urllib.parse.urlencode({"bondprogram": r["bondprogram"], "component_programitem": item,
                                        "fiscal_year": year})
        out.append(project(
            id=f"sfbond-{slug(key)}", source="sf-bonds", level="local",
            name=f"{r['bondprogram']}: {item}{f' - {sub}' if sub else ''} ({r.get('year')} bond)",
            description=f"Part of San Francisco's {r.get('year')} {r['bondprogram']} general obligation bond.",
            category=r["bondprogram"], agency=f"San Francisco {r.get('managing_department')}",
            sponsor="City and County of San Francisco", state="CA", location="San Francisco, CA",
            cost={"original": original, "current": current, "spent": num(r.get("expended")),
                  "basis": "Bond money only: amount originally authorized for this line vs. its revised bond budget. "
                           "Changes can be reallocations between lines"},
            schedule={"original": _day(r.get("originalenddate")),
                      "current": actual or _day(r.get("projectedenddate")), "actual": actual,
                      "basis": "Original end date for this bond line vs. projected or actual end date"},
            stage="complete" if actual else None, stageLabel="Complete" if actual else "Active bond-funded work",
            notes=notes, sourceUrl=f"{base}?{query}", asOf=_day(r["data_as_of"])))
    return _largest(out)


# ---------------------------------------------------------------- Federal IT Dashboard
ITD = "https://www.itdashboard.gov/data-feeds"
ITD_OPERATIONS = re.compile(r"O&M|operations and maintenance|operations/|operations$|sustainment|sustain\b", re.I)


def _itd_csv():
    """The Data Feeds page's own "CSV" button, for the government-wide Projects feed."""
    page = get(ITD).decode()
    token = re.search(r'name="form_build_id" value="([^"]+)"', page)[1]
    body = urllib.parse.urlencode({"domain": "it_portfolio", "it_portfolio": "projects", "agency": "000",
                                   "form_build_id": token, "form_id": "data_feeds_form", "op": "CSV"}).encode()
    with urllib.request.urlopen(urllib.request.Request(ITD, data=body, headers=UA), timeout=120) as r:
        if "Projects.csv" not in r.headers.get("content-disposition", ""):
            raise RuntimeError("IT Dashboard did not return the Projects feed")
        yield from csv.DictReader(io.TextIOWrapper(r, encoding="utf-8-sig", newline=""))


def it_dashboard():
    """Costs are in $ millions, but some agencies plainly typed dollars or thousands."""
    today, cutoff = date.today().isoformat(), _recent()
    millions = lambda s: round(float(s) * 1_000_000) if s and float(s) > 0 else None
    rows, bad = {}, set()
    for r in _itd_csv():
        if max(float(r["plannedCost"] or 0), float(r["projectedCost"] or 0)) > 1_000:
            bad.add(r["currentUII"])  # one impossible figure makes the whole investment's units suspect
        key = (r["currentUII"], r["projectId"].strip())
        if key not in rows or r["updatedTime"] > rows[key]["updatedTime"]:
            rows[key] = r
    out = []
    for (uii, pid), r in rows.items():
        end = r["actualEndDate"][:10] or None
        if end and end > today:
            end = None
        original, current = millions(r["plannedCost"]), millions(r["projectedCost"])
        status = r["projectStatus"]
        if (uii in bad or r["updatedTime"][:10] < cutoff or max(original or 0, current or 0) < MIN_COST
                or status not in ("In Progress", "Complete", "Completed") or (end and end < cutoff)
                or (status != "In Progress" and not end) or ITD_OPERATIONS.search(r["projectName"])):
            continue
        notes = []
        if original and current and original < current * 0.5:
            original = None
            notes.append("The planned cost is less than half the projected cost, which may mean it covered only "
                         "an early phase, so the two aren't compared.")
        goal = re.sub(r"\S+@\S+|\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b", "", r["projectGoal"]).strip()
        out.append(project(
            id=f"itdash-{slug(uii + '-' + pid)}", source="it-dashboard", level="federal",
            name=r["projectName"].strip(), description=f"{goal[:1000]} (Part of {r['investmentName'].strip()}.)".strip(),
            category="Federal IT", agency=r["agencyName"], sponsor=r["agencyName"],
            cost={"original": original, "current": current, "spent": millions(r["actualCost"]),
                  "basis": "Agency-reported planned cost vs. projected cost. Agencies can reset their plans"},
            schedule={"start": r["actualStartDate"][:10] or r["plannedStartDate"][:10] or None,
                      "original": r["plannedEndDate"][:10] or None,
                      "current": end or r["projectedEndDate"][:10] or None, "actual": end,
                      "basis": "Agency-reported planned end date vs. projected or actual end date"},
            stage="complete" if end else None, stageLabel="Complete" if end else "In progress",
            notes=notes, sourceUrl=ITD, asOf=r["updatedTime"][:10]))
    return _largest(out)


LOCAL_SOURCES = {"permitting": permitting, "sf-bonds": sf_bonds, "it-dashboard": it_dashboard}
