"""
Tests for Flet 1.1.x / 0.x cross-version compatibility helpers, storage key generation,
backward-compatible key migration, and in-memory fallback caching for headless environments.
"""

import os
import sys
import unittest
from unittest.mock import MagicMock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from main import (
    ButtonClass,
    Restaurant,
    _MEMORY_CACHE,
    get_legacy_storage_key,
    get_storage_key,
    load_local_list,
    make_alignment_center,
    make_padding,
    save_local_list,
    set_button_label,
)


class TestCrossVersionCompat(unittest.TestCase):
    """Test suite validating Flet version interoperability, cache fallbacks, and keys."""

    def setUp(self):
        _MEMORY_CACHE.clear()

    def test_get_storage_key_default(self):
        """Verify default group code maps to hungrygohappy_restaurants key."""
        self.assertEqual(get_storage_key("default"), "hungrygohappy_restaurants")
        self.assertEqual(get_storage_key(""), "hungrygohappy_restaurants")
        self.assertEqual(get_storage_key("   "), "hungrygohappy_restaurants")

    def test_get_storage_key_custom(self):
        """Verify custom group codes are trimmed, lowercased, and prefixed."""
        self.assertEqual(get_storage_key("BangkokEats"), "hungrygohappy_restaurants_bangkokeats")
        self.assertEqual(get_storage_key("  lunch-crew  "), "hungrygohappy_restaurants_lunch-crew")

    def test_legacy_storage_key_fallback(self):
        """Verify legacy storage keys are formatted properly for fallback lookups."""
        self.assertEqual(get_legacy_storage_key("default"), "hungry_roulette_restaurants")
        self.assertEqual(get_legacy_storage_key("BangkokEats"), "hungry_roulette_restaurants_bangkokeats")

    def test_memory_cache_roundtrip(self):
        """Verify in-memory fallback cache stores and retrieves Restaurant objects in headless runs."""
        mock_page = MagicMock(spec=[])
        items = [
            Restaurant(
                id="https://maps.google.com/test",
                google_maps_url="https://maps.google.com/test",
                name="Fallback Bistro",
                list_code="test-list",
            )
        ]
        save_local_list(mock_page, "test-list", items)
        loaded = load_local_list(mock_page, "test-list")
        self.assertEqual(len(loaded), 1)
        self.assertEqual(loaded[0].name, "Fallback Bistro")

    def test_button_class_resolved(self):
        """Verify ButtonClass resolves to a valid button constructor across Flet versions."""
        self.assertIsNotNone(ButtonClass)
        self.assertTrue(callable(ButtonClass))

    def test_make_padding_symmetric_and_all(self):
        """Verify make_padding handles symmetric and all parameters gracefully without exceptions."""
        pad_sym = make_padding(vertical=10, horizontal=20)
        self.assertIsNotNone(pad_sym)
        pad_all = make_padding(all=15)
        self.assertIsNotNone(pad_all)

    def test_set_button_label_content_and_text(self):
        """Verify set_button_label supports both Flet 1.1.x (.content) and Flet 0.x (.text)."""
        btn_v1 = MagicMock()
        btn_v1.content = MagicMock()
        btn_v1.content.value = ""
        set_button_label(btn_v1, "V1 Label")
        self.assertEqual(btn_v1.content.value, "V1 Label")

        btn_v0 = MagicMock(spec=["text"])
        btn_v0.text = ""
        set_button_label(btn_v0, "V0 Label")
        self.assertEqual(btn_v0.text, "V0 Label")


if __name__ == "__main__":
    unittest.main()
