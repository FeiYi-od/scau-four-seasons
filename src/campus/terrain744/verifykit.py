# SPDX-License-Identifier: GPL-3.0-only
"""Regression checks for the frozen SCAU R74.4 build. These checks target
the 3D content, including packed assets, not a terrestrial survey accuracy."""
import sys,csv,json
from pathlib import Path
def failunless(condition,name):
 if not condition:raise ValueError(name)
def inspect(folder):
 F=Path(folder)
 def obj(label):return json.loads((F/(label+'.json')).read_text(encoding='utf-8'))
 def rows(label):
  with (F/(label+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
 stats={}
 def mark(name,value,ok):
  failunless(ok,name+' '+str(value));stats[name]=value
 r=obj('reopen')
 for k,v in {'scenes':13,'marked_views':110,'external_libraries':0,'moving_cars':159}.items():mark(k,r[k],r[k]==v)
 for k in 'lost_objects marker_mismatch unpacked_file_images unpacked_fonts unpacked_sounds unexpected_delta'.split():mark(k,len(r[k]),not r[k])
 mark('shared',len(r['shared']),len(r['shared'])==13 and all(all(x) for x in r['shared'].values()))
 m=r['mesh_diffs'];mark('matched_meshes',len(m),len(m)>=139 and all(x[3]<.0002 and not x[4] for x in m.values()))
 mark('terrain_delta',r['terrain_max_error_m'],r['terrain_max_error_m']<.0002)
 mark('seam_delta',r['seams']['max_error_m'],r['seams']['max_error_m']<.001)
 a=obj('metrics')['drive'];mark('matched_sections',a['matched_new']['cross']['n'],a['matched_new']['cross']['n']==8916 and a['matched_new']['cross']['over5']==0)
 for kind,n in [('drive',81480),('foot',21595)]:
  t=obj('加密采样')[kind]
  g=[t[s+'全部']['slope'] for s in ('0.3','0.38','0.46')]
  mark('max_full_span_pct_'+kind,max(z['peak']for z in g),all(z['n']==n and z['missing']==0 and z['peak']<2.4 for z in g))
 b=rows('桥下高差')
 mark('crossings',len(b),len(b)==126 and min(float(x[5])for x in b)>4.64)
 mark('pier_issues',len(rows('支柱检查')),not rows('支柱检查'))
 z=rows('过水位置');mark('river_crossings',len(z),len(z)==18 and min(float(x[-1])for x in z)>1.43)
 z=rows('入口横向复核');mark('porches',len(z),len(z)==739 and min(float(x[7])for x in z)>.035)
 z=rows('门廊弧坡接缝')
 mark('arc_ramps',len(z),len(z)==2 and all(int(x[1])==156 and max(float(x[7]),float(x[8]))<.004 and float(x[6])<.4 for x in z))
 z=rows('湖床与岸线')
 mark('basins',len(z),len(z)==7 and all(int(x[-1])==0 and float(x[12])<.001 and float(x[13])<.001 for x in z))
 z=rows('岸线与路面交叠');mark('intrusions',sum(int(x[-1])for x in z),len(z)==5 and all(int(x[-1])==0 for x in z))
 z=rows('地表与草木基点');n=sum(int(x[2])for x in z)
 mark('plant_anchors',n,n==130882 and all(int(val)==0 for x in z for val in x[-3:]))
 tr=obj('树干退让');mark('trunks',tr['test'],tr['test']==2864 and not tr['intrusions'])
 z=rows('tirecheck');mark('cars',sum(int(x[1])for x in z),sum(int(x[1])for x in z)==159 and all(int(x[3])==0 and float(x[7])<5.3 for x in z))
 z=rows('粤汉路控制点');delta=[abs(float(x[-1])) for x in z]
 mark('local_fit_max_difference',max(delta),len(z)==18 and max(delta)<1.18 and sum(d>.5 for d in delta)==2)
 z=obj('车辆接地')
 mark('parking',z['total'],z['total']==1748 and not z['final_flagged'] and not z['new_pairs'] and max(z['max_contact_error_mm'])<1.)
 z=obj('教四接坡')
 mark('stair_checks',sum(z[k]['sections']for k in ['东实','南翼']),all(z[k]['sections']==252 and z[k]['min_base_clearance_m']>0.098 and abs(z[k]['rise_m']-2.86)<.002 and z[k]['max_level_error_m']<.001 for k in ['东实','南翼']))
 mark('court',sum(z[k]['samples']for k in z if k.startswith('低坪')),all(not z[k]['intersection'] for k in z if k.startswith('低坪')))
 mark('apron_join_mm',max(z[k]['max_mm']for k in ['路口北侧','路口南侧']),all(z[k]['samples']==27 and z[k]['max_mm']<29 and abs(z[k]['lane_to_tile_mm'][1])<11 for k in ['路口北侧','路口南侧']))
 k=r['refinement']
 mark('local_surface',k['refined_cells'],k['refined_cells']>=3420 and k['max_delta_m']<.0001 and k['max_area_delta']<1.e-6)
 q=obj('坡脚全幅复核')
 mark('treads',q['treads'],q['flights']==385 and q['treads']==2689 and not q['overlap'] and q['min_clearance_m']>.013 and min(q['foundation'].values())>.065)
 q=obj('步道复核')
 mark('path_steps',q['treads'],q['treads']==334 and q['routes']==23 and q['min_clearance_m']>.011)
 q=obj('灯座复核')
 mark('lamps',q['lamps'],q['lamps']==1475 and not q['flagged'] and q['min_dist_m']>1.61 and q['max_spread_m']<.068)
 q=obj('门前短接')
 mark('short_landings',q['entrances'],q['entrances']==14 and q['extra_steps']==2 and q['max_side_pct']<1.78 and min(q['seam_mm'])>5 and max(q['seam_mm'])<23)
 return stats
if __name__=='__main__':print(json.dumps(inspect(sys.argv[1]),ensure_ascii=False,indent=1))
