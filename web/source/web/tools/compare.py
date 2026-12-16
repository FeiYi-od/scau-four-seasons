from pathlib import Path
import json,statistics as stat,math,sys

def quan(t,p):
 return round(sorted(t)[math.ceil(len(t)*p)-1],1) if t else '-'
for n in sys.argv[1:]:
 d=Path(n)
 for m in ['desktop','touch']:
  for x in ['lakeSun','lakePause','lakeStart','start','scrub']:
   f=d/(m+'-'+x+'.json')
   if not f.is_file(): continue
   j=json.loads(f.read_text())
   r=j['records']
   t=[b['t']-a['t'] for a,b in zip(r,r[1:])]
   dt=(j['stamp'][1]-j['stamp'][0])/1000
   report=(f', extreme <20 or >55: {sum(a<20 or a>55 for a in t)}/{len(t)}' if x=='lakeSun' else '')
   print(f'{n}/{m}/{x}: {len(r)/dt:.1f} Hz, world {sum(a["world"] for a in r)/dt:.1f} Hz, gap P05/50/95/100 {quan(t,.05)}/{quan(t,.5)}/{quan(t,.95)}/{quan(t,1)} ms, jitter MAD {stat.mean(abs(v-stat.mean(t)) for v in t):.2f} ms{report}')
