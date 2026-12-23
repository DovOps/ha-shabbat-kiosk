"""Fictional area records verify the portable Oref policy."""

import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / "custom_components/shabbat_kiosk/alert_model.py"
spec = importlib.util.spec_from_file_location("alert_model", path)
model = importlib.util.module_from_spec(spec)
spec.loader.exec_module(model)

HOME = "Example Home Area"
OTHER = "Example Remote Area"


def record(category, stamp, *, source="mobile", area=HOME, title=None):
    return {
        "area": area, "category": category, "source": source,
        "timestamp": stamp, "date": str(stamp),
        "title": title if title is not None else ("האירוע הסתיים" if category == 13 else "Example"),
    }


class ModelTest(unittest.TestCase):
    def setUp(self):
        self.known = {}
        self.areas = [HOME]

    def apply(self, event):
        return model.apply_record(self.known, event, self.areas)

    def phase(self, now, home="off", enum="ok", minutes=20):
        return model.display_status(self.known, self.areas, home, enum, now, minutes)[0]

    def test_warning_repeats_and_duration_config(self):
        self.assertTrue(self.apply(record(14, 100)))
        self.assertEqual(self.phase(699, minutes=10), "warning")
        self.assertTrue(self.apply(record(14, 650)))
        self.assertEqual(self.phase(1249, minutes=10), "warning")
        self.assertEqual(self.phase(1250, minutes=10), "normal")
        self.assertEqual(self.phase(1250, enum="pre_alert", minutes=10), "warning")
        self.assertEqual(self.phase(1250, home="unavailable", enum="unavailable", minutes=10), "warning")

    def test_shelter_latched_until_newer_verified_local_end(self):
        self.assertTrue(self.apply(record(1, 200)))
        for event in [
            record(13, 300, source="synthetic"), record(13, 300, area=OTHER),
            record(13, 199), record(13, 300, title="עדכון"),
            record(13, 300, title="לא ניתן לצאת מהמרחב המוגן"),
            record(14, 400), record(1, 200),
        ]:
            self.assertFalse(self.apply(event))
            self.assertEqual(self.phase(10000), "shelter")
        self.assertEqual(self.phase(10000, home="unavailable", enum="unavailable"), "shelter")
        self.assertTrue(self.apply(record(13, 401, title="ניתן לצאת מהמרחב המוגן")))
        self.assertEqual(self.phase(402), "normal")
        self.assertFalse(self.apply(record(1, 200)))

    def test_multiple_areas_and_other_category(self):
        self.areas = [HOME, OTHER]
        self.assertTrue(self.apply(record(1, 200)))
        self.assertTrue(self.apply(record(2, 201, area=OTHER)))
        self.assertTrue(self.apply(record(13, 300)))
        self.assertEqual(self.phase(400), "shelter")
        self.assertTrue(self.apply(record(13, 401, area=OTHER)))
        self.assertEqual(self.phase(402), "normal")
        self.assertTrue(self.apply(record(7, 500)))
        self.assertEqual(self.phase(501), "alert")

    def test_unknown_and_synthetic(self):
        self.assertFalse(self.apply(record(1, 1, source="synthetic")))
        self.assertEqual(self.phase(1, home="unavailable", enum="unavailable"), "unavailable")
        self.assertEqual(self.phase(1, home="on", enum="alert"), "alert")
        self.assertEqual(model.display_status({}, self.areas, "on", "alert", 1, 20, True)[0], "unavailable")

    def test_normalize_provider_local_timestamp(self):
        sample = model.normalize({
            "data": HOME, "category": 13, "channel": "tzevaadom",
            "title": "הארוע הסתיים", "alertDate": "2026-06-01 09:00:00",
        })
        self.assertEqual(sample["date"], "2026-06-01T09:00:00+03:00")
        self.assertTrue(model.verified_clear(sample))
        self.assertIsNone(model.normalize({"alertDate": "invalid"}))

    def test_restore_record_map_keeps_red(self):
        import json

        self.assertTrue(self.apply(record(1, 100)))
        self.known = json.loads(json.dumps(self.known))
        self.assertEqual(self.phase(1000000, home="unavailable", enum="unavailable"), "shelter")
        self.assertTrue(self.apply(record(13, 101)))
        self.assertEqual(self.phase(1000000), "normal")


if __name__ == "__main__":
    unittest.main()
