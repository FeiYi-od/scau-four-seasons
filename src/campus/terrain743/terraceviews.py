# SPDX-License-Identifier: GPL-3.0-only
import json,sys
from pathlib import Path
def extend(out,old=False):
 # Keep the original team's framing and sensor. Select a camera eye height
 # on the actual road or stair landing.
 cameras=[{'name': '教四东口 · 双梯与东圆厅',
   'eye': [845.1300048828125, -584.77001953125, 45.42900085449219],
   'at': [767.0999755859375, -584.375, 14.600000381469727],
   'lens': 20.24},
  {'name': '从低坪望教四南翼',
   'eye': [818.719970703125, -613.1240234375, 9.015999794006348],
   'at': [796.2620239257812, -612.0700073242188, 12.770999908447266],
   'lens': 28},
  {'name': '东实一侧的上午',
   'eye': [817.4500122070312, -570.635009765625, 9.005999565124512],
   'at': [794.60498046875, -560.7219848632812, 13.786999702453613],
   'lens': 26.5},
  {'name': '钟楼与圆厅 · 去上早课',
   'eye': [814.7219848632812, -557.9979858398438, 9.02400016784668],
   'at': [768.3560180664062, -561.0999755859375, 14.086999893188477],
   'lens': 33},
  {'name': '斑驳树影里的临停',
   'eye': [811.5780029296875, -593.6849975585938, 8.625],
   'at': [807.25, -587.302001953125, 8.246000289916992],
   'lens': 38},
  {'name': '东圆厅前的花木',
   'eye': [820.1810302734375, -613.0889892578125, 16.8439998626709],
   'at': [788.0230102539062, -588.3250122070312, 11.869999885559082],
   'lens': 25},
  {'name': '沿教四外廊望去',
   'eye': [790.9140014648438, -619.3369750976562, 11.894000053405762],
   'at': [778.7930297851562, -613.2340087890625, 12.86299991607666],
   'lens': 26}]
 for j,item in enumerate(cameras):
  name='教四 · '+item['name'].replace('教四','')
  x,y,z=item['eye'];p=[round(q-r,5)for q,r in zip(item['at'],item['eye'])]
  if j==0:x,y,z=842.5,-586.5,34.8;p=[-75,0,-25.]
  dz=-2.14 if not old else (-.09 if j==6 else -4.13)
  if j==5 and old:dz=-2.14
  if j==0:dz=-2.14
  out['east'+str(j)]=[name,[x,y],[z,z+dz],p,item['lens']]
 for k,x,y,z,d,lens in [('eastsouth',818.23,-543.33,6.81,[-.27,-1,.038],27),('eastnorth',818.5,-630.27,6.66,[-.13,1,.008],28),('easttop',790.,-558.8,9.76,[1,.01,-.151],26),('eastlift',828.67,-585.58,18.14,[-1,.005,-.22],25)]:
  label={'eastsouth':'沿泰山一路向南','eastnorth':'沿泰山一路向北','easttop':'从上层走向双梯','eastlift':'俯望圆厅与两侧台阶'}[k]
  altitude=(z-2 if old and k.startswith(('eastsouth','eastnorth'))else z+2.05 if old and k=='easttop' else z)
  out[k]=['教四 · '+label,[x,y],[z+2.14,altitude],d,lens]
 out['eastview']=['教四 · 从泰山区望东圆厅',[844.7,-585.42],[33.6,31.46],[-80.,0.,-14.8],20.24]
 return out
if __name__=='__main__':
 p=Path('model/views.json')
 Path(sys.argv[1]).write_text(json.dumps(extend(json.loads(p.read_text()),True),ensure_ascii=False))
