"""Generated timetable fixtures. No HTTP access."""
import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / "custom_components/shabbat_kiosk/ksym.py"
spec = importlib.util.spec_from_file_location("ksym_reader", path)
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)


def row(name, value, style=""):
    return (f'<tr style="{style}"><td class=" zmancol2">{name}</td>'
            f'<td class="zmancol3">{value}</td><td class="zmancol4">דוגמה</td></tr>')


def page():
    return (
        '<table class="zmantable"><tbody><tr><td>Published at: Fri Dec 31 2027 11:00:00 GMT&#43;0200</td></tr>'
        '</tbody><tbody><tr><td class="zmanhead">Shabbat, Jan 1</td></tr>'
        + row("Candle Lighting", "15:30", "DISPLAY: none")
        + row("Candle Lighting", "16:10")
        + row("Erev Shabbat Mincha", "16:25")
        + row("Example", "N/A")
        + row("Morning", "8:30")
        + row("Arvit/Tzeit Shabbat", "17:40")
        + '<tr><td class="zmanhead">Next section</td></tr>'
        + row("Candle Lighting", "12:30") + '</tbody></table>'
    )


class TimetableTest(unittest.TestCase):
    def test_year_rollover_bilingual_dates(self):
        result = reader.parse_schedule(page())
        self.assertEqual(result["date"], "2028-01-01")
        self.assertEqual(result["published_at"], "2027-12-31T11:00:00+02:00")
        self.assertEqual([result["candle_lighting"], result["havdalah"]], ["16:10", "17:40"])
        self.assertEqual([r["date"] for r in result["rows"]], ["2027-12-31"]*2 + ["2028-01-01"]*2)
        self.assertEqual(result["rows"][2]["time"], "08:30")
        self.assertEqual(result["rows"][2]["label_he"], "דוגמה")

    def test_incomplete_ambiguous_and_wrong_dates(self):
        for old, new in [("DISPLAY: none", ""), ("Jan 1", "Jan 2"), ("Jan 1", "Jan 8"),
                         ("17:40", "24:01"), ("16:10", "N/A"), ("Arvit/Tzeit Shabbat", "Other"),
                         ("Published at:", "Other"), ("Morning", "Tzeit Shabbat")]:
            with self.subTest(old=old), self.assertRaises(ValueError):
                reader.parse_schedule(page().replace(old, new))
        with self.assertRaises(ValueError):
            reader.parse_schedule(page().split("Next section")[0])
