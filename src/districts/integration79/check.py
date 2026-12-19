# SPDX-License-Identifier: MIT
"""Recount the working copy without rewriting the R74.4 survey."""
from collections import Counter
from pathlib import Path
import csv
import io
import json
import sys

SRC = Path(__file__).resolve().parents[1]
SURVEY = SRC.parents[1] / 'docs/progress/districts'
OUTPUT = SURVEY.parent / 'r79'
# Dedicated exterior shell in the integrated working file. Standalone trials,
# a wing, door and pavilion do not count. Keep the two Huashan numbers unresolved.
PREVIOUS = {
    'NQ-008': 'south-sixth', 'NQ-009': 'south-xiangyuan',
    'TS-015': 'ts-dorm-03', 'TS-016': 'ts-dorm-04',
    'TS-019': 'ts-dorm-07', 'TS-020': 'ts-dorm-08',
    'QN-009': 'qilin-south-33', 'QN-010': 'qilin-south-34',
    'HS-052': 'XY / 测地原点',
}
NEW = {
    'ZX-003': 'center-archives', 'ZX-005': 'center-tianjiabing',
    'QN-008': 'qilin-south-32', 'QN-011': 'qilin-south-35', 'QN-012': 'qilin-south-36',
}
ZONES = {
    'south': {'NQ-023': 'huarui', 'NQ-024': 'ruting', 'JD-11a': 'linfeng'},
    'center': {'ZX-024': 'lakeside', 'ZX-005': 'gymnasium', 'ZX-003': 'archives'},
    'taishan': {'TS-012': 'maker18', 'TS-009': 'eastpool', 'TS-010': 'eastpool', 'TS-008': 'weststand'},
    'qilin_south': {'QN-008': 'dorm32', 'QN-012': 'dorm36', 'QN-011': 'dorm35'},
}


def read(filename):
    with (SURVEY / filename).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def report():
    buildings = read('buildings.csv')
    by_id = {r['编号']: r for r in buildings}
    assert len(by_id) == len(buildings) == 372
    extra = {r['编号'] for r in read('additional.csv')}
    assert not PREVIOUS.keys() & NEW.keys()
    assert all(by_id[k]['建模情况'] == '通用' for k in PREVIOUS | NEW)
    assert by_id['TS-012']['建模情况'] == '待对号'
    result = {}
    for zone, refs in ZONES.items():
        local = SRC / zone
        sites = []
        for code, name in refs.items():
            assert code in by_id or code in extra or code == 'JD-11a'
            if zone == 'taishan':
                assert (local / name / 'build.py').is_file()
                sites.append(code)
            else:
                assert (local / (name + '.py')).is_file()
                site, = json.loads((local / (name + '.json')).read_text(encoding='utf-8'))['sites']
                sites.append(site['id'])
                if code in NEW:
                    assert NEW[code] == site['id']
        result[zone] = sites
    ledgers = {}
    rows = [['编号', '片区', '楼名', '原状态', '独立外部模型首次计入依据', '模型标识']]
    for row in buildings:
        code = row['编号']
        if code in PREVIOUS or code in NEW:
            rows.append([code, row['主责片区'], row['主体名称'], row['建模情况'],
                         '本轮 R79' if code in NEW else 'R78 整校工作版复核',
                         (PREVIOUS | NEW)[code]])
    ledgers['changes.csv'] = rows
    rows = [['片区', '登记', 'R74.4 独立模型', 'R78 工作版补记', 'R79 新增', '独立模型', '通用', '待对号', '未匹配', '独立模型占比']]
    for area in [r['片区'] for r in read('areas.csv')] + ['五山合计']:
        subset = [r for r in buildings if r['主责片区'] == area or area == '五山合计']
        counts = Counter(r['建模情况'] for r in subset)
        old, new = [sum(r['编号'] in changes for r in subset) for changes in (PREVIOUS, NEW)]
        total = counts['专项'] + old + new
        cols = [total, counts['通用'] - old - new, counts['待对号'], counts['未匹配']]
        assert sum(cols) == len(subset) and min(cols) >= 0
        rows.append([area, len(subset), counts['专项'], old, new, *cols, f'{total/len(subset):.2%}'])
    ledgers['areas.csv'] = rows
    return ledgers, result


def main():
    ledgers, result = report()
    for name, rows in ledgers.items():
        buf = io.StringIO()
        csv.writer(buf, lineterminator='\n').writerows(rows)
        if '--write' in sys.argv:
            (OUTPUT / name).write_text(buf.getvalue(), encoding='utf-8-sig')
        assert (OUTPUT / name).read_text(encoding='utf-8-sig') == buf.getvalue(), name
    record = json.loads((OUTPUT / 'verify.json').read_text(encoding='utf-8'))
    for zone, ids in result.items():
        status = json.loads((SRC / zone / 'status.json').read_text(encoding='utf-8'))
        assert status['integration79']['entries'] == list(ZONES[zone])
        assert record['zones'][zone]['sites'] == ids
        assert record['zones'][zone]['objects'] > 0
    assert set(record['previous']) == set(PREVIOUS)
    assert record['reopened'] and record['fleet']['visible'] == {'小蓝': 115, '小黄': 110}
    print('R79', *ledgers['areas.csv'][-1])


if __name__ == '__main__':
    main()
