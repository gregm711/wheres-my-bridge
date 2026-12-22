# Where's My Bridge?

How efficiently does government spend? This compares what federal, state and local governments pay with what the job should reasonably cost, from whole agencies down to single projects.

- **Value**: how many cents of value each $1 bought, for roads, bridges, buses, subways, new rail lines and federal payments. "Reasonable" comes from the law, other countries, or governments that already do the job well. If a whole group overpays, the whole group gets a bad grade. Where there's no fair standard, there's no grade.
- **Worth it?**: what the public got back for each $1, how US spending and results compare with other rich countries, and where no study shows a return.
- **Projects**: what big public projects were supposed to cost, what they cost now, who's building them and when they're due.
- **Promises**: each project's cost and deadline against the original plan, added up by dollars to score the agency.
- **Public vs. private**: the few jobs where government and companies can be compared fairly.

**[wheres-my-bridge.vercel.app](https://wheres-my-bridge.vercel.app)**

Everything links to its official source. When something isn't published, we say so instead of guessing.

## API

No key, works from the browser.

```sh
# New York projects that are off track, biggest cost increase first
curl "https://wheres-my-bridge.vercel.app/api/v1/projects?state=NY&status=off_track&sort=cost_change"

# What $1 buys, by state
curl "https://wheres-my-bridge.vercel.app/api/v1/value?league=state-roads"

# One project with its full history
curl "https://wheres-my-bridge.vercel.app/api/v1/projects/nyc-bbj-q"

# Everything, as a spreadsheet
curl "https://wheres-my-bridge.vercel.app/api/v1/projects?format=csv" -o projects.csv
```

See the [API docs](https://wheres-my-bridge.vercel.app/developers) or the [OpenAPI file](https://wheres-my-bridge.vercel.app/api/v1/openapi.json).

## Data

[How it works](https://wheres-my-bridge.vercel.app/about) lists every source, what it's missing, and what to know before quoting a number. The short version: a higher cost isn't always an overrun, and "original" means the first figure the source published.

Projects live in [`data/projects.json`](data/projects.json), one per line. A GitHub Action refreshes them every Monday, so the git history is also a record of what changed. Value data lives in [`data/value.json`](data/value.json) and changes about once a year. [`data/trends.json`](data/trends.json) holds the same numbers year by year, for the line charts. The collectors only gather published numbers, and all scoring is in [`lib/value.ts`](lib/value.ts) and [`lib/promise.ts`](lib/promise.ts). What counts as reasonable, with sources and arithmetic, is in [`data/yardsticks.json`](data/yardsticks.json) and [`lib/value-config.ts`](lib/value-config.ts). Those yardsticks, the return studies in [`data/returns.json`](data/returns.json) and [`data/public-private.json`](data/public-private.json) are researched by hand, so check them when the sources update.

## Run it

You need Node 22, pnpm and Python 3.10+. Refreshing the data also needs `pdftotext` (`brew install poppler`).

```sh
pnpm install
pnpm dev                                  # the site, using the committed data

python3 ingest/usaspending_export.py      # bulk downloads, about 100 MB and 5 minutes
python3 ingest/build.py                   # rebuild data/projects.json
python3 ingest/build.py nyc doe           # or only some sources
python3 ingest/value.py                   # rebuild data/value.json
python3 ingest/art.py                     # fetch any missing photos, flags and emblems

pnpm test
```

Set `WMB_RAW_DIR` to keep the bulk downloads on another drive.

If a source breaks or suddenly returns far fewer projects, the build keeps its last good data and exits with an error.

## Add a source

1. Write a function that returns a list of `project(...)` records. The shape is in [`ingest/common.py`](ingest/common.py), and `nyc()` in [`ingest/sources.py`](ingest/sources.py) is a good example.
2. Add it to `SOURCES` there, and describe it in [`lib/sources.ts`](lib/sources.ts).
3. Check the biggest increases and delays by hand. They're usually where the bad data is.

Rules: never infer an original budget or date, always fill in `basis` to say what's being compared, and leave out staff names and contact details.

The FTA pipeline is updated by hand because its site blocks automated access. Download the PDF, run `pdftotext -layout`, and save it as `data/manual/fta-cig-dashboard-YYYY-MM-DD.txt`.

## License

Code is [MIT](LICENSE). The data comes from public government sources. Photos, flags and emblems keep their own licenses, listed in [`data/art.json`](data/art.json). Agency emblems are there to identify agencies and don't imply endorsement. This is an independent project, not a government site.

The design is inspired by [Artificial Analysis](https://artificialanalysis.ai). We aren't affiliated with them.
