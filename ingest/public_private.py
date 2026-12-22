"""Figures computed from bulk data for data/public-private.json: city buses (National Transit Database)
and electric utilities (EIA-861 annual files, unzipped into $WMB_EIA_DIR).

Prints the figures used in data/public-private.json. It does not write the file.
"""
import json
import os
import re
import urllib.parse
from collections import defaultdict
from pathlib import Path
from statistics import median

from common import get, num

NTD = "https://datahub.transportation.gov/resource"
YEAR = 2025
PUBLIC_ORGS = {
    "City, County or Local Government Unit or Department of Transportation",
    "Independent Public Agency or Authority of Transit Service",
    "MPO, COG or Other Planning Agency",
    "State Government Unit or Department of Transportation",
    "Subsidiary Unit of a Transit Agency, Reporting Separately",
}
# Sellers that do not report to NTD and are not marked, but are plainly governments by name.
PUBLIC_NAME = re.compile(r"^(town|city|county) of |county$| authority| transit district", re.I)
MIN_HOURS = 5000
CHECKED = ("total_operating_expenses_1", "vehicle_revenue_hours_1", "unlinked_passenger_trips_1",
           "vehicle_revenue_miles_1", "cost_per_hour_questionable")


def rows(resource, **params):
    return json.loads(get(f"{NTD}/{resource}.json?{urllib.parse.urlencode(params | {'$limit': 50000})}"))


def seller_is_private(c, org):
    other = c.get("other_party")
    if other:
        return other == "Is a Private Company"
    seller = c["contractee_ntd_id"]
    if seller in org:
        return org[seller].startswith("Private-")
    return not PUBLIC_NAME.search(c.get("contractee_operator_name") or "")


def load():
    metrics = rows("ekg5-frzt", report_year=YEAR, mode="MB")
    org = {r["ntd_id"]: r["organization_type"] for r in metrics}
    sellers = defaultdict(list)
    for c in rows("wfxt-cwgv", mode="MB", reporter_contractual_position="The Reporter is the Buyer"):
        if c["tos"] == "PT":
            sellers[c["ntd_id"]].append(seller_is_private(c, org))
    breakdowns = {(r["ntd_id"], r["type_of_service"]): num(r.get("major_mechanical_failures"))
                  for r in rows("amkt-4ehs", report_year=YEAR, mode="MB")}
    events = {(r["_5_digit_ntd_id"], r["type_of_service"]): (num(r["n"]), num(r["inj"]) or 0) for r in rows(
        "9ivb-8ae9", **{"$select": "_5_digit_ntd_id,type_of_service,count(*) as n,sum(total_injuries) as inj",
                        "$where": f"mode='MB' and year='{YEAR}' and safety_security='SFT'",
                        "$group": "_5_digit_ntd_id,type_of_service"})}
    out = {"DO": {}, "PT": {}}
    for r in metrics:
        ntd, tos = r["ntd_id"], r["type_of_service"]
        cost, hours, trips, miles = (num(r.get(f)) for f in (
            "total_operating_expenses", "vehicle_revenue_hours", "unlinked_passenger_trips", "vehicle_revenue_miles"))
        if tos not in out or r["reporter_type"] != "Full Reporter" or r["organization_type"] not in PUBLIC_ORGS:
            continue
        if not (cost and trips and miles and hours and hours >= MIN_HOURS) or any(r.get(f) == "Q" for f in CHECKED):
            continue
        if tos == "PT" and not (sellers.get(ntd) and all(sellers[ntd])):
            continue
        out[tos][ntd] = {"agency": r["agency"], "cost": cost, "hours": hours, "trips": trips, "miles": miles,
                         "major": breakdowns.get((ntd, tos)), "events": events.get((ntd, tos), (0, 0))}
    return out


MEASURES = {
    "costPerHour": lambda a: a["cost"] / a["hours"],
    "tripsPerHour": lambda a: a["trips"] / a["hours"],
    "costPerTrip": lambda a: a["cost"] / a["trips"],
    "majorBreakdownsPer100kMiles": lambda a: None if a["major"] is None else a["major"] / a["miles"] * 1e5,
    "majorSafetyEventsPerMillionMiles": lambda a: a["events"][0] / a["miles"] * 1e6,
}


def pooled(agencies):
    t = lambda k: sum(a[k] for a in agencies)
    known = [a for a in agencies if a["major"] is not None]
    return {
        "costPerHour": t("cost") / t("hours"), "tripsPerHour": t("trips") / t("hours"), "costPerTrip": t("cost") / t("trips"),
        "majorBreakdownsPer100kMiles": sum(a["major"] for a in known) / sum(a["miles"] for a in known) * 1e5,
        "majorSafetyEventsPerMillionMiles": sum(a["events"][0] for a in agencies) / t("miles") * 1e6,
        "injuriesPerMillionMiles": sum(a["events"][1] for a in agencies) / t("miles") * 1e6,
        "hours": t("hours"),
    }


def summarise(data):
    result = {}
    for tos, group in data.items():
        result[tos] = {"n": len(group), "pooled": pooled(group.values()),
                       "median": {k: median(v for a in group.values() if (v := f(a)) is not None) for k, f in MEASURES.items()}}
    both = sorted(set(data["DO"]) & set(data["PT"]))
    within = {"n": len(both)}
    for k, f in MEASURES.items():
        pairs = [(d, p) for i in both if (d := f(data["DO"][i])) is not None and (p := f(data["PT"][i])) is not None]
        ratios = [p / d for d, p in pairs if d]
        within[k] = {"n": len(pairs), "medianPublic": median(d for d, _ in pairs), "medianPrivate": median(p for _, p in pairs),
                     "medianRatioPrivateToPublic": median(ratios) if ratios else None,
                     "privateLower": sum(p < d for d, p in pairs), "privateHigher": sum(p > d for d, p in pairs)}
    result["within"] = within
    # Same comparison by agency size, to see whether the gap is only about big cities.
    size = lambda i, t: data[t][i]["hours"]
    for label, lo, hi in (("under 100k hours", 0, 1e5), ("100k to 500k", 1e5, 5e5), ("500k and up", 5e5, 1e12)):
        result[label] = {t: {"n": len(g), "medianCostPerHour": median(MEASURES["costPerHour"](a) for a in g),
                             "medianCostPerTrip": median(MEASURES["costPerTrip"](a) for a in g)}
                         for t in data if (g := [a for i, a in data[t].items() if lo <= size(i, t) < hi])}
    return result


EIA_DIR = Path(os.environ.get("WMB_EIA_DIR", Path(__file__).resolve().parent.parent / "data" / "raw" / "eia861"))
OWNERS = {"Municipal": "government", "Political Subdivision": "government", "State": "government",
          "Investor Owned": "investor", "Cooperative": "coop"}
TERRITORIES = {"PR", "GU", "VI", "AS", "MP"}


def sheet(name, sheet_index=0):
    import openpyxl  # only needed for the EIA half
    return openpyxl.load_workbook(EIA_DIR / name, read_only=True).worksheets[sheet_index].iter_rows(values_only=True)


def n(v):
    return float(v) if isinstance(v, (int, float)) else None


def electricity():
    price = defaultdict(lambda: [0.0, 0.0])  # (owner, state) -> [thousand $, MWh]
    utilities = defaultdict(set)
    for r in sheet("Sales_Ult_Cust_2025.xlsx"):
        # columns: year, id, name, part, service, data type, state, ownership, BA, residential revenue, sales
        owner = OWNERS.get(r[7]) if len(r) > 10 else None
        if owner and r[4] == "Bundled" and r[6] not in TERRITORIES and n(r[9]) and n(r[10]):
            price[owner, r[6]][0] += n(r[9])
            price[owner, r[6]][1] += n(r[10])
            utilities[owner].add(r[1])
    out = {}
    for owner in set(OWNERS.values()):
        rev = sum(v[0] for k, v in price.items() if k[0] == owner)
        mwh = sum(v[1] for k, v in price.items() if k[0] == owner)
        out[owner] = {"utilities": len(utilities[owner]), "centsPerKwh": rev / mwh * 100}
    cents = lambda o, s: price[o, s][0] / price[o, s][1]
    states = [s for o, s in price if o == "government" and ("investor", s) in price]
    ratios = [cents("government", s) / cents("investor", s) for s in states]
    out["sameState"] = {"states": len(ratios), "medianGovernmentToInvestor": median(ratios),
                        "statesGovernmentCheaper": sum(x < 1 for x in ratios)}

    # Outage minutes per customer, weighted by customers. IEEE method where filed, else the utility's own method.
    totals = defaultdict(lambda: [0.0, 0.0, 0.0, 0])  # owner -> [customers, min x cust with storms, without, utilities]
    by_utility = defaultdict(list)
    for r in sheet("Reliability_2025.xlsx"):
        owner = OWNERS.get(r[4]) if len(r) > 24 else None
        if not owner or r[3] in TERRITORIES:
            continue
        for with_med, without, customers in ((r[5], r[8], r[14]), (r[17], r[20], r[23])):
            if n(with_med) is not None and n(without) is not None and n(customers):
                t = totals[owner]
                t[0] += n(customers)
                t[1] += n(with_med) * n(customers)
                t[2] += n(without) * n(customers)
                t[3] += 1
                by_utility[owner].append(n(without))
                break
    for owner, (cust, with_med, without, count) in totals.items():
        out[owner] |= {"reliabilityRows": count, "customersMillions": cust / 1e6, "saidiWithStorms": with_med / cust,
                       "saidiWithoutStorms": without / cust, "medianSaidiWithoutStorms": median(by_utility[owner])}
    return out


if __name__ == "__main__":
    print(json.dumps({"buses": summarise(load()), "electricity": electricity()}, indent=1))
