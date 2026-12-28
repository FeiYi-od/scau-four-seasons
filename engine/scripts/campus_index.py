"""Index the pinned public inventory separately from the runtime map.

    python3 scripts/campus_index.py [--check]
    python3 scripts/campus_index.py --query NQ-017
"""
import argparse, csv, hashlib, json
from pathlib import Path
from collections import Counter
from copy import deepcopy
from campus.place_names import bind_corridors,bind_district_entries,unresolved,verify_dump,place_index
from campus.songshan import bind_songshan, assemble as songshan, FILE as songshan_file
root=Path(__file__).resolve().parents[1] / "content" / "campus"
source=root / "buildings.csv"
output=root / "index.json"
params=argparse.ArgumentParser()
params.add_argument("--check",action="store_true")
params.add_argument("--query")
params.add_argument("--survey",type=Path,help="Verify names in a decoded copy of the pinned survey")
args=params.parse_args()
with source.open(encoding="utf-8-sig",newline="") as f:
    rows=list(csv.DictReader(f))
ids=[r["编号"] for r in rows]
if not all(ids) or len(set(ids))!=len(ids):
    raise ValueError("Missing or duplicate campus ID")
links=json.loads((root/"links.json").read_text())
upstream=json.loads((root/"upstream.json").read_bytes())
if upstream["rev"]!=links["ref"] or hashlib.sha256(source.read_bytes()).hexdigest()!=upstream["sources"]["docs/progress/districts/buildings.csv"]:
    raise ValueError("Inventory and campus geometry must use the same pinned upstream revision")
if args.survey:verify_dump(args.survey,upstream)
if unknown:=links["bindings"].keys()-set(ids):
    raise ValueError(f"Unknown campus IDs {sorted(unknown)}")
plots=json.loads((root/"plots.json").read_bytes())
plot_table={r["id"]:r for r in plots}
if len(plot_table)!=len(plots):raise ValueError("Duplicate runtime plot")
locations=json.loads((root/"locations.json").read_bytes())
catalog={p["id"] for p in locations}
walks=json.loads((root/"corridors.json").read_bytes())
trial=deepcopy((plots,links))
bind_corridors(*trial,rows,locations,walks)
def data(path):
    return json.loads((root.parents[1]/path).read_bytes())
catalog.update(bind_district_entries(trial[1],data('content/authoring/districts/index.json')['sites'],data))
interior=data(songshan_file)
if interior!=songshan():raise ValueError("Regenerate the installed Songshan room from scripts/campus/songshan.py")
catalog.update(e['id'] for e in interior['entities'] if e.get('anchor',{}).get('travel'))
bind_songshan(trial[1]['bindings'])
if trial!=(plots,links):raise ValueError("Corridor assignments are stale. Rebuild the campus plot links.")
assigned=[uid for p in plots for uid in p["inventory"]]
if len(assigned)!=len(set(assigned)) or set(assigned)!=links["bindings"].keys():
    raise ValueError("Plot assignments must map each confirmed ID exactly once")
places=place_index(plots,links,rows,locations)
candidates=links.get("candidates",{})
if candidates.keys()-set(ids) or candidates.keys()&links["bindings"].keys():
    raise ValueError("Candidate is missing or is already confirmed")
for uid,rel in links["bindings"].items():
    plot=plot_table[rel.get("plot",rel["entity"])]
    if plot["key"]!=rel["outline"] or uid not in plot["inventory"] or plot["model"]<4:
        raise ValueError(f"Mismatched geometry {uid}")
    if not all(k in catalog or k.startswith("arena.point.") for k in rel["entries"]):
        raise ValueError(f"Missing approach for {uid}")
    if not all((root.parents[1]/path.split("#")[0]).exists() for path in rel["evidence"]):
        raise ValueError(f"Missing source for {uid}")
for uid,rel in candidates.items():
    if plot_table[rel["plot"]]["key"]!=rel["outline"]:raise ValueError(f"Invalid candidate {uid}")
areas={}
for n,r in enumerate(rows,2):
    district=r["负责 Agent"]
    region=areas.setdefault(district,{"name":r["主责片区"],"inventory":{}})
    if region["name"]!=r["主责片区"]:
        raise ValueError("Ambiguous district")
    uid=r["编号"]
    entry={"name":r["主体名称"],"survey":r["建模情况"],"outlineHint":r["对应轮廓或候选"]}
    if uid in links["bindings"]:
        entry["engine"]=links["bindings"][uid]
    else:
        entry["pending"]={"reason":unresolved(r),"source":"content/campus/buildings.csv#row="+str(n)}
    if uid in candidates:entry["candidate"]=candidates[uid]
    region["inventory"][uid]=entry
index={
    "schema":1,"upstream":links["upstream"],"ref":links["ref"],
    "inventorySHA256":hashlib.sha256(source.read_bytes()).hexdigest(),
    "buildingCount":len(ids),"surveyCount":dict(Counter(r["建模情况"] for r in rows)),
    "mappedCount":len(links["bindings"]),"candidateCount":len(candidates),"plots":len(plots),
    "coverage":places["coverage"],"districts":areas
}
text=json.dumps(index,ensure_ascii=False,indent=2)+"\n"
names=root/"places.json"
lookup=json.dumps(places,ensure_ascii=False,indent=2)+"\n"
if args.query:
    print(json.dumps([{"district":key,"id":uid,**item} for key,region in areas.items()
        for uid,item in region["inventory"].items()
        if args.query in (uid,key) or args.query in item["name"]],ensure_ascii=False,indent=2))
elif args.check:
    if output.read_text()!=text or names.read_text()!=lookup:
        raise SystemExit("Inventory stale. Review links.json and rerun scripts/campus_index.py")
    print(f"OK {len(areas)} districts, {len(ids)} inventory records, {index['mappedCount']} runtime bindings, {places['coverage']['namedOutlines']} searchable outlines")
else:
    output.write_text(text)
    names.write_text(lookup)
