# SPDX-License-Identifier: GPL-3.0-only
# Local CPU-only assembly. Use the original camera-independent material constructors.
import bpy as b, sys, pathlib, json
root=pathlib.Path(__file__).resolve().parent
source=root.parents[2]/'src/districts/qilin_south'
sys.path.insert(0,str(source))
import dorm35_scene as a, dorm32,dorm35,dorm36,dorm36_furnish
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene;s.unit_settings.system='METRIC'
s.world=b.data.worlds.new('Neutral')
mc=a.MeshCollector().add('qilin_south')
for mod in (dorm32,dorm35,dorm36):
    mc.current=None;mc.district='qilin_south';mod.build(mc)
top=b.data.collections.new('启林南 32—36 栋 · 主库原位')
s.collection.children.link(top)
for k in (32,33,34,35,36):
    sid=f'qilin-south-{k}'
    site=mc.sites[sid];pad=a.PADS[sid]
    verts=[v for ob in site['parts'] for v in ob['verts']]
    print(sid,len(verts),[(min(v[i] for v in verts)+dz,max(v[i] for v in verts)+dz) for i,dz in enumerate((0,0,pad))],flush=True)
    pack,base=a.install_site(top,site,pad)
    if k==36:
        dorm36_furnish.finishes36(pack)
        dorm36_furnish.paving36(pack)
terrain=b.data.collections.new('高程样方')
s.collection.children.link(terrain)
for k in (32,34,35,36):
    label=str(k) if k!=34 else ''
    info=json.loads((source/f'grades{label}.json').read_text(encoding='utf-8'))[str(k)]
    a.add_terrain_patch(terrain,str(k),info,a.PADS[f'qilin-south-{k}'])
b.context.view_layer.update()
s['ModelSource']='KevinYoung-Kw/scau-wushan @534d3bb1; src/districts/qilin_south'
b.ops.wm.save_as_mainfile(filepath=str(root/'qilin-36.blend'),compress=True)
