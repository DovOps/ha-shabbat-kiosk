"""Read the first Shabbat section of the public KSYM weekly timetable."""
from __future__ import annotations

from datetime import datetime, timedelta
from html.parser import HTMLParser
import re

URL = "https://ksym.org.il/en/zmanim"
ZONE = "Asia/Jerusalem"
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
CLOCK = re.compile(r"(?:[01]?\d|2[0-3]):[0-5]\d", re.ASCII)


class _WeeklyTable(HTMLParser):
    """Collect plain text only, stopping at the next section heading."""

    def __init__(self):
        super().__init__()
        self.inside = self.finished = False
        self.row = self.cell = None
        self.heading = self.published = ""
        self.entries = []

    def handle_starttag(self, tag, attrs):
        if self.finished:
            return
        attrs = dict(attrs)
        classes = (attrs.get("class") or "").split()
        if tag == "table" and "zmantable" in classes:
            self.inside = True
        if not self.inside:
            return
        if tag == "tr":
            hidden = "hidden" in attrs or re.search(r"display\s*:\s*none", attrs.get("style") or "", re.I)
            self.row = None if hidden else {}
        elif tag == "td" and self.row is not None:
            self.cell = next((c for c in classes if c.startswith("zman")), "text")
            self.row[self.cell] = ""
        elif tag == "br":
            self.handle_data(" ")

    def handle_data(self, data):
        if self.cell and self.row is not None:
            self.row[self.cell] += data

    def handle_endtag(self, tag):
        if not self.inside or self.finished:
            return
        if tag == "td":
            self.cell = None
        elif tag == "tr" and self.row is not None:
            row = {key: " ".join(value.split()) for key, value in self.row.items()}
            self.row = None
            if "zmanhead" in row:
                if self.heading:
                    self.finished = True
                self.heading = self.heading or row["zmanhead"]
            elif not self.heading and "Published at:" in row.get("text", ""):
                self.published = row["text"]
            elif self.heading and "zmancol2" in row:
                self.entries.append((row["zmancol2"], row.get("zmancol3", ""), row.get("zmancol4", "")))
        elif tag == "table":
            self.finished = True


def parse_schedule(html):
    table = _WeeklyTable()
    table.feed(html)
    table.close()
    stamp = re.search(r"Published at: \w{3} (\w{3}) (\d{1,2}) (\d{4}) (\d\d:\d\d:\d\d) GMT([+-]\d{4})", table.published)
    heading = re.search(r"\bShabbat,\s*([A-Za-z]{3}) (\d{1,2})\b", table.heading)
    if not table.finished or not stamp or not heading:
        raise ValueError("Incomplete weekly timetable")
    month, day, year, clock, offset = stamp.groups()
    published = datetime.fromisoformat(f"{year}-{MONTHS.index(month)+1:02}-{int(day):02}T{clock}{offset[:3]}:{offset[3:]}")
    # Resolve the yearless heading across New Year using the publication week.
    week = (published.date() + timedelta(days=i) for i in range(8))
    month, day = MONTHS.index(heading[1])+1, int(heading[2])
    saturday = next((date for date in week if date.weekday() == 5 and
                     (date.month, date.day) == (month, day)), None)
    if not saturday:
        raise ValueError("Inconsistent publication week")
    rows, pair = [], {}
    for label, value, hebrew in table.entries:
        name = label.casefold()
        key = None
        if name == "candle lighting":
            key = "candle_lighting"
        elif "tzeit shabbat" in name:
            key = "havdalah"
        if key and (key in pair or not CLOCK.fullmatch(value)):
            raise ValueError("Ambiguous or invalid weekly times")
        if not CLOCK.fullmatch(value) or not label:
            continue
        if key:
            pair[key] = value.zfill(5)
        friday = key == "candle_lighting" or any(term in name for term in (
            "erev shabbat", "kabbalat shabbat", "early shabbat", "friday",
        ))
        rows.append({
            "date": (saturday - timedelta(days=int(friday))).isoformat(),
            "time": value.zfill(5), "label_en": label[:128], "label_he": hebrew[:128],
        })
    if len(pair) != 2 or len(rows) > 40:
        raise ValueError("Incomplete or oversized timetable")
    return {**pair, "date": saturday.isoformat(), "published_at": published.isoformat(), "rows": rows}
