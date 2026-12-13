# SPDX-License-Identifier: GPL-3.0-only
import bpy,sys,os,json,math,csv,hashlib
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
import panel24 as p,viewport as v
p.register();v.register()
D=bpy.data
def ok(res):
 assert res=={'FINISHED'},res
obs=[]
name=next(o.name for o in bpy.context.scene.objects if o.name.startswith('W99 · '))
ok(bpy.ops.wushan.shot(camera_name=name))
for a in '春夏秋冬':
 ok(bpy.ops.wushan.season(season=a))
 sc=bpy.context.scene
 assert sc.name.startswith(a) and sc.camera.name==name
 for weather in (1,2,3,0):
  ok(bpy.ops.wushan.climate(choice=weather))
 obs.append([sc.name,sc.camera.name,sc.frame_start,sc.frame_end,sc.render.fps])
for v1 in (False,True):ok(bpy.ops.wushan.limit_foliage(lightweight=v1))
def callshot(cameraName):
 ok(bpy.ops.wushan.shot(camera_name=cameraName))
 sc=bpy.context.scene
 return round(sc.world.node_tree.nodes['Mapping'].inputs['Rotation'].default_value.z,5),round(sc.view_settings.exposure,4)
ok(bpy.ops.wushan.season(season='春'))
a=callshot('C12')
b=callshot(next(o.name for o in D.objects if o.name.startswith('W75 · ')))
c=callshot('C12')
assert a==c and abs(a[0]-b[0]-(-math.radians(131)))<.0001 and b[1]<a[1]
assert sum(1 for o in D.objects if o.get('停放修订')==24)==58
assert len([o for o in D.objects if o.name.startswith('稻香园 · 屋面检修道')])==1
assert len([o for o in D.objects if o.name.startswith('老园门 · 檐口与五金 / ')])>=4
assert len([o for o in D.objects if o.get('凤凰木细化')==24])==8
assert D.texts['wushan_panel.py'].as_string().strip()==Path('panel24.py').read_text().strip()
recall={'春 C12':a,'春 W75':b,'恢复 C12':c}
results=[]
for f in [1,265,481,841,961,1201,1561,2041,2641,2929]:
 ok(bpy.ops.wushan.flight(frame=f))
 sc=bpy.context.scene;cam=sc.camera
 assert cam.name.startswith('W00') and sc.frame_current==f
 results.append([f,*[round(k,3) for k in cam.location]])
assert len(set(tuple(v[1:]) for v in results))==len(results)
group=[o for o in D.objects if o.name.startswith(('宫粉与白花 · 花径','花径增植 · 庭树','片区补植 · 春梢'))]
def valid(o):
 col=o.instance_collection
 if col.name.startswith('双裂叶'):
  items=list(col.objects)
  return len(items)==3 and sum(i.name.startswith('羊蹄甲 · 双裂叶') for i in items)==1 and any('b · ' in i.name or ' · b' in i.name for i in items) and any(' · f' in i.name for i in items)
 return len(col.children)==2 and any('bloom.b' in i.name for i in col.children) and any('bloom.f' in i.name for i in col.children)
print('PLANTS',len(group),sum(o.instance_collection.name.startswith('双裂叶') for o in group),flush=True)
assert len(group)==1462 and all(valid(o) for o in group) and sum(o.instance_collection.name.startswith('双裂叶') for o in group)==23
with open('build/views24.csv','w',encoding='utf-8-sig') as fp:
 wr=csv.writer(fp);wr.writerow(['编号与镜位','模式','焦距或正交宽度','东','北','相对高度','对焦距离','光圈','采用近景基准','春季方位偏转°','春季EV补偿','夏季方位偏转°','夏季EV补偿','秋季方位偏转°','秋季EV补偿','冬季方位偏转°','冬季EV补偿'])
 for cam in sorted((ob for ob in sc.objects if ob.type=='CAMERA' and ob.name.startswith('W') and not ob.name.startswith('W00')),key=lambda ob:ob.name):
  wr.writerow([cam.name,cam.data.type,round(cam.data.ortho_scale if cam.data.type=='ORTHO' else cam.data.lens,3),*[round(k,4) for k in cam.location],round(cam.data.dof.focus_distance,2),round(cam.data.dof.aperture_fstop,2),bool(cam.get('近景')),*[cam.get(season+'季'+attr,0) for season in '春夏秋冬' for attr in ('天光偏转','曝光补偿')]])
info={'天光复位与曝光':recall,'四季及保留镜位':obs,'每季天况':['阴天','雨后','初晴','原光'],'视口开关':[False,True],'W00 航线帧与位置':results,'复合花树':len(group),'花树分型':sorted(set(ob.instance_collection.name for ob in group))}
Path('build/fieldtest24.json').write_text(json.dumps(info,ensure_ascii=False,indent=1))
assert len([o for o in D.objects if o.name.startswith('院落 · 春花')])==len([o for o in D.objects if o.name.startswith('院落 · 枝叶')])>5
assert len(D.objects['泰山钟楼 ∙ 四面钟盘和指针'].data.polygons)>18000
assert len(D.objects['图书馆 · 南入口｜馆名石'].data.polygons)>45000
for scene in D.scenes:
 assert scene['五山全校版本']=='R24'
 assert '五山 · 林荫与日常' in [c.name for c in scene.collection.children_recursive]
print('ALL_FUNCTIONS_OK' ,flush=True)
