"""Build data/value.json: what each government spends, and what it gets.

    python3 ingest/value.py                 # everything
    python3 ingest/value.py state-roads     # just some leagues

This file only collects published numbers. All scoring is in lib/value.ts.
"""
import json
import sys
from datetime import date
from pathlib import Path

import value_federal
import value_local
import value_states

OUT = Path(__file__).resolve().parent.parent / "data" / "value.json"
SOURCES = {**value_states.VALUE_SOURCES, **value_local.VALUE_SOURCES, **value_federal.VALUE_SOURCES}


def main():
    wanted = sys.argv[1:] or list(SOURCES)
    leagues = json.loads(OUT.read_text())["leagues"] if OUT.exists() else {}
    failed = False
    for key in wanted:
        try:
            new = SOURCES[key]()
            before = len(leagues.get(key, {}).get("teams", []))
            if len(new["teams"]) < before * 0.8:
                raise RuntimeError(f"only {len(new['teams'])} teams, had {before}")
            leagues[key] = new
            print(f"{key}: {len(new['teams'])}")
        except Exception as e:  # keep the last good copy of one source when another breaks
            failed = True
            print(f"{key}: FAILED, kept old data: {e!r}", file=sys.stderr)
    OUT.write_text(json.dumps({"generatedAt": date.today().isoformat(), "leagues": leagues}, indent=1, ensure_ascii=False) + "\n")
    sys.exit(failed)


if __name__ == "__main__":
    main()
