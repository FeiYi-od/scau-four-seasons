# SPDX-License-Identifier: GPL-3.0-only
"""Isolate only the current four studies, omitting any older context architecture, terrain and lighting."""
import bpy as b, pathlib,json,sys
D=b.data; b.ops.wm.read_factory_settings(use_empty=True)
home=pathlib.Path(__file__).resolve().parent
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 1:
    raise SystemExit("blender -b --factory-startup -P harvest.py -- /path/to/thirteenth.blend")
origin = pathlib.Path(args[0]).expanduser().resolve(strict=True)
(home / "prep").mkdir(exist_ok=True)
with D.libraries.load(str(origin),link=False) as (s,t):
 t.collections=[i for i in s.collections if i.startswith(('02　','03　','04　','05　','07　','08　','10　','15　','18　','行政楼 · 南向','茶山 · 额板','茶山 · 门内','单车与电动','休憩与信息','花序标本','夏 · 莲塘','稻香花落','异木棉落花','校巴 ·','落羽杉 · 生长期','落杉 · 水面','盛叶期 ·','时令 · 春 |','时令 · 秋 |','时令 · 冬 |','时令 · 夏 |','鄱阳路 ·','00　摄影机','摄影机 | 运动镜头','06　','09　','11　','13　','14　','16　','17　','19　','两湖 ·','水下介质','湿土 ·','洪泽湖 · 惠泽亭','排水与','路障 ·'))]
 t.materials=[i for i in s.materials if i.startswith(('沥青 · 骨料','步道 · 混凝土','草海 · 枯荣','湖面 ·','沉积物 ·','驳岸 ·','草叶'))]
 t.worlds=s.worlds[:]
 t.objects=[n for n in s.objects if n.startswith(('湖上风 · ningyin','天河 · 空气','湖盆散射域')) or n in ('mud','bed')]
for c in t.collections:
 b.context.scene.collection.children.link(c)
 print(c.name,len(c.objects),[i.name for i in list(c.objects)[:3]],len(c.children),flush=True)
for i in [*t.materials,*t.worlds]:i.use_fake_user=True
for ob in t.objects:ob.use_fake_user=True
p=home/'prep/material14.blend'
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(p),compress=True)
