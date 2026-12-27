# SPDX-License-Identifier: MIT
"""Rebuild the part of SS-001/002 that can be visited in the installed scene.

R56 bazaar56/build56.py, west dining module after terrain74/model/moves.json.
The R63 shops below have their own entrance frame. No door is cut through
the closed end walls. Counters, chairs and table tops follow the R56 layout.
"""
from pathlib import Path
import json
import math
import sys

PACK = 'campus.songshan'
FILE = 'content/packs/' + PACK + '.json'
FLOOR = 5.123113
ROOM = 'district.ss002.west'
ENTRY = 'district.ss002.entry'
HALL = 'district.ss002.hall'
MARKET = 'district.ss001.entry'


def bind_songshan(bindings):
    for uid, points, status, scope in (
        ('SS-001', [MARKET], 'exterior-model', '三角市南广场、弧形店面及北侧上行台阶。商铺橱窗和后楼不作为室内入口。'),
        ('SS-002', [ENTRY, HALL], 'indoor-model', '启康店门廊及二楼西翼用餐区。门厅与二楼使用楼层切换，保留原件封闭门扇。后厨和其他楼层未开放。')
    ):
        row = bindings[uid]
        row['entries'] = list(dict.fromkeys(points + row['entries']))
        row['evidence'] = list(dict.fromkeys(row['evidence'] + [FILE, 'scripts/campus/songshan.py']))
        row.update(status=status, pack=PACK, scope=scope)


def vec(*v):
    return [round(q, 6) for q in v]


def assemble():
    items = []

    def anchor(key, name, at, target, short, aliases, **extra):
        data = dict(target=target, travel=True, shortLabel=short, aliases=aliases, **extra)
        items.append(dict(id=key, name=name, p=at, anchor=data, tags=['campus', 'district.songshan']))

    anchor(MARKET, '三角市 · 南广场', [-338.7, .282, 82.15], [-335.1, 1.73, 75.99],
           '南广场', ['三角市', '三角市综合楼', '华宏', '校本部53号楼', 'SS-001'])
    anchor(ENTRY, '绿榕园 · 正门厅', [-370.55, .211113, 103.7], [-365.65, 1.44, 108.6],
           '正门厅', ['绿榕园', '绿榕园饭堂', '启康店', 'SS-002'])
    anchor(HALL, '绿榕园 · 二楼餐厅', [-365.61, FLOOR, 118.965], [-365.7, 6.33, 126.8],
           '二楼餐厅', ['绿榕园二楼', '绿榕园西翼', '取餐窗口'],
           transfer=dict(entrance=ENTRY, room=ROOM, label='去二楼餐厅',
                         landing=dict(back='回到门厅', radius=1.34)))
    items.append(dict(id=ROOM, name='绿榕园 · 二楼餐厅', p=[-367.73, 6.89, 127.05],
                      zone=dict(size=[10.46, 3.61, 18.2], place=True, priority=42),
                      tags=['campus', 'district.songshan']))

    def box(key, name, p, size, **extra):
        data = dict(mode='fixed', shape='box', size=size, friction=.67)
        items.append(dict(id=key, name=name, p=p, body=data, tags=['campus', 'furniture'], **extra))

    for r, z in enumerate((134.57, 131.435, 128.37, 125.30, 122.22, 119.35)):
        for c, x in enumerate((-371.62, -369.5, -367.355)):
            n = r * 3 + c + 1
            table = f'ss002.west.table.{n:02d}'
            box(table, f'绿榕园 · {n} 号桌', vec(x, FLOOR + .74625, z), [.818, .0485, 1.932])
            for side, offset in [('w', -1), ('e', 1)]:
                for i, dz in enumerate((.623, 0, -.623), start=1):
                    key = f'{table}.{side}{i}'
                    seat = dict(id='sit', at=[0, .017, 0], yaw=math.pi/2 * offset,
                                height=.44, depth=.396, source='SS-002#' + key)
                    # Preserve every physical seat. The centre positions have
                    # no free step past an end chair. At the north end the wall
                    # also obstructs the outer shoe at three corner seats.
                    open_end = i != 2 and (n, side, i) not in {
                        (16, 'w', 3), (16, 'e', 3), (17, 'w', 3)}
                    box(key, f'绿榕园 · {n} 号桌座椅',
                        vec(x + offset*.611, FLOOR + .423, z + dz), [.396, .034, .396],
                        **({'seat': dict(slots=[seat])} if open_end else {}))
    for i in range(6):
        box(f'ss002.west.counter.{i+1}', f'绿榕园 · {i+1} 号窗口',
            vec(-364.19, FLOOR + .44825, 133.5 - 2.58*i), [1.222, .8965, 2.577])
    return dict(schema=1, id=PACK, title='嵩山 · 三角市与绿榕园', map='campus',
                requires=[], entities=items)


if __name__ == '__main__':
    target = Path(__file__).resolve().parents[2] / FILE
    pack = assemble()
    if '--check' in sys.argv:
        if pack != json.loads(target.read_text(encoding='utf-8')):
            raise ValueError('Regenerate ' + FILE)
    else:
        target.write_text(json.dumps(pack, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
