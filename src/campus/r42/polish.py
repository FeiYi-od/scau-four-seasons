# SPDX-License-Identifier: MIT
"""Cut-separated temporal noise cleanup, no cadence or motion synthesis."""
from pathlib import Path
import sys,os,subprocess as sp,hashlib,time,json
import numpy as np,cv2 as cv
cv.setNumThreads(1)
R=Path(__file__).resolve().parent
source=R/'take1'
out=R/'stable'
out.mkdir(exist_ok=True)
names=['L3','C6','T7','G1']
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def image(x):
 a=cv.imread(str(x)); assert a is not None and a.shape==(1080,1920,3)
 return a
def luma(x):return cv.cvtColor(x,cv.COLOR_BGR2GRAY).astype('f')
def finish(k):
 src=source/k;dest=out/k
 items=[src/f'{n:04d}.png' for n in range(1,49)]
 assert all(p.exists() for p in items)
 if not (dest/'manifest.json').exists():
  sp.run([sys.executable,'-B',str(R.parent/'colab31/flicker37/motion/coherent.py'),str(src),str(dest),'--shot',str(43+names.index(k)),'--first','1','--last','48','--radius','3','--sigma','1.65'],check=True)
 m=json.loads((dest/'manifest.json').read_bytes())
 seen=set();measures=[];board=[];last=None
 for idx,(p,row) in enumerate(zip(items,m['frames'])):
  q=dest/p.name;a=image(p);b=image(q)
  assert row['src_sha256']==digest(p) and row['sha256']==digest(q)
  d=hashlib.sha256(b.tobytes()).hexdigest();assert d not in seen
  seen.add(d)
  x=luma(a);y=luma(b);u=x-cv.GaussianBlur(x,(0,0),1.4);v=y-cv.GaussianBlur(y,(0,0),1.4)
  assert y.mean()>10 and y.std()>6
  measures.append([float(y.mean()),float(np.mean(np.abs(x-y))),float(np.mean(u*v)/np.mean(u*u)),float(np.mean(u*v)/np.sqrt(np.mean(u*u)*np.mean(v*v))),float(np.mean(np.abs(last-y))) if last is not None else 0.])
  if idx in (0,23,47):board.append(cv.resize(b,(480,270),interpolation=cv.INTER_AREA))
  last=y
 assert len(seen)==48
 cv.imwrite(str(out/(k+'.jpg')),np.hstack(board),[cv.IMWRITE_JPEG_QUALITY,93])
 q=np.array(measures)
 report=dict(key=k,minimum_gain=q[:,2].min(),minimum_detail_correlation=q[:,3].min(),change=q[:,1].mean(),max_luma_step=np.max(np.abs(np.diff(q[:,0]))),min_frame_difference=q[1:,4].min(),max_frame_difference=q[1:,4].max(),frames=measures)
 (out/(k+'.json')).write_text(json.dumps(report,indent=2))
 print('REVIEW',k,q.min(axis=0),q.max(axis=0),flush=True)
if __name__=='__main__':
 for k in (sys.argv[1:] or names):finish(k)
