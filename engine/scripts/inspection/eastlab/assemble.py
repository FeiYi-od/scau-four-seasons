# SPDX-License-Identifier: MIT
"""Build a detached, playable Wushan map from the actual East Lab. Does not edit campus."""
import argparse
import hashlib
import json
import math
from pathlib import Path

# R60 lab/{plan,block,workroom}.py. Room layout is an artist's reconstruction.
# Keep the same rigid frame for BOTH architecture and interactions. No terrain
# height enters the storey or furniture transforms.
L, DEPTH, FLOOR, H, THETA = 176.95, 49.61, 14.09, 3.83, .005945
U = L / 36
CORES = (5*U, 17*U, 29*U)
A, LAB, CY = CORES[2], 31.5*U, 8.675
ENTRY, FOUR = .416, .416+3*H
X, Y, Z = 627.538, 2.024, 547.061
C, S = math.cos(THETA), math.sin(THETA)
ROOT = Path(__file__).resolve().parents[3]


def xyz(x, y, h):
    return [round(v, 5) for v in (X+C*x-S*y, Y+h, Z-S*x-C*y)]


def to_world(p, eye=0):
    return [round(v, 5) for v in (p[0], p[2]-10.294+Y-eye, -p[1])]


def route(meta):
    short, long, walk = [[to_world(p, 1.59) for p in meta[key]] for key in ('short_walk', 'alt_walk', 'walk')]
    if math.dist(short[0], xyz(A, -5.36, 0)) > .001 or long != walk[:len(long)]:
        raise ValueError('R60 route coordinate mismatch')
    return dict(steps=short, ramp=long, upstairs=walk[len(long):], seats=meta['story']['座位局部坐标'])


def pack(paths):
    rows = []
    def put(key, title, p, **kw):
        row = dict(id='east.'+key, name=title, p=p, **kw)
        rows.append(row)
        return row

    def box(key, title, x0, x1, y0, y1, z0, z1, **kw):
        if not (x1 > x0 and y1 > y0 and z1 > z0):
            raise ValueError(key)
        return put(key, title, xyz((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), yaw=THETA,
                   body=dict(mode='fixed', shape='box', size=[x1-x0, z1-z0, y1-y0], friction=.76), **kw)

    def point(key, title, p, target):
        put(key, title, p, anchor=dict(target=target, travel=True))

    put('building', '东区实验楼 · TS-006', [0, 0, 0], view=dict(kind='model', asset='eastlab'))
    point('south', '东实南院', xyz(A, -8, .02), xyz(A, .8, 1.7))
    point('landing', '东实门厅', xyz(A, 2.1, ENTRY+.02), xyz(A-2.4, 5.4, ENTRY+1.5))
    point('corridor', '四楼南廊', xyz(A, 1.7, FOUR+.02), xyz(LAB, 1.7, FOUR+1.55))
    point('door', '423 · 计算机室', xyz(LAB+5.41, 1.78, FOUR+.02), xyz(LAB+5.41, 4.22, FOUR+1.42))
    point('room', '423 · 中间走道', xyz(LAB+5.81, CY-.73, FOUR+.03), xyz(LAB, CY-.73, FOUR+1.23))
    rooftop = ENTRY+6*H+.036
    point('roof', '东实南翼屋面', xyz(A+8, 2, rooftop+.02), xyz(A-14, 2, rooftop+1.6))
    # Inspection apron only. The full campus must reuse the graded forecourt.
    box('plaza', '试装院坪', -14, L+14, -18, DEPTH+18, -.23, 0, view={'kind':'box','color':'#aba69b'})
    for north in (False, True):
        wing = 'n' if north else 's'
        cores = [L-k for k in reversed(CORES)] if north else CORES
        def part(key, title, x0, x1, y0, y1, z0, z1, **kwargs):
            if north:
                x0, x1, y0, y1 = L-x1, L-x0, DEPTH-y1, DEPTH-y0
            return box(wing+'.'+key, title, x0, x1, y0, y1, z0, z1, **kwargs)
        part('base', '首层楼板', 0, L, 0, FLOOR, 0, ENTRY)
        part('roof', '屋面保温层', 0, L, 0, FLOOR, rooftop-.275, rooftop)
        for i, y in enumerate([0, FLOOR]):
            part('rail'+str(i), '屋面栏杆', 0, L, y-.14, y+.14, rooftop, rooftop+1.19)
        for i, x in enumerate([0, L]):
            part('end'+str(i), '端墙', x-.12, x+.12, 0, FLOOR, ENTRY, rooftop+.40)
        # Solid secondary lab doors in block.py, with the active room reserved.
        # Gaps continue through the lobbies at all three circulation cores.
        for f in range(6):
            top = ENTRY+f*H
            spans = list(zip([0]+[k+U for k in cores],[k-U for k in cores]+[L]))
            if not north and f==3:
                spans[-1]=(LAB+1.5*U,L)
            for j,(lo,hi) in enumerate(spans):
                for side, y0 in enumerate([3.285,13.84]):
                    part(f'w{f}.bank{j}.row{side}', '实验间隔墙与门窗', lo,hi,y0,y0+.173,top,top+H-.248)
            for i,center in enumerate(cores):
                part(f'w{f}.inner{i}', '梯厅内窗', center,center+U,13.84,14.01,top,top+H-.248)
        for f in range(1, 6):
            key = 'f'+str(f+1)+'.'
            top = ENTRY+f*H
            part(key+'gallery', '外廊楼板', 0, L, 0, 5.4, top-.248, top)
            part(key+'back', '内廊楼板', 0, L, 10.997, FLOOR, top-.248, top)
            part(key+'windows', '外窗墙及护栏', 0, L, .03, .20, top, top+H-.248)
            left = 0.
            for j, center in enumerate(cores):
                part(key+'room'+str(j), '内侧楼板', left, center-3.655, 5.4, 10.997, top-.248, top)
                left = center+.541
            part(key+'east', '内侧楼板', left, L, 5.4, 10.997, top-.248, top)
        for j, center in enumerate(cores):
            key = 'core'+str(j+1)+'.'
            def local(t, name, x0, x1, *args, **kwargs):
                return part(key+t, name, center+x0, center+x1, *args, **kwargs)
            local('landing', '门厅平台', -2.598, 2.598, -2.472, .01, -.1, ENTRY)
            for i in range(3):
                y = -3.492+i*.34
                local('step'+str(i), '门前花岗岩', -1.805, 1.805, y, y+.34, -.10, (i+1)*ENTRY/3,
                      stair='east.'+wing+'.'+key+'entry')
            for i in (-1, 1):
                local('pane'+str(i), '门框侧玻璃', i*1.60-.51, i*1.60+.51, .316, .436, ENTRY, ENTRY+2.47)
            local('head', '门顶横梁', -2.12, 2.12, .316, .436, ENTRY+2.426, ENTRY+3.36)
            local('plant', '屋面梯房', -4.219, 1.183, 4.605, 11.675, rooftop, rooftop+2.616)
            local('lift', '电梯井', 1.15, 3.93, 5.46, 8.86, ENTRY, rooftop-.275)
            for i, x in enumerate([-3.666, .557]):
                local('side'+str(i), '梯间剪力墙', x-.0875, x+.0875, 5.34, 11.036, ENTRY, rooftop-.275)
            local('rear', '梯间背墙', -3.774, .66, 10.87, 11.1, ENTRY, rooftop-.275)
            for f in range(5):
                k = 'f'+str(f+1)+'.'
                z = ENTRY+f*H
                local(k+'turn', '折返平台', -3.603, .498, 9.048, 10.994, z+H/2-.213, z+H/2)
                for leg, x in enumerate([-2.552, -.532]):
                    for i in range(12):
                        h = z+leg*H/2+(i+1)*H/24
                        y = 5.4+(11-i if leg else i)*.304
                        local(k+'run'+str(leg)+'.t'+str(i), '防滑梯级', x-1.0055, x+1.0055,
                              y, y+.304, h-.271, h, stair='east.'+wing+'.'+key+k+'run'+str(leg))
            local('cap', '顶层梯间平台', -3.587, -1.595, 5.4, 10.835, ENTRY+5*H-.208, ENTRY+5*H)
            if not north and j == 2:
                h = math.atan2(ENTRY, 7.398)
                ramp = local('ramp', '入口坡道', 2.598, 9.996, -2.352, -.376, ENTRY/2-.08, ENTRY/2)
                ramp.pop('yaw')
                ramp['body'].update(rotation=[0, THETA, -h], size=[math.hypot(7.398, ENTRY), .08, 1.976])
                for i, y in enumerate([-2.265, -.460]):
                    local('edge'+str(i), '坡道扶手', 2.598, 9.996, y-.04, y+.04, .08, 1.05)
    for j, (a,b) in enumerate([(0,5.82)]+[(x-5.37,x+5.37) for x in CORES]+[(L-5.82,L)]):
        for f in range(7):
            z = ENTRY+f*H
            k = 'bridge.b'+str(j)+'.f'+str(f+1)
            box(k, '院间连桥', a,b,FLOOR,DEPTH-FLOOR,z-.271,z)
            if f:
                for i, x in enumerate([a+.21, b-.21]):
                    box(k+'.rail'+str(i), '连桥栏杆', x-.07,x+.07,FLOOR,DEPTH-FLOOR,z,z+1.07)

    # Side walls, corridor and actual 1.262 m opening in the R60.1 lab fit-out.
    box('room.finish','423 活动地板',LAB-1.5*U,LAB+1.5*U,3.46,13.90,FOUR-.025,FOUR+.012)
    box('room.screen','课堂投影幕',LAB+6.79,LAB+6.94,CY-1.24,CY+2.25,FOUR+.767,FOUR+3.082)
    box('room.leaf','423 靠讲台门扇',LAB+5.88,LAB+6.04,2.11,3.35,FOUR+.026,FOUR+2.16)
    for i, (a,b) in enumerate([(-1.5*U,4.82),(6.00,1.5*U)]):
        box('room.front'+str(i),'423 廊窗与门框',LAB+a,LAB+b,3.29,3.47,FOUR,FOUR+3.586)
    box('room.header','423 门楣',LAB+4.82,LAB+6,3.29,3.47,FOUR+2.18,FOUR+3.586)
    box('room.threshold','423 金属门槛',LAB+4.82,LAB+6,3.25,3.52,FOUR,FOUR+.014)
    box('room.back','423 庭院侧高窗',LAB-1.5*U,LAB+1.5*U,13.88,14.06,FOUR,FOUR+3.586)
    for i, x in enumerate([LAB-1.5*U, LAB+1.5*U]):
        box('room.side'+str(i),'423 侧墙',x-.06,x+.06,3.29,14.06,FOUR,FOUR+3.586)
    for i, y in enumerate([3.078,-.634,-4.336]):
        for side, x, w in [('n',-2.275,5*.888),('s',2.88,3*.932)]:
            # R60 station.table. Keep clear air under the tabletop, including
            # on the approach side. The two actual end panels carry the desk.
            k='room.table'+str(i)+side
            box(k,'423 双面实验桌',LAB+y-.6775,LAB+y+.6775,CY-x-w/2,CY-x+w/2,FOUR+.7159,FOUR+.7599)
            for j,t in enumerate([CY-x-w/2+.041,CY-x+w/2-.041]):
                box(k+'.end'+str(j),'实验桌端板',LAB+y-.643,LAB+y+.643,t-.0315,t+.0315,FOUR+.0384,FOUR+.7104)
    for slot in paths['seats']:
        index=slot['index']
        name=f'423 · 第 {index:02d} 席'
        x,y,z=slot['chair']
        fx,fy,_=slot['forward']
        body=dict(mode='fixed',shape='box',size=[.424,.445,.378],friction=.7)
        row=put(f'room.chair{index:02d}',name,xyz(LAB+y,CY-x,FOUR+z-.2225),yaw=THETA+math.atan2(-fy,-fx),body=body)
        source_id = 'taishan-eastlab.'+hashlib.sha256(name.encode()).hexdigest()[:20]
        if index != 20:  # The authored bag occupies this chair.
            row['seat']={'slots':[dict(id='sit',at=[0,.2225,0],height=.445,depth=.378,source=source_id)]}
    return dict(schema=1, id='eastlab', map='eastlab', title='东区实验楼 · 423', spawn='east.south',
                models={'eastlab':'models/eastlab.glb.gz'}, entities=rows)


def save(path, obj):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':'), allow_nan=False)+'\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('lab',type=Path,help='R60 day60/lab folder')
    parser.add_argument('out',type=Path,help='empty study folder, outside the served campus')
    args = parser.parse_args()
    if args.out.resolve()==ROOT:
        parser.error('isolate the trial from the live map')
    source = (args.lab/'meta.json').read_bytes()
    paths = route(json.loads(source))
    paths['sha256'] = hashlib.sha256(source).hexdigest()
    save(args.out/'source.json', paths)
    result=pack(paths)
    save(args.out/'content/packs/eastlab.json', result)
    print(len(result['entities']), 'hosts,',len(paths['seats']),'chairs')
