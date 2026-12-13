# SPDX-License-Identifier: GPL-3.0-only
"""R28. Build the new arena from 27e or inspect a separately loaded local subset."""
import csv, importlib, io, json, os, sys, time
from pathlib import Path
import bpy
from mathutils import Vector

base = Path(__file__).resolve().parent
root = base.parent
sys.path[:0] = [str(base), str(root/'journey24'), str(root/'retake25'), str(root)]
import optics28 as op
import takes

D = bpy.data
ROUTES = {16:1, 17:6, 18:8}
MODULES = ('envelope28', 'plaza28', 'canopies28', 'roof28', 'woodland28', 'walkers28')


def parking():
    # Retain the original curb line. Test both sides of each translation
    # against the existing pavement before accepting the new pose.
    roads = [D.objects[n] for n in ('入口铺地与校道侧缘','校园车行道')]
    def floor(x, y):
        hits = []
        for obj in roads:
            m = obj.matrix_world
            inv = m.inverted()
            hit, p, _, _ = obj.ray_cast(inv @ Vector((x,y,.4)),
                                       inv.to_3x3() @ Vector((0,0,-1)), distance=.9)
            if hit:
                hits.append((round((m @ p).z,6),obj.name))
        return max(hits) if hits else None
    out = {}
    for i, (dx, turn) in enumerate(((-.75,.066),(-.62,-.095),(-.48,.121),
                                   (-.20,.047),(-.17,-.017),(.047,-.06)),4):
        obj = D.objects['廊下 · 课间停放.%03d' % i]
        assert not obj.parent and not obj.animation_data
        x, y, z = obj.location
        before = floor(x,y)
        after = floor(x+dx,y)
        if after != before:
            dx = 0.
            after = before
        obj.location.x += dx
        obj.rotation_euler.z += turn
        out[obj.name] = dict(original=[x,y,z], position=list(obj.location),
                             yaw_delta=turn, ground_before=before, ground_after=after)
    return out


def optics(s):
    result = {'G':{}, 'J':{}}
    for i in range(1,10):
        q = op.add(i)
        g = op.get(i)
        q.update(name=g.name, ev=g['曝光 EV'], sky=g['天光角度'])
        result['G']['G%02d'%i] = q
    for j, i in ROUTES.items():
        cam, g = op.original(j), op.get(i)
        old = cam.copy()
        old.name = 'R27 · ' + cam.name
        old.data = cam.data.copy()
        old.data.name = old.name
        for col in cam.users_collection:
            col.objects.link(old)
        # Original actions stay with the archived camera. The new keys
        # are authored in fresh actions by animate().
        if cam.data.users > 1:
            cam.data = cam.data.copy()
        q = op.animate(cam,i)
        cam['曝光 EV'], cam['天光角度'] = g['曝光 EV'], g['天光角度']
        assert cam['素材首帧']==g['素材首帧'] and cam['素材末帧']==g['素材末帧']
        assert len({c.data.as_pointer() for c in (cam, g, old)})==3
        assert len({c.animation_data.action.as_pointer() for c in (cam, g, old)})==3
        q.update(name=cam.name, archive=old.name, ev=cam['曝光 EV'], sky=cam['天光角度'])
        result['J']['J%02d'%j] = q
    s.frame_set(s.frame_current)
    for j, i in ROUTES.items():
        cam, g = op.original(j), op.get(i)
        assert (cam.location - g.location).length < .0001
        assert abs(cam.data.dof.focus_distance - g.data.dof.focus_distance)<.0001
    return result


def modify(s):
    report = {}
    for name in MODULES:
        print('APPLY', name, time.ctime(), flush=True)
        report[name] = importlib.import_module(name).apply()
    assert len(report['walkers28']) == 3 and all('skip' not in d for d in report['walkers28'].values())
    report['bikes28'] = parking()
    report['optics28'] = optics(s)
    for name in filter(None, (q.strip() for q in os.getenv('REWORK','').split(','))):
        assert name not in report
        print('REWORK',name,time.ctime(),flush=True)
        report[name] = importlib.import_module(name).apply()
    if 'north28' in report:
        for k,d in report['north28']['cams'].items():
            report['optics28'][k[0]][k].update(d)
    return report


def update_table(report):
    block = D.texts['镜头表.csv']
    table = list(csv.reader(io.StringIO(block.as_string())))
    assert len(table)==43
    for j, i in ROUTES.items():
        row = table[j]
        cam = op.original(j)
        data = report['optics28']['J']['J%02d'%j]
        assert int(row[0])==j and len(row)==13
        assert list(map(int,row[9:11])) == [cam['全片首帧'],cam['全片末帧']]
        row[5] = cam['取景参照']
        row[6:9] = [round(end-start,5) for start,end in zip(data['origin'],data['end'])]
        row[11] = '世界 X / Y / Z'
        row[12] = f'{op.labels[i-1]}，{cam.data.lens:.2f} mm，垂直移轴 {cam.data.shift_y:.3f}'
    text = io.StringIO()
    csv.writer(text).writerows(table)
    block.from_string(text.getvalue())
    return text.getvalue()


def main():
    assert Path(D.filepath).name=='Wushan_27e.blend'
    stem = os.getenv('R28_FILE','Wushan_28b')
    assert stem==Path(stem).name and '.' not in stem
    blend, stats, sheet = [root/'build'/(stem+suffix) for suffix in ('.blend','-report.json','-shots.csv')]
    for path in (blend,stats,sheet):
        if path.exists():
            raise FileExistsError(path)
    report = modify(takes.set_take(18))
    text = update_table(report)
    takes.set_take(18)
    note = D.texts.new('R28 · 体育馆与树伞广场.txt')
    note.write('运行 takes.py 后按 N，打开五山面板。J16 至 J18 已换用西南斜航、泳馆外和树伞广场三条路径。'
               '相机名以 R27 开头的三台保留旧运镜。\n'
               '九个备用机位均有独立关键帧。先选以下 J 镜头，再切换场景相机为对应的 G 镜头，'
               '将颜色管理中的曝光调成下表数值。天光和素材区间沿用所选 J 镜头。\n')
    for i in range(1,10):
        g = op.get(i)
        j = 16 if i==1 else 17 if i in (5,6) else 18
        note.write(f'J{j}   {g.name}   {g["曝光 EV"]:+.2f} EV   {g["素材首帧"]}–{g["素材末帧"]} 帧\n')
    note.write('航拍参考来自屋面控制点拟合，为保留外缘取景，焦距为拟合值的 95.8%。地表高差、树位和建筑细部据照片估计。')
    if 'north28' in report:
        note.write('\nJ18、G08 和 G04 现拍摄竞赛馆西北门。通过照片 024 门楣 C1 核对。九字馆名位置据照片估计。G03 保留泳馆东南登阶；28b 开头的备用机位记录旧路线。经管学院南翼檐架和内院已按航拍修订。')
    stats.write_text(json.dumps(report, ensure_ascii=False, indent=1))
    sheet.write_text(text,encoding='utf-8-sig')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
    print('PACKED',blend,time.ctime(),flush=True)


if __name__=='__main__':
    main()
