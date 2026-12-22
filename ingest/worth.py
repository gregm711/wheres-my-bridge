"""Build data/worth.json: where federal money goes, and US spending and results next to other rich countries.

    python3 ingest/worth.py

Return-per-dollar studies are collected by hand in data/returns.json.
"""
import json
import time
from collections import defaultdict
from datetime import date
from pathlib import Path

from common import get

OUT = Path(__file__).resolve().parent.parent / "data" / "worth.json"
MTS = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/mts/mts_table_9"
WB = "https://api.worldbank.org/v2"
PLAIN = {"Korea, Rep.": "South Korea", "Russian Federation": "Russia", "Slovak Republic": "Slovakia", "Turkiye": "Turkey"}
OECD = ("AUS AUT BEL CAN CHL COL CRI CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ISR ITA JPN KOR LVA LTU LUX MEX NLD NZL NOR "
        "POL PRT SVK SVN ESP SWE CHE TUR GBR USA").split()
INDICATORS = {
    "healthPerPerson": "SH.XPD.CHEX.PP.CD", "healthGdp": "SH.XPD.CHEX.GD.ZS", "lifeExpectancy": "SP.DYN.LE00.IN",
    "militaryGdp": "MS.MIL.XPND.GD.ZS", "militaryUsd": "MS.MIL.XPND.CD", "homicides": "VC.IHR.PSRC.P5",
    "infantDeaths": "SP.DYN.IMRT.IN", "educationGdp": "SE.XPD.TOTL.GD.ZS",
}
INCOME = {"Individual Income Taxes", "Corporation Income Taxes", "Excise Taxes", "Estate and Gift Taxes", "Customs Duties",
          "Miscellaneous Receipts", "Employment and General Retirement", "Unemployment Insurance", "Other Retirement"}


def budget():
    """{function: [[fiscal year, dollars]]}, from the September statement, which closes the year."""
    out = defaultdict(list)
    for y in range(2015, date.today().year + 1):
        rows = json.loads(get(MTS, {"filter": f"record_date:eq:{y}-09-30", "page[size]": 100}))["data"]
        spend = {r["classification_desc"]: float(r["current_fytd_rcpt_outly_amt"]) for r in rows
                 if r["current_fytd_rcpt_outly_amt"] not in (None, "null") and r["classification_desc"] not in INCOME and r["classification_desc"] != "Total"}
        # The table has two rows called Total. Receipts come first and are smaller in every deficit year.
        totals = [float(r["current_fytd_rcpt_outly_amt"]) for r in rows if r["classification_desc"] == "Total"]
        if not spend:
            continue
        if len(totals) != 2 or abs(sum(spend.values()) - max(totals)) > 1e6:
            raise RuntimeError(f"{y}: functions add to {sum(spend.values()):.0f}, Treasury says {totals}")
        for k, v in spend.items():
            out[k].append([y, round(v)])
        out["Total"].append([y, round(max(totals))])
        time.sleep(.5)
    return out


def countries():
    names, out = {}, {}
    for key, code in INDICATORS.items():
        head, rows = json.loads(get(f"{WB}/country/{';'.join(OECD + (['CHN', 'RUS', 'IND', 'SAU', 'UKR'] if key.startswith('military') else []))}/indicator/{code}",
                                    {"format": "json", "per_page": 20000, "date": f"1990:{date.today().year}"}))
        if head["pages"] != 1:
            raise RuntimeError("more pages than expected")
        got = defaultdict(list)
        for r in rows:
            if r["value"] is not None:
                names[r["countryiso3code"]] = (PLAIN.get(r["country"]["value"], r["country"]["value"]), r["country"]["id"].lower())
                got[r["countryiso3code"]].append([int(r["date"]), round(r["value"], 3)])
        if len(got) < 30:
            raise RuntimeError(f"{key}: only {len(got)} countries")
        out[key] = {"name": rows[0]["indicator"]["value"], "url": f"https://data.worldbank.org/indicator/{code}", "values": {k: sorted(v) for k, v in got.items()}}
        time.sleep(.5)
    return names, out


def main():
    b, (names, c) = budget(), countries()
    OUT.write_text(json.dumps({"generatedAt": date.today().isoformat(), "budget": b, "countries": names, "oecd": OECD, "indicators": c}, separators=(",", ":"), ensure_ascii=False) + "\n")
    last = b["Total"][-1]
    print(last)
    for k, v in sorted(b.items(), key=lambda kv: -kv[1][-1][1]):
        print(f"{k}: {v[-1][1] / 1e9:.0f}B {v[-1][1] / last[1]:.1%}")
    for k, v in c.items():
        print(k, len(v["values"]), v["values"]["USA"][-1])


if __name__ == "__main__":
    main()
