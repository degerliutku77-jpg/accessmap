# D5 – Software Architecture Record

**Project:** ACCESSMAP – Intelligent Accessible Navigation System (Engelsiz Yaşam Haritası)
**Category:** Atlântia SW01 – Software Projects (web application)
**Team:** _[team name – to be filled]_ · **Level:** _[06 / 07]_
**Submitted version:** _[git commit hash / tag – to be filled at the deadline, SW01.5.2]_

---

## 1. Problem → target user → solution (SW01.2.1, SW01.3.3)

| | |
|---|---|
| **Problem** | Ordinary map routing optimises distance or time. A wheelchair user can be sent over stairs, steep slopes, narrow or broken sidewalks. In addition, most sidewalks have **no measured accessibility data**, and existing tools usually treat "unknown" as "fine". |
| **Target users** | Manual and powered wheelchair users, people with assisted mobility (walker, companion), and municipal staff who collect and verify accessibility data. |
| **Solution** | A responsive web application that (1) colours the pedestrian network by suitability **for the user's own profile**, (2) computes routes with a multi-term accessibility cost and an adaptive uncertainty loop (AAR), (3) explains each recommendation, and (4) lets users report barriers that an administrator verifies. |
| **Design principle** | Unknown data is never assumed accessible or inaccessible. `null` means "not measured" in every layer (database, algorithms, UI). |

## 2. Technology choices (SW01.3.5 – only what the project needs)

| Need | Choice | Why |
|---|---|---|
| Web UI + server API in one codebase | Next.js 15 (App Router), React 19, TypeScript 5 | One language end-to-end; typed data contracts between API and UI. |
| Map | Leaflet + react-leaflet, OpenStreetMap tiles | Open data, no API key (SW01.4.2). |
| Road data for all of Türkiye | OpenStreetMap via Overpass API, cached as tiles | Real geometry nationwide; downloaded only where used. |
| Storage | SQLite (`node:sqlite` on Node.js; sql.js/WebAssembly in the single-file build) with an indexed bounding-box table | Single file, no external server, fast bounding-box queries; works on a laptop at the venue (SW01.5.8). |
| Charts (admin, benchmark) | Recharts | Declarative React charts. |
| Tests | Vitest | Fast TypeScript unit tests. |

No authentication system is implemented (see §8 Limitations): the admin panel is a demonstration of the workflow, not a secured production system.

## 3. Layered architecture (SW01.3.4: UI → application logic → data/services → output)

```mermaid
flowchart TB
  subgraph UI["User interface (browser) – src/components, src/app"]
    Map["MapView (Leaflet, canvas renderer)"]
    Sheet["BottomSheet / side panel: route planner, RoutePanel, SegmentDetail, ReportForm"]
    Admin["Admin dashboard, Benchmark page, Profile page"]
    LS[("localStorage: user profile, data mode")]
  end

  subgraph API["Application layer – Next.js route handlers, src/app/api"]
    NET["POST /api/network"]
    ROUTE["POST /api/route"]
    SEG["GET/PATCH /api/segments/:id"]
    REP["/api/reports (+ photo upload)"]
    ADM["/api/admin/* (stats, import, reset, users)"]
    BEN["/api/benchmark"]
  end

  subgraph LOGIC["Domain logic – pure TypeScript, src/lib/routing (unit-tested, no I/O)"]
    ASSESS["assess.ts – status green/orange/red/gray"]
    COST["cost.ts – multi-term cost"]
    SEARCH["search.ts – Dijkstra / A* (binary heap)"]
    AAR["adaptive.ts – AAR algorithm"]
    SCORE["scoring.ts – 0–100 score or 'Uncertain'"]
    METRICS["metrics.ts, benchmark.ts"]
  end

  subgraph DATA["Data & services – src/lib/data, src/lib/osm"]
    REPO["repo.ts – queries, graph cache (LRU), tile loader"]
    OVERLAY["reportOverlay.ts – reports → segment attributes"]
    OSM["overpass.ts – OSM → segments, tiles.ts – 0.02° grid"]
    DB[("SQLite: nodes, segments, segments_bbox, tiles, reports, pois, users")]
  end

  EXT1[["Overpass API (OSM data)"]]
  EXT2[["Nominatim (place search, on submit only)"]]
  EXT3[["OSM tile server (base map)"]]

  Map --> NET & ROUTE & SEG
  Sheet --> ROUTE & SEG & REP
  Admin --> ADM & BEN
  UI -. search .-> EXT2
  Map -. tiles .-> EXT3
  NET & ROUTE & SEG & REP & ADM & BEN --> REPO
  REPO --> OVERLAY
  REPO --> OSM --> EXT1
  REPO <--> DB
  ROUTE --> AAR --> SEARCH
  AAR --> COST --> ASSESS
  SEG --> SCORE --> ASSESS
  BEN --> METRICS
```

The domain logic in `src/lib/routing` has **no database, network or UI dependencies**. It receives a `RoadGraph` and a `UserProfile` and returns results. This is what makes it unit-testable and lets the same code run in the live app, in the benchmark script and in tests.

## 4. Data model

| Table | Key fields | Notes |
|---|---|---|
| `nodes` | id, lat, lng | OSM nodes use id `o<osmId>` so neighbouring tiles join automatically. |
| `segments` | id, from, to, name, length, **slope, width, surface, has_stairs, has_ramp, crossing, curb_ramp** (all nullable), measured_at, reliability, source, obstacle (JSON) | `NULL` = not measured. `source` ∈ osm, demo, field, verified_report, user_report. |
| `segments_bbox` | Segment bounding boxes with a B-tree index | Bounding-box query for a map view or a route area. |
| `tiles` | key, fetched_at, segment_count | Which 0.02° tiles have been downloaded from OSM. |
| `reports` | category (8), description, lat, lng, segment_id, photo, status (pending/verified/rejected/resolved) | Linked to the nearest segment within 40 m. |
| `pois`, `users`, `meta` | – | Demo points of interest, admin users, settings. |

**Report overlay** (`reportOverlay.ts`): a *pending* report adds an unverified obstacle (penalty, orange), but never closes a road on its own (protection against misuse). A *verified* report changes the segment (e.g. stairs → red). Rejected or resolved reports have no effect.

## 5. Main request flows

**Map view (Türkiye mode).** Map `moveend` (debounced 450 ms) → `POST /api/network {bbox, profile}` → if the view is larger than 0.08°, return `tooLarge` (user is asked to zoom in) → `ensureTiles(bbox)` downloads only **missing** 0.02° tiles from Overpass (serialised, retry with backoff on 429/502/503/504) → segments are read through the R\*Tree → each is assessed for the profile → a lightweight JSON (id, points, status, short reason, score) is sent to the browser.

**Route.** `POST /api/route {start, end, profile, mode}` → checks: inside Türkiye, ≤ 10 km straight-line → tiles of the route area are ensured → graph is built for that area → start/end are snapped to the nearest node (≤ 300 m) → **AAR** produces up to 4 ranked candidates with explanations → a classic distance-only Dijkstra is computed for comparison.

**Segment detail.** `GET /api/segments/:id?profile=…` → full score breakdown (factors, weights, coverage) for that profile.

## 6. Key algorithms (summary; details in `docs/ALGORITMA.md`)

1. **Segment status** (`assess.ts`): red (a known hard violation for this profile: slope > max, width < min, stairs without ramp when stair tolerance is 0, verified blocking obstacle, damaged surface with high surface sensitivity, crossing without curb ramp for wheelchair profiles) is checked **before** gray (critical data – slope, width, stairs – missing). Then orange (conditional: near a limit, unverified report, unmarked crossing, low confidence…) and green (measured and suitable).
2. **Cost** (`cost.ts`): `cost = distance + slope + surface + width + obstacle + uncertainty`. Every term is ≥ 0, so cost ≥ distance, so the straight-line heuristic is **admissible** and A* returns the same optimum as Dijkstra (verified by tests). Red segments cost ∞. Uphill slope weight 1.0, downhill 0.6.
3. **AAR** (`adaptive.ts`): base A* → while unknown ratio > τ = 20 % (max 4 iterations) double the uncertainty weight λ, keeping a candidate only if it is ≤ 1.5 × base length and overlaps < 90 % → penalty-method alternatives (×1.6 on used edges, overlap < 75 %) → lexicographic ranking [unsuitable segments, uncertainty tier (10 % steps above τ), accessibility cost] → explanations. If no feasible route exists, a **diagnostic** route that allows red segments shows *where* the barriers are.
4. **Score 0–100** (`scoring.ts`): weights slope 0.30, width 0.20, surface 0.15, ramp/stairs 0.15, obstacle 0.10, reliability 0.10. If less than 70 % of the critical factors are known, the score is **"Uncertain"** instead of a number.

## 7. Quality measures

- **Separation of responsibilities:** pure logic (`lib/routing`) / data access (`lib/data`, `lib/osm`) / HTTP (`app/api`) / UI (`components`).
- **Input validation:** profiles are clamped by `sanitizeProfile`; bbox and points are validated (`lib/api/params.ts`); uploads limited to 5 MB JPG/PNG/WebP.
- **Error handling:** Overpass failures do not crash the app; cached data is served with a warning and a retry button. Routing returns explicit errors (too far, outside Türkiye, snap distance).
- **Tests:** 84 unit tests (Vitest) for assessment, phone slope measurement, guidance, vibration patterns, English translation, accessible places, cost/routing optimality, AAR ranking, scoring, data import, report overlay, OSM conversion, tile stitching and Overpass retry.
- **Measurement:** `npm run benchmark` compares classic Dijkstra, accessibility Dijkstra, A* and AAR on 100 random pairs (seed 42) on the demo network.
- **No secrets** in code (SW01.4.2): no API keys are needed; Overpass endpoint is configurable by environment variable.

## 8. Known limitations (honest status)

- OpenStreetMap in Türkiye contains almost no slope or sidewalk-width data, so most real roads are **gray**. The system says so instead of inventing data; field measurement (CSV import) and verified reports are the way to fill it.
- The demo network (Yalova) is **synthetic**: geometry and measurements were generated to demonstrate the algorithm. Benchmark numbers refer to this demo data.
- The admin panel has **no login**; it must not be exposed publicly as is.
- First download of a new area depends on the public Overpass service (typically 30–50 s, occasionally unavailable).
- Travel time is a rough estimate from a fixed speed per profile.
