# SPDX-License-Identifier: MIT
"""Local-space exploration and shot markers, kept out of the player HUD."""
from joinery import *

def start(route,q,name,key,require=()):
    route[name]={'from':q.site.host+'.'+key,'via':[],'require':list(require)}

def via(route,q,*pts):
    for pt in pts:
        p=pt if isinstance(pt,str) else q.pt([*pt,0])[[0,2]].round(3).tolist()
        route['via'].append(p)

def camera(q,suffix,name,eye,aim,fov=57,hour=12.5):
    site=q.site
    site.pictures.append([name,site.host+'.'+suffix,q.pt(eye).round(4).tolist(),q.pt(aim).round(4).tolist(),fov,hour])
