"""Request, wait for and download the two USAspending bulk exports we need."""
import json, os, shutil, sys, time, urllib.request, zipfile
from datetime import date
from pathlib import Path

API = "https://api.usaspending.gov/api/v2/download/"
# Exports run to hundreds of MB. Set WMB_RAW_DIR to keep them on another drive.
RAW = Path(os.environ.get("WMB_RAW_DIR") or Path(__file__).resolve().parent.parent / "data" / "raw")
ROW_LIMIT = 500_000

EXPORTS = {
    # PSC category Y = construction of structures and facilities.
    "contracts": {
        "award_type_codes": ["A", "B", "C", "D"],
        "psc_codes": {"require": [["Service", "Y"]]},
        "award_amounts": [{"lower_bound": 100_000_000}],
    },
    # Assistance listing 20.500 = FTA Capital Investment Grants.
    "transit_grants": {
        "award_type_codes": ["02", "03", "04", "05"],
        "program_numbers": ["20.500"],
        "award_amounts": [{"lower_bound": 50_000_000}],
    },
}


def call(url, body=None):
    req = urllib.request.Request(url, json.dumps(body).encode() if body else None,
                                 {"Content-Type": "application/json", "User-Agent": "wheres-my-bridge"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def export(name):
    filters = {**EXPORTS[name], "time_period": [{"start_date": "2007-10-01", "end_date": date.today().isoformat()}]}
    job = call(API + "transactions/", {"filters": filters, "limit": ROW_LIMIT})
    deadline = time.time() + 1800
    while True:
        status = call(job["status_url"])
        if status["status"] == "finished":
            break
        if status["status"] == "failed" or time.time() > deadline:
            raise RuntimeError(f"{name}: {status}")
        time.sleep(30)  # their edge blocks IPs that poll quickly
    if status["total_rows"] >= ROW_LIMIT:
        raise RuntimeError(f"{name}: export was truncated at {ROW_LIMIT} rows")
    zpath = RAW / f"{name}.zip"
    urllib.request.urlretrieve(job["file_url"], zpath)
    # Never extract by archive path; copy the one member we need to a fixed name.
    with zipfile.ZipFile(zpath) as z:
        members = [m for m in z.namelist() if "PrimeTransactions" in m]
        for i, m in enumerate(members):
            with z.open(m) as src, open(RAW / f"{name}_{i}.csv", "wb") as dst:
                shutil.copyfileobj(src, dst)
    zpath.unlink()
    print(name, status["total_rows"], "rows in", status["seconds_elapsed"], "s", members, flush=True)


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or EXPORTS:
        export(name)
