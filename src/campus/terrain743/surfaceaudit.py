# SPDX-License-Identifier: GPL-3.0-only
import numpy as np,json,os,sys,shapely as sh
from pathlib import Path
def grade(file,ids=None):
 src=np.load(file)
 p,t=src['p'].astype('d'),src['t']
 if ids is not None:t=t[np.isin(src['m'],ids)]
 z=p[t];n=np.cross(z[:,1]-z[:,0],z[:,2]-z[:,0])
 # Ignore vertical walls and triangles of zero plan area.
 mag=np.hypot(n[:,0],n[:,1]); area=np.abs(n[:,2])/2
 d=mag/np.maximum(area*2,1e-10);k=area>.0005
 hi=np.flatnonzero(k)[np.argsort(d[k])[-1:]];worst=z[hi].mean(1).ravel()[:2]
 return [round(sum(area),1),[round(np.sum(area[(d>g)&k]),4)for g in (.08,.12,.18,.25,.5)],np.round(np.percentile(d[k],[95,99,100]),4).tolist(),worst.round(2).tolist()]
if __name__=='__main__':
 folder=Path(sys.argv[1])
 logs={}
 for k,j in [('drive',None),('verge',None),('foot',None),('paving',None),('west0',[0]),('gate',[0]),('reclipCourt0',[1])]:
  l=grade(folder/(k+'.npz'),j);logs[k]=l;print(k,*l)
 (folder/'faceqa.json').write_text(json.dumps(logs,indent=1,ensure_ascii=False))
