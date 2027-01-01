import datetime as dt
import unittest
from tools.control_tower_snapshot import aggregate_axes,safe_report
DAY="2027-01-01"
VERSION="v1"
class TowerTests(unittest.TestCase):
    def test_axes_and_reference(self):
        p={"asOfDate":DAY,"methodologyVersion":VERSION,"rankings":[{"domain":"ENT","external_id":"x","as_of_date":DAY,"methodology_version":VERSION,"ranking_type":"T100","axis_scores":{"B":0,"R":50,"I":None},"axis_status":{"B":"observed","R":"reference","I":"maintained"}}]}
        s=[{"entity_id":"x","as_of_date":DAY,"methodology_version":VERSION,"axes_used":["B","R","I","D","G","E"],"publish_status":"shadow"},{"entity_id":"stale","as_of_date":"2026-12-31","methodology_version":VERSION,"axes_used":["B"]}]
        ent=aggregate_axes(s,[{"id":"x","domain":"STAR"},{"id":"stale","domain":"STAR"}],p)[3]
        self.assertEqual(ent["scoreSubjects"],1)
        self.assertEqual(ent["allAxesUsed"],1)
        self.assertEqual(ent["allAxesEligible"],0)
        self.assertEqual(ent["public"]["B"],1)
        self.assertEqual(ent["public"]["R"],0)
        self.assertEqual(ent["public"]["I"],0)
    def test_duplicate_rows_fail_closed(self):
        s={"entity_id":"x","as_of_date":DAY,"methodology_version":VERSION,"axes_used":["B"]}
        row=aggregate_axes([s,s],[{"id":"x","domain":"CPR"}],{"asOfDate":DAY,"methodologyVersion":VERSION,"rankings":[]})[0]
        self.assertIsNone(row["used"])
        self.assertEqual(row["duplicateScoreRows"],1)
    def test_no_raw_errors_or_credential(self):
        safe=safe_report({"errors":["secret"],"checks":{"errors":["credential"],"database":{"sql":"private"}}})
        self.assertEqual(safe["errorCount"],2)
        self.assertNotIn("secret",str(safe))
        self.assertNotIn("credential",str(safe))
        self.assertIsNone(safe["dbOk"])
    def test_missing_not_success(self):
        self.assertEqual(safe_report({})["status"],"not_observed")
        self.assertIsNone(safe_report({})["liveOk"])
if __name__=="__main__": unittest.main()
