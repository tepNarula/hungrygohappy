# HungryGoHappy Development Roadmap & Releases History

Project roadmap, security audit findings, and completed feature releases for the HungryGoHappy restaurant recommendation and roulette web application.

---

## Partially Implemented / Unverified

- None at this time.

---

## Pending Security Issues Found by Lovable Scanner

- [ ] **[Critical] Anyone can delete any record in gmaps_list_sources (`RLS_EXPOSURE`)**
  - **Scanner Finding**: Policy `"Group-code list sources are deletable"` on table `public.gmaps_list_sources` contains a `USING (true)` clause that permits unauthenticated deletions of any tracked source record.
  - **Current Disposition**: Deliberately retained per 2026-11-03 product requirement to allow anonymous group-link members to manage and delete tracked sources without requiring a centralized user account system. To be reviewed for group-code scoped deletion tokens.

- [ ] **[Critical] Anyone can delete any record in restaurants (`RLS_EXPOSURE`)**
  - **Scanner Finding**: Policy `"Group-code lists are deletable"` on table `public.restaurants` contains a `USING (true)` clause that permits unauthenticated deletions across the entire table.
  - **Current Disposition**: Deliberately retained per 2026-11-03 product requirement so anonymous group members can remove items from their shared group lists without individual authentication accounts. To be reviewed for group-code scoped deletion tokens.

- [ ] **[Warning] Formula injection in shared-list downloads (Ongoing Data-Boundary Risk)**
  - **Sanitization Status**: Application code strictly sanitizes all user inputs through `safeSpreadsheetText()` prepending `'` to spreadsheet formula trigger characters (`=`, `+`, `-`, `@`, `\t`, `\r`) during both preview import confirmation (`preparePreviewImport`) and CSV export (`csvCell`). Python companion mirrors this behavior in `safe_spreadsheet_text()`.
  - **Why Risk Remains Open at Database Boundary**:
    - Open RLS `INSERT` and `UPDATE` policies allow direct database writes via the public API, bypassing frontend sanitization. A malicious actor could write raw formula payloads directly into `restaurants.name`.
    - No PostgreSQL `CHECK` constraint or `BEFORE INSERT/UPDATE` trigger exists in the database schema to reject formula payloads at the persistence layer.
    - Downstream automated spreadsheet consumers or data pipelines ingesting database rows directly without calling `safeSpreadsheetText()` could evaluate injected formulas.
    - Certain spreadsheet parsers automatically strip leading single-quote escape characters (`'`) upon import and re-evaluate the cell contents.

---

## Pending Fixes, Features, and Enhancements

- [ ] (2026-11-09) List share URL QR code display:
  - [ ] Display the list's full shareable URL as a scannable QR code on the Share dialog so users can quickly share the list in person with nearby smartphone users
- [ ] (2026-11-05) Test suite inventory & test scripts directory structure:
  - [ ] Move deprecated/obsolete test files into `/src/test/deprecated/`
  - [ ] Keep standalone executable Python test scripts under `/src/test/python-scripts/`
- [ ] (2026-11-04) Shared Google Maps list import & tracked list synchronization polish:
  - [ ] Display location details (city/province/country) on the import preview and add places confirmation dialog
  - [ ] Auto-assign country to "Thailand" when coordinates fall within the Bangkok metropolitan bounding box if upstream Google Maps omits country metadata
  - [ ] Initialize `last_synced_at` to the import timestamp when adding and tracking a list, replacing the empty "Not synced yet" label
  - [ ] Improve responsiveness of the manual refresh list UI in the Tracked Lists Manager dialog to update sync status immediately after fetch completes

---

## Completed Features

- [x] (2026-12-23) Tracked Google Maps list refresh optimization with politeFetch fallback:
  - [x] Directly query Google entity list endpoint using stored `gmaps_list_id` as primary fast path, eliminating shortlink redirect hops and reducing HTTP 429 rate-limiting triggers
  - [x] Retain shortlink expansion and existing `politeFetch` retry mechanism as an automatic fallback when direct list query fails
  - [x] Short-circuit immediately on HTTP 429 responses to prevent compounding provider cooldown penalties
  - [x] Added 3 focused unit tests in `src/test/gmaps-retries.test.ts` verifying fast-path, fallback, and rate-limiting abort (47 web + 29 Python = 76 tests passing)
- [x] (2026-12-22) Dedicated sortable restaurant visit list responsive scaling:
  - [x] Dynamically scale the slide-out sheet drawer container up to 90% of viewport width (`max-w-[90vw]`) when viewing "All restaurants", and retain compact `max-w-md` in default settings view
- [x] (2026-12-21) Dedicated sortable restaurant visit list layout polish:
  - [x] Full-width URL row spanning all 4 columns in edit mode (`colSpan={4}`) with mono/small styling and blur validation via `isValidGmapsUrl`
- [x] (2026-12-18) Review before adding UI polish:
  - [x] Widen review dialog up to 90% of viewport (`max-w-[90vw]`)
  - [x] Use a wrapping `<textarea>` for place names so long titles remain fully readable and editable without horizontal overflow
- [x] (2026-12-16) Location metadata & place opening hours backend pipeline:
  - [x] Resolve weekly opening hours on the server via `fetchPlaceHours` and compute real-time status badges (Open, Closing soon, Closed, Opening soon)
  - [x] Extract canonical 64-bit unsigned place IDs (`toHexId`, `normalizePlaceId`) and fallback to URL place ID extraction
  - [x] Filter roulette candidates by location string and provide location chips
  - [x] Added 14 focused place-ID and opening-hours tests (44 web + 29 Python = 73 tests passing)
- [x] (2026-12-10) HungryGoHappy global rebranding:
  - [x] Rebranded document titles, metadata, OpenGraph tags, UI headers, and companion apps from Hungry Roulette to HungryGoHappy
  - [x] Migrated browser storage keys to `hungrygohappy-restaurants` with automatic legacy fallback
- [x] (2026-11-30) Python companion app Flet 1.1.x compatibility & packaging:
  - [x] Refactored `python-src/main.py` for Flet 1.1.x (`ft.run`, async launchers, dynamic button classes)
  - [x] Added cross-version compatibility test suite `test_compat.py` (29 Python unit tests passing)
  - [x] Configured `Makefile` and `pyproject.toml` for pip, debian, and APK builds
- [x] (2026-11-20) Theme switcher & high-specificity dark mode tokens:
  - [x] Added persistent dark/light theme toggle in top header controls with anti-FOUC script
  - [x] Calibrated light-mode background token to warm neutral `oklch(0.95 0.02 70)`
- [x] (2026-11-10) Development Roadmap & Releases History page (`/roadmap`):
  - [x] Built dedicated markdown-rendered roadmap page reading from `ROADMAP.md`
- [x] (2026-11-04) Dedicated sortable restaurant visit list:
  - [x] Added compact settings sheet with frequency and recency sorting, inline editing, and CSV export
- [x] (2026-11-03) Tracked Google Maps Lists Manager & scheduled refresh:
  - [x] Cloud synchronization for shared Google Maps lists in `gmaps_list_sources`
  - [x] Daily automated sync job via `/api/public/jobs/refresh-gmaps-lists` with custom name preservation
- [x] (2026-10-26) Google Maps shortlink resolver resilience:
  - [x] Browser-like headers, 429 backoff retry loop (`politeFetch`), and manual 302 redirect tracking
- [x] (2026-10-20) Cloud synchronization & multi-device lists:
  - [x] Group-code URL routing (`/{code}`), Cloud `restaurants` table with RLS, and realtime subscriptions
- [x] (2026-10-14) Initial HungryGoHappy release:
  - [x] Interactive restaurant roulette spinner, CSV import, URL resolution, and visit tracking
