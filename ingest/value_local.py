"""Output and quality per dollar for local governments and transit/airport authorities.

Raw numbers and per-unit numbers only; scoring happens elsewhere. NTD is fetched live. The FTA and
FAA sites only work in a browser, so those tables are read from data/manual/.
"""
import json, os, re, time, urllib.parse
from collections import defaultdict
from pathlib import Path

from common import get, num

MANUAL = Path(__file__).resolve().parent.parent / "data" / "manual"
RAW = Path(os.environ.get("WMB_RAW_DIR", Path(__file__).resolve().parent.parent / "data" / "raw"))
NTD = "https://datahub.transportation.gov"
NTD_YEAR, PRIOR_YEAR = 2025, 2024
METRICS_ID, CAPITAL_ID = "ekg5-frzt", "fphd-jyyj"
BUS_MODES = ("MB", "RB", "CB")
RAIL_MODES = {"HR": "heavy rail", "LR": "light rail", "SR": "streetcar"}
MIN_VEHICLES = {"bus": 100, "HR": 1, "LR": 10, "SR": 10}
# column -> FTA's quality-flag column for it (W = waiver, Q = questionable)
FIELDS = {
    "total_operating_expenses": "total_operating_expenses_1",
    "vehicle_revenue_hours": "vehicle_revenue_hours_1",
    "vehicle_revenue_miles": "vehicle_revenue_miles_1",
    "unlinked_passenger_trips": "unlinked_passenger_trips_1",
    "passenger_miles": "passenger_miles_questionable",
    "fare_revenues_earned": "fare_revenues_earned_1",
}

# NTD ID -> public name (and city where NTD lists a suburb or back office)
NAMES = {
    "00001": "King County Metro", "00002": "Spokane Transit", "00003": "Pierce Transit",
    "00008": "TriMet", "00029": "Community Transit", "00040": "Sound Transit",
    "00058": "Portland Streetcar", "10001": "RIPTA", "10003": "MBTA", "10008": "PVTA",
    "10048": "CTtransit Hartford", "10055": "CTtransit New Haven", "20002": "CDTA",
    "20004": "NFTA Metro", "20008": "MTA New York City Transit", "20018": "Centro",
    "20072": "Suffolk County Transit", "20075": "PATCO", "20076": "Westchester Bee-Line",
    "20080": "NJ Transit", "20098": "PATH", "20099": "Staten Island Railway",
    "20113": "RTS Rochester", "20188": "MTA Bus Company", "20206": "NICE Bus (Nassau County)",
    "30006": "GRTC", "30019": "SEPTA", "30022": "Pittsburgh Regional Transit",
    "30030": "Washington Metro (WMATA)", "30034": "Maryland MTA", "30051": "Ride On",
    "30068": "Fairfax Connector", "30070": "OmniRide", "30075": "DART First State",
    "30083": "Hampton Roads Transit", "40004": "WeGo Public Transit", "40008": "Charlotte (CATS)",
    "40018": "TARC", "40022": "MARTA", "40027": "PSTA", "40029": "Broward County Transit",
    "40032": "Votran", "40034": "Miami-Dade Transit", "40035": "LYNX",
    "40037": "Palm Tran", "40040": "Jacksonville (JTA)", "40041": "HART (Tampa)",
    "40094": "Tren Urbano (Puerto Rico ATI)", "50005": "Metro Transit (Madison)",
    "50008": "Milwaukee County Transit", "50010": "Akron METRO", "50012": "Cincinnati Metro",
    "50015": "Greater Cleveland RTA", "50016": "COTA", "50027": "Metro Transit (Twin Cities)",
    "50031": "SMART", "50033": "The Rapid", "50050": "IndyGo",
    "50060": "Champaign-Urbana MTD", "50066": "Chicago Transit Authority", "50113": "Pace",
    "50119": "Detroit DOT", "50519": "MVTA", "60006": "Sun Metro", "60007": "Trinity Metro",
    "60008": "Houston METRO", "60011": "VIA", "60032": "New Orleans RTA",
    "60048": "CapMetro", "60056": "DART", "70005": "KCATA", "70006": "Metro St. Louis",
    "80001": "Utah Transit Authority", "80006": "RTD Denver", "90002": "Honolulu DTS",
    "90003": "BART", "90008": "Big Blue Bus", "90009": "SamTrans", "90013": "VTA",
    "90014": "AC Transit", "90015": "SF Muni", "90019": "SacRT",
    "90023": "Long Beach Transit", "90026": "San Diego MTS", "90027": "Fresno FAX",
    "90029": "Omnitrans", "90030": "North County Transit District",
    "90031": "Riverside Transit Agency", "90032": "Valley Metro (City of Phoenix buses)",
    "90033": "Sun Tran", "90036": "OCTA", "90045": "RTC Southern Nevada",
    "90136": "Valley Metro (regional buses)", "90146": "Foothill Transit",
    "90147": "LADOT", "90154": "LA Metro", "90209": "Valley Metro Rail",
}
CITIES = {"20008": "New York", "20099": "New York", "90003": "Oakland", "40004": "Nashville",
          "50031": "Detroit", "90146": "West Covina"}
AGENCY_NOTES = {
    "50060": "University town: student riders paid for partly through university fees.",
    "90147": "City service run largely by contractors; short downtown routes.",
    "30070": "Mostly long commuter runs, so trips per hour are low by design.",
    "40094": "Puerto Rico; check FTA quality flags.",
    "90002": "Rail line opened in stages from mid-2023 and is still partial, so rail costs per rider are very high.",
}


def _fetch(resource, name, **params):
    """Every row of a datahub.transportation.gov query (common.soda is tied to NYC's portal)."""
    rows, size = [], 10_000
    while True:
        page = json.loads(get(f"{NTD}/resource/{resource}.json", params | {"$limit": size, "$offset": len(rows), "$order": ":id"}))
        time.sleep(1)
        rows += page
        if len(page) < size:
            break
    if RAW.is_dir():
        out = RAW / "value-local"
        out.mkdir(exist_ok=True)
        (out / f"{name}.json").write_text(json.dumps(rows))
    return rows


def _div(a, b, places=2):
    return round(a / b, places) if a is not None and b else None


def _total(rows, field):
    """A partial sum would look like efficiency, so any missing part makes the total missing."""
    values = [num(r.get(field)) for r in rows]
    return None if not values or None in values else sum(values)


def _ntd(bucket_of):
    """{(bucket, ntd_id): rows} for full reporters."""
    groups = defaultdict(list)
    for r in _fetch(METRICS_ID, f"metrics{NTD_YEAR}", report_year=NTD_YEAR):
        bucket = bucket_of(r["mode"])
        # A row with no service is fare money for runs another agency buys and reports; it would inflate farebox share.
        ran = num(r.get("total_operating_expenses")) or num(r.get("vehicle_revenue_hours"))
        if bucket and ran and r["reporter_type"] == "Full Reporter":
            groups[bucket, r["ntd_id"]].append(r)
    return groups


def _ntd_teams(bucket_of):
    groups = _ntd(bucket_of)
    prior, capital = defaultdict(int), defaultdict(int)
    for r in _fetch(METRICS_ID, f"metrics{PRIOR_YEAR}", report_year=PRIOR_YEAR):
        if bucket_of(r["mode"]):
            prior[bucket_of(r["mode"]), r["ntd_id"]] += num(r.get("vehicle_revenue_hours")) or 0
    for r in _fetch(CAPITAL_ID, f"capital{NTD_YEAR}", report_year=NTD_YEAR):
        if bucket_of(r["modecd"]):
            capital[bucket_of(r["modecd"]), r["ntd_id"]] += num(r.get("total")) or 0

    teams = []
    for (bucket, ntd_id), rows in groups.items():
        vehicles = _total(rows, "mode_voms") or 0
        if vehicles < MIN_VEHICLES[bucket]:
            continue
        v = {f: _total(rows, f) for f in FIELDS}
        opex, hours, miles = v["total_operating_expenses"], v["vehicle_revenue_hours"], v["vehicle_revenue_miles"]
        trips, pmiles, fares = v["unlinked_passenger_trips"], v["passenger_miles"], v["fare_revenues_earned"]
        share = lambda keep: _div(sum(num(r.get("vehicle_revenue_hours")) or 0 for r in rows if keep(r)), hours, 3)
        flags = [f"FTA marks {f} as {'/'.join(sorted(bad))} (Q = questionable, W = waiver)"
                 for f, col in FIELDS.items() if (bad := {r[col] for r in rows if r.get(col)})]
        change = _div(hours - prior[bucket, ntd_id], prior[bucket, ntd_id], 3) if hours and prior.get((bucket, ntd_id)) else None
        if change is not None and abs(change) >= 0.15:
            flags.append(f"Revenue hours changed {change:+.0%} from {PRIOR_YEAR}; possible restructure or partial year")
        if ntd_id in AGENCY_NOTES:
            flags.append(AGENCY_NOTES[ntd_id])
        metrics = {
            "operatingExpenseUsd": opex, "vehicleRevenueHours": hours, "vehicleRevenueMiles": miles,
            "unlinkedPassengerTrips": trips, "passengerMiles": pmiles, "fareRevenueUsd": fares,
            "vehiclesInMaxService": vehicles,
            "capitalSpendingUsd": capital.get((bucket, ntd_id)),
            "operatingCostPerRevenueHourUsd": _div(opex, hours),
            "tripsPerRevenueHour": _div(trips, hours),
            "operatingCostPerTripUsd": _div(opex, trips),
            "operatingCostPerPassengerMileUsd": _div(opex, pmiles),
            "fareboxRecoveryShare": _div(fares, opex, 4),
            "averageRevenueSpeedMph": _div(miles, hours),
            "purchasedServiceShareOfHours": share(lambda r: r["type_of_service"] != "DO"),
        }
        if bucket == "bus":
            metrics["commuterBusShareOfHours"] = share(lambda r: r["mode"] == "CB")
        query = urllib.parse.urlencode({"ntd_id": ntd_id, "report_year": NTD_YEAR})
        team = {
            "name": NAMES.get(ntd_id, rows[0]["agency"]), "city": CITIES.get(ntd_id, rows[0]["city"]),
            "state": rows[0]["state"], "ntdId": ntd_id, "mode": "bus" if bucket == "bus" else RAIL_MODES[bucket],
            "metrics": metrics, "flags": flags, "sourceUrls": [f"{NTD}/resource/{METRICS_ID}.json?{query}"],
        }
        if metrics["capitalSpendingUsd"] is not None:
            team["sourceUrls"].append(f"{NTD}/resource/{CAPITAL_ID}.json?{query}")
        teams.append(team)
    return sorted(teams, key=lambda t: (t["mode"], t["name"]))


def _league(key, year, teams, sources, notes):
    return {"key": key, "level": "local", "year": str(year), "teams": teams, "sources": sources, "notes": notes}


NTD_SOURCES = [
    {"name": "FTA National Transit Database, Annual Data: Metrics (public domain)", "url": f"{NTD}/d/{METRICS_ID}", "year": str(NTD_YEAR)},
    {"name": "FTA National Transit Database, Annual Data: Capital Expenses by Capital Use (public domain)", "url": f"{NTD}/d/{CAPITAL_ID}", "year": str(NTD_YEAR)},
]
NTD_NOTES = [
    "Each agency's own fiscal year ending in 2025; the years do not all line up.",
    "Costs are not adjusted for local wages or prices.",
    "Capital spending is lumpy (one new garage or fleet order moves it a lot) and is not in cost per trip.",
    "A 'trip' is each boarding, so systems that require transfers count more trips.",
    "Passenger miles are estimated from samples; fare policy (free or discounted rides) moves farebox share.",
]


def city_buses():
    return _league("city-buses", NTD_YEAR, _ntd_teams(lambda m: "bus" if m in BUS_MODES else None), NTD_SOURCES, NTD_NOTES + [
        "Fixed-route bus, rapid bus and commuter bus, run directly or by contractors. No paratransit, vanpool or trolleybus "
        "(so SF Muni and King County Metro totals leave out their electric trolleybuses).",
        "Full reporters with at least 100 buses in peak service.",
        "Commuter bus (long express runs) lowers trips per hour and cost per passenger mile; see commuterBusShareOfHours.",
        "Some regions split service between agencies (New York, Phoenix, Connecticut, Los Angeles).",
    ])


def city_rail():
    return _league("city-rail", NTD_YEAR, _ntd_teams(lambda m: m if m in RAIL_MODES else None), NTD_SOURCES, NTD_NOTES + [
        "Compare only within the same mode. Heavy rail, light rail and streetcar are separate rows.",
        "Commuter rail, hybrid rail, monorail and cable cars are left out.",
        "Rail vehicle revenue hours and miles count each car, not each train, so long trains look cheaper per hour.",
        "SEPTA's trolleys are reported as streetcar although they run partly in a subway.",
    ])


def _table(pattern):
    lines = [l for l in sorted(MANUAL.glob(pattern))[-1].read_text().splitlines() if l and not l.startswith("#")]
    head = lines[0].split("|")
    return [dict(zip(head, l.split("|"), strict=True)) for l in lines[1:]]


def rail_construction():
    teams = []
    for r in _table("fta-rail-profiles-*.txt"):
        f = lambda k: float(r[k]) if r[k] else None
        miles, tunnel, superseded = f("routeMiles"), f("tunnelShare"), r["superseded"] == "yes"
        cost = round(f("costMillions") * 1e6) if r["costMillions"] else None
        finance = round(f("financeMillions") * 1e6) if r["financeMillions"] else None
        usable = None if superseded else cost
        alignment = None if tunnel is None else "mostly tunnel" if tunnel >= 0.5 else "surface or elevated" if tunnel < 0.1 else "mixed"
        if r["projectId"] == "grant-ca-2016-046":
            alignment = "mostly tunnel"
        teams.append({
            "name": r["project"], "city": r["city"], "state": r["state"], "projectId": r["projectId"],
            "mode": r["mode"], "alignment": alignment, "costBasis": r["costBasis"], "asOf": r["basisDate"],
            "metrics": {
                "costUsd": cost, "financeChargesUsd": finance, "routeMiles": miles,
                "stations": int(r["stations"]) if r["stations"] else None, "tunnelShare": tunnel,
                "costPerMileUsd": round(usable / miles) if usable and miles else None,
                "costPerMileExFinanceUsd": round((usable - (finance or 0)) / miles) if usable and miles else None,
                "stationsPerMile": _div(int(r["stations"]), miles) if r["stations"] else None,
            },
            "flags": [r["note"]] if r["note"] else [],
            "sourceUrls": r["urls"].split(),
        })
    return _league("rail-construction", 2026, teams, [
        {"name": "FTA Capital Investment Grants project profiles", "url": "https://www.transit.dot.gov/CIG", "year": "2010-2026"},
        {"name": "FTA Capital Investment Grants Dashboard", "url": "https://www.transit.dot.gov/grant-programs/capital-investments/capital-investment-grant-cig-dashboard", "year": "2026"},
    ], [
        "These are planned costs, not final ones: FFGA rows are the budget when the federal grant was signed; "
        "'estimate' rows are earlier still and usually rise.",
        "Year-of-expenditure dollars from different years, not adjusted for inflation or local prices.",
        "Totals can include trains, maintenance yards, parking and finance charges; finance charges are only stated in some profiles.",
        "Tunnel, elevated and surface lines are not comparable; tunnelShare is blank where the profile does not say.",
        "Rows with a superseded budget have no cost per mile.",
        "Only projects with a federal construction grant or application. Commuter rail extensions and rebuilds of existing lines are left out "
        "(the one commuter rail tunnel is labelled).",
        "The Transit Costs Project (NYU Marron) has better as-built figures but is CC BY-NC 4.0, so it is not copied here.",
    ])


def airports():
    teams = []
    for r in _table("faa-cats-127-*.txt"):
        n = lambda k: num(r[k])
        opex, cash, passengers = n("totalOperatingExpense"), n("operatingExpenseExDepreciation"), n("enplanements")
        flags = [] if r["audited"] == "Yes" else ["Filed as not based on audited figures"]
        if n("depreciation") == 0:
            flags.append("No depreciation reported, so total operating expense is not comparable")
        if r["code"] in ("ANC", "MEM"):
            flags.append("Major cargo airport: passengers are a small part of its work")
        teams.append({
            "name": f"{r['name']} ({r['code']})", "city": r["city"], "state": r["state"], "code": r["code"], "hub": r["hub"],
            "metrics": {
                "operatingExpenseUsd": opex, "operatingExpenseExDepreciationUsd": cash, "enplanements": passengers,
                "operatingExpensePerEnplanementUsd": _div(opex, passengers),
                "operatingExpenseExDepreciationPerEnplanementUsd": _div(cash, passengers),
            },
            "flags": flags,
            "sourceUrls": [f"https://cats.airports.faa.gov/reports/form-127-operating-financial-summary?year=2024&airportId={r['catsId']}"],
        })
    return _league("airports", 2024, teams, [
        {"name": "FAA CATS, Form 127 Operating and Financial Summary (airport self-reported)", "url": "https://cats.airports.faa.gov/reports", "year": "2024"},
    ], [
        "Each airport's fiscal year 2024. Large and medium hubs.",
        "Compare operatingExpenseExDepreciation: depreciation reflects when things were built.",
        "What the airport runs itself differs widely: terminals leased to airlines or private operators (for example at JFK, LaGuardia "
        "and Newark), own police and fire, parking and trains can be in or out.",
        "Large hubs with many connecting passengers spread costs over more enplanements.",
        "No quality measure here; cost per passenger alone is not quality.",
    ])


VALUE_SOURCES = {"city-buses": city_buses, "city-rail": city_rail,
                 "rail-construction": rail_construction, "airports": airports}
