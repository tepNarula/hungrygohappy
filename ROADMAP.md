# Roadmap

## Partially Implemented / Unverified

---

## Pending Security Issues Found by Lovable Scanner

- [ ] (2026-11-03) [Critical] `gmaps_list_sources` deletion & access policy allows any client knowing the group code to read, update, or delete tracked list sources (`DELETE USING (true)`). A shared-list member can drop an entire list source.
- [ ] (2026-11-03) [Critical] `restaurants` deletion & access policy allows any client knowing the group code to read, update, or delete restaurant records (`DELETE USING (true)`).
- [ ] (2026-11-03) [Warning] Formula injection in shared-list downloads: user-supplied place names beginning with `=, +, -, @, \t, \r, \n` can execute arbitrary formulas or commands if opened in spreadsheet software. Neutralized in client-side CSV export and preview confirmation via `safeSpreadsheetText` (prepends `'`), but ongoing risk remains because client-side measures can be bypassed:
  - **Direct API / Database Ingestion**: Open anonymous RLS policies allow anyone with the group code to write directly to the Supabase REST API, bypassing UI sanitization and storing raw formula payloads in PostgreSQL.
  - **Lack of Storage-Layer Enforcement**: No PostgreSQL `CHECK` constraint or `BEFORE INSERT/UPDATE` trigger enforces sanitization at the database persistence layer.
  - **Downstream Consumers**: Any external integration, automated scraper, or future client reading raw database rows without passing through `safeSpreadsheetText` will ingest weaponized cells.
  - **Parser Discrepancies**: Certain third-party CSV parsers, ETL pipelines, or import wizards may strip the leading quote prefix (`'`) and interpret formulas.

---

## Pending Fixes, Features, and Enhancements

- [ ] (2026-11-09) List share URL QR code display:
  - [ ] Display the list's full shareable URL as a scannable QR code on the Share dialog so users can quickly share the list in person with nearby smartphone users
- [ ] (2026-11-05) Test suite inventory & test scripts directory structure:
  - [ ] Maintain an inventory of all unit tests and test-script source files in the repository under `/src/test/`
  - [ ] Move deprecated/obsolete test source files into subdirectory `/src/test/deprecated/`
  - [ ] Move standalone executable Python test scripts into subdirectory `/src/test/python-scripts/`
  - [ ] Maintain `/src/test/README.md` documenting the purpose, coverage, and execution instructions for all test files
- [ ] (2026-11-05) Shared-import and tracked-sync polish:
  - [ ] Set `last_synced_at` on initial import in `register_tracked_source` (currently null until first refresh)
  - [ ] Tracked Lists dialog: reflect refresh in-place without requiring dialog close/reopen
  - [ ] Import Preview: show detected city/province/postal code/country chips alongside place names
  - [ ] Country inference: infer "Thailand" when postal code matches Bangkok pattern (`10xxx`) and country is absent

---

## Completed Features

- [x] (2026-12-23) Tracked Google Maps list refresh optimization with politeFetch fallback:
  - [x] Directly query Google entity list endpoint using stored `gmaps_list_id` as primary fast path, eliminating shortlink redirect hops and reducing HTTP 429 rate-limiting triggers
  - [x] Retain shortlink expansion and existing `politeFetch` retry mechanism as an automatic fallback when direct list query fails
  - [x] Short-circuit immediately on HTTP 429 responses to prevent compounding provider cooldown penalties (and abort remaining cron queue cleanly with a single summary entry)
  - [x] Added 3 focused unit tests in `src/test/gmaps-retries.test.ts` targeting extracted `resolveGmapsData` helper (47 web + 29 Python = 76 tests once verified)
- [x] (2026-12-22) Dedicated sortable restaurant visit list & full-width URL editing:
  - [x] (2026-12-22) Scaled settings drawer container width dynamically to 90% of viewport (`max-w-[90vw]`) when in "All restaurants" view, expanding horizontal reading and editing space for large restaurant catalogs
  - [x] (2026-12-21) Extended full-width URL input row spanning all 4 columns (`colSpan={4}`) in edit mode to maximize horizontal space for inspecting and modifying long Google Maps URLs
  - [x] (2026-11-04) Dedicated sortable visit frequency and last-visit list component accessible from settings panel (`RestaurantVisitList.tsx`, preserving compact gear menu per architecture guidelines)
- [x] (2026-12-18) Review before adding UI polish:
  - [x] Responsive review dialog scales to 90% of the viewport width while retaining a 90vh height limit.
  - [x] Long place names wrap across multiple lines in an editable review field.
  - [x] "Add {N}" remains stacked above "Cancel" in `ImportPreview.tsx`.
- [x] (2026-12-16) Location metadata & place opening hours pipeline:
  - [x] Location filters use synced city, province, postal/ZIP code, and country metadata; older Google place URLs recover embedded feature IDs when the database field is empty.
  - [x] Google opening-hours lookup sends the expected Maps detail-request context and can resolve feature IDs from short links, canonical URLs, or Google place-page markup.
  - [x] Result status reports open/closed schedules, upcoming opening/closing times, 60-minute soon states, overnight hours, and temporary/permanent closures; unavailable provider data remains "Hours unlisted".
  - [x] Added 14 focused place-ID and opening-hours tests (44 web + 29 Python = 73 tests passing); live schedule verification is recorded in the corresponding dev log and on-demand report.
- [x] (2026-12-10) Re-brand to 'HungryGoHappy' everywhere:
  - [x] (2026-12-03) Re-branded web routing head metadata, route titles, and Open Graph tags across `src/routes/`
  - [x] (2026-12-03) Migrated browser local storage keys from `hungry-roulette-restaurants` to `hungrygohappy-restaurants` with automatic legacy fallback
  - [x] (2026-12-03) Updated UI component copy, accessibility back-button labels, and documentation across `SCHEMA.md` and `README.md`
  - [x] (2026-12-10) Completed companion Python app re-branding (`hungrygohappy_restaurants`), legacy fallback migration, Debian packaging target, and 29 automated Python tests
- [x] (2026-11-27) Flet companion application multi-target packaging:
  - [x] (2026-11-27) Multi-target `Makefile` supporting `test`, `run`, `pip`, `deb`, `apk`, and `clean` targets
  - [x] (2026-11-27) Refactored application for Flet 1.1.x compatibility (`ft.run`, `FilledButton`, `Padding`, `Alignment.CENTER`, `UrlLauncher`)
  - [x] (2026-11-27) Added automated regression test suite (`test_compat.py`) with 7 tests validating version interoperability
- [x] (2026-11-27) Theme palette fine-tuning:
  - [x] (2026-11-27) Light-theme background token tuned to `oklch(0.95 0.02 70)` in `src/styles.css`
- [x] (2026-11-10) Historical prebuild chatlog records:
  - [x] (2026-11-10) Created `/dev-logs/{YYYYMMDD-HHMMSS}_ICT_prebuild_chatlog.md` covering pre-build discussions
  - [x] (2026-11-10) Reconstructed historical prebuild logs (builds 2026-11-02 through 2026-11-09) labeled as reconstructed
- [x] (2026-11-10) Top-left header controls & dark theme:
  - [x] (2026-11-10) Persistent Sun/Moon theme toggle in header (`localStorage.hungry_theme`) with default dark mode and anti-FOUC script
  - [x] (2026-11-10) Semantic dark tokens in `src/styles.css` for background, card, popover, surface, and text
- [x] (2026-11-10) Development Roadmap & Releases History page:
  - [x] (2026-11-10) New `/roadmap` route parsing `ROADMAP.md` at compile-time with search filtering, severity badges, and quick-copy
  - [x] (2026-11-10) Gear menu navigation link opening `/roadmap` in a new tab
- [x] (2026-11-09) Location metadata & place opening hours backend pipeline:
  - [x] (2026-11-09) Schema migration adding `city`, `province`, `postal_code`, `country`, and `gmaps_place_id` columns to `restaurants` table
  - [x] (2026-11-09) HTML scrapers extracting address tokens and 64-bit Place IDs from Google Maps desktop/mobile responses
  - [x] (2026-11-09) Place ID normalization converting signed 64-bit integers to unsigned hexadecimal format (`BigInt.asUintN`)
- [x] (2026-11-08) URL display truncation unit tests:
  - [x] (2026-11-08) Added unit tests for `truncateForDisplay()` in `src/test/place-name.test.ts` (7 tests total)
- [x] (2026-11-05) Tracked Google Maps Lists Manager dialog:
  - [x] (2026-11-05) Gear menu button opening tracked lists management dialog (`TrackedListsDialog.tsx`)
  - [x] (2026-11-05) Per-list and sync-all manual refresh triggering cloud sync planner
  - [x] (2026-11-05) Add and untrack Google Maps list sources without deleting places or visit history
  - [x] (2026-11-04) Unit and integration test suite passing (7 tests in `gmaps-retries.test.ts`, `gmaps-sync-plan.test.ts`, and `tracked-sources.test.ts`)
  - [x] (2026-11-05) Live browser end-to-end verification passed (17-place shared list import, tracking registration, multi-device sync)
- [x] (2026-11-05) Upstream Google Maps resolver resilience:
  - [x] (2026-11-05) Browser-like headers (`User-Agent`, `Accept-Language`) and 4-attempt jittered exponential backoff retry loop in `src/lib/gmaps-core.ts`
  - [x] (2026-11-05) Resolves large lists (115+ places) without Google 429 rate-limiting failures
- [x] (2026-11-02) Security & data integrity hardening:
  - [x] (2026-11-02) Formula injection neutralization (`safeSpreadsheetText` prepending `'`) on CSV export and preview confirmation
  - [x] (2026-11-02) URL and name deduplication against existing database rows
  - [x] (2026-11-02) ImportPreview JSX fix: valid className for flex layout
  - [x] (2026-11-02) Mobile Google Maps shortlink resolver: Manual 302 redirect handling reading `Location` header directly to bypass 429 rate-limiting
- [x] (2026-10-24) Multi-user Lovable Cloud synchronization:
  - [x] (2026-10-24) Shared group-code lists (`/{code}`) with real-time updates and localStorage offline caching
  - [x] (2026-10-24) Daily 03:00 Bangkok automated refresh preserving custom names
  - [x] (2026-10-24) Instructional FAQ homepage (`/`) with group-code jump input
- [x] (2026-10-14) Initial Hungry Roulette release:
  - [x] (2026-10-14) Restaurant spinning roulette with "Let's Go!" visit recording
  - [x] (2026-10-14) CSV import, Google Maps shortlink resolver, and visit tracking
