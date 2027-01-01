import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

class DailyWorkflowIntegrity(unittest.TestCase):
    def test_critical_collection_before_optional_candidate_discovery(self):
        s=(ROOT/'.github/workflows/bridge-daily.yml').read_text()
        self.assertLess(s.index("Collect registered targets' verified daily evidence (required)"),s.index("Discover unregistered challenger candidates (advisory only)"))
        self.assertIn('continue-on-error: true',s)
        self.assertIn('test_google_rate_limit.py',s)
        self.assertIn('Hard gate — verify today\'s mandatory collectors before scoring',s)
        self.assertIn('Stale export blocked:',s)
        self.assertIn('exit 1',s)
        self.assertIn('python -m unittest discover -s tests -p "$spec" -v',s)
    def test_fallback_dispatches_only_if_stale_and_inactive(self):
        s=(ROOT/'.github/workflows/bridge-daily-fallback.yml').read_text()
        for k in ('15 22 * * *','"Today\'s verified publication is already in GitHub; no duplicate collection."','Official collector or recovery is active','inputs[as_of_date]','$TODAY'):
            self.assertIn(k,s)

    def test_watch_prefers_recovery_and_limits_dispatches(self):
        s=(ROOT/'.github/workflows/bridge-daily-fallback.yml').read_text()
        self.assertIn('score|export) TARGET=bridge-recover-publish.yml',s)
        self.assertIn('blocked) TARGET=bridge-daily.yml',s)
        self.assertIn('event=workflow_dispatch&branch=main',s)
        self.assertIn('Recovery gate unavailable; no automatic writes',s)
        self.assertIn("github.event.workflow_run.event == 'schedule'",s)
        self.assertIn('15 3 * * *',s)
        self.assertLess(s.index('if [ "$ACTIVE"'), s.index('python -m tools.recovery_gate'))
        self.assertLess(s.index('if [ "$RETRIES"'), s.index('gh api -X POST "repos/$GITHUB_REPOSITORY/actions/workflows/$TARGET/dispatches"'))

    def test_cancel_timeout_and_recovery_completion_trigger_fallback(self):
        s=(ROOT/".github/workflows/bridge-daily-fallback.yml").read_text()
        self.assertIn("workflows: ['BRIDGE Daily Pipeline', 'BRIDGE Recover Existing Observations']",s)
        self.assertIn('["failure","cancelled","timed_out"]',s)
        self.assertIn("TRIGGER_CREATED_AT",s)
        self.assertIn('.status=="pending"',s)
        for name in ("bridge-daily.yml","bridge-recover-publish.yml"):
            y=(ROOT/".github/workflows"/name).read_text()
            self.assertIn("group: bridge-daily-production",y)
            self.assertIn("cancel-in-progress: false",y)
        self.assertIn("timeout-minutes: 20",(ROOT/".github/workflows/bridge-daily.yml").read_text())

    def test_watch_checks_live_after_recovery_and_reports_real_diagnostics(self):
        s=(ROOT/'.github/workflows/bridge-live-verify.yml').read_text()
        self.assertIn("workflows: ['BRIDGE Daily Pipeline', 'BRIDGE Recover Existing Observations']", s)
        self.assertIn('--max-age-days 0',s)
        self.assertIn("grep '^{' live-verification.jsonl",s)
        self.assertIn('--assignee "$GITHUB_REPOSITORY_OWNER"',s)

if __name__=='__main__':unittest.main()
