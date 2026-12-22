"""Build data/projects.json from every source. Usage: python3 ingest/build.py [source ...]"""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone

from common import derive
from sources import ROOT, SOURCES

OUT = ROOT / "data" / "projects.json"
# These sources publish only today's numbers, so we build their history ourselves run over run.
SELF_TRACKED = {"fhwa", "fta-pipeline"}


def main(only):
    old = json.loads(OUT.read_text()) if OUT.exists() else {"projects": [], "sources": {}}
    before = {p["id"]: p for p in old["projects"]}
    names = only or list(SOURCES)

    def run(name):
        try:
            return name, SOURCES[name](), None
        except Exception as e:  # keep last good data for this source, and fail loudly at the end
            return name, None, f"{type(e).__name__}: {e}"

    with ThreadPoolExecutor() as ex:
        results = list(ex.map(run, names))

    projects = [p for p in old["projects"] if p["source"] not in names]
    meta, errors = dict(old["sources"]), []
    for name, rows, err in results:
        kept = [p for p in old["projects"] if p["source"] == name]
        if not err and len(rows) < len(kept) * 0.6:
            err = f"only {len(rows)} projects, down from {len(kept)}; the source format probably changed"
        if err:
            errors.append(f"{name}: {err}")
            projects += kept
            continue
        for p in rows:
            if name in SELF_TRACKED:
                hist = before.get(p["id"], {}).get("history", [])
                now = {"date": p["asOf"], "cost": p["cost"]["current"], "completion": p["schedule"]["current"], "note": None}
                if not hist or (hist[-1]["cost"], hist[-1]["completion"]) != (now["cost"], now["completion"]):
                    hist = hist + [now]
                p["history"] = hist
        projects += rows
        meta[name] = {"count": len(rows), "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        print(f"{name}: {len(rows)}")

    projects = sorted((derive(p) for p in projects), key=lambda p: p["id"])
    ids = [p["id"] for p in projects]
    dupes = {i for i in ids if ids.count(i) > 1}
    if dupes:
        sys.exit(f"duplicate ids: {sorted(dupes)}")
    # One project per line keeps weekly diffs readable.
    body = ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in projects)
    head = json.dumps({"generatedAt": date.today().isoformat(), "sources": meta}, separators=(",", ":"))
    OUT.write_text(head[:-1] + ',"projects":[\n' + body + "\n]}\n")
    print(f"total: {len(projects)}")
    if errors:
        sys.exit("FAILED (kept previous data):\n  " + "\n  ".join(errors))


if __name__ == "__main__":
    main(sys.argv[1:])
