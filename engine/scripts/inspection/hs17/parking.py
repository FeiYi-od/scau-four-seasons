# SPDX-License-Identifier: MIT
"""Fit recovered H67 IDs into gaps between the new B1 bicycle racks."""
import argparse
import json
import math
from pathlib import Path

# In the same survey coordinates as the original courtyard. Leave the
# stair landings and the north strip clear for through traffic.
BAYS = [7.85,9.95,12.05,19.95,22.95,25.2,27.5,29.65,31.73,35.55,38.7,40.8,43,50.8,53.58,56.23]
LANE = 29.12
EAST = 60.1


def refit(data):
    route = data['summary']['sites']['hs']['route']
    layout = route['layout']
    route['stages'][0].update(until=58.35,line=LANE)
    route['stages'][1].update(until=16.65,line=EAST)
    rows = [u for u in data['units'] if u['key'].startswith('hs-067-')]
    assert len(rows) == len(BAYS) == 16
    a = layout['angle']
    scale = layout['scale']
    c,s = scale*math.cos(a),scale*math.sin(a)
    tx,ty,_ = layout['translation']
    def site(x,y,h):
        return [round(tx+x*c-y*s,5),h,round(-ty-x*s-y*c,5)]
    for i,(u,x) in enumerate(zip(rows,BAYS),1):
        assert u['id']==f'fleet.commuter.hs-067-{i:02d}' and u['asset']=='cycle'
        y = 27.55 if i<15 else 27.66 if i==15 else 27.74
        yaw = a-math.pi/2+.822
        u['origin']['parking'].update(bay=site(x,y,3),bearing=yaw)
        u['yaw'] = yaw
        p = u['p'] = site(x,y,3.003)
        u['entry'] = site(x+.28,LANE,3.004)
        u['approach'] = [round(p[0]-.655*math.cos(yaw)-.12*math.sin(yaw),5),3.004,
                         round(p[2]+.655*math.sin(yaw)-.12*math.cos(yaw),5)]
        distance = round(math.hypot(p[0]-u['bakedP'][0],p[2]-u['bakedP'][2]),5)
        u['correction'].update(distance=distance,nearest=distance,
            support='surface.hs17-floor.-34.-13',reason=['assigned-bay','hs17'])
    return rows


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install',action='store_true')
    args = parser.parse_args()
    path = Path('content/vehicles/commuter.json')
    source = path.read_text()
    data = json.loads(source)
    def compact(value):
        return json.dumps(value,ensure_ascii=False,separators=(',',':'))
    before = compact(data['summary']['sites']['hs']['route'])
    rows = refit(data)
    lines = source.splitlines(keepends=True)
    lines[0] = lines[0].replace(before,compact(data['summary']['sites']['hs']['route']))
    for u in rows:
        i = 1+data['units'].index(u)
        lines[i] = compact(u)+(',\n' if lines[i].endswith(',\n') else '\n')
    out = ''.join(lines)
    assert json.loads(out)==data
    if out != source:
        if not args.install:
            raise SystemExit('Run with --install, then rebuild the H67 access branches')
        path.write_text(out)
