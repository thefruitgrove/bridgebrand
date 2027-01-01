import datetime as dt
import unittest
from tools.control_tower_snapshot import aggregate_axes,safe_report,activation_metrics,slo_evidence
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
    def test_activation_uses_matching_audit_only(self):
        class DB:
            def select(self,table,query):
                return [{"id":"x"},{"id":"x"},{"id":"y"}]
        audit={"ok":True,"as_of_date":DAY,"methodology_version":VERSION,"renewal_monitor":{"horizon_days":7,"axes_due":1,"targets_due":1,"records":[{"domain":"STAR"}]}}
        result=activation_metrics(DB(),DAY,VERSION,audit)
        self.assertEqual(result["rejected"],2)
        self.assertEqual(result["renewal"]["byDomain"],{"ENT":1})
        self.assertIsNone(activation_metrics(DB(),"2027-01-02",VERSION,audit)["renewal"])
    def test_slo_evidence_keeps_observed_only(self):
        now=dt.datetime.fromisoformat("2027-01-01T20:00:00+09:00")
        report={"scorecard":{"today":DAY,"status":"degraded"},"scheduleAudit":{"date":DAY,"observedAtKst":"2027-01-01T16:30:00+09:00"}}
        ledger=slo_evidence({},report,now)
        self.assertEqual(len(ledger),1)
        self.assertEqual(ledger[0]["monitorStatus"],"degraded")
        self.assertEqual(slo_evidence({"sloEvidence":ledger},{},now),ledger)
        self.assertEqual(slo_evidence({"sloEvidence":ledger},report,now),ledger)
    def test_missing_not_success(self):
        self.assertEqual(safe_report({})["status"],"not_observed")
        self.assertIsNone(safe_report({})["liveOk"])
if __name__=="__main__": unittest.main()
