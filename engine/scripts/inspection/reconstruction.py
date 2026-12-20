# SPDX-License-Identifier: MIT
"""Cross-reference the integrated survey and authoring cameras. Never execute upstream scripts."""
import argparse
import ast
import csv
import hashlib
import io
import json
from pathlib import Path
import subprocess

REVISION = '5aaecd112ef3d753dd4d32399678cfb34f0198be'
RECORD = '89e5da2e2b72ebdb246df3b99083bc9f239d19da9ea7879eb6f1c0a4f1be9657'
ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / 'content/authoring/r79.json'
DISTRICTS = 'docs/progress/districts'
R79 = 'docs/progress/r79'
SOURCES = 'src/districts'
# Specific review notes preserve ambiguous addresses and cross-model seams.
REVIEW = {
    'huarui': '入口台阶和植栽', 'ruting': '步桥 693481411 与桥栏需同步替换，纵坡未实测',
    'linfeng': '原有长阶和树木有调整，踏步和扶手尺寸待核',
    'lakeside': '只对应东翼，宾馆 A/B/C 栋未对号', 'gymnasium': '馆内待核，区别于南区综合体育馆',
    'archives': '背窗待核，检查屋顶天窗和西门廊',
    'maker18': '校方 18 栋、地图 28 栋，轮廓仅为候选', 'eastpool': '两份登记共用一个模块，更衣室内部待核',
    'weststand': '主拱下方、座席排数与台下房间待核',
    'dorm32': '与 33 栋的东连廊、架空层', 'dorm36': '与 34 栋的西连廊和坡脚', 'dorm35': '与 36 栋的连廊、雨棚外铺面接路',
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def check(valid, message):
    if not valid:
        raise ValueError(message)


def vec(p):
    return [round(x, 4) for x in (p[0], p[2] - 6.13, -p[1])]


def build(repo, record):
    files = {}

    def read(path):
        data = subprocess.check_output(['git', '-C', str(repo), 'show', REVISION + ':' + path])
        files[path] = sha(data)
        return data.decode('utf-8-sig')

    def rows(path):
        return list(csv.DictReader(io.StringIO(read(path))))

    check(sha(record) == RECORD, 'unexpected R79 assembly file')
    assembly = json.loads(record)
    source = json.loads(read(R79 + '/verify.json'))
    check(source['reopened'] and source['base'] == assembly['base'], 'unverified base')
    code = ast.parse(read(SOURCES + '/integration79/check.py'))
    zones, = [ast.literal_eval(n.value) for n in code.body if isinstance(n, ast.Assign)
              and getattr(n.targets[0], 'id', '') == 'ZONES']
    buildings = rows(DISTRICTS + '/buildings.csv')
    survey = sha((ROOT / 'content/campus/buildings.csv').read_bytes())
    check(survey == files[DISTRICTS + '/buildings.csv'], 'reconcile the survey before updating the index')
    by_id = {r['编号']: r for r in buildings}
    changes = {}
    for row in rows(R79 + '/changes.csv'):
        code = row['编号']
        check(by_id[code]['建模情况'] == row['原状态'] and row['楼名'] == by_id[code]['主体名称'], code)
        changes[code] = dict(model=row['模型标识'], revision='R79' if 'R79' in row['独立外部模型首次计入依据'] else 'R78')
    extra = [dict(code=r['编号'], name=r['主体名称'], area=r['负责 Agent'], reason=r['不计主体的原因'],
                  outlineHint=r['对应轮廓或候选'], survey=r['建模情况'], row=i)
             for i, r in enumerate(rows(DISTRICTS + '/additional.csv'), 2)]
    areas = []
    for r in rows(R79 + '/areas.csv')[:-1]:
        area = r['片区']
        group = {k: v for k, v in by_id.items() if v['主责片区'] == area}
        dedicated = sum(k in changes or row['建模情况'] == '专项' for k, row in group.items())
        check(len(group) == int(r['登记']) and dedicated == int(r['独立模型']), area)
        areas.append(dict(area=area, total=len(group), dedicated=dedicated, generic=int(r['通用']),
                          pending=int(r['待对号']), unmatched=int(r['未匹配'])))
    cameras = {r['标识']: r for r in rows(R79 + '/cameras.csv')}
    groups, sites = {}, []
    for zone, refs in zones.items():
        info, actual = source['zones'][zone], assembly['zones'][zone]
        check(info['sites'] == actual['sites'] and info['retired'] == actual['hidden'], zone)
        groups[zone] = dict(collection=actual['collection'], **info)
        for module in dict.fromkeys(refs.values()):
            codes = [code for code, name in refs.items() if name == module]
            path = f'{SOURCES}/{zone}/{module}'
            if zone == 'taishan':
                path += '/build'
                keys = {'maker18': ['205502513'], 'eastpool': ['205495148', '205495155'],
                        'weststand': ['205495150']}[module]
                name = {'maker18': '创新创业学院 · 创客空间', 'eastpool': '东区游泳场与更衣室看台',
                        'weststand': '东区运动场西看台'}[module]
                site_id = 'taishan-' + module
                a, b, _, c, d, _ = source['taishan'][module]['worldBounds']
                xz = [round((a+c)/2, 4), round(-(b+d)/2, 4)]
                prefix = 'ts_' + module
            else:
                site, = json.loads(read(path + '.json'))['sites']
                keys, name, site_id = site['ids'], site['name'], site['id']
                check(site_id in info['sites'], site_id)
                xz = [site['xy'][0], -site['xy'][1]]
                prefix = module.replace('dorm', 'q')
            read(path + '.py')
            views = []
            for key, title, eye, target, lens in actual['views']:
                if not key.startswith(prefix + '_'):
                    continue
                camera = cameras.pop(key)
                check(camera['分区'] == zone and float(camera['焦距 mm']) == lens, key)
                views.append(dict(frame=int(camera['工作版帧号']), key=key, title=title,
                                  eye=vec(eye), target=vec(target), lens=lens))
            check(views, site_id)
            sites.append(dict(id=site_id, name=name, zone=zone, codes=codes, keys=keys, xz=xz,
                              candidate=module == 'maker18', source=path+'.py', review=REVIEW[module], views=views))
    check(not cameras and len(sites) == 12 and len(by_id) == 372, 'source coverage')
    return dict(schema=1, revision=REVISION, survey=survey, assembly=RECORD, blend=source['campusSHA256'],
                base=source['baseSHA256'], objects=source['objects'], groups=groups, areas=areas,
                changes=changes, sites=sites, additional=extra, files=files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('repo', type=Path)
    parser.add_argument('record', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    result = build(args.repo, args.record.read_bytes())
    encoded = (json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode()
    if args.check:
        check(encoded == DEST.read_bytes(), 'stale reconstruction index')
    else:
        DEST.parent.mkdir(parents=True, exist_ok=True)
        DEST.write_bytes(encoded)
    print('R79', len(result['sites']), 'sites,', len(result['additional']), 'supplementary entries,', sha(encoded))
