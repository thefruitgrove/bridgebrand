import datetime as dt
import inspect
import unittest
from unittest.mock import patch

from bridge_pipeline.run import publish_daily_beta, score_day


# Regression contract: fixed T100 publication scope must not regress to score-level eligibility filtering.
class PublicationGuardTest(unittest.TestCase):
    def test_daily_beta_publishes_only_current_configured_ranking_scope(self):
        class DB:
            def __init__(self):
                self.calls = []
            def select(self, table, query):
                assert table == "bridge_rankings"
                assert "select=id&" in query and "&limit=1" in query
                assert "as_of_date=eq.2026-10-14" in query
                assert "methodology_version=eq." in query
                assert "domain=in.(" in query and "ranking_type=in.(" in query
                assert "entity_id=in." not in query
                self.calls.append(("select", table, query))
                return [{"id": "rank"}]
            def request(self, method, table, data):
                self.calls.append((method, table, data))
                return {"status": "published", "verifiedRows": 400, "affectedRows": 400}
            def patch(self, *args):
                raise AssertionError("legacy non-atomic publication forbidden")
        db = DB()
        with patch("tools.prepublish_contract.check", return_value={"ok": True}) as check:
            publish_daily_beta(db, dt.date(2026, 10, 14))
        check.assert_called_once()
        self.assertEqual(len(db.calls), 2)
        self.assertEqual(db.calls[1][:2], ("POST", "rpc/bridge_publish_daily_atomic"))
        self.assertEqual(db.calls[1][2]["p_date"], "2026-10-14")

    def test_no_current_eligible_scores_blocks_publication(self):
        class DB:
            def select(self, *args):
                return []

            def patch(self, *args):
                raise AssertionError("must not publish")

        with self.assertRaises(RuntimeError):
            publish_daily_beta(DB(), dt.date(2026, 10, 14))

    def test_scoring_never_resets_existing_publication_state(self):
        """A retry may refresh scores, but only publish commands own published_at."""
        self.assertNotIn('"published_at": None', inspect.getsource(score_day))
