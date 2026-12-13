# SPDX-License-Identifier: MIT
from collect import *
models='jacaranda_tree tree_small_02 island_tree_01 island_tree_02 shrub_01 shrub_02 shrub_03 grass_bermuda_01 fern_02 rock_moss_set_01'.split()
surfaces='japanese_camphor_bark metasequoia_bark chinese_hackberry_bark palm_tree_bark asphalt_02 concrete_tiles_02 leafy_grass grass_ground forest_ground_05 brown_mud_leaves_01'.split()
skies='rustig_koppie_puresky overcast_soil_puresky kloofendal_38d_partly_cloudy_puresky qwantani_late_afternoon_puresky qwantani_mid_morning_puresky kloofendal_28d_misty_puresky'.split()
queue={}
for n in surfaces:
 r=get(n)
 for t in ('Diffuse','Displacement','Rough'):
  if t not in r:continue
  spec=r[t]['2k']['jpg']
  queue['assets/'+n+'/'+t+'.jpg']=spec
for n in skies:
 queue['assets/'+n+'.hdr']=get(n)['hdri']['4k']['hdr']
for n in models:
 spec=get(n)['blend']['1k']['blend']
 queue['assets/'+n+'/model.blend']={k:v for k,v in spec.items() if k!='include'}
 for path,data in spec['include'].items():queue['assets/'+n+'/'+path]=data
print(round(sum(r['size'] for r in queue.values())*1e-6,1),'MB',flush=True)
(base/'manifest.json').write_text(json.dumps(queue,indent=1))
def download(k):
 spec=queue[k]
 print('ok' if fetch(spec['url'],k,spec['md5']) else 'FAIL',k,flush=True)
with cf.ThreadPoolExecutor(max_workers=6) as ex:list(ex.map(download,queue))
