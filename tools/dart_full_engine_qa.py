"""Full production-engine A/B verification. Supabase REST SELECT only; all writes are in memory."""
import copy, datetime as dt, json, subprocess, types, os
from collections import Counter
from urllib.parse import parse_qs
from bridge_pipeline import run as candidate
from bridge_pipeline.core import SupabaseRest, load_methodology

DAY=dt.date.fromisoformat(os.environ.get("BRIDGE_QA_DATE","2027-01-01"))
DATE=DAY.isoformat()
KEYS={"bridge_axis_observations":("entity_id","as_of_date","axis","methodology_version"),
      "bridge_scores":("entity_id","as_of_date","methodology_version")}

class CachedReader:
    def __init__(self):
        self.db=SupabaseRest()
        self.cache={}
    def select(self,table,query):
        key=(table,query)
        if key not in self.cache:
            # Only SELECT, stable pages for queries without a specified order.
            query2=query
            if "&order=" not in query2 and not query2.startswith("order=") and "&limit=" not in query2:
                query2+="&order=id.asc"
            self.cache[key]=self.db.select(table,query2)
        return copy.deepcopy(self.cache[key])

class MemoryDB:
    def __init__(self,reader):
        self.reader=reader
        self.staged={}
    def upsert(self,table,rows,conflict):
        if table not in {"bridge_axis_observations","bridge_scores","bridge_index_metrics","bridge_axis_weekly_coverage","bridge_rankings"}:
            raise AssertionError("unexpected write table")
        keys=conflict.split(",")
        store=self.staged.setdefault(table,{})
        for row in rows:
            store[tuple(row[k] for k in keys)]=copy.deepcopy(row)
        return []
    def select(self,table,query):
        rows=self.reader.select(table,query)
        if table not in KEYS or not self.staged.get(table):
            return rows
        params=parse_qs(query)
        date_filters=params.get("as_of_date",[])
        if not date_filters:
            raise AssertionError("unexpected undated overlay query")
        def matches(f):
            op,day=f.split(".",1)
            if op=="eq":return DATE==day
            if op=="gte":return DATE>=day
            if op=="lte":return DATE<=day
            if op=="lt":return DATE<day
            if op=="gt":return DATE>day
            raise AssertionError("unexpected date filter")
        if not all(matches(f) for f in date_filters):return rows
        version=load_methodology()["version"]
        fields=params["select"][0].split(",")
        keys=KEYS[table]
        def identity(row):
            return tuple(row.get(k,DATE if k=="as_of_date" else version if k=="methodology_version" else None) for k in keys)
        result={identity(row):row for row in rows}
        for key,row in self.staged[table].items():
            result[key]={f:row.get(f) for f in fields}
        return list(result.values())

def check():
    reader=CachedReader()
    ref=os.environ["BRIDGE_BASE_SHA"]
    source=subprocess.check_output(["git","show",ref+":bridge_pipeline/run.py"],text=True)
    baseline=types.ModuleType("bridge_pipeline.run_baseline")
    baseline.__package__="bridge_pipeline"
    exec(compile(source,"baseline/run.py","exec"),baseline.__dict__)
    old=MemoryDB(reader); new=MemoryDB(reader)
    baseline.score_day(old,DAY)
    candidate.score_day(new,DAY)
    def mapped(db,table):return {r["entity_id"]:r for r in db.staged[table].values()}
    a,b=mapped(old,"bridge_scores"),mapped(new,"bridge_scores")
    assert len(a)==len(b)==400 and a.keys()==b.keys()
    entities={r["id"]:r["domain"] for r in reader.select("bridge_entities","select=id,external_id,domain,subcategory&active=eq.true")}
    db_original=reader.select("bridge_scores",f"select=entity_id,score,axes_used&as_of_date=eq.{DATE}&methodology_version=eq.{load_methodology()['version']}")
    orig={r["entity_id"]:r for r in db_original}
    assert len(orig)==400 and orig.keys()==a.keys()
    baseline_axis_drift=sum(set(a[i]["axes_used"])!=set(orig[i]["axes_used"]) for i in a)
    baseline_score_drift=sum(abs(float(a[i]["score"])-float(orig[i]["score"]))>0.011 for i in a)
    added=Counter(); removed=[]; changed=Counter()
    for i in a:
        old_axes=set(a[i]["axes_used"]);new_axes=set(b[i]["axes_used"])
        for axis in new_axes-old_axes:added[f"{entities[i]}-{axis}"]+=1
        removed.extend((i,axis) for axis in old_axes-new_axes)
        if a[i]["score"]!=b[i]["score"]:changed[entities[i]]+=1
        if entities[i]!="CPR":
            assert a[i]==b[i], "Non-CPR score diagnostics changed"
    t100=lambda db:Counter(r["domain"] for r in db.staged["bridge_rankings"].values() if r["ranking_type"]=="T100")
    summary={"date":DATE,"baseline_axes":sum(len(r["axes_used"]) for r in a.values()),"candidate_axes":sum(len(r["axes_used"]) for r in b.values()),"baseline_drift_axes":baseline_axis_drift,"baseline_drift_scores":baseline_score_drift,"added":dict(added),"removed":len(removed),"changed_scores":dict(changed),"old_t100":dict(t100(old)),"new_t100":dict(t100(new)),"output_tables":sorted(new.staged),"production_writes":0}
    print(json.dumps(summary,ensure_ascii=False),flush=True)
    assert not removed and all(k in {"CPR-D","CPR-G"} for k in added)
    assert t100(old)==t100(new)==Counter({"CPR":100,"GOV":100,"UNI":100,"STAR":100})
    assert baseline_axis_drift==0 and baseline_score_drift==0, "Historical baseline differs; do not deploy"
    assert added, "No verified activation effect"
if __name__=="__main__":check()
