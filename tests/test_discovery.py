import copy,json,tempfile,unittest
from pathlib import Path
from tools.discovery_publish import publish,validate
class DiscoveryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.data=json.loads(Path("site/data/latest.json").read_text())
    def test_archive_immutable(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);publish(self.data,root);m=json.loads((root/"manifest.json").read_text())
            self.assertEqual(len(m),4);self.assertEqual(len({x["domain"] for x in m}),4)
            for page in root.glob("*.html"):
                html=page.read_text()
                self.assertIn('class="discovery-masthead"',html)
                self.assertIn('REPUTATION IS A SIGNAL.',html)
            before={p.name:p.read_bytes() for p in root.iterdir()}
            publish(self.data,root);self.assertEqual(before,{p.name:p.read_bytes() for p in root.iterdir()})
    def test_reject_incomplete(self):
        d=copy.deepcopy(self.data);d["rankings"].pop()
        with self.assertRaises(ValueError):validate(d)
    def test_reject_unpublished(self):
        d=copy.deepcopy(self.data);d["dataStatus"]="partial"
        with self.assertRaises(ValueError):validate(d)
if __name__=="__main__":unittest.main()
