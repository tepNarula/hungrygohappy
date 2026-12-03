# In-memory process fallback cache supporting Flet 0.x, 1.1.x, and headless test runners.
_MEMORY_CACHE: Dict[str, str] = {}


def get_storage_key(list_code: str) -> str:
    """
    Generate client storage key matching the web application's HungryGoHappy convention:
    'hungrygohappy_restaurants' for 'default', and with suffix for other lists.
    """
    clean_code = (list_code or "").strip().lower() or "default"
    return "hungrygohappy_restaurants" if clean_code == "default" else f"hungrygohappy_restaurants_{clean_code}"


def get_legacy_storage_key(list_code: str) -> str:
    """
    Generate legacy storage key for backward-compatible migration:
    'hungry_roulette_restaurants' for 'default', and with suffix for other lists.
    """
    clean_code = (list_code or "").strip().lower() or "default"
    return "hungry_roulette_restaurants" if clean_code == "default" else f"hungry_roulette_restaurants_{clean_code}"


def load_local_list(page: ft.Page, list_code: str) -> List[Restaurant]:
    """
    Retrieve cached restaurant objects from native device storage for instant render.
    Supports Flet 0.x client_storage, Flet 1.1.x session store, and in-memory cache.
    Includes backward-compatible fallback to legacy Hungry Roulette keys.
    Returns an empty list if no local cache exists for the specified group code.
    """
    key = get_storage_key(list_code)
    raw = None
    try:
        if hasattr(page, "client_storage") and page.client_storage:
            raw = page.client_storage.get(key)
        elif hasattr(page, "session") and page.session and hasattr(page.session, "store"):
            raw = page.session.store.get(key)
    except Exception:
        raw = None

    if raw is None:
        raw = _MEMORY_CACHE.get(key)

    # Backward-compatible migration: fallback to legacy key if not present under new key
    if not raw:
        legacy_key = get_legacy_storage_key(list_code)
        try:
            if hasattr(page, "client_storage") and page.client_storage:
                raw = page.client_storage.get(legacy_key)
            elif hasattr(page, "session") and page.session and hasattr(page.session, "store"):
                raw = page.session.store.get(legacy_key)
        except Exception:
            raw = None
        if raw is None:
            raw = _MEMORY_CACHE.get(legacy_key)

    if not raw:
        return []

    try:
        data = json.loads(raw)
        return [Restaurant.from_row(r) for r in data] if isinstance(data, list) else []
    except Exception:
        return []


def save_local_list(page: ft.Page, list_code: str, items: List[Restaurant]) -> None:
    """
    Persist current restaurant list to native device storage in serialized JSON format.
    Supports Flet 0.x client_storage, Flet 1.1.x session store, and in-memory cache.
    """
    key = get_storage_key(list_code)
    serialized = json.dumps([asdict(r) for r in items])
    _MEMORY_CACHE[key] = serialized
    try:
        if hasattr(page, "client_storage") and page.client_storage:
            page.client_storage.set(key, serialized)
        elif hasattr(page, "session") and page.session and hasattr(page.session, "store"):
            page.session.store.set(key, serialized)
    except Exception:
        pass
