import raw from "../data/value.json" with { type: "json" };
import yard from "../data/yardsticks.json" with { type: "json" };
import { median, powerFit } from "./math.ts";
import type { Level } from "./types";
import type { Metrics, Peer, RawLeague, RawTeam } from "./value.ts";

export type Yard = { value: number; unit: string; year: string; statement: string; working: string; sources: { name: string; url: string }[]; confidence: string; caveats: string };
const Y = yard as unknown as Record<string, Yard | undefined>;
const L = (raw as unknown as { leagues: Record<string, RawLeague> }).leagues;
const val = (k: string) => (Y[k] ? Y[k].value * (Y[k].unit.startsWith("million") ? 1e6 : 1) : NaN);

export type Axis = { label: string; short: string; unit: string; fmt: (n: number) => string };
export type LeagueConfig = {
  key: string; source: string; level: Level; tab: string; title: string; ask: string; about: string; noun: string; featured?: boolean;
  /** "standard" grades against a fixed idea of reasonable. "trend" has no fair standard, so it gets no grade. */
  mode: "standard" | "trend";
  /** Where "reasonable" comes from, in one line and in full. */
  basis: "law" | "abroad" | "peers" | "none"; standard: string; standardLong: string; yards: Yard[];
  pool?: (t: RawTeam) => boolean; keep?: (t: RawTeam) => boolean; label?: (t: RawTeam) => string; artBy: "state" | "parent" | "name";
  x: (t: RawTeam) => number | null | undefined; y: (t: RawTeam) => number | null | undefined; spent: (t: RawTeam) => number | null | undefined;
  xAxis: Axis; yAxis: Axis; logX?: boolean; logY?: boolean; yMax?: number; yMin?: number;
  /** What it pays and what would be reasonable. Cents = reasonable / actual. */
  price?: (t: RawTeam) => { actual: number; fair: number }; priceLabel?: string; priceUnit?: string; priceFmt?: (n: number) => string;
  /** Used instead of a price when the share of dollars well spent is measured directly. */
  worth?: (t: RawTeam) => number;
  /** A legal minimum it fails. Cheap work that isn't up to standard can't get a good grade. */
  cap?: (t: RawTeam) => { max: number; why: string } | null;
  line?: (xs: number[]) => [number, number][]; lineText: string; peers?: Peer[];
  extra: { label: string; get: (m: Metrics) => string | null }[];
};

const usd = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)}T` : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${n >= 1e8 ? Math.round(n / 1e6) : (n / 1e6).toFixed(1)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : n >= 100 ? `$${Math.round(n)}` : `$${n.toFixed(2)}`);
const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const big = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : whole(n));
const pct = (n: number) => `${n % 1 && n < 99.95 ? n.toFixed(1) : Math.round(n)}%`;
const say = (k: string, f: (n: number) => string) => (m: Metrics) => (m[k] === null || m[k] === undefined ? null : f(m[k]!));
const span = (xs: number[]): [number, number] => [Math.min(...xs) / 3, Math.max(...xs) * 3];
/** Missing the legal limit rules out "Reasonable". Missing it twice over rules out "A bit off". */
const conditionCap = (poor: number, limit: number, what: string) => (poor > limit ? { max: poor > limit * 2 ? 69 : 89, why: `${pct(poor)} of its ${what} in poor condition. The most we accept is ${limit}%.` } : null);

type RawPeer = { league: string; name: string; country: string; iso2: string; year: string; basis: string; sourceUrl: string; costPerTripUsd: number | null; costPerMileUsd: number | null; tunnelShare: number | null };
const PEERS = (yard as unknown as { peers?: RawPeer[] }).peers ?? [];
/** Named systems abroad: a price per ride or per mile, the same measure we grade on. */
const peersFor = (league: string): Peer[] => PEERS.filter((p) => p.league === league).flatMap((p) => {
  const price = league === "rail-building" ? p.costPerMileUsd : p.costPerTripUsd;
  return price ? [{ name: p.name, country: p.country, iso2: p.iso2, year: p.year, basis: p.basis, sourceUrl: p.sourceUrl, price, tunnelShare: p.tunnelShare }] : [];
}).sort((a, b) => a.price - b.price);
/** Give the benefit of the doubt: reasonable is the priciest system we found abroad, not the cheapest or the middle. */
const priciest = (league: string) => { const ps = peersFor(league); return ps.length >= 2 ? ps[ps.length - 1].price : NaN; };
const rideYard = (league: string, k: string): Yard[] => (Y[k] ? [{ ...Y[k], value: priciest(league), statement: `Cost per ride abroad: ${peersFor(league).map((p) => `${p.name}, $${p.price.toFixed(2)}`).join("; ")}. We use the highest.`, working: Y[k].working.replace(/^Median of \d+\. /, "") }] : []);

/* Roads: what states whose pavement meets the federal limit pay to carry the same traffic. */
const ROAD_COST = "agency_road_spending_per_lane_mile_price_adjusted_usd", TRAFFIC = "daily_vmt_per_lane_mile", POOR = "pavement_poor_pct", ROAD_LIMIT = 5;
const roads = (L["state-roads"]?.teams ?? []).filter((t) => t.state !== "DC" && t.metrics[POOR]! <= ROAD_LIMIT).map((t): [number, number] => [t.metrics[TRAFFIC]!, t.metrics[ROAD_COST]!]);
const roadFair = roads.length > 5 ? powerFit(roads) : () => NaN;

/* Bridges: the middle price among states whose own bridges meet the federal limit. */
const DECK = "nhs_replacement_cost_per_sqft_price_adjusted_usd", BRIDGE_POOR = "poor_deck_area_pct", BRIDGE_LIMIT = 10;
const bridgeFair = median((L["state-bridges"]?.teams ?? []).filter((t) => t.metrics[DECK] && t.metrics[BRIDGE_POOR]! <= BRIDGE_LIMIT).map((t) => t.metrics[DECK]!));

const hourly: Pick<LeagueConfig, "x" | "y" | "spent" | "xAxis" | "yAxis" | "price" | "priceLabel" | "priceUnit" | "priceFmt" | "logX" | "logY"> = {
  x: (t) => t.metrics.operatingCostPerRevenueHourUsd, y: (t) => t.metrics.tripsPerRevenueHour, spent: (t) => t.metrics.operatingExpenseUsd, logX: true, logY: true,
  xAxis: { label: "Cost to run one vehicle for an hour", short: "Cost per hour", unit: "an hour", fmt: usd }, yAxis: { label: "Riders per vehicle hour", short: "Riders per hour", unit: "riders an hour", fmt: whole },
  priceLabel: "Cost per ride", priceUnit: "a ride", priceFmt: (n) => `$${n.toFixed(2)}`,
};
const ride = (league: string): Pick<LeagueConfig, "price" | "line"> => ({
  price: (t) => ({ actual: t.metrics.operatingCostPerTripUsd!, fair: priciest(league) }), line: (xs) => span(xs).map((x): [number, number] => [x, x / priciest(league)]),
});
const rideExtra: LeagueConfig["extra"] = [{ label: "Fares cover", get: (m) => (m.fareboxRecoveryShare == null ? null : pct(m.fareboxRecoveryShare * 100)) }, { label: "Rides a year", get: say("unlinkedPassengerTrips", big) }, { label: "Yearly cost", get: say("operatingExpenseUsd", usd) }];
const yards = (...ks: string[]) => ks.flatMap((k) => Y[k] ?? []);

const ALL: LeagueConfig[] = [
  { key: "state-roads", source: "state-roads", level: "state", tab: "Roads", title: "State roads", ask: "Which states run good roads for less?", noun: "states", featured: true, mode: "standard", basis: "peers",
    about: "Every state looks after its own highways. Busy roads wear out faster and cost more, so we ask what the traffic on them should cost.",
    standard: "What states with sound roads pay for the same traffic", yards: yards("interstate_poor_limit_pct"),
    standardLong: `${roads.length} states keep poor pavement within ${ROAD_LIMIT}% on their major highways. We borrowed that bar from the federal limit for Interstates, but we only look at roughness, which is a stricter test than the rule itself. We draw a line through what those states spend at each level of traffic. That line is our "reasonable". It proves the job can be done at that price, but it doesn't prove the job couldn't be done for less. Spending is a 2022 to 2024 average, adjusted for local prices.`,
    pool: (t) => t.state !== "DC", keep: (t) => t.state !== "DC", artBy: "state", label: (t) => t.state!,
    x: (t) => t.metrics[ROAD_COST], y: (t) => t.metrics[TRAFFIC], spent: (t) => t.metrics.agency_road_spending_usd_3yr_avg, logX: true, logY: true,
    xAxis: { label: "Yearly spending per lane-mile, adjusted for local prices", short: "Spending", unit: "a lane-mile", fmt: usd }, yAxis: { label: "Vehicles a day in each lane", short: "Traffic carried", unit: "vehicles a day per lane", fmt: whole },
    price: (t) => ({ actual: t.metrics[ROAD_COST]!, fair: roadFair(t.metrics[TRAFFIC]!) }), priceLabel: "Yearly cost of a lane-mile", priceUnit: "a lane-mile", priceFmt: usd,
    cap: (t) => conditionCap(t.metrics[POOR]!, ROAD_LIMIT, "major highway pavement is"),
    line: () => { const xs = [200, 500, 1000, 2000, 5000, 10000, 40000]; return xs.map((v): [number, number] => [roadFair(v), v]); }, lineText: "Reasonable cost for the traffic",
    extra: [{ label: "Poor pavement", get: say(POOR, pct) }, { label: "Good pavement", get: say("pavement_good_pct", pct) }, { label: "Lane-miles", get: say("lane_miles", whole) }, { label: "Yearly spending", get: say("agency_road_spending_usd_3yr_avg", usd) }] },
  { key: "state-bridges", source: "state-bridges", level: "state", tab: "Bridges", title: "State bridges", ask: "Who builds a bridge at a fair price?", noun: "states", featured: true, mode: "standard", basis: "peers",
    about: "What each state pays to replace a square foot of highway bridge, and how many of the bridges it owns are falling behind.",
    standard: "The usual price where bridges are kept sound", yards: yards("nhs_bridge_poor_limit_pct"),
    standardLong: `Federal rules say no more than ${BRIDGE_LIMIT}% of bridge area on major highways should be in poor condition. We apply that to every bridge a state owns. Among states whose own bridges meet that, the middle price is ${usd(bridgeFair)} a square foot, and that's our "reasonable". We found no solid comparison with other countries, so the real bar could be lower. Prices are three-year averages reported by the states, adjusted for local prices.`,
    artBy: "state", label: (t) => t.state!, x: (t) => t.metrics[DECK], y: (t) => 100 - t.metrics[BRIDGE_POOR]!, spent: (t) => t.metrics.bridge_capital_outlay_usd_2yr_avg, logX: true, yMax: 100,
    xAxis: { label: "Cost to replace a square foot of bridge, adjusted for local prices", short: "Price", unit: "a square foot", fmt: usd }, yAxis: { label: "Bridge area not in poor condition", short: "Sound bridges", unit: "of bridge area is sound", fmt: pct },
    price: (t) => ({ actual: t.metrics[DECK]!, fair: bridgeFair }), priceLabel: "Price of a square foot", priceUnit: "a square foot", priceFmt: usd, cap: (t) => conditionCap(t.metrics[BRIDGE_POOR]!, BRIDGE_LIMIT, "bridge area is"),
    line: (xs) => [[span(xs)[0], 100 - BRIDGE_LIMIT], [bridgeFair, 100 - BRIDGE_LIMIT], [bridgeFair, 101]], lineText: "Fair price, and sound enough",
    extra: [{ label: "Poor bridge area", get: say(BRIDGE_POOR, pct) }, { label: "Good bridge area", get: say("good_deck_area_pct", pct) }, { label: "Bridges owned", get: say("bridges", whole) }, { label: "Yearly bridge building", get: say("bridge_capital_outlay_usd_2yr_avg", usd) }] },
  { key: "city-buses", source: "city-buses", level: "local", tab: "Buses", title: "City buses", ask: "What does a bus ride really cost?", noun: "bus systems", featured: true, mode: "standard", basis: "abroad", artBy: "name", ...hourly, ...ride("city-buses"),
    about: "Not the fare: the full cost of running the bus, divided by the people on it. A cheap bus with nobody on it is still poor value.",
    standard: "What a ride costs in Vancouver, the priciest of three cities abroad", standardLong: "We found three big systems abroad that publish what a bus ride costs to provide: Hong Kong, London and Vancouver. We converted each for what money buys there and used the highest, to give American systems the benefit of the doubt. Even so, spread-out cities have a harder job, and American systems pay for staff health care that taxes cover elsewhere. So some of the gap isn't the bus agency's doing.", yards: rideYard("city-buses", "bus_usd_per_trip"), lineText: "Cost per ride abroad", extra: rideExtra },
  { key: "subways", source: "city-rail", level: "local", tab: "Subways", title: "Subways and metros", ask: "Which subways are worth the money?", noun: "systems", mode: "standard", basis: "abroad", artBy: "name", ...hourly, ...ride("subways"),
    pool: (t) => t.mode === "heavy rail", keep: (t) => t.mode === "heavy rail", about: "The full cost of running the trains, divided by the rides people took. Building the line isn't included.",
    standard: "What a ride costs in London, the priciest of three cities abroad", standardLong: "We found three big systems abroad that publish what a metro ride costs to provide: Hong Kong, Vancouver and London. We converted each for what money buys there and used the highest, to give American systems the benefit of the doubt. Full trains make every ride cheaper, so part of the gap is how many people ride. American systems also pay for staff health care that taxes cover elsewhere.", yards: rideYard("subways", "subway_usd_per_trip"), lineText: "Cost per ride abroad", extra: rideExtra },
  { key: "light-rail", source: "city-rail", level: "local", tab: "Light rail", title: "Light rail and streetcars", ask: "Which light rail lines are busy enough?", noun: "systems", mode: "trend", basis: "none", artBy: "name", yards: [],
    pool: (t) => t.mode !== "heavy rail", keep: (t) => t.mode !== "heavy rail", about: "What it costs to run the trains, and how many rides people took. Building the line isn't included.",
    standard: "No fair standard, so no grade", standardLong: "We couldn't find a light rail system abroad that publishes its running costs on their own, so we don't grade these. The line shows what's typical for an American system with that budget.",
    x: (t) => t.metrics.operatingExpenseUsd, y: (t) => t.metrics.unlinkedPassengerTrips, spent: (t) => t.metrics.operatingExpenseUsd, logX: true, logY: true,
    xAxis: { label: "Yearly running cost", short: "Budget", unit: "a year", fmt: usd }, yAxis: { label: "Rides a year", short: "Rides", unit: "rides", fmt: big }, lineText: "Typical for the budget",
    extra: [{ label: "Cost per ride", get: say("operatingCostPerTripUsd", (n) => `$${n.toFixed(2)}`) }, rideExtra[0]] },
  { key: "rail-building", source: "rail-construction", level: "local", tab: "New rail lines", title: "Building rail", ask: "What should a mile of subway cost?", noun: "projects", featured: true, mode: "standard", basis: "abroad", artBy: "state",
    about: "Tunnels cost far more than track on the ground, so each project is compared with foreign lines that have the same share of tunnel.",
    standard: "What a mile costs in other countries", yards: yards("rail_tunnel_usd_per_mile", "rail_surface_usd_per_mile"),
    standardLong: "We take what a mile costs abroad, for tunnel and for surface track, and mix the two to match each project. American prices are the budgets agreed with the federal government, in the dollars of the time, so older projects look a little cheaper than they were. Some have gone up since. The foreign surface figure mixes street-level and elevated track, and fully elevated lines cost more, so allow some slack there.",
    keep: (t) => t.metrics.tunnelShare != null && t.metrics.costPerMileUsd != null, x: (t) => t.metrics.costPerMileUsd, y: (t) => t.metrics.tunnelShare! * 100, spent: (t) => t.metrics.costUsd, logX: true, yMin: -8, yMax: 108,
    xAxis: { label: "Cost per mile", short: "Cost per mile", unit: "a mile", fmt: usd }, yAxis: { label: "Share in tunnel", short: "In tunnel", unit: "in tunnel", fmt: pct }, priceLabel: "Cost of a mile", priceUnit: "a mile", priceFmt: usd,
    price: (t) => ({ actual: t.metrics.costPerMileUsd!, fair: val("rail_surface_usd_per_mile") + t.metrics.tunnelShare! * (val("rail_tunnel_usd_per_mile") - val("rail_surface_usd_per_mile")) }),
    line: () => Array.from({ length: 13 }, (_, i): [number, number] => { const s = Math.min(1, Math.max(0, (i - 1) / 10)); return [val("rail_surface_usd_per_mile") + s * (val("rail_tunnel_usd_per_mile") - val("rail_surface_usd_per_mile")), i === 0 ? -8 : i === 12 ? 108 : s * 100]; }), lineText: "Cost abroad",
    extra: [{ label: "Total budget", get: say("costUsd", usd) }, { label: "Miles", get: say("routeMiles", (n) => n.toFixed(1)) }, { label: "Stations", get: say("stations", whole) }] },
  { key: "airports", source: "airports", level: "local", tab: "Airports", title: "Airports", ask: "Which airports move more people per dollar?", noun: "airports", mode: "trend", basis: "none", artBy: "state", label: (t) => /\((\w{3})\)/.exec(t.name)?.[1] ?? t.name,
    about: "What the airport itself spends to run the place, and how many passengers board there.", yards: [],
    standard: "No fair standard, so no grade", standardLong: "Airports differ in what they run themselves: some own their terminals and parking, and others leave that to airlines. We found no outside standard that allows for it. The line shows what's typical for an airport with that budget. Beating it means better than usual, not good value.",
    x: (t) => t.metrics.operatingExpenseExDepreciationUsd, y: (t) => t.metrics.enplanements, spent: (t) => t.metrics.operatingExpenseExDepreciationUsd, logX: true, logY: true,
    xAxis: { label: "Yearly running cost", short: "Budget", unit: "a year", fmt: usd }, yAxis: { label: "Passengers boarding a year", short: "Passengers", unit: "passengers boarding", fmt: big }, lineText: "Typical for the budget",
    extra: [{ label: "Cost per passenger", get: say("operatingExpenseExDepreciationPerEnplanementUsd", usd) }] },
  { key: "federal-payments", source: "federal-payments", level: "federal", tab: "Payments", title: "Federal payments", ask: "How much goes out the door correctly?", noun: "programs", featured: true, mode: "standard", basis: "law", artBy: "parent", label: (t) => (t.name === "Compensation" ? "VA disability compensation" : t.name).replace(/^(Internal Revenue Service|Employment & Training Administration|Federal Emergency Management Agency|DOW) - /, ""),
    about: "Federal programs must check a sample of their payments. This is how much of each dollar went to the right person, in the right amount, with the paperwork to prove it.",
    standard: "The legal limit: under 10% wrong", yards: yards("improper_payment_limit_pct"),
    standardLong: "By law, a program has to keep its improper payment rate under 10%. A wrong payment isn't always fraud, or even lost money: some just lack paperwork, and some were too small. Programs with simple rules, like monthly pensions, have an easier time than ones that check income.",
    x: (t) => t.metrics.outlays_usd, y: (t) => 100 - t.metrics.improper_and_unknown_per_100_usd!, spent: (t) => t.metrics.outlays_usd, worth: (t) => 100 - t.metrics.improper_and_unknown_per_100_usd!, logX: true, yMax: 100,
    xAxis: { label: "Paid out in a year", short: "Size", unit: "a year", fmt: usd }, yAxis: { label: "Paid correctly", short: "Paid correctly", unit: "paid correctly", fmt: pct },
    line: (xs) => span(xs).map((x): [number, number] => [x, 90]), lineText: "Legal limit",
    extra: [{ label: "Wrong or unproven", get: say("improper_and_unknown_usd", usd) }, { label: "Overpaid per $100", get: say("overpaid_per_100_usd", (n) => `$${n.toFixed(2)}`) }, { label: "Underpaid per $100", get: say("underpaid_per_100_usd", (n) => `$${n.toFixed(2)}`) }] },
  { key: "national-parks", source: "federal-parks", level: "federal", tab: "National parks", title: "National parks", ask: "Which parks welcome the most people per dollar?", noun: "parks", mode: "trend", basis: "none", artBy: "parent",
    about: "What the Park Service spends to run each national park, and how many people visit.", yards: [], pool: (t) => t.group === "national park", keep: (t) => t.group === "national park", label: (t) => (t.name === "Compensation" ? "VA disability compensation" : t.name).replace(/ (NP|N&PP|NP & PRES|NPP).*$/i, ""),
    standard: "No fair standard, so no grade", standardLong: "A remote park isn't bad value because few people make the trip. Protecting the land is the point, and nobody publishes a good measure of how well that's done. The line shows what's typical for a park with that budget.",
    x: (t) => t.metrics.park_base_spending_usd, y: (t) => t.metrics.recreation_visits, spent: (t) => t.metrics.park_base_spending_usd, logX: true, logY: true,
    xAxis: { label: "Yearly park budget spent", short: "Budget", unit: "a year", fmt: usd }, yAxis: { label: "Visits a year", short: "Visits", unit: "visits", fmt: big }, lineText: "Typical for the budget",
    extra: [{ label: "Cost per visit", get: say("spending_per_visit_usd", usd) }, { label: "Acres", get: say("gross_acres", whole) }] },
];
/** A league whose standard couldn't be sourced is dropped, never graded on a guess. */
const NEEDS: Record<string, string[]> = { "city-buses": ["bus_usd_per_trip"], subways: ["subway_usd_per_trip"], "rail-building": ["rail_tunnel_usd_per_mile", "rail_surface_usd_per_mile"] };
export const LEAGUE_CONFIG = ALL.filter((c) => (NEEDS[c.key] ?? []).every((k) => Number.isFinite(val(k)))).map((c) => ({ ...c, peers: peersFor(c.key) }));
