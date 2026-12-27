# ACCESSMAP – Barrier-Free Life Map
## Technical Report (D1) – Atlântia SW01 Software Projects

| | |
|---|---|
| Team | `[TEAM NAME]` · Team ID `[ID]` |
| Level | `[Level 06 / 07]` |
| Official version | Commit `[HASH]` · repository `[URL]` |
| Dataset | Synthetic demo network (Yalova, labelled "DEMO VERİSİ") + OpenStreetMap (ODbL) |

**Abstract.** ACCESSMAP is a responsive web application that plans pedestrian routes for wheelchair users and people with reduced mobility in Turkey. Every road segment is classified as *suitable*, *conditional*, *unsuitable* or *unknown* for the user's own profile. Missing data is never treated as accessible or as inaccessible. Routes are computed with A* over a custom cost function. We also designed an adaptive method, AAR (Adaptive Accessibility Routing), that reduces the share of unknown segments on the recommended route at a bounded detour. On a synthetic benchmark of 100 random pairs, a shortest-distance route contained at least one unsuitable segment in 90.6% of cases; the accessibility-aware algorithms in 0%.

---

## 1. Problem

Common navigation apps optimise for distance or time. For a wheelchair user, a short route with five steps, a 9% slope or a 70 cm sidewalk is not a route at all. A second, less visible problem is **missing data**. In OpenStreetMap, most Turkish sidewalks have no slope or width information. A system that assumes "no data = accessible" can send a user to a staircase; a system that assumes "no data = inaccessible" finds almost no routes. Neither is honest.

**Research question.** How can we recommend routes that never knowingly include unsuitable segments, that prefer measured segments over unknown ones, and that clearly tell the user how much of the route is uncertain?

## 2. Target users

- **Manual wheelchair users:** most sensitive to slope and surface. Default limits: maximum slope 6%, minimum width 0.9 m, no stairs.
- **Powered wheelchair users:** maximum slope 10%, minimum width 1.0 m, no stairs.
- **Assisted mobility** (companion, walker): maximum slope 8%, minimum width 0.8 m, stairs are conditional instead of blocking.
- **Data contributors and moderators:** citizens report obstacles; an administrator verifies them.

All limits can be adjusted by the user on the profile page.

## 3. Solution overview

1. A full-screen map shows the pedestrian network coloured by suitability for the selected profile: **green** (measured and suitable), **orange** (conditional), **red** (unsuitable), **grey** (no data, dashed line so that colour is not the only signal).
2. The user picks a start and end point (map tap, place search or current location). The app returns a recommended route, alternatives, the duration, a status breakdown, warnings and a plain-language "Why this route?" explanation.
3. Tapping a segment shows a 0–100 accessibility score with factor-level reasons, or **"Uncertain"** when too little is known.
4. Users report obstacles in 8 categories with an optional photo. Unverified reports only add a warning and a cost; only administrator-verified reports change the data. A single false report cannot block a route.
5. An admin dashboard shows statistics, a moderation queue, user management, and CSV / GeoJSON import of field measurements.
6. **Sensory accessibility:** profiles for blind/low-vision and deaf/hard-of-hearing users. Turn-by-turn directions are generated from the route geometry and shown as text, read aloud (the most natural installed voice is chosen automatically, with short alert tones before turns, hazards and arrival) and used for GPS-based voice navigation; every spoken message is also shown as a large visual banner. A **vibration language** lets users navigate without looking or listening: left = 2 short, right = 1 long, straight = 1 short, U-turn = 2 long, hazard = 5 rapid, arrival = 2 short + 1 long, off route = 3 long (Android browsers; iOS Safari has no web vibration). Large-text and high-contrast modes are available.
7. **Phone-based slope measurement:** users place the phone on a ramp; the slope is computed from the gravity vector of the accelerometer (tan θ = √(ax²+ay²)/|az|, independent of the phone's rotation on the surface). The steepest of several readings is stored as a user measurement with 60% reliability; it cannot overwrite administrator-verified data. This directly addresses the missing-data problem (Section 9.3).
8. **Accessible places:** wheelchair-accessible toilets, elevators and disabled parking are downloaded from OpenStreetMap together with the path network. Accessibility is taken only from explicit OSM tags (`wheelchair`, `toilets:wheelchair`, `capacity:disabled`); without a tag the place is shown as unknown.
9. **Turkish / English interface:** a translation layer (dictionary + patterns for sentences with numbers) translates the interface, directions and spoken guidance; the language follows the browser and can be switched in the menu. Place and street names are not translated.
10. **Single-file delivery:** the same code is also built into one HTML file (database in the browser via SQLite/WebAssembly), published as a web link.
11. Two data modes: **Turkey (OSM)**, downloaded on demand for the visible area anywhere in Turkey, and **Demo (Yalova)**, a labelled synthetic network used for testing and as a backup demo.

## 4. Methodology and design principles

- **Unknown ≠ accessible ≠ inaccessible.** Unknown critical data (slope, width, stairs) produces grey status, an explicit uncertainty cost, and an "Uncertain" score. It never yields green.
- **Hard constraints, soft preferences.** Known violations are removed from the graph (infinite cost); comfort factors become non-negative costs.
- **Profile-dependent evaluation.** The same segment can be red for one user and green for another.
- **Explainability.** Every status, score and route comes with human-readable reasons.
- **Measure, don't claim.** Algorithms are compared with a reproducible benchmark (fixed seed) and reported with their costs, not only their benefits.
- **Abuse resistance.** Crowd reports need verification before they become facts.

## 5. Technologies and justification

| Technology | Role | Why |
|---|---|---|
| Next.js 15 (App Router), React 19, TypeScript | UI and API in one project | One language end to end; typed data contracts between algorithm, API and UI |
| Tailwind CSS | Styling | Consistent, mobile-first, accessible focus styles |
| Leaflet + react-leaflet (canvas renderer) | Map | Open source, lightweight; canvas keeps thousands of segments smooth on phones |
| OpenStreetMap, Overpass API, Nominatim | Map data, network download, place search | Open data covering all of Turkey; no API keys |
| SQLite: built-in `node:sqlite` (Node.js) / sql.js WebAssembly (single-file build), indexed bounding-box table | Storage and spatial index | Zero-configuration, no native compilation, runs offline on a laptop; fast bounding-box queries |
| Web Speech API (speechSynthesis, SpeechRecognition) | Voice guidance, voice search | Built into browsers, Turkish voice, no keys; recognition is optional |
| Vite + vite-plugin-singlefile | Single-file build | The whole app in one HTML file: opens with a double click or a link, no installation |
| Recharts, Lucide | Charts, icons | Admin statistics and benchmark charts |
| Vitest | Unit tests | Fast TypeScript-native test runner |

The routing algorithms are implemented from scratch (no routing library), so every line can be explained.

## 6. Architecture

Layered design; dependencies point downward only. A full diagram and data model are in the architecture record (D5).

```
UI (React)       MapApp · BottomSheet · RoutePanel · SegmentDetail · ReportForm · Admin
                        │ HTTP / JSON
API (Next.js)    /api/network · /api/route · /api/segments/:id · /api/reports · /api/admin/*
                        │
Data             repo.ts (SQLite + bbox index) · tile cache · report overlay · importers
                        │                          │
Pure algorithms  assess · cost · search (Dijkstra/A*) · adaptive (AAR) · scoring · metrics
External         Overpass (OSM download, retry with backoff) · Nominatim (search) · OSM tiles
```

**Turkey-scale data.** The country is divided into 0.02° × 0.02° tiles (about 2.2 × 1.7 km). When the user views or routes in an area, only the missing tiles are downloaded from Overpass, converted into segments and stored; later requests are served from the cache. OSM ways are split at junction nodes; tags such as `highway=steps`, `incline`, `width`, `surface`, `kerb` and crossing types are mapped to segment fields; missing tags stay `null`. Route requests are limited to 10 km straight-line distance and endpoints must lie within 300 m of the network.

**Request flow (route).** Validate input → ensure tiles → build graph for the area around both points → snap endpoints → apply pending/verified reports → run AAR → return candidates, metrics and explanations.

## 7. Key algorithms

### 7.1 Segment status (`assess.ts`)
Rules are evaluated in a fixed order:
1. **Red** if any known violation: stairs without ramp (orange for the assisted profile), verified blocking obstacle, |slope| > limit, width < limit, damaged surface with high surface sensitivity, crossing without curb ramp (orange for assisted).
2. **Grey** if any critical field (slope, width, stairs) is unknown.
3. **Orange** if close to a limit (slope > 80% of max, width < min + 0.15 m), demanding surface, unverified obstacle report, unmarked crossing, unknown curb ramp, or data confidence < 0.5.
4. Otherwise **green**.

A known violation outranks missing data. Data confidence = source reliability × freshness: full for measurements under 6 months old, decreasing linearly to 0.4 at 3 years, halved if the measurement date is unknown.

### 7.2 Cost function (`cost.ts`)
For a segment of length *L*:

cost = *L* + slope + surface + width + obstacle + uncertainty

- slope = *L* · 3 · slopeSensitivity · d · (|s| / maxSlope)², with d = 1 uphill, 0.6 downhill
- surface = *L* · 2 · surfaceSensitivity · difficulty(surface)
- width = *L* · 1.5 · deficit below a comfort width (min + 0.5 m)
- obstacle = fixed + length-proportional penalties for unverified or partial obstacles, stairs with companion, unmarked crossings
- uncertainty = *L* · λ · (unknownRatio · 1.5 + (1 − confidence) · 0.5), with λ = 2 · riskAversion · multiplier
- red segments: cost = ∞ (edge excluded)

### 7.3 Search (`search.ts`)
One implementation with a binary heap serves as Dijkstra (heuristic weight 0) and A* (heuristic = haversine distance to the goal). **Admissibility:** every penalty is ≥ 0, so each edge costs at least its length; straight-line distance never exceeds the remaining path length, so the heuristic never overestimates and A* returns the same optimal cost as Dijkstra. Both properties are checked by unit tests.

### 7.4 AAR – Adaptive Accessibility Routing (`adaptive.ts`)
1. **Base route:** A* with the accessibility cost. If none exists, a *diagnostic route* that allows red segments is returned so the user sees which barriers cut the way. It is never recommended.
2. **Adaptive uncertainty loop:** while more than 20% of the route length is unknown (max. 4 iterations), λ is doubled and A* is re-run. The loop stops if the route exceeds 1.5× the base length. A candidate is kept only if it overlaps less than 90% with existing ones.
3. **Alternatives:** edges of existing candidates are penalised ×1.6; new routes must overlap < 75% and stay within 1.8× the base length.
4. **Lexicographic selection:** (number of unsuitable segments, uncertainty tier in 10% steps above the target, accessibility cost).
5. **Explanation** and warnings, e.g. "40% of this route has no measurement data."

The rationale: a single fixed λ either ignores uncertainty or makes every route detour. AAR increases caution only when the route is mostly unknown, and only within a bounded detour.

### 7.5 Accessibility score (`scoring.ts`)
Weighted factors: slope 0.30, width 0.20, surface 0.15, ramp/stairs 0.15, obstacle 0.10, data reliability 0.10. Unmeasured factors are **excluded**, not scored as zero. If the measured weight of the critical factors (slope, width, surface, ramp) is below 70%, the score is **"Uncertain"**; a partial score is shown for information only. A hard failure (slope above the limit, stairs without ramp, verified blocking obstacle, insufficient width) caps the score at 25.

## 8. Development process

`[TEAM: describe your real process – timeline, who did what, meetings, how you tested ideas, what you changed after testing. Keep it truthful and consistent with the D6 declaration.]`

Main iterations of the product:
1. Requirements from the brief: four statuses, no assumptions about unknown data, profiles, reporting, scoring, admin, algorithm comparison.
2. Core algorithms and unit tests on a small synthetic network.
3. Demo dataset for Yalova, admin dashboard, import, benchmark page.
4. Turkey mode: tile-based OSM download, caching, retry logic, place search.
5. Mobile-first interface redesign (bottom sheet, large touch targets) and end-to-end checks in a phone-sized browser.

Generative AI (Claude, via Claude Code) was used substantially for code, tests and documentation; details are in the declaration (D6).

## 9. Testing and results

### 9.1 Automated tests
84 unit tests in 9 files (`npx vitest run`, all passing):
- status rules: unknown is never green, known violation outranks missing data, profile-dependent results
- routing: A* and Dijkstra find equal cost, A* expands fewer nodes, red is never traversed, costs ≥ length, infeasible case returns a diagnostic route, AAR prefers a measured route and explains it
- scoring: "Uncertain" instead of zero, unmeasured factors don't lower the mean, hard-failure cap
- reports and import: pending reports don't block, verified road works do, CSV/GeoJSON parsing and validation
- slope measurement: tilt formula independent of phone rotation, calibration, rejection of unstable readings; user measurements stored with low reliability and refused on verified segments
- guidance and sensory profiles: turn classification, merged instructions, warnings, route progress, stairs/crossing rules for blind and deaf users
- vibration language: every pattern is distinct, slight turns use the main turn pattern, hazard pattern follows the turn
- English interface: dictionary and pattern translation of reasons, announcements and generated directions; untranslatable names are kept unchanged
- accessible places: OSM tags mapped to toilet/elevator/parking, accessibility only from explicit tags, place queries do not leak into the path network
- OSM: tile coverage, splitting at junctions, stairs detection, joining neighbouring tiles, retry with exponential backoff

End-to-end scenarios (route, segment detail, report, layers, search, admin, benchmark, profile) were run with a scripted headless browser at phone (iPhone 13) and desktop (1440×900) sizes without errors.

### 9.2 Algorithm benchmark (synthetic demo network)
100 random origin–destination pairs, seed 42, manual wheelchair profile, 96 pairs comparable (in 4 pairs no suitable route exists and the system reports this).

| Algorithm | Avg. length | Routes with unsuitable segment | Unknown share | Criteria met | Expanded nodes |
|---|---|---|---|---|---|
| Classic Dijkstra (distance only) | 921 m | 90.6% | 0.39 | 32% | 71 |
| Dijkstra (accessibility cost) | 1115 m | 0% | 0.44 | 56% | 64 |
| A* (accessibility cost) | 1115 m | 0% | 0.44 | 56% | 50.5 |
| AAR | 1340 m | 0% | 0.35 | 65% | 219 (≈ 1 ms) |

**Interpretation.**
- Distance-only routing is unsafe for this user group on this network.
- A* finds the same routes as Dijkstra with about 21% fewer node expansions.
- AAR lowers the unknown share from 0.44 to 0.35 and raises the criteria-met rate from 56% to 65%, **at a cost**: routes about 20% longer and about 4× more computation (still around 1 ms). This is a trade-off, not general superiority. The results apply to the synthetic network only.

### 9.3 Real OpenStreetMap test
- **Yalova:** 2 tiles, 3,097 segments downloaded in about 43 s; served from cache afterwards in about 2.5 s. A 999 m route was found with 2 alternatives; 100% of it was unknown, and the app showed a clear warning. Algorithm time: 14 ms.
- **Ankara Kızılay:** 4,009 segments; stairs near metro entrances were correctly shown red for the manual profile.
- In the downloaded data, 0 segments had slope or width tags, while stairs, surfaces and some crossings were tagged. Real OSM data alone is therefore insufficient for confident wheelchair routing. ACCESSMAP makes this visible instead of hiding it.

## 10. Limitations and future work

**Limitations**
- Sparse real-world data: in OSM most segments are grey; the demo network is synthetic.
- Profile limits and score weights are reasonable starting values, not calibrated with users or experts.
- No user study with wheelchair users has been conducted yet.
- The admin panel has no authentication; it demonstrates the workflow and must not be published as is.
- The first download of an area depends on the public Overpass service and can take tens of seconds; the basemap and place search need internet.
- Indoor routes and public transport are not modelled; elevators are shown as places, but their operating status is unknown.
- Vibration guidance does not work in iOS browsers; real-device testing of voice, vibration and the slope sensor is still pending.
- The phone slope measurement has not been compared with a professional inclinometer yet.

**Future work**
- Field measurement campaigns (slope, width) with municipalities and associations, imported via CSV/GeoJSON.
- User testing to calibrate limits and weights.
- Authentication and moderation roles.
- Validating phone slope readings against a digital inclinometer on real ramps.
- Elevator out-of-order status (via verified reports) and accessible public transport stops.

## References
1. OpenStreetMap contributors. OpenStreetMap data, ODbL 1.0. https://www.openstreetmap.org/copyright
2. Overpass API. https://wiki.openstreetmap.org/wiki/Overpass_API
3. Nominatim usage policy. https://operations.osmfoundation.org/policies/nominatim/
4. Hart, P. E., Nilsson, N. J., Raphael, B. (1968). A Formal Basis for the Heuristic Determination of Minimum Cost Paths. *IEEE Transactions on Systems Science and Cybernetics*, 4(2), 100–107.
5. Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. *Numerische Mathematik*, 1, 269–271.
6. `[TEAM: add the accessibility standards you actually consulted, e.g. TS 9111 / ADA, with the exact clauses.]`
