"""Shared shape and derivations. Every number keeps a plain-English `basis`."""
import re, urllib.parse, urllib.request, json
from datetime import date, datetime

UA = {"User-Agent": "Mozilla/5.0 (compatible; wheres-my-bridge)"}
STATES = dict(zip(
    "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,District of Columbia,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming,Puerto Rico,Guam".split(","),
    "AL,AK,AZ,AR,CA,CO,CT,DE,DC,FL,GA,HI,ID,IL,IN,IA,KS,KY,LA,ME,MD,MA,MI,MN,MS,MO,MT,NE,NV,NH,NJ,NM,NY,NC,ND,OH,OK,OR,PA,RI,SC,SD,TN,TX,UT,VT,VA,WA,WV,WI,WY,PR,GU".split(",")))
STAGES = ["planning", "design", "procurement", "construction", "closeout", "complete"]
OVER_BUDGET_PCT = 5
LATE_DAYS = 90


def get(url, params=None):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def soda(resource, **params):
    """Read every row of a Socrata query."""
    rows, size = [], 10_000
    while True:
        q = {f"${k}": v for k, v in params.items()} | {"$limit": size, "$offset": len(rows)}
        page = json.loads(get(f"https://data.cityofnewyork.us/resource/{resource}.json", q))
        rows += page
        if len(page) < size:
            return rows


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def num(s):
    s = re.sub(r"[^0-9.eE+-]", "", str(s or ""))
    return round(float(s)) if s else None


def month_year(s):
    s = (s or "").strip()
    return datetime.strptime(s, "%b-%Y").date().isoformat() if s else None


ACRONYMS = set("US USA VA AFB JV NEC FCI LPOE NIH NGA MCON FY II III IV DC BRT LRT CSO WRRF WWTP HVAC DOE EAA CEPP SOO USACE GSA FBI NASA USCG ECB EPT BBT RGV DRT TCA YUM MTA FFGA NY NJ BIN NWS FDA CDC ESA SR LLC DE WPCP WM DCAS LIRR PCL BL DOHMH PHL SI GI SEQ KEC BAT NRL KC EPAA WV DB PDX".split())
SMALL = set("a an and at by for from in of on or the to with".split())


def titlecase(s):
    """Tame ALL-CAPS government descriptions without touching mixed-case text."""
    if s != s.upper():
        return s
    out = []
    for i, w in enumerate(s.split()):
        bare = re.sub(r"[^A-Z0-9]", "", w)
        if bare in ACRONYMS or re.search(r"\d", bare):
            out.append(w)
        elif w.lower() in SMALL and i:
            out.append(w.lower())
        else:
            out.append(re.sub(r"[A-Z]+('[A-Z]+)?", lambda m: m[0].capitalize(), w))
    text = " ".join(out)
    text = re.sub(r"\(([A-Z][A-Za-z&/\-]{1,7})\)", lambda m: m[0].upper(), text)  # (Awsp) -> (AWSP)
    return re.sub(r", ([A-Z][a-z])\b(?=[.,]|$)", lambda m: ", " + m[1].upper() if m[1].upper() in STATES.values() else m[0], text)


def project(**kw):
    p = {
        "id": None, "source": None, "level": None, "name": None, "description": None,
        "category": None, "agency": None, "sponsor": None, "state": None, "location": None,
        "contractors": [],
        "cost": {"original": None, "current": None, "spent": None, "federal": None, "basis": None},
        "schedule": {"start": None, "original": None, "current": None, "actual": None, "basis": None},
        "stage": None, "stageLabel": None, "rating": None,
        "history": [], "notes": [], "sourceUrl": None, "asOf": None,
    }
    for k, v in kw.items():
        if k not in p:
            raise KeyError(k)
        p[k] = {**p[k], **v} if isinstance(p[k], dict) else v
    return p


def derive(p, today=None):
    """Compute deltas, flags and headline status only from published numbers."""
    today = today or date.today()
    c, s = p["cost"], p["schedule"]
    pct = days = None
    if c["original"] and c["current"]:
        pct = round((c["current"] - c["original"]) / c["original"] * 100, 1)
    end = s["actual"] or s["current"]
    if s["original"] and end:
        days = (date.fromisoformat(end) - date.fromisoformat(s["original"])).days
    p["costChangePct"], p["delayDays"] = pct, days
    p["spentPct"] = round(c["spent"] / c["current"] * 100, 1) if c["spent"] is not None and c["current"] else None

    flags = []
    if pct is not None and pct >= OVER_BUDGET_PCT:
        flags.append("cost_up")
    if days is not None and days >= LATE_DAYS:
        flags.append("late")
    done = p["stage"] in ("closeout", "complete") or bool(s["actual"])
    # A contract's end date passing is normal; a project's completion date passing unreported is not.
    # Judge that as of the day the data was taken, so an old file doesn't make an agency look silent.
    taken = min(p["asOf"] or today.isoformat(), today.isoformat())
    if p["source"] != "usaspending-contracts" and not done and s["current"] and s["current"] < taken:
        flags.append("date_passed")
    p["flags"] = flags

    if p["rating"] == "Red" or {"cost_up", "late"} <= set(flags):
        p["status"] = "off_track"
    elif "date_passed" in flags:
        p["status"] = "gone_quiet"
    elif flags or p["rating"] == "Yellow":
        p["status"] = "slipping"
    elif p["rating"] != "Green" and (pct is None or days is None):
        p["status"] = "no_baseline"  # good news on one number isn't enough to say "on track"
    else:
        p["status"] = "on_track"

    have = {
        "originalBudget": c["original"] is not None, "currentCost": c["current"] is not None,
        "contractors": bool(p["contractors"]), "deadline": bool(end),
        "progress": bool(p["stage"] or p["rating"] or p["spentPct"] is not None),
    }
    p["disclosure"] = {**have, "score": sum(have.values())}
    return p


def change_points(points):
    """Keep only the entries where cost or completion actually moved."""
    out = []
    for h in points:
        if not out or any(h.get(k) != out[-1].get(k) for k in ("cost", "completion", "rating")):
            out.append(h)
    return out
