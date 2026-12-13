# SPDX-License-Identifier: GPL-3.0-only
import sys, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from forest import *
from climate import setup,gpu,LABELS
from lens import cameras
b.ops.wm.read_factory_settings(use_empty=True);b.context.preferences.filepaths.save_version=0
base=b.context.scene;base.name=LABELS[0];scenes=[base]+[D.scenes.new(n) for n in LABELS[1:]]
common=section('五山 | 四季共享');seasons=[section('时令 · '+i[0]) for i in LABELS];metal=gpu()
def log(msg):print(time.ctime(),msg,flush=True)
log('地形');mats=terrain(common);log('建筑');landmarks(common,mats)
import gate_finesse
gate_finesse.finesse(common)
log('水鸟');life(common,seasons)
log('种植');ml=planting(common,seasons)
import street,neighbors,skyline,closeup,canopy
canopy.revise(common,seasons,ml)
import ceiba13
ceiba13.apply()
log('邻景');neighbors.build(common);street.dress(common)
skyline.extend(common,ml,mats);skyline.litter(seasons);closeup.specimen(seasons)
import campuslife,waves,travelling,planting_beds
planting_beds.planters(common);planting_beds.soften(common,ml)
campuslife.populate(common);waves.moving_water(common,mats)
import undergrowth
undergrowth.shoreline(common,ml)
import corrections
corrections.revise(common)
import meniscus13,wear
meniscus13.apply();print('WEATHERED',len(wear.apply(common)),flush=True)
import glass11,paifang11
glass11.apply(common);paifang11.apply(common)
import paving8,lotus8
paving8.apply(common);lotus8.apply(common,seasons)
import lotus10,life10
lotus10.apply(common,seasons)
life10.apply(common)
log('镜位');cams=section('00　摄影机 · 36 mm',common);cameras(cams);travelling.build(common)
from research.architecture.photocal import camera as photo_camera
photo_camera.install(cams)
import winter_camera,crown,lakebed
winter_camera.install();crown.revise(common);lakebed.apply(common)
import ecotone11,plaza11
ecotone11.apply(common,seasons);plaza11.apply(common)
import taxa12,street12
taxa12.apply(common,seasons);street12.apply(common)
for lens in D.cameras:lens.clip_end=17700
for i,s in enumerate(scenes):
 s.collection.children.link(common);s.collection.children.link(seasons[i]);setup(s,i,metal)
 s.camera=D.objects['C'+str(i+1)+'2'];s.frame_set(1)
 s['原点']='113.353° E / 23.160° N · WGS84 · X east · Y north · metres'
 s['平面资料']='© OpenStreetMap contributors · ODbL · https://www.openstreetmap.org/copyright'
 s['场次']='场景下拉切换四季。相机 C11-C44 先季节后景别。地势仍待核实。'
import weather11
weather11.install(scenes)
import optics12
optics12.install(scenes)
for area in b.context.screen.areas:
 if area.type=='VIEW_3D':
  space=area.spaces.active;space.clip_end=17700;space.clip_start=.04;space.region_3d.view_perspective='CAMERA';space.overlay.show_overlays=False;space.shading.color_type='MATERIAL'
for im in D.images:
 if im.filepath and not im.packed_file and not pathlib.Path(b.path.abspath(im.filepath)).exists():print('MISSING',im.filepath,flush=True)
panel=D.texts.load(str(root/'seasons.py'),internal=True);panel.use_module=False
log('写入')
if os.getenv('PACK'):b.ops.file.pack_all()
b.ops.wm.save_as_mainfile(filepath=str(root/'stage'/(os.getenv('VERSION','master')+'.blend')),compress=True)
log('已存')
