# SPDX-License-Identifier: MIT
"""Robust inverse pinhole match. Digitisation of the published aerial at 1152x768.
The second set of landmarks is never optimised against."""
import numpy as np, json
from pathlib import Path
from scipy.optimize import least_squares
base=Path(__file__).resolve().parent
# x,y,z in project metres. Last two columns are picked points in the reference resample.
control=[
 [-66.45,-502.2,10.05,228,448],[-38,-555.,10.05,372,514],[46.8,-553.5,15.5,600,379],[17.7,-503.5,15.5,461,335],
 [104.85,-510.45,23.90,668,231],[101.6,-579.7,23.9,791,321],[108.3,-586.95,23.9,805,333],[199.9,-586.95,23.90,1007,239],[213.45,-503.05,23.9,869,145],[213.6,-580.25,23.9,1028,210],
 [222.4,-510.7,22.05,898,138],[222.4,-546.15,22.05,962,181],[293.1,-547,22.05,1050,134],[301.4,-505.2,22.05,996,101]]
holdout=[[-37.85,-543.15,10.01,364,490],[-37.85,-508.15,10.01,312,428],[3.45,-508.15,13.83,437,365],[3.45,-543.15,13.83,482,413],[-72.77,-555.32,.1,267,599],[44.83,-568.4,5.22,637,427],[96.48,-568.4,5.22,761,371]]
def project(v,data):
 x,y,z,az,el,roll,fl=v
 a,e,r=np.deg2rad([az,el,roll]);C,S=np.cos,np.sin
 q=np.array(data)[:,:3]-[x,y,z]
 f=np.array([S(a)*C(e),C(a)*C(e),-S(e)]);right=np.array([C(a),-S(a),0.])
 up=np.cross(right,f);h=q@(right*C(r)+up*S(r));k=q@(up*C(r)-right*S(r));depth=q@f
 return np.array([576.,384.])+1152*fl/36*np.stack((h,-k),1)/depth[:,None]
def residual(v,data):return project(v,data)-np.array(data)[:,3:]
def solve(data):
 return least_squares(lambda x:residual(x,data).ravel(),[-145,-874,300,37,37,0,37],loss='soft_l1',f_scale=4.,bounds=([-540,-1400,95,0,8,-.000001,14],[80,-644,910,76,79,.000001,88])).x
if __name__=='__main__':
 v=solve(control);res=dict(view=v.tolist(),raster=[1152,768],legend=['x','y','z','bearing_N_clockwise_deg','depression_deg','roll_deg','equiv_mm'])
 for key,data in [('control',control),('held_out',holdout)]:
  r=residual(v,data);err=np.linalg.norm(r,axis=1)
  res[key]=dict(xyz_refuv=data,delta_px=r.round(3).tolist(),rms_px=float(np.sqrt(np.mean(err**2))),median_px=float(np.median(err)))
  print(key,np.round(v,3),np.round(err,2),np.round(project(v,data),1).tolist())
 p=base/'fit28.json';p.write_text(json.dumps(res,ensure_ascii=False,indent=1))
