"""State DOTs: what they spend per road and bridge, and what condition those are in. Raw numbers only.

FHWA's own site often refuses automated clients, so its HTML tables are read from pinned Internet
Archive copies (same pages, fixed capture). Downloads are cached in $WMB_RAW_DIR/value-states.
"""
import csv, io, json, os, re, time, urllib.parse, zipfile
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path

from common import STATES, get

RAW = Path(os.environ.get("WMB_RAW_DIR") or Path(__file__).resolve().parent.parent / "data" / "raw") / "value-states"
DOT = "https://datahub.transportation.gov"
FHWA = "https://www.fhwa.dot.gov/"
FIN_YEARS = (2022, 2023, 2024)
TOLL_YEARS = (2022, 2023)  # SF-4B for 2024 was not retrievable
BRIDGE_CAPITAL_YEARS = (2023, 2024)
SQFT_PER_M2 = 10.7639
RPP_YEAR = "2024"
FIPS = dict(zip(
    [1, 2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33,
     34, 35, 36, 37, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 53, 54, 55, 56, 72],
    [s for s in STATES if s != "Guam"]))

WAYBACK = {  # path -> capture timestamp
    "policyinformation/statistics/2024/hm81.cfm": "20260210085013",
    "policyinformation/statistics/2022/sf4b.cfm": "20251022094249",
    "policyinformation/statistics/2023/sf4b.cfm": "20260520225834",
    "bridge/nbi/sd2025.cfm": "20261119221529",
}
# SF-4B toll facilities the state highway agency runs itself, so their roads are in HM-81: keep their spending.
AGENCY_RUN = ("Florida Turnpike", "Everglades Parkway", "I-95 Express", "Sunshine Skyway", "Pinellas Bayway",
              "SR-1 Toll Road", "Georgia 400", "UDOT Express", "Central Texas Turnpike", "Blue Water",
              "Coleman Bridge", "Powhite Parkway")


def cached(name, url):
    path = RAW / name
    if not path.exists():
        for attempt in range(4):
            try:
                time.sleep(1 + attempt * 5)
                body = get(url)
                if b"Temporarily Offline" in body[:2000]:
                    raise OSError("Internet Archive offline")
                break
            except OSError:
                if attempt == 3:
                    raise
        RAW.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
    return path.read_bytes()


def wayback_url(page):
    return f"https://web.archive.org/web/{WAYBACK[page]}id_/{FHWA}{page}"


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables, self.row, self.cell = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.tables.append([])
        elif tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = ""

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join(self.cell.split()))
            self.cell = None
        elif tag == "tr" and self.row is not None and self.tables:
            self.tables[-1].append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data


def html_tables(page):
    parser = Tables()
    parser.feed(cached(page.replace("/", "_") + ".html", wayback_url(page)).decode("utf-8", "replace"))
    return parser.tables


def val(s):
    s = (s or "").replace(",", "").strip()
    return float(s) if re.fullmatch(r"-?\d+(\.\d+)?", s) else None


def state_name(s):
    name = re.sub(r"\s*\(\d+\)", "", s).strip().replace("District Of", "District of")
    return name if name in STATES else None


def soql(name, resource, **params):
    url = f"{DOT}/resource/{resource}.json?" + urllib.parse.urlencode({"$" + k: v for k, v in params.items()} | {"$limit": 50000})
    return json.loads(cached(name + ".json", url))


def avg(values, n=None):
    values = [v for v in values if v is not None]
    return sum(values) / (n or len(values)) if values else None


def div(a, b, digits=0):
    return None if a is None or not b else (round(a / b, digits) if digits else round(a / b))


def rnd(v, digits=0):
    return None if v is None else (round(v, digits) if digits else round(v))


@lru_cache
def price_parity():
    z = zipfile.ZipFile(io.BytesIO(cached("SARPP.zip", "https://apps.bea.gov/regional/zip/SARPP.zip")))
    member = next(n for n in z.namelist() if n.startswith("SARPP_STATE") and n.endswith(".csv"))
    rows = csv.DictReader(io.StringIO(z.read(member).decode("latin-1")))
    return {r["GeoName"].strip(" *"): float(r[RPP_YEAR]) for r in rows if r.get("LineCode") == "1"}


def road_miles():
    """HM-81: roads owned by the state highway agency. Rural, urban and combined blocks."""
    out, published, territories = {}, None, 0
    for r in html_tables("policyinformation/statistics/2024/hm81.cfm")[0]:
        if r and r[0] == "Grand Total":
            published = val(r[16])
        name = state_name(r[0]) if r else None
        if not name:
            continue
        if len(r) != 22:  # state, then rural / urban / total blocks of: miles, lane-miles, DVMT, AADT per lane, 3 shares
            raise ValueError("unexpected HM-81 layout")
        v = [val(c) for c in r[1:]]
        lane_miles = v[15]
        out[name] = {
            "centerline_miles": v[14], "lane_miles": lane_miles, "daily_vmt": v[16] * 1000,  # published in thousands
            "urban_lane_miles_share_pct": rnd(100 * (v[8] or 0) / lane_miles, 1),
            "state_share_of_all_public_lane_miles_pct": v[19],
        }
        if name == "Puerto Rico":
            territories += lane_miles
    check_road_miles(out, published, territories)
    return out


def check_road_miles(miles, published_lane_miles, territories):
    """Fail loudly on a shifted column or wrong row. The published grand total includes Puerto Rico."""
    bad = []
    for name, m in miles.items():
        if not 0 <= m["urban_lane_miles_share_pct"] <= 100:
            bad.append(f"{name}: urban share {m['urban_lane_miles_share_pct']}%")
        if m["lane_miles"] < 2 * m["centerline_miles"] * 0.95:
            bad.append(f"{name}: {m['lane_miles']} lane-miles on {m['centerline_miles']} centerline miles")
        if m["lane_miles"] <= 1000 and STATES[name] not in ("DC", "DE", "HI", "RI"):
            bad.append(f"{name}: only {m['lane_miles']} lane-miles")
    states = [s for s in STATES if s not in ("Puerto Rico", "Guam")]
    bad += [f"{s}: missing from HM-81" for s in states if s not in miles]
    total = sum(m["lane_miles"] for m in miles.values())
    if not published_lane_miles or abs(total / published_lane_miles - 1) > 0.03:
        bad.append(f"lane-miles sum {total} (of which Puerto Rico {territories}) vs published {published_lane_miles}")
    if bad:
        raise ValueError("HM-81 failed sanity checks: " + "; ".join(bad))


def toll_authority_spending():
    """SF-4B capital, maintenance and administration of toll facilities the highway agency does not run (dollars, yearly mean)."""
    out = {}
    for year in TOLL_YEARS:
        state = None
        for r in html_tables(f"policyinformation/statistics/{year}/sf4b.cfm")[0]:
            if len(r) == 13:
                if r[0] == "Summary":
                    break
                state, r = state_name(r[0]), r[1:]
            if len(r) != 12 or not state or r[0] == "Total" or any(k in r[0] for k in AGENCY_RUN):
                continue
            row = out.setdefault(state, [0, 0, 0])
            for i, col in enumerate((1, 2, 4)):
                row[i] += (val(r[col]) or 0) * 1000 / len(TOLL_YEARS)
    return out


def finance():
    """Three-year mean dollars for state-administered highways (SF-4C; SF-2 for DC and all-purpose totals)."""
    where = f"year in({','.join(repr(str(y)) for y in FIN_YEARS)})"
    by = {}
    for r in soql("sf4c", "tjcx-g994", select="state,year,funding_area,improvement_type,expenditures", where=where):
        dollars = float(r.get("expenditures") or 0) * 1000  # published in thousands
        area, kind = r["funding_area"], r["improvement_type"]
        keys = []
        if area == "Capital Outlays":
            keys = ["capital"]
        elif area == "Maintenance":
            keys = ["maintenance", "physical_maintenance"]
        elif area == "Highway and Traffic Services" and kind != "Toll Facility Collection Expenses":
            keys = ["maintenance"] + (["snow_ice"] if kind == "Snow and Ice Removal" else [])
        elif area == "Administration and Research":
            keys = ["admin"]
        for k in keys:
            d = by.setdefault(r["state"], {})
            d[k] = d.get(k, 0) + dollars / len(FIN_YEARS)
    sf2_names = {"Capital Outlay-State Administered Highways": "capital",
                 "Maintenance and Services-State Administered Highways": "maintenance",
                 "Administration, Research, and Planning": "admin"}
    for r in soql("sf2", "255k-mnvp", select="state,year,disbursements,dollars", where=where):
        state, item, dollars = r["state"], r["disbursements"], float(r.get("dollars") or 0) / len(FIN_YEARS)
        d = by.setdefault(state, {})
        if not item.startswith("End-of-Year") and "Refunding" not in item:
            d["all"] = d.get("all", 0) + dollars
        if state == "District of Columbia":  # DC books its own streets as "local roads", all of them in HM-81
            key = sf2_names.get(item.replace("Local Roads and Streets", "State Administered Highways"))
            if key:
                d[key] = d.get(key, 0) + dollars
    return by


def pavement():
    """HPMS 2024 sections owned by the state highway agency on the National Highway System, by IRI."""
    rows = soql(
        "hpms2024_iri_state_nhs", "42um-tgh5",
        select="stateid,sum(case(iri>0 AND iri<95,sectionlength,true,0)) as good,"
               "sum(case(iri>=95 AND iri<=170,sectionlength,true,0)) as fair,"
               "sum(case(iri>170,sectionlength,true,0)) as poor,sum(sectionlength) as total",
        where="ownership='1' AND nhs is not null AND nhs!='0'", group="stateid")
    out = {}
    for r in rows:
        good, fair, poor, total = (float(r.get(k) or 0) for k in ("good", "fair", "poor", "total"))
        measured = good + fair + poor
        if measured:
            out[FIPS.get(int(r["stateid"]))] = {
                "pavement_good_pct": rnd(100 * good / measured, 1), "pavement_fair_pct": rnd(100 * fair / measured, 1),
                "pavement_poor_pct": rnd(100 * poor / measured, 1), "pavement_miles_measured": rnd(measured),
                "pavement_measured_coverage_pct": rnd(100 * measured / total, 1),
            }
    return out


def team(name, metrics, urls):
    return {"name": name, "state": STATES[name], "metrics": metrics, "sourceUrls": urls}


def state_roads():
    miles, fin, toll, iri, rpp = road_miles(), finance(), toll_authority_spending(), pavement(), price_parity()
    urls = [wayback_url("policyinformation/statistics/2024/hm81.cfm"), f"{DOT}/d/tjcx-g994", f"{DOT}/d/255k-mnvp",
            wayback_url("policyinformation/statistics/2023/sf4b.cfm"), f"{DOT}/d/42um-tgh5"]
    teams = []
    for name in STATES:
        m, f = miles.get(name), fin.get(name)
        if not m or not f or "capital" not in f:
            continue
        cut = toll.get(name, [0, 0, 0])
        sha = {k: f[k] - cut[i] for i, k in enumerate(("capital", "maintenance", "admin"))}
        total, total_incl = sum(sha.values()), sum(f[k] for k in sha)
        lm, price = m["lane_miles"], rpp.get(name)
        metrics = {
            "agency_capital_outlay_usd_3yr_avg": rnd(sha["capital"]),
            "agency_maintenance_services_usd_3yr_avg": rnd(sha["maintenance"]),
            "agency_admin_usd_3yr_avg": rnd(sha["admin"]),
            "agency_road_spending_usd_3yr_avg": rnd(total),
            "toll_authority_spending_removed_usd": rnd(sum(cut)),
            "road_spending_incl_toll_authorities_usd_3yr_avg": rnd(total_incl),
            "physical_maintenance_incl_toll_usd_3yr_avg": rnd(f.get("physical_maintenance")),
            "snow_ice_usd_3yr_avg": rnd(f.get("snow_ice")),
            "all_state_highway_disbursements_usd_3yr_avg": rnd(f.get("all")),
            **m,
            "daily_vmt_per_lane_mile": div(m["daily_vmt"], lm),
            "agency_road_spending_per_lane_mile_usd": div(total, lm),
            "capital_outlay_per_lane_mile_usd": div(sha["capital"], lm),
            "maintenance_services_per_lane_mile_usd": div(sha["maintenance"], lm),
            "admin_per_lane_mile_usd": div(sha["admin"], lm),
            "road_spending_incl_toll_authorities_per_lane_mile_usd": div(total_incl, lm),
            "agency_road_spending_per_lane_mile_price_adjusted_usd": div(total, lm * price / 100 if price else None),
            "admin_share_of_road_spending_pct": rnd(100 * sha["admin"] / total, 1),
            "regional_price_parity": price,
            **(iri.get(name) or dict.fromkeys(("pavement_good_pct", "pavement_fair_pct", "pavement_poor_pct",
                                              "pavement_miles_measured", "pavement_measured_coverage_pct"))),
        }
        teams.append(team(name, metrics, urls))
    return {
        "key": "state-roads", "level": "state", "year": "2024", "teams": teams,
        "sources": [
            {"name": "FHWA Highway Statistics SF-4C, disbursements for state-administered highways by function (2022-2024 mean)", "url": f"{DOT}/d/tjcx-g994", "year": "2022-2024"},
            {"name": "FHWA Highway Statistics SF-2, state disbursements for highways (DC and all-purpose totals)", "url": f"{DOT}/d/255k-mnvp", "year": "2022-2024"},
            {"name": "FHWA Highway Statistics SF-4B, state toll facility disbursements (2022-2023 mean, subtracted)", "url": wayback_url("policyinformation/statistics/2023/sf4b.cfm"), "year": "2022-2023"},
            {"name": "FHWA Highway Statistics HM-81, state highway agency-owned miles, lane-miles and daily travel", "url": wayback_url("policyinformation/statistics/2024/hm81.cfm"), "year": "2024"},
            {"name": "FHWA HPMS spatial data, all sections (IRI; state-owned National Highway System)", "url": f"{DOT}/d/42um-tgh5", "year": "2024"},
            {"name": "BEA Regional Price Parities, all items (SARPP)", "url": "https://apps.bea.gov/regional/zip/SARPP.zip", "year": RPP_YEAR},
        ],
        "notes": [
            "States own very different shares of their roads: VA, NC, WV and DE run most local roads, others mostly run busy highways. Compare with the state share, urban share and traffic columns.",
            "Toll authority spending is removed because HM-81 excludes their roads; toll roads the highway agency runs itself (such as Florida's Turnpike) stay in. The split is approximate.",
            "Capital spending is lumpy, so money is a 2022-2024 average; it can include work on interstates, bridges and large expansions, not just upkeep.",
            "Lane-miles include local-type roads assumed to have two lanes; daily travel leaves out local roads and rural minor collectors, understating traffic in states that own many of them.",
            "Pavement is roughness (IRI) only: good under 95, poor over 170 inches per mile. City street miles ride rougher, and states measure with different equipment and dates.",
            "Snow and ice, soils, terrain and land prices differ by state; price parity covers consumer prices, not construction costs.",
            "DC's figures come from SF-2 (including what it books as local roads), so it has no physical-maintenance or snow split.",
            "States code spending differently: Alabama reports very little maintenance (apparently booked elsewhere) and New York no snow removal, so compare total spending before its parts.",
        ],
    }


def unit_costs():
    """FHWA replacement unit cost ($/sq ft): first table is NHS bridges, second is non-NHS."""
    out = {}
    tables = html_tables("bridge/nbi/sd2025.cfm")
    rows = [r for t in tables for r in t]
    system = None
    for r in rows:
        if r and r[0] == "State":
            head = r[1]
            system = "nhs" if "POOR NHS Bridges" in head else "non_nhs" if "POOR Non-NHS" in head else None
        name = state_name(r[0]) if r else None
        if name and system and len(r) == 9:
            years = [val(c) for c in r[3:6]]
            d = out.setdefault(name, {})
            for year, cost in zip((2023, 2024, 2025), years):
                d[f"{system}_replacement_cost_per_sqft_{year}_usd"] = cost
            d[f"{system}_replacement_cost_per_sqft_3yr_avg_usd"] = rnd(avg(years))
            d[f"{system}_replacement_cost_years_reported"] = sum(y is not None for y in years)
    return out


def bridge_inventory():
    """NBI 2025, bridges owned by the state highway agency (owner code 1), route-carried records."""
    rows = soql(
        "nbi2025_state_owned", "pced-83j4",
        select="state_code_001,bridge_condition,count(*) as n,sum(deck_area) as area",
        where="year='2025' AND owner_022='1' AND record_type_005a='1'", group="state_code_001,bridge_condition")
    out = {}
    for r in rows:
        name = FIPS.get(int(r["state_code_001"]))
        d = out.setdefault(name, {})
        d[r.get("bridge_condition") or "N"] = (int(r["n"]), float(r.get("area") or 0) * SQFT_PER_M2)
    return out


def bridge_capital():
    """SF-12A: capital outlay coded to bridge work, yearly mean in dollars."""
    rows = soql("sf12a_bridge", "8fik-yer7", select="state,year,sum(outlays) as s",
                where="category like 'Bridge%'", group="state,year")
    out = {}
    for r in rows:
        if int(r["year"]) in BRIDGE_CAPITAL_YEARS:
            out.setdefault(r["state"], []).append(float(r["s"]))
    return {k: sum(v) / len(BRIDGE_CAPITAL_YEARS) for k, v in out.items() if len(v) == len(BRIDGE_CAPITAL_YEARS)}


def state_bridges():
    inv, costs, capital, rpp = bridge_inventory(), unit_costs(), bridge_capital(), price_parity()
    urls = [f"{DOT}/d/pced-83j4", wayback_url("bridge/nbi/sd2025.cfm"), f"{DOT}/d/8fik-yer7"]
    teams = []
    for name in STATES:
        by = inv.get(name)
        if not by:
            continue
        count = sum(n for n, _ in by.values())
        area = sum(a for _, a in by.values())
        rated_area = sum(by.get(c, (0, 0))[1] for c in "GFP")
        metrics = {"bridges": count, "deck_area_sqft": rnd(area)}
        for code, label in (("G", "good"), ("F", "fair"), ("P", "poor")):
            n, a = by.get(code, (0, 0))
            metrics |= {f"{label}_bridges": n, f"{label}_deck_area_sqft": rnd(a),
                        f"{label}_deck_area_pct": rnd(100 * a / rated_area, 1) if rated_area else None}
        cap, price, cost = capital.get(name), rpp.get(name), costs.get(name, {})
        metrics |= {
            "bridge_capital_outlay_usd_2yr_avg": rnd(cap),
            "bridge_capital_outlay_per_deck_sqft_usd": div(cap, area, 2),
            **cost,
            "regional_price_parity": price,
            "nhs_replacement_cost_per_sqft_price_adjusted_usd":
                div(cost.get("nhs_replacement_cost_per_sqft_3yr_avg_usd"), price / 100 if price else None),
        }
        teams.append(team(name, metrics, urls))
    return {
        "key": "state-bridges", "level": "state", "year": "2025", "teams": teams,
        "sources": [
            {"name": "National Bridge Inventory 2025 (USDOT datahub), state highway agency-owned bridges", "url": f"{DOT}/d/pced-83j4", "year": "2025"},
            {"name": "FHWA Bridge Replacement Unit Costs 2025 (costs for 2023, 2024, 2025), NHS and non-NHS", "url": wayback_url("bridge/nbi/sd2025.cfm"), "year": "2023-2025"},
            {"name": "FHWA Highway Statistics SF-12A, state highway agency capital outlay, bridge categories", "url": f"{DOT}/d/8fik-yer7", "year": "2023-2024"},
            {"name": "BEA Regional Price Parities, all items (SARPP)", "url": "https://apps.bea.gov/regional/zip/SARPP.zip", "year": RPP_YEAR},
        ],
        "notes": [
            "Replacement unit costs are self-reported by each state and cover different things (some include approaches, demolition or traffic control); many states skip years, and a few bridges can swing a state's figure.",
            "Condition covers bridges and culverts coded as state highway agency-owned; toll authority, county and city bridges are excluded.",
            "Bridge capital spending is what states code to bridge categories: engineering, right-of-way and bridge work inside road projects are often elsewhere, and it can include toll facilities.",
            "Poor condition reflects age, climate, salt and water crossings as much as management. Very large signature bridges dominate deck area in some states.",
        ],
    }


VALUE_SOURCES = {"state-roads": state_roads, "state-bridges": state_bridges}
