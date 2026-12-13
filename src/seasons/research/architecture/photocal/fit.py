# SPDX-License-Identifier: MIT
"""Calibration of one published SCAU administrative building view; no photo textures.
Run python fit.py with NumPy and SciPy. Origin on the local model's base plane.
"""
from pathlib import Path
import os
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["VECLIB_MAXIMUM_THREADS"]="1"
import numpy as np, csv, json
from scipy.optimize import least_squares
here=Path(__file__).resolve().parent
P=[]
# x is lateral distance from the axis; image observations (u,v) are hand-picked,
# original 3984x1792 source, pixel coordinates measured from the upper left.
def pair(feature,x,y,z,u1,v1,u2,v2,tag='fit'):
    P.extend([[feature+side,x*i,y,z,u,v,tag] for i,u,v,side in [(-1,u1,v1,'西'),(1,u2,v2,'东')]])
def one(feature,y,z,u,v,tag='fit'):
    P.append([feature,0,y,z,u,v,tag])
pair("正脊根部",13.772,6.912,48.41,1689,157,2308,159)
pair("主檐外翘",29.5785,-6.5225,42.57,1310,282,2687,286)
one("主檐滴水",-6.523,40.922,1999,332)
pair("顶层退台红墙",27.849,-3.94,37.185,1313,409,2681,418)
pair("前楼外侧墙顶",30.359,-7.63,33.861,1253,482,2740,491)
pair("前楼内侧墙顶",6.917,-7.63,33.861,1839,487,2154,489)
pair("前楼窗1",8.901,-7.487,31.818,1775,553,2219,555)
pair("前楼窗5",21.987,-7.487,31.818,1461,550,2532,558)
pair("前楼窗5下两层",21.987,-7.52,24.622,1465,717,2529,723)
pair("副塔屋脊外端",36.9175,-6.73,32.82,1076,534,2914,544)
pair("副塔屋脊内端",26.7335,-6.73,32.82,1392,534,2602,544)
pair("副塔外檐",41.056,-12.8225,30.253,1000,558,2996,570)
pair("副塔内檐",22.595,-12.8225,30.253,1435,565,2550,577)
pair("副塔外墙顶",39.361,-12.436,26.6,1061,649,2930,661)
pair("副塔内墙顶",24.29,-12.436,26.6,1415,651,2572,659)
pair("副塔首列窗",26.484,-12.29,24.557,1350,715,2639,725)
pair("副塔末列窗",37.167,-12.29,24.557,1120,714,2872,725)
pair("副塔末窗下一层",37.167,-12.32,20.941,1124,800,2868,811)
pair("端楼脊中",55.45,-10.3,19.75,734,793,3252,808)
pair("端楼外檐",64.6065,-20.6055,15.294,454,903,3538,919)
pair("端楼内檐",46.2935,-20.6055,15.294,832,903,3152,929)
pair("端楼外墙顶",63.155,-19.6,11.833,462,980,3525,996)
pair("端楼内墙顶",47.745,-19.6,11.833,838,984,3148,998)
pair("石屏中心",55.45,-20.02,6.704,657,1118,3325,1132)
pair("门廊正脊",6.397,-14.099,18.775,1847,825,2140,828)
pair("门廊檐角",13.4615,-22.7875,14.836,1676,926,2312,932)
one("门廊檐中",-22.788,13.896,1993,952)
pair("门廊上额",11.41,-21.09,13.23,1732,980,2257,984)
pair("门廊下额",11.337,-21.023,9.267,1728,1075,2258,1079)
pair("门廊外柱脚",10.392,-20.9,2.405,1748,1234,2233,1237)
pair("门廊内柱脚",3.74,-20.9,2.405,1896,1236,2088,1237)
# Foreground anchors resolve the facade-only degeneracy.
one("台阶首级",-31.,.15,1986,1365)
one("旗台中",-56,.425,1981,1632)
one("旗杆顶",-56,14.7,1985,1185)
pair("旗台最前缘",2.75,-58.05,.165,1881,1678,2076,1678)
for q in P:
    if q[0].startswith(('副塔屋脊','前楼窗5下','副塔末窗下','端楼脊中','主檐滴水','石屏')):
        q[-1]='check'
W,H=3984,1792
o=np.array([-491.27,-194.52,0.])
p=np.array([q[1:4] for q in P]);uv=np.array([q[4:6] for q in P]);which=np.array([q[-1]=='fit' for q in P])
names=np.array([q[0] for q in P])
def rot(t):
    a,e,r=np.radians(t[3:6]);c=np.cos;s=np.sin
    forward=np.array([s(a)*c(e),c(a)*c(e),-s(e)])
    right=np.array([c(a),-s(a),0])
    up=np.cross(right,forward)
    return np.array([c(r)*right+s(r)*up, c(r)*up-s(r)*right, -forward]).T
def project(t,xyz):
    q=(xyz-t[:3])@rot(t)
    return np.array([W/2,H/2])+np.array([-1,1])*q[:,:2]/q[:,2,None]*t[6]*W/36
def fit(mask=which, xyz=p):
    f=lambda t:(project(t,xyz[mask])-uv[mask]).ravel()
    return least_squares(f,[1,-169,35,0,6,.4,33],bounds=([-50,-380,5,-25,-22,-5,15],[50,-85,90,25,40,5,80]),loss='soft_l1',f_scale=12,x_scale='jac',ftol=1e-12,xtol=1e-12).x
def report(t,verbose=True):
    R=rot(t);pr=project(t,p);d=pr-uv;norm=np.linalg.norm(d,axis=1)
    output={'camera':'C15','image_wh':[W,H],'lens_mm_on_36mm':float(t[6]),'local_camera':t[:3].tolist(),'world_camera':(o+t[:3]).tolist(),'world_aim':(o+t[:3]+R[:,2]*t[1]/(-R[1,2])).tolist(),'world_rotation_rows':R.tolist(),'yaw_right_pitch_down_roll_deg':t[3:6].tolist(),'n_fit':int(sum(which)),'median_px':np.median(norm[which]),'rmse_px':np.sqrt((norm[which]**2).mean()),'n_check':int(sum(~which)),'check_rmse_px':np.sqrt((norm[~which]**2).mean())}
    if verbose:
        print(json.dumps(output,indent=2))
        with open(here/'landmarks.csv','w',encoding='utf-8-sig',newline='') as cf:
            w=csv.writer(cf)
            w.writerow(['点','X','Y','Z','u','v','用途','预估u','预估v','横残差','纵残差','残差长度'])
            for row,pt,dq,r in zip(P,pr,d,norm):
                w.writerow(row+np.round([*pt,*dq,r],2).tolist())
                print(row[0],np.round(dq,1),round(r,1))
    return output
def ray(t,uv):
    return rot(t)@np.array([(uv[0]-W/2)*36/W/t[6],(H/2-uv[1])*36/W/t[6],-1.])
if __name__=='__main__':
    t=fit();r=report(t)
    tset={'保留纵深点':t, '仅楼体':fit(np.arange(len(p))<len(p)-5),'全部参与':fit(np.ones(len(p),bool))}
    for s in ('端楼','副塔','门廊','前楼','旗杆顶'):
        tset['移除'+s]=fit(which&np.array([not n.startswith(s) for n in names]))
    with open(here/'sensitivity.csv','w',encoding='utf-8-sig',newline='') as cf:
        w=csv.writer(cf)
        w.writerow(['条件','局部X','局部Y','Z','航向角','俯角','滚转','水平36mm等效焦距','旗台偏差px','旗杆顶偏差px'])
        for name,ts in tset.items():
            errs=np.linalg.norm(project(ts,p)-uv,axis=1)
            w.writerow([name]+np.round([*ts,errs[-4],errs[-3]],4).tolist())
    with open(here/'backsolve.csv','w',encoding='utf-8-sig',newline='') as cf:
        w=csv.writer(cf)
        w.writerow(['点','原X','固定Y','原Z','反解X','反解Z','外向量','上移量'])
        for row,pt,pix in zip(P,p,uv):
            q=ray(t,pix);base=t[:3]+q*(pt[1]-t[1])/q[1]
            w.writerow([row[0]]+np.round([*pt,base[0],base[2],abs(base[0])-abs(pt[0]),base[2]-pt[2]],4).tolist())
    (here/'C15.json').write_text(json.dumps(r,ensure_ascii=False,indent=2))
