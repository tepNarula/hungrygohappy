### `test_compat.py` — Cross-Version Compatibility & Local Cache (7 tests)
- **Target**: Section 5b helpers, `get_storage_key()`, `get_legacy_storage_key()`, `load_local_list()`, `save_local_list()`, and `_MEMORY_CACHE` in `main.py`.
- **Test Cases**:
  - `test_get_storage_key_default`: Maps default group code to `hungrygohappy_restaurants` matching the web storage key.
  - `test_get_storage_key_custom`: Formats custom group code keys (`hungrygohappy_restaurants_{code}`).
  - `test_legacy_storage_key_fallback`: Validates legacy fallback key generation (`hungry_roulette_restaurants`).
  - `test_memory_cache_roundtrip`: Verifies memory cache stores and deserializes `Restaurant` objects in headless environments.
  - `test_button_class_resolved`: Resolves button constructor across Flet versions.
  - `test_make_padding_symmetric_and_all`: Validates symmetric and all padding creation.
  - `test_set_button_label_content_and_text`: Confirms label updates work on both Flet 1.1.x (`content`) and Flet 0.x (`text`).
