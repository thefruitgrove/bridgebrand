import datetime as dt
import unittest
from zoneinfo import ZoneInfo
from tools.publicity_watch import due_dates, missing_editions
from tools.verify_publicity_schedule import expected_ids

class PublicityWatchTests(unittest.TestCase):
    def test_due_and_past(self):
        now=dt.datetime(2026,12,30,12,1,tzinfo=ZoneInfo('Asia/Seoul'))
        self.assertIn(dt.date(2026,12,25),due_dates(now))
        self.assertIn(dt.date(2026,12,30),due_dates(now))
        visible=set().union(*(set(expected_ids(day)) for day in due_dates(now)))
        visible.remove('2026-w52-fri-cpr')
        self.assertEqual(missing_editions(now,visible),[(dt.date(2026,12,25),{'2026-w52-fri-cpr'})])
    def test_before_noon(self):
        now=dt.datetime(2026,12,30,11,59,tzinfo=ZoneInfo('Asia/Seoul'))
        self.assertNotIn(dt.date(2026,12,30),due_dates(now))
