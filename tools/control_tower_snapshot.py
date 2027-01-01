"""Read-only BRIDGE operational metrics; only upsert the isolated private dashboard state.
No collection, score recalculation, ranking/public JSON writes, dispatch or recovery.
"""
from __future__ import annotations
import datetime as dt
import json
import math
from pathlib import Path
from zoneinfo import ZoneInfo

AXES = tuple("BRIDGE")
DOMAINS = ("CPR", "GOV", "UNI", "ENT")
KST = ZoneInfo("Asia/Seoul")
ROOT = Path(__file__).resolve().parents[1]

def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)

def aggregate_axes(scores, entities, latest):
    """Exact date/version match required; score records and public T100 are separate cohorts."""
    date, version = latest.get("asOfDate"), latest.get("methodologyVersion")
    domains = {r["id"]: ("ENT" if r["domain"] == "STAR" else r["domain"]) for r in entities}
    result = []
    for domain in DOMAINS:
        rows = [r for r in scores if domains.get(r.get("entity_id")) == domain and
                r.get("as_of_date") == date and r.get("methodology_version") == version]
        public = [r for r in latest.get("rankings", []) if r.get("domain") == domain and
                  r.get("as_of_date") == date and r.get("methodology_version") == version and r.get("ranking_type") == "T100"]
        distinct = {r.get("entity_id") for r in rows}
        distinct_public = {r.get("external_id") for r in public}
        db_valid = len(rows) == len(distinct) and None not in distinct
        pub_valid = len(public) == len(distinct_public) and None not in distinct_public
        def used(r):
            return set(r.get("axes_used") or []) & set(AXES)
        def visible(r,a):
            return num((r.get("axis_scores") or {}).get(a)) and (r.get("axis_status") or {}).get(a) in ("observed", "maintained", "measured", "carried")
        result.append({
            "domain":domain, "scoreSubjects":len(rows) if db_valid else None,
            "publicSubjects":len(public) if pub_valid else None,
            "eligibleSubjects":sum(r.get("publish_status")=="eligible" for r in rows) if db_valid else None,
            "shadowSubjects":sum(r.get("publish_status")=="shadow" for r in rows) if db_valid else None,
            "allAxesUsed":sum(used(r)==set(AXES) for r in rows) if db_valid else None,
            "allAxesEligible":sum(used(r)==set(AXES) and r.get("publish_status")=="eligible" for r in rows) if db_valid else None,
            "used":{a:sum(a in used(r) for r in rows) for a in AXES} if db_valid else None,
            "public":{a:sum(visible(r,a) for r in public) for a in AXES} if pub_valid else None,
            "allAxesPublic":sum(all(visible(r,a) for a in AXES) for r in public) if pub_valid else None,
            "duplicateScoreRows":len(rows)-len(distinct),
            "duplicatePublicRows":len(public)-len(distinct_public),
        })
    return result

def safe_report(report):
    """Do not persist raw error strings, credentials, individual subjects, raw evidence or URLs."""
    report = report or {}
    checks = report.get("checks") or {}
    card = report.get("scorecard") or {}
    audit = report.get("scheduleAudit") or {}
    live = checks.get("live") or {}
    statuses={"healthy","degraded","failure","not_observed","not_started"}
    jobs=[]
    for j in audit.get("jobs") or []:
        if j.get("label") not in {"정규 수집","근거 복구","재수집 판단","실서비스 검증"}:
            continue
        jobs.append({k:j.get(k) for k in ("label","expectedKst","observedKst","delayMinutes","status")})
    return {
        "checkedAt":report.get("checkedAt"), "date":card.get("today"),
        "status":card.get("status") if card.get("status") in statuses else "not_observed",
        "repositoryDate":checks.get("repositoryDate"),"liveDate":live.get("live_date"),
        "liveCount":live.get("record_count"),"dbOk":checks.get("db_ok"),"liveOk":checks.get("live_ok"),
        "observedDays":card.get("observed_days"),"deliveredDays":card.get("delivered_days"),
        "cleanDays":card.get("clean_days"),"days":[{"date":r.get("date"),"status":r.get("status") if r.get("status") in statuses else "not_observed"} for r in (card.get("days") or []) if isinstance(r,dict)],
        "schedule":jobs,"scheduleRisk":audit.get("scheduleRisk"),
        "errorCount":len(report.get("errors") or [])+len(checks.get("errors") or []),
    }

def activation_metrics(db, date, version, audit):
    result = {"rejected": None, "renewal": None}
    try:
        rows = db.select("bridge_signals","select=id&axis=eq.R&review_status=eq.rejected&rationale=like.*AX-ACTIVATION-20270101%3A*&order=id.asc")
        result["rejected"] = len({r["id"] for r in rows})
    except Exception:
        pass
    if audit.get("ok") is True and audit.get("as_of_date")==date and audit.get("methodology_version")==version:
        renewal=audit.get("renewal_monitor") or {}
        records=renewal.get("records")
        if isinstance(records,list) and renewal.get("horizon_days")==7 and renewal.get("axes_due")==len(records):
            by={}
            for r in records:
                domain="ENT" if r.get("domain")=="STAR" else r.get("domain")
                if domain in DOMAINS:
                    by[domain]=by.get(domain,0)+1
            if sum(by.values())==len(records):
                result["renewal"]={"date":date,"axesDue":len(records),"targetsDue":renewal.get("targets_due"),"byDomain":by}
    return result

def slo_evidence(previous, report, now):
    """Keep a bounded observation ledger; not a retrospective SLA claim."""
    audit=report.get("scheduleAudit") or {}
    stamp=audit.get("observedAtKst")
    prior=(previous or {}).get("sloEvidence") or []
    cutoff=now.astimezone(KST).date()-dt.timedelta(days=89)
    records=[r for r in prior if isinstance(r,dict) and isinstance(r.get("date"),str) and r["date"]>=cutoff.isoformat()]
    try:
        observed=dt.datetime.fromisoformat(stamp)
        if observed.tzinfo is None or observed>now:
            raise ValueError("invalid observation time")
        date=observed.astimezone(KST).date().isoformat()
        safe=safe_report(report)
        if safe["date"]!=date or audit.get("date")!=date:
            raise ValueError("mismatched date")
        sample={"date":date,"observedAt":stamp,"repositoryDate":safe["repositoryDate"],"liveDate":safe["liveDate"],
                "liveOk":safe["liveOk"],"dbOk":safe["dbOk"],"monitorStatus":safe["status"],
                "schedule":safe["schedule"]}
        records=[r for r in records if r.get("observedAt")!=stamp]
        records.append(sample)
    except (ValueError,TypeError):
        pass
    # At most the first and last observations of each KST date; retain all dates.
    by={}
    for r in sorted(records,key=lambda x:x.get("observedAt","")):
        by.setdefault(r["date"],[]).append(r)
    return [r for day in sorted(by) for r in ([by[day][0],by[day][-1]] if len(by[day])>1 else by[day])]

def capture(db, latest, report, now):
    from tools.verify_publicity_schedule import expected_ids
    date=latest.get("asOfDate")
    version=latest.get("methodologyVersion")
    # Date and version come from checked-in authoritative published JSON.
    dt.date.fromisoformat(date)
    import re
    if not isinstance(version,str) or not re.fullmatch(r"[A-Za-z0-9._-]{1,80}",version):
        raise ValueError("bad version")
    if latest.get("dataStatus")!="published" or len(latest.get("rankings",[]))!=400:
        raise ValueError("invalid public snapshot")
    scores=db.select("bridge_scores",f"select=entity_id,as_of_date,methodology_version,axes_used,publish_status&as_of_date=eq.{date}&methodology_version=eq.{version}&order=entity_id.asc")
    entities=db.select("bridge_entities","select=id,domain&order=id.asc")
    axes=aggregate_axes(scores,entities,latest)
    today=now.astimezone(KST).date()
    ids=expected_ids(today)
    rows=db.select("bridge_publicity_articles","select=id,status,scheduled_at,prepared_at&is_example=eq.false&id=in.("+",".join(ids)+")") if ids else []
    ready={r["id"] for r in rows if r.get("status")=="ready" and r.get("prepared_at") and r["id"] in ids}
    visible_count=overdue_missing=missing_dates=None
    try:
        from tools.publicity_watch import visible_ids, missing_editions
        actual=visible_ids()
        missing=missing_editions(now,actual)
        overdue_missing=sum(len(items) for _,items in missing)
        missing_dates=[{'date':str(day),'count':len(items)} for day,items in missing]
        if ids and now.astimezone(KST).time()>=dt.time(12):
            visible_count=len(set(ids)&actual)
        elif not ids:
            visible_count=0
    except Exception:
        pass
    audit={}
    try:
        audit=json.loads((ROOT/"data/audit/v5_lineage_latest.json").read_text(encoding="utf-8"))
    except (OSError,ValueError):
        pass
    activation=activation_metrics(db,date,version,audit)
    # The existing monitor is serialized; preserve its prior timestamp observations.
    existing=db.select("bridge_control_tower_state","select=payload&key=eq.latest&limit=1")
    previous=existing[0].get("payload",{}) if existing else {}
    evidence=slo_evidence(previous,report,now)
    return {"schema":1,"sloEvidence":evidence,"axisActivation":activation,"capturedAt":now.isoformat(),"axisDate":date,"methodologyVersion":version,
            "monitor":safe_report(report),"axes":axes,
            "publicity":{"date":today.isoformat(),"expected":len(ids),"prepared":len(ready),"visible":visible_count,"overdueMissing":overdue_missing,"missingDates":missing_dates,
                         "note":"DB 준비 건수와 익명 공개 확인은 별도 측정"},
            "publicRepositoryCount":latest.get("recordCount"),"publicRepositoryDate":date,
            "slo":{"onTime90d":None,"missDetectionMinutes":None,"recoveryMinutes":None,"watchdogHeartbeatMinutes":None,
                   "note":"관측 시각이 기록된 지표만 실측. 90일 정시 발행·복구시간·독립 감독 생존신호는 별도 이력 필요."}}

def main():
    from bridge_pipeline.core import SupabaseRest
    source=json.loads((ROOT/"site/data/latest.json").read_text(encoding="utf-8"))
    p=ROOT/"bridge-reliability.json"
    report=json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    db=SupabaseRest()
    now=dt.datetime.now(KST)
    snapshot=capture(db,source,report,now)
    db.upsert("bridge_control_tower_state",[{"key":"latest","payload":snapshot,"updated_at":now.isoformat()}],"key")
    print("Control Tower aggregate snapshot stored; no score, ranking or public files modified.")

if __name__=="__main__":
    main()
