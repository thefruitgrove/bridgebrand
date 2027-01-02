"""Publish immutable OPEN DISCOVERY from the existing verified public snapshot."""
import argparse
import datetime as dt
import html
import itertools
import json
from pathlib import Path

FIELDS = {"CPR":"기업","GOV":"정부·공공","UNI":"대학교","ENT":"광고모델·인물"}
AXES = "BRIDGE"
NAMES = ["도달","반응","정체성","경험","행동유발","책임·지속"]
COLORS = ["#c69c3c","#71899e","#a9787e"]
GRADES = {"A":4,"B":3,"C":2,"D":1}
def esc(v): return html.escape(str(v), quote=True)
def number(x): return isinstance(x,(int,float)) and not isinstance(x,bool) and 0 <= x <= 100
def valid(r):
    return r.get("trust_grade") in GRADES and number(r.get("score")) and all(
        number(r.get("axis_scores",{}).get(a)) and r.get("axis_status",{}).get(a) in ("observed","maintained") for a in AXES)
def choose(rows, week):
    groups={}
    for r in rows:
        if r.get("category") and valid(r) and r.get("comparison_status")=="same_scope":
            groups.setdefault(r["category"],[]).append(r)
    candidates=[]
    for cat, group in groups.items():
        if len(group)<3: continue
        group.sort(key=lambda r:(-GRADES[r["trust_grade"]],r["rank"],r["external_id"]))
        trio=group[:3]
        candidates.append((sum(GRADES[x["trust_grade"]] for x in trio),cat,trio))
    if not candidates: raise ValueError("No same-category trio with six observed/maintained axes")
    candidates.sort(key=lambda x:(-x[0],x[1]))
    top=[x for x in candidates if x[0]==candidates[0][0]]
    return top[int(week[-2:])%len(top)][1:]
def validate(data):
    rows=data.get("rankings",[])
    date=dt.date.fromisoformat(data["asOfDate"])
    week=f"{date.isocalendar().year}-W{date.isocalendar().week:02}"
    if data.get("week")!=week or data.get("dataStatus")!="published" or data.get("recordCount")!=400 or len(rows)!=400 or not data.get("snapshotId"):
        raise ValueError("Invalid published snapshot")
    groups={}
    for domain in FIELDS:
        group=sorted((x for x in rows if x.get("domain")==domain and x.get("ranking_type")=="T100" and x.get("as_of_date")==str(date)), key=lambda x:x["rank"])
        if len(group)!=100 or [x["rank"] for x in group]!=list(range(1,101)) or len({x["external_id"] for x in group})!=100: raise ValueError(f"Incomplete {domain}")
        groups[domain]=group
    return date,week,groups
def layout(title,body):
    return f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)} | BRIDGE DISCOVERY</title><meta name="description" content="{esc(title)} — 동일 기준일의 BRIDGE 6축 공개 비교 분석"><link rel="icon" href="/favicon.svg"><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800;900&family=Noto+Serif+KR:wght@500;600;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="/bridge-v2.css"><link rel="stylesheet" href="/bridge-v2-magazine.css"><link rel="stylesheet" href="/discovery.css?v=3"></head><body><a href="#main" class="skip">본문으로 바로가기</a><header class="discovery-masthead"><div class="v2-nav"><div class="v2-nav-inner"><a class="v2-brand" href="/" aria-label="브릿지브랜드 홈"><span>BRIDGE</span><b aria-hidden="true">.</b><small>BRAND</small></a></div></div><div class="v2-mag-issue v2-container" aria-label="BRIDGEBRAND 평판 인텔리전스"><strong>REPUTATION INTELLIGENCE</strong><span>REPUTATION IS A SIGNAL.</span></div></header><main id="main" class="v2-container discovery-reading"><p class="v2-kicker">ALWAYS FREE · OPEN DISCOVERY</p>{body}<p><a class="v2-mag-plain-link" href="/intelligence.html#trioBeta">나만의 맞춤 비교 →</a></p><p><a href="/discovery/">전체 분석 보관함 →</a></p></main></body></html>"""
def radar(trio):
    import math
    def points(values):return " ".join(f"{150+110*v/100*math.sin(i*math.pi/3):.2f},{143-110*v/100*math.cos(i*math.pi/3):.2f}" for i,v in enumerate(values))
    rings="".join(f'<polygon points="{points([v]*6)}" fill="none" stroke="#cbd5e1"/>' for v in (25,50,75,100))
    marks="".join(f'<text x="{150+130*math.sin(i*math.pi/3):.2f}" y="{147-130*math.cos(i*math.pi/3):.2f}" text-anchor="middle" fill="currentColor">{a}</text>' for i,a in enumerate(AXES))
    lines="".join(f'<polygon points="{points([r["axis_scores"][a] for a in AXES])}" fill="{c}" fill-opacity=".07" stroke="{c}" stroke-width="2.5"/>' for c,r in zip(COLORS,trio))
    return f'<svg viewBox="0 0 300 290" role="img" aria-label="세 대상의 BRIDGE 6축 비교 레이더 차트">{rings}{marks}{lines}</svg>'
def make_detail(domain,week,date,cat,trio,snapshot):
    title=f'{cat} 3개 대상의 평판 구조 비교'
    names=" · ".join(r["name"] for r in trio)
    rows="".join("<tr><th scope='row'>"+esc(r["name"])+"</th>"+f"<td>{r['score']:.2f}</td><td>{r['rank']}</td><td>{esc(r['trust_grade'])}</td>"+"".join(f"<td>{r['axis_scores'][a]:.2f}</td>" for a in AXES)+"</tr>" for r in trio)
    legends="".join(f'<span style="color:{c}">● {esc(r["name"])}</span>' for c,r in zip(COLORS,trio))
    spreads={a:max(r["axis_scores"][a] for r in trio)-min(r["axis_scores"][a] for r in trio) for a in AXES}
    axis=max(spreads,key=spreads.get)
    differences=" ".join(f'{esc(r["name"])}: {r["axis_scores"][axis]:.2f}.' for r in trio)
    limitation=" 신뢰등급 D가 포함되어 있어 관측 점수 차이는 참고 정보이며 우열이나 실제 경쟁력의 결론으로 해석하지 않습니다." if any(r["trust_grade"]=="D" for r in trio) else ""
    evidence="".join(f"<li>{esc(r['name'])}: "+", ".join(f"{a} {esc(r['axis_status'][a])} ({esc(r.get('axis_evidence_dates',{}).get(a) or '기준일 미표시')})" for a in AXES)+"</li>" for r in trio)
    body=f'<h1>{esc(title)}</h1><p>{esc(names)}</p><p class="v2-kicker">{esc(week)} · {esc(domain)} · 기준일 {date}</p><figure class="discovery-radar">{radar(trio)}<figcaption>{legends}</figcaption></figure><div class="discovery-table"><table><thead><tr><th>대상</th><th>종합지수</th><th>T100 순위</th><th>신뢰등급</th>'+''.join(f'<th>{a}</th>' for a in AXES)+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+f'<h2>평판 구조의 차이</h2><p>세 대상의 관측 점수 범위가 가장 넓은 축은 {axis}({NAMES[AXES.index(axis)]})이며, 최대 차이는 {spreads[axis]:.2f}점입니다. {differences} 이는 해당 기준일의 관측 점수 차이를 설명하며 원인이나 인과를 확정하지 않습니다.{limitation}</p><h2>근거 상태 및 해석 범위</h2><ul>{evidence}</ul><p>동일 분야·분류·기준일의 공개 T100에서 신뢰등급 및 여섯 축 관측 상태를 우선하여 선정했습니다. 관측·유지 상태는 근거 최신성을 보장하지 않으며 종합지수는 절대 가치가 아닙니다.</p><p class="v2-kicker">출처 BRIDGE 공개 스냅샷 {esc(snapshot)}</p>'
    return title,names,layout(title,body)
def publish(data,root,now=None):
    date,week,groups=validate(data)
    if now and not (0 <= (now-date).days <= 2): raise ValueError("Stale publication snapshot")
    root.mkdir(parents=True,exist_ok=True)
    manifest=root/"manifest.json"
    previous=json.loads(manifest.read_text()) if manifest.exists() else []
    if any(x["week"]==week for x in previous):
        editions=[x for x in previous if x["week"]==week]
        if len(editions)!=4 or {x["domain"] for x in editions}!=set(FIELDS) or not all((root/x["file"]).is_file() for x in editions):raise ValueError("Incomplete existing edition")
        return
    new=[]; pages={}
    for domain,rows in groups.items():
        cat,trio=choose(rows,week)
        title,names,page=make_detail(domain,week,date,cat,trio,data["snapshotId"])
        file=f"{week.lower()}-{domain.lower()}.html"
        pages[file]=page
        new.append({"week":week,"date":str(date),"domain":domain,"title":title,"names":names,"file":file})
    combined=new+previous
    links="".join(f'<article class="discovery-item"><p class="v2-kicker">{esc(x["week"])} · {esc(x["domain"])} · {esc(x["date"])}</p><h2><a href="/discovery/{esc(x["file"])}">{esc(x["title"])}</a></h2><p>{esc(x["names"])}</p></article>' for x in combined)
    for file,page in pages.items():(root/file).write_text(page,encoding="utf-8")
    (root/"index.html").write_text(layout("공개 비교 분석 보관함",'<h1>OPEN DISCOVERY</h1><p>순위 너머, 평판의 가치를 발견하다.</p><section class="discovery-grid">'+links+'</section>'),encoding="utf-8")
    manifest.write_text(json.dumps(combined,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
if __name__=="__main__":
    parser=argparse.ArgumentParser(); parser.add_argument("--snapshot",default="site/data/latest.json");parser.add_argument("--output",default="site/discovery");parser.add_argument("--check-fresh",action="store_true");args=parser.parse_args()
    today=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date() if args.check_fresh else None
    publish(json.loads(Path(args.snapshot).read_text()),Path(args.output),today)
