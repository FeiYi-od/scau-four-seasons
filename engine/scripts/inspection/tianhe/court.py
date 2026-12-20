# SPDX-License-Identifier: MIT
"""Retaining stone, gate landing and walkable skins. Local axes still point east, north, up."""
from collections import defaultdict
import numpy as np
from lot import BASE, GATE
from model import ramp


def quad(a,b,c,d):
    return [[a,b,c], [a,c,d]]


class Court:
    def __init__(self, model):
        self.model = model
        self.lot = model.lot
        self.tiles = defaultdict(list)
        self.walk = set()
        self.ground = GATE-BASE
        self.approach()
        self.surround()
        self.building()
        self.lobby()
        self.stairs()
        self.gallery()

    def floor(self, group, a,b,c,d, south, north=None):
        if north is None:
            north = south
        self.walk.add(group)
        self.tiles[group].extend(quad((a,c,south),(b,c,south),(b,d,north),(a,d,north)))

    def wall(self, a,c,b,d, low, high, group='walls'):
        self.tiles[group].extend(quad((a,c,low),(b,d,low),(b,d,high),(a,c,high)))

    def block(self,x,y,w,d,low,top,group='walls'):
        a,b = x-w*.5, x+w*.5
        c,e = y-d*.5, y+d*.5
        for p in ((a,c,b,c),(b,c,b,e),(b,e,a,e),(a,e,a,c)):
            self.wall(*p,low,top,group)

    def strip(self, left, right, rows, name):
        """Horizontal joins and ramp surfaces share the same contact vertices."""
        body, skirt = [], []
        for (v,h),(w,k) in zip(rows, rows[1:]):
            body.extend(quad((left,v,h),(right,v,h),(right,w,k),(left,w,k)))
            for u in (left,right):
                skirt.extend(quad((u,v,-3.9),(u,w,-3.9),(u,w,k),(u,v,h)))
        for v,h in (rows[0],rows[-1]):
            skirt.extend(quad((left,v,-3.9),(right,v,-3.9),(right,v,h),(left,v,h)))
        self.model.paving(name,'台基 · 挡土石墙',skirt,'90867B')
        self.tiles['base'].extend(skirt)
        return body

    def approach(self):
        # Match the neighbouring grade on a short fan, without replacing
        # the original asphalt, kerb or road colliders at the bottom.
        g = self.ground
        p = self.lot
        road = []
        us = np.linspace(-4.75,4.75,21)
        vs = [-53.6,-52.9,-52.35,-51.6,-50.8,-50,-49,-48,-47,-46,-45.38]
        def station(u,v):
            t = np.clip((-v-45.38)/6.22,0,1)
            blend = (1-t)*g + t*(p.grade(u,min(v,-51.6))+.017)
            # Keep a narrow apron just clear of any convexity in the hill.
            return [u,v,max(blend,p.grade(u,v)+.026)]
        pts = [[station(u,v) for u in us] for v in vs]
        for first,second in zip(pts,pts[1:]):
            for i in range(len(us)-1):
                road.extend(quad(first[i],first[i+1],second[i+1],second[i]))
        self.model.paving('fan','紫薇路 · 入口接坡',road,'ADA79D')
        self.walk.add('forecourt-floor')
        self.tiles['forecourt-floor'].extend(road)
        edges = []
        for a,b in zip(pts,pts[1:]):
            for i in (0,-1):
                edges.extend(quad(a[i],b[i],b[i][:2]+[-3],a[i][:2]+[-3]))
        # Close the 26 mm edge above the existing pavement. Keep the
        # original sidewalk and collision profile under this return.
        lip = []
        def bevel(p):
            return [p[0],p[1]-.115,p[2]-.065]
        for a,b in zip(pts[0],pts[0][1:]):
            lip.extend(quad(a,bevel(a),bevel(b),b))
        for a in (pts[0][0],pts[0][-1]):
            lip.append([a,bevel(a),[a[0],a[1],a[2]-.065]])
        self.model.paving('kerbs','紫薇路 · 接坡侧石',edges+lip,'A99F93')
        self.tiles['base'].extend(edges)
        top = self.strip(-10.05,8.59,[(-45.38,g),(-41.82,g)],'gate-base')
        self.model.paving('gate','院门 · 值班亭平台',top,'A9A49C')
        self.tiles['forecourt-floor'].extend(top)
        # Underlay is slightly below the contributor's actual stone tiles.
        apron = self.strip(-7.2,7.2,[(-41.82,g),(-39.29,ramp(-39.29)+.014),
                    (-32.70,ramp(-32.70)+.014),(-32.10,.124)],'drive-base')
        self.model.paving('drive','院门 · 入馆通路',apron,'DAD7CF')
        self.floor('forecourt-floor',-7.2,7.2,-41.82,-39.29,g,ramp(-39.29)+.021)
        self.floor('forecourt-floor',-7.2,7.2,-39.29,-32.70,ramp(-39.29)+.021,ramp(-32.70)+.021)
        self.floor('forecourt-floor',-7.2,7.2,-32.70,-32.1,ramp(-32.70)+.021,.142)
        self.floor('forecourt-floor',-8,8,-32.1,-30.25,.142)
        pad = self.strip(-8,8,[(-32.1,.123),(-30.25,.123)],'stone-base')
        self.model.paving('underlay','院门 · 过街石下衬',pad,'A69D95')
        self.block(6.46,-43.46,3.35,2.88,g,g+2.83)
        self.block(-6.13,-44.9,7.88,.39,g,g+2.16,'metal')
        self.block(4.13,-44.93,1.32,.21,g,g+1.78,'metal')
        self.floor('roof',4.5,8.42,-45.1,-41.82,g+2.78)

    def surround(self):
        # The same stone skirt takes the full depth of the wing and the
        # shorter projecting podium, without recutting terrain near YS-086.
        ring = [(-22.47,-23.97),(-7.7,-23.97),(-7.7,-30.29),(7.7,-30.29),
                (7.7,-23.97),(22.47,-23.97),(22.47,-13.32),(28.05,-13.32),
                (28.05,11.45),(20.55,11.45),(20.55,13.58),(-20.55,13.58),
                (-20.55,11.45),(-28.05,11.45),(-28.05,-13.32),(-22.47,-13.32)]
        faces = []
        for (x,y),(u,v) in zip(ring,ring[1:]+ring[:1]):
            height = .12 if min(y,v)<-24 else .543
            faces.extend(quad((x,y,-3.81),(u,v,-3.81),(u,v,height),(x,y,height)))
        self.tiles['base'].extend(faces)
        self.model.paving('footing','基座 · 山坡挡墙',faces,'9C8F81')
        for side in (-1,1):
            a,b = sorted([side*8.03,side*22.37])
            bed = self.strip(a,b,[(-26.07,.111),(-23.97,.111)],'planter'+str(side+1))
            self.model.paving('bed'+str(side+1),'南侧绿篱 · 种植土',bed,'6E7047')
            self.floor('beds',a,b,-26.07,-23.97,.111)
            self.wall(a,-25.29,b,-25.29,.11,1.04,'bushes')

    def building(self):
        # One open door. No wall plate across the middle of either leaf.
        for s in (-1,1):
            self.wall(20.45*s,13.31,20.45*s,11.22,0,45.5)
            self.wall(20.45*s,11.22,28*s,11.22,0,36.4)
            self.wall(28*s,11.22,28*s,-13.29,0,36.4)
            self.wall(28*s,-13.29,22.1*s,-13.29,0,36.4)
            self.wall(22.1*s,-13.29,22.1*s,-22.6,0,15.3)
            self.wall(22.1*s,-22.51,4.61*s,-22.51,.49,15.3)
            self.wall(4.61*s,-21.96,.85*s,-21.96,.60,7.1)
            self.wall(.85*s,-23,.85*s,-21.96,.60,3.03,'metal')
            self.wall(.96*s,-20.79,2*s,-20.79,.615,3.40,'glass')
            self.wall(2*s,-20.79,2*s,-21.96,.61,3.4,'glass')
            self.block(5.29*s,-28.03,1.15,1.15,.61,6.92)
            self.wall(7.61*s,-23.96,22.39*s,-23.96,.58,1.56,'metal')
            for x in (6.14,7.61):
                self.wall(x*s,-30.26,x*s,-23.58,.13,1.41,'metal')
            a,b = sorted((6.14*s,7.61*s))
            self.floor('ramp',a,b,-30.3,-23.58,.145,.61)
            self.floor('ramp',a,b,-23.58,-22.72,.61)
            self.floor('porch',*sorted((7.61*s,22.45*s)),-23.96,-22.74,.605)
        self.wall(-20.45,13.3,20.45,13.3,0,45.6)
        self.wall(-.86,-22,.86,-22,3,7.1)
        self.floor('porch',-6.14,6.14,-28.88,-21.96,.613)
        self.floor('porch',-1.9,1.9,-22.18,-20.64,.649)
        for i in range(4):
            y = -29.216-.34*i
            self.floor('steps',-6.14,6.14,y,y+.34,.609-.124*i)
        self.floor('roof',-20.7,20.7,-13.45,13.45,46.222)
        self.floor('roof',-6.94,6.94,-.14,6.38,47.57)
        self.block(0,3.12,13.4,6.19,46.21,47.5)
        self.floor('roof',-7.35,7.35,-29.56,-21.39,11.55)
        self.floor('roof',-18.3,18.3,-22.3,-12.9,40.76)
        for s in (-1,1):
            self.floor('roof',*sorted((20.5*s,29.74*s)),-15.1,13.1,37.52)

    def lobby(self):
        self.floor('lobby',-15,15,-22,10,.615)
        self.wall(-15,10,15,10,.60,11.1)
        for s in (-1,1):
            self.wall(15*s,-21.4,15*s,10,.60,11.1)
            self.wall(4.63*s,-21.42,15*s,-21.42,.60,5.83)
            for y in (-16,-8,1,8.5):
                self.block(6.94*s,y,.9,.9,.615,5.8)
        self.block(0,-4.83,10.84,.75,.615,5.77)
        self.block(0,-7.74,8.45,1.4,.615,1.60,'wood')
        self.floor('desk',-4.24,4.24,-8.39,-7.09,1.60)
        self.block(0,9.11,27.6,.59,.615,3.4,'wood')
        for y in (-.1,4.68):
            for x in (-9.5,-3.3,3.3,9.5):
                self.floor('desk',x-2.2,x+2.2,y-.575,y+.575,1.42)
                self.block(x,y,4.4,1.15,1.33,1.42,'wood')
                self.block(x,y+.38,4.23,.04,1.42,1.91,'glass')
                for side in (-1,1):
                    self.block(x+2.03*side,y,.07,1.03,.615,1.35,'wood')
        for _,_,x,y,top,turn in self.model.chairs:
            # A slim core through the radiused back leaves the rounded
            # edges clear for the standard arm and hip sweep.
            if turn:
                self.block(x+turn*.232,y,.044,.423,top,top+.46,'wood')
            else:
                self.block(x,y-.232,.423,.044,top,top+.46,'wood')
        for x in (-2.62,2.62):
            self.block(x,-6.58,.52,.52,.615,1.6,'wood')
        for side in (-1,1):
            for x,y in ((5.22,-6.26),(7.82,-16)):
                self.block(x*side,y,.46,.46,.615,1.26)

    def stairs(self):
        # The same 33 treads as the source. The guard follows the stair
        # instead of sealing the landing or the opening under the high end.
        for i in range(33):
            y = -18.06+.3*i
            h = .615+(6.12-.615)*(i+1)/33
            self.floor('flight',9.02,11.98,y,y+.3,h+.004)
            for x in (9.06,11.94):
                self.wall(x,y,x,y+.3,h-.27,h+1,'metal')
            self.wall(9.02,y,11.98,y,h-.24,h-.008,'stair-edge')
        self.floor('flight',9,12,-8.16,-8,6.12)
        for x in (8.97,12.03):
            self.wall(x,-18.04,x,-8,5.89,7.2,'metal')
        self.wall(8.98,-18.04,12.02,-18.04,5.89,7.2,'glass')
        self.floor('gallery',-15,9,-21,10,6.12)
        self.floor('gallery',12,15,-21,10,6.12)
        self.floor('gallery',9,12,-21,-18,6.12)
        self.floor('gallery',9,12,-8,10,6.12)

    def gallery(self):
        self.wall(-15,-21,15,-21,6.1,11.1)
        for s in (-1,1):
            for y in (-12,-4,5.65):
                self.block(s*7.83,y,.86,.86,6.12,11.10)
            self.block(s*13.31,-.1,.21,13.35,6.12,9.45)
        for x,y,w,d in [(-10.85,-14.47,8.26,.22),(6.97,-14.47,3.66,.22),
                        (-8.87,6.33,8.8,.31),(4.65,7.5,16.66,.31),(-9.21,.58,7.18,.31),
                        (9.36,-2.81,6.03,.31),(-3.72,5.37,.24,4.51),
                        (1,-10.26,4.98,.42),(-2.52,-10.04,2.18,.25)]:
            self.block(x,y,w,d,6.12,9.29)
        for x,y in [(.78,3.13),(-9,-1.56),(9,-5.24)]:
            self.block(x,y,1.22,1.99,6.12,7.50,'glass')
            self.floor('case',x-.61,x+.61,y-.995,y+.995,7.50)
