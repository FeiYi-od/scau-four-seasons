# SPDX-License-Identifier: GPL-3.0-only
"""The campus pack shares the R2 model's local axes and actual door centres."""
from campus import ASSET, OWNER, ORIGIN, AXIS, ROAD, approach, world

TITLE = '艺术学院 · 二十四号楼'


def circuit(survey):
    street = [world(ROAD,AXIS,-3.29)]
    street += [world(x,AXIS,h) for x,h in reversed(approach(survey))]
    street += [world(18.45, AXIS, .02)]
    foyer = street+[world(15.24,AXIS,.02),world(13.21,AXIS,.84),world(8.96,AXIS,.85),
                    world(7.45,AXIS,.85)]
    court = foyer+[world(4.16,AXIS,.84),world(3.06,AXIS,.34),world(-5,AXIS,.30)]
    lobby = foyer+[world(7.64,6.44,.85),world(7.85,2.5,.85),world(7.8,.35,.85)]
    gallery = lobby+[world(7,-2.52,.85),world(7,-5.78,.85),world(7,-10.55,.85)]
    towers={}
    for i,h in enumerate([.85,4.81,8.71,12.61]):
        half=[2.82,6.75,10.65,14.55][i]
        high=[4.81,8.71,12.61,16.51][i]
        lobby=lobby+[world(8.77,-2.84,h),world(9.52,-2.84,h),world(13.62,-2.84,half),
                     world(14.29,-2.84,half),world(14.29,.03,half),world(13.62,.03,half),
                     world(9.54,.03,high),world(7.8,.03,high)]
        if i<2:
            towers[i+2]=lobby+[world(7.8,1.2,high),world(7.8,2.25,high+.21),world(7.8,9.15,high+.21)]
    return dict(entry=street,foyer=foyer,court=court,gallery=gallery,balcony=towers[2],
                terrace=towers[3],landing=lobby)


def locations(survey, asset, model):
    routes = circuit(survey)
    entities = [dict(id=OWNER,name=TITLE,p=list(ORIGIN),view=dict(kind='model',asset=ASSET))]
    anchors,paths=[],[]
    for key,title,target,aliases in [
        ('entry',TITLE,world(7.4,AXIS,2.49),
         ['艺术学院','二十四号楼','24号楼','艺术学院主楼','湾区设计与艺术学院',
          '陈瑞球林满珍伉俪大楼','陈瑞球林满珍伉儷大樓','陈瑞球楼','LS-027',
          '艺术学院正门','艺术学院东侧正门','粤汉路正门']),
        ('gallery','艺术学院 · 一楼美术馆',world(10,-21,2.29),['艺术学院美术馆','弧形展厅']),
        ('court','艺术学院 · 西中庭',world(5,AXIS,3.12),['艺术学院中庭']),
        ('terrace','艺术学院 · 三楼连廊',world(22,AXIS,10.4),['艺术学院外廊'])]:
        route=routes[key]
        anchor=OWNER+'.'+key
        anchors.append(anchor)
        arrival=dict(travel=True,target=target,aliases=aliases)
        if key=='entry':
            arrival['shortLabel']='东侧正门'
        entities.append(dict(id=anchor,name=title,p=route[-1],tags=['district.history'],anchor=arrival))
        paths.append(dict(id='walk.'+anchor,destination=anchor,site=ASSET,walkOnly=True,points=route))
    # Seats point back into the rooms. Geometry stays in its streamed batch,
    # each usable span has a stable source and a single physical host.
    for bench,sub,label,n in [('foyer_bench','foyer','门厅长凳',3),('museum1f_bench','gallery','展厅长凳',4)]:
        source, = [part for part in model.parts if model.parents[part['id']]['mesh']=='art24_int.'+bench]
        lo,hi = source['min'],source['max']
        w,depth,h = round(hi[0]-lo[0],4),round(hi[2]-lo[2],4),round(hi[1]-world(0,0,.85)[1],4)
        center=[round((hi[0]+lo[0])*.5,4),round(hi[1]-h*.5,4),round((hi[2]+lo[2])*.5,4)]
        slots=[dict(id='s'+str(i+1),at=[round((i+.5-n*.5)*w/n,4),h*.5,0],height=h,
                    depth=depth,source=source['id']) for i in range(n)]
        entities.append(dict(id=OWNER+'.bench.'+sub,name='艺术学院 · '+label,p=center,
                body=dict(mode='fixed',shape='box',size=[w,h,depth],friction=.68),seat=dict(slots=slots)))
    return dict(schema=1,id='campus.art24',map='campus',title=TITLE,requires=[],
                models={ASSET:asset['path']},entities=entities,paths=paths),anchors
