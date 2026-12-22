"""Build data/trends.json: the same league numbers, year by year, for the line charts.

    python3 ingest/trends.py

Transit costs are turned into the latest year's dollars with the federal consumer price index.
"""
import json
import os
import time
import urllib.request
from collections import defaultdict
from datetime import date
from pathlib import Path

from common import get
from value_federal import AGENCIES, PAY_PAGE, PAY_URL, _file, _xlsx_rows

DATA = Path(__file__).resolve().parent.parent / "data"
NTD = "https://datahub.transportation.gov"
NTD_ID = "npsm-38gk"
CPI = "CUUR0000SA0"
BUCKETS = {"MB": "city-buses", "RB": "city-buses", "CB": "city-buses", "HR": "subways", "LR": "light-rail", "SR": "light-rail"}
RAIL = {"subways": ("heavy rail",), "light-rail": ("light rail", "streetcar")}


def num(v):
    """common.num rounds to whole numbers, which is too coarse for rates and an index."""
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def cpi(first, last):
    """{year: average index}. The keyless API allows ten years a call."""
    months = defaultdict(list)
    for start in range(first, last + 1, 10):
        body = json.dumps({"seriesid": [CPI], "startyear": str(start), "endyear": str(min(last, start + 9))}).encode()
        req = urllib.request.Request("https://api.bls.gov/publicAPI/v1/timeseries/data/", body, {"Content-Type": "application/json"})
        d = json.load(urllib.request.urlopen(req, timeout=60))
        if d["status"] != "REQUEST_SUCCEEDED":
            raise RuntimeError(d["message"])
        for p in d["Results"]["series"][0]["data"]:
            if p["period"] != "M13" and num(p["value"]):
                months[int(p["year"])].append(num(p["value"]))
    if any(len(months[y]) < 10 for y in range(first, last + 1)):
        raise RuntimeError("inflation index is missing months")
    return {y: sum(v) / len(v) for y, v in months.items()}


def transit(value):
    rows = []
    while True:
        page = json.loads(get(f"{NTD}/resource/{NTD_ID}.json", {
            "$select": "ntd_id,mode,type_of_service,field,report_year,value", "$limit": 50000, "$offset": len(rows), "$order": ":id",
            "$where": "field in('Operating Expenses','Unlinked Passenger Trips') and mode in('MB','RB','CB','HR','LR','SR')"}))
        rows += page
        if len(page) < 50000:
            break
        time.sleep(1)
    got = defaultdict(dict)  # (league, agency, year) -> {(mode, service): {field: value}}
    for r in rows:
        k = BUCKETS[r["mode"]], r["ntd_id"], int(r["report_year"])
        got[k].setdefault((r["mode"], r["type_of_service"]), {})[r["field"]] = num(r.get("value"))
    years = sorted({k[2] for k in got})
    index = cpi(years[0], years[-1])
    real = lambda usd, y: usd * index[years[-1]] / index[y]
    out = {}
    for league in ("city-buses", "subways", "light-rail"):
        source = value["leagues"]["city-buses" if league == "city-buses" else "city-rail"]["teams"]
        teams = [t for t in source if league == "city-buses" or t["mode"] in RAIL[league]]
        series, total = {}, defaultdict(lambda: [0, 0])
        for (lg, agency, y), parts in got.items():
            if lg != league:
                continue
            for p in parts.values():
                cost, trips = p.get("Operating Expenses"), p.get("Unlinked Passenger Trips")
                if cost and trips:
                    total[y][0] += cost
                    total[y][1] += trips
        for t in teams:
            modes = {"heavy rail": ("HR",), "light rail": ("LR",), "streetcar": ("SR",)}.get(t["mode"], ("MB", "RB", "CB"))
            pts = []
            for y in years:
                parts = [p for (m, _), p in got.get((league, t["ntdId"], y), {}).items() if m in modes]
                cost, trips = (sum(p.get(f) or 0 for p in parts) for f in ("Operating Expenses", "Unlinked Passenger Trips"))
                # a missing half would make a year look cheap or dear
                whole = parts and all(bool(p.get("Operating Expenses")) == bool(p.get("Unlinked Passenger Trips")) for p in parts)
                if whole and cost and trips:
                    pts.append([y, round(real(cost, y) / trips, 2)])
            if len(pts) >= 3:
                series[f"{t['name']}|{t['mode']}"] = pts
        out[league] = {"total": [[y, round(real(c, y) / n, 2)] for y, (c, n) in sorted(total.items())], "teams": series, "dollars": years[-1],
                       "source": {"name": "National Transit Database, time series 2.1", "url": f"{NTD}/d/{NTD_ID}"}}
    return out


def payments(value):
    names = {(t["parent"], t["name"]) for t in value["leagues"]["federal-payments"]["teams"]}
    series, total = defaultdict(list), defaultdict(lambda: [0, 0])
    for r in _xlsx_rows(_file("pa", "FY2026_Dataset.xlsx", PAY_URL)):
        paid, wrong = num(r.get("D")), num(r.get("K"))
        if not (r.get("C") or "").isdigit() or not paid or wrong is None:
            continue
        y, name = int(r["C"]), " ".join(r["B"].split())
        total[y][0] += paid
        total[y][1] += wrong
        if (AGENCIES.get(r["A"].strip(), r["A"].strip()), name) in names:
            series[name].append([y, round(100 - wrong / paid * 100, 2)])
    return {"federal-payments": {"total": [[y, round(100 - w / p * 100, 2)] for y, (p, w) in sorted(total.items())],
                                 "teams": {f"{n}|": sorted(v) for n, v in series.items() if len(v) >= 3}, "dollars": None,
                                 "source": {"name": "PaymentAccuracy.gov", "url": PAY_PAGE}}}


def main():
    value = json.loads((DATA / "value.json").read_text())
    out = {**transit(value), **payments(value)}
    for key, t in out.items():
        if len(t["total"]) < 8 or not t["teams"]:
            raise RuntimeError(f"{key}: too little history")
        print(key, len(t["teams"]), t["total"])
    (DATA / "trends.json").write_text(json.dumps({"generatedAt": date.today().isoformat(), "leagues": out}, separators=(",", ":"), ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
