# SPDX-License-Identifier: MIT
"""Assign local model footprints to authoring zones, keeping the survey history."""
from pathlib import Path
from collections import defaultdict, Counter
import json,csv,math,argparse
import numpy as np
import shapely as sh
from shapely.ops import unary_union
from shapely.geometry import box,LineString,Polygon,Point

HERE=Path(__file__).resolve().parent
def read(file):
    return json.loads(Path(file).read_text(encoding='utf8'))
def dump(file,data):
    file=Path(file)
    temp=file.with_suffix(file.suffix+'.part')
    temp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
    temp.replace(file)
def rows(file):
    with file.open(encoding='utf-8-sig') as f:return list(csv.DictReader(f))
def xy(coords):
    return [[round(x,2),round(y,2)] for x,y,*_ in coords]
def rings(geom):
    if geom.is_empty:return []
    if geom.geom_type=='Polygon':
        return [xy(r.coords) for r in [geom.exterior,*geom.interiors] if len(r.coords)>3]
    return [a for g in getattr(geom,'geoms',[])for a in rings(g)]
def parts(geom):
    if geom.is_empty:return []
    if geom.geom_type=='LineString':return [xy(geom.coords)]
    return [a for g in getattr(geom,'geoms',[]) for a in parts(g)]
def poly(a):
    return Polygon(a['xy'],a.get('holes',[])).buffer(0)
def pads(file):
    return {r['底图编号']:[round(float(r['旧地坪']),5),round(float(r['拟合地坪']),5)] for r in rows(file)}
def zones(src,ext):
    # Same general sectors as src/campus/region.py; include the three historical
    # field addresses that override that method in design.py. Not cadastral lines.
    campus=unary_union([poly(g) for g in src['boundary']+ext])
    remaining=campus
    tea=unary_union([poly(g)for g in ext if g['kind']=='housing'])
    fills={}
    for label,area in [
          ('chashan',tea),('taishan',box(455,-1100,1800,0)),
          ('qilin_north',sh.union_all([box(455,535,1800,1400),box(1024,286,1800,1400),box(1340,200,1800,1400)])),
          ('qilin_south',box(455,0,1800,1400)),
          ('yanshan',sh.union_all([box(-658,407,500,1300),box(-358,248,500,1300)])),
          ('huashan',sh.union_all([box(-1820,-1100,-1000,1400),box(-1000,136,-664,1400)])),
          ('songshan',sh.union_all([box(-363,-168,505,248),box(-401,132,-360,195)])),
          ('south',box(-1820,-1100,1800,-291)),
          ('history',box(-1820,-291,-605,510))]:
        fills[label]=remaining.intersection(area)
        remaining=remaining.difference(area)
    fills['center']=remaining
    assert abs(sum(g.area for g in fills.values())-campus.area)<.001
    assert sh.symmetric_difference(sh.union_all(list(fills.values())),campus).area<.001
    return campus,fills

SPECIAL={
 '205489317':'红满堂','205495150':'泰山西看台','205503560':'华南农业博物馆','360701428':'老天文台',
 '371361763':'四号楼','516062691':'五山老宿舍 · 西北','516062693':'五山老宿舍 · 东北',
 '516063459':'五山老宿舍 · 西南','516063460':'五山老宿舍 · 东南','614119152':'三号楼',
 '614119153':'二号楼','614119155':'五号楼 · 校史馆','614119172':'行政楼','693481413':'惠泽亭',
 '986109451':'竹园宾馆 · 南排','1492101743':'游泳馆','1492101744':'竞赛馆','1492101745':'训练馆',
 '1492101746':'综合体育馆附属体量','03148d54-005f-426a-99f6-f6ea00ca288f':'竹园宾馆 · 东翼',
 '72bc83a8-6cd6-49a7-ab75-4d7b633a5998':'竹园宾馆 · 西翼'}
REPLACED={'205503559':'三角市','205381523':'东区实验楼','205502451':'泰山九栋','205503549':'教三',
          '957193796':'教五','205495146':'教四','205486720':'经济管理学院','317102400':'绿榕园饭堂',
          '205495147':'芷园'}
def build(campus,inventory,terrain,out,trial=None):
    base=read(campus/'geo/base.json')
    ext=read(campus/'geo/extension.json')
    land,cells=zones(base,ext)
    shapes=read(terrain/'blocks.json')
    regs=read(HERE/'regions.json')
    keys={v['name']:v['id'] for v in regs}
    prev=rows(campus/'build/建筑台账.csv')
    table={a['地理编码']:a for a in prev}
    models=defaultdict(list)
    for k,v in read(inventory).items():
        if v[7]:models[str(v[7])].append([k,v[3],v[4],v[5]])
    codes={str(x[0])for x in shapes}
    assert len(codes)==len(shapes)
    assert set(models)==set(table)
    heights=pads(terrain/'model/pads.csv')
    tests=pads(trial/'model/pads.csv') if trial else {}
    routes=[]
    for r in base['roads']+base['context_roads']:
        if len(r['xy'])<2:continue
        l=LineString(r['xy']).intersection(land)
        if l.length<.3:continue
        routes.append((r,l))
    drive=[l for r,l in routes if r['tags'].get('highway')not in ('steps','footway','path','pedestrian','track') and r['tags'].get('layer')!='-1']
    roadtree=sh.STRtree(drive)
    for zone in regs:
        g=cells[zone['id']]
        zone['geo']=rings(g)
        zone['area']=round(g.area/1e4,2)
        zone['roadM']=round(sum(l.intersection(g).length for l in drive))
    changes=[]
    blocks=[]
    external=[]
    edge=[]
    for i,title,raw,x,y,old in shapes:
        i=str(i)
        point=Point(x,y)
        geom=sh.from_geojson(raw)
        oldRow=table.get(i,{})
        if not land.covers(point):
            external.append(i)
            if geom.intersects(land):edge.append(i)
            continue
        owner=next(key for key,cell in cells.items() if cell.covers(point))
        prior=keys.get(oldRow.get('片区',''),owner)
        if owner!=prior:changes.append([i,prior,owner])
        nearest=float(geom.distance(drive[roadtree.nearest(geom)]))
        visible=[o for o in models.get(i,[]) if not o[1] and not o[2]]
        name=SPECIAL.get(i) or oldRow.get('建筑') or title or '待核建筑'
        info='专门建模' if i in SPECIAL or i in REPLACED or i=='614119184' else '通用结构' if visible else '待查替代件'
        if not visible and i not in SPECIAL:info='旧件隐藏 · 待比对' if i not in REPLACED else '替换模型 · 待比对'
        layers=oldRow.get('地上层数','')
        detail=oldRow.get('楼层依据','专项资料另核')
        source=oldRow.get('来源') or ('EAB' if '-' in i else 'way')
        blocks.append(dict(id=i,name=name,zone=owner,xy=[round(x,2),round(y,2)],rings=rings(geom),
                  area=round(geom.area,1),road=round(nearest,1),source=source,base=info,floors=layers,
                  basis=detail,kind=oldRow.get('类别','独立体量'),direct=len(visible),
                  historic=prior if owner!=prior else '',z=heights[i][1],old=heights[i][0],
                  trial=tests[i][1] if i in tests else None))
    assert len(blocks)+len(external)==len(shapes)
    assert len({o['id']for o in blocks})==len(blocks)
    # Keep actual floor records and unique outlines separate: a multipart row
    # occurs twice. External objects are not included in the denominator.
    catalog=dict(footprints=len(blocks),external=len(external),boundaryCross=edge,reassigned=changes,
       records=sum(r['片区']!='校外环境' for r in prev),estimated=sum(r['片区']!='校外环境' and r['楼层依据']=='估算' for r in prev),
       campusM2=round(land.area),roadM=round(sum(a.length for a in drive)))
    out.mkdir(parents=True,exist_ok=True)
    data=dict(version='R76',zones=regs,stats=catalog,buildings=blocks,
       water=[dict(id=str(e.get('id','')),name=e['name'],poly=rings(poly(e))) for e in base['water']+[q for q in ext if q.get('kind')=='pond']],
       sports=[dict(id=str(e['id']),name=e['name'],poly=rings(poly(e)))for e in base['sport'] if not e['tags'].get('building')],
       roads=[dict(id=str(r['id']),name=r['name'],width=round(float(r['width_m']),1),
                        kind=r['tags'].get('highway'),lines=parts(l))for r,l in routes])
    dump(out/'base.json',data)
    print('Base',len(blocks),'excluded',len(external),'areas',Counter(b['zone']for b in blocks))
    print('sector reconciliation',len(changes),changes[:6])
    return data
if __name__=='__main__':
    ap=argparse.ArgumentParser()
    for label in ('campus','inventory','terrain','out','trial'):
        ap.add_argument('--'+label,type=Path,required=label!='trial')
    build(**vars(ap.parse_args()))
