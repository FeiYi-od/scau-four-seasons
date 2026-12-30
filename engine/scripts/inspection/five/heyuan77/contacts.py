# SPDX-License-Identifier: GPL-3.0-only
"""Site interfaces in the author's (+u east, +v inward, +h up) metre frame."""
import json
import numpy as np

from batch import BASIS, ORIGIN, box


def east(q):
    # second_gate.py draws the public doorway in this reversed RIM edge frame.
    c, s = np.array([-1.6, 19.5]) / np.hypot(1.6, 19.5)
    return np.asarray(q) @ [[c, s, 0], [-s, c, 0], [0, 0, 1]] + [40.7, 34.25, 0]


def world(q):
    return np.asarray(q) @ BASIS + ORIGIN


def quad(a, b, c, d):
    return np.array([[a, b, c], [a, c, d]], float)


class Site:
    def __init__(self, scene, ground):
        self.mesh = scene
        self.floors, self.walls = [], []
        self.ground = ground
        self.grid = np.asarray(ground["grid"])/100

    def height(self, x, z):
        u, v = x-self.ground["x"], z-self.ground["z"]
        i, j = int(u), int(v)
        a, b = self.grid[j, i:i+2]
        c, d = self.grid[j+1, i:i+2]
        u, v = u-i, v-j
        return a+(b-a)*u+(c-a)*v+max(0, u+v-1)*(a-b-c+d)

    def foot(self, uv):
        x, _, z = world([*uv, 0])
        return self.height(x, z)-ORIGIN[1]

    def wall(self, a, b, h, top, end=None):
        if end is None:
            end = h
        self.walls.extend(quad([*a, h], [*b, end], [*b, end+top-h], [*a, top]))

    def ring(self, pts, h, top):
        for a, b in zip(pts, [*pts[1:], pts[0]]):
            self.wall(a, b, h, top)

    def block(self, a, b, c, d, h, top):
        self.ring([(a,c), (b,c), (b,d), (a,d)], h, top)

    def upward(self, triangles):
        good = triangles[np.ptp(triangles[:, :, 2], 1)<.0001]
        if len(good):
            self.floors.extend(good[good[:, 0, 2]>triangles[:,:,2].max()-.001])

    def perimeter(self, rim):
        # Foundation skirts run down to the surveyed bed, including the two
        # lower emergency exits along the rear diagonal.
        for i, (a,b) in enumerate(zip(rim,rim[1:]+rim[:1])):
            lo, hi = np.array(a), np.array(b)
            gaps = []
            if i==4:
                gaps = [((17.8-3.2)/35.6, (17.8+3.2)/35.6, 0, 2.51)]
            if i==1:
                length = np.linalg.norm(hi-lo)
                gaps = [(.5-4.41/length, .5+.61/length, 0, 2.5)]
            if i==0:
                gaps = [((x+31.9)/71.8,(y+31.9)/71.8,h,2.62)
                        for x,y,h in [(13.6,16.2,0), (34,36.4,-1.64)]]
            def segment(left, right, bottom, lintel):
                u,v = lo+(hi-lo)*left,lo+(hi-lo)*right
                if lintel<15:
                    self.wall(u, v, lintel, 14.65)
                self.wall(u,v,-5, bottom)
                s = quad([*u,-5],[*v,-5],[*v,bottom-.024],[*u,bottom-.024])
                # The visible foundation is set in 7 cm, clear of author wall trims.
                normal = np.array([hi[1]-lo[1],lo[0]-hi[0],0.])
                self.mesh.add('base','台基',s+.07*normal/np.linalg.norm(normal),'8f9189')
            last = 0
            for start, stop, floor, lintel in gaps:
                segment(last,start,0,0)
                segment(start,stop,floor,lintel)
                last = stop
            segment(last,1,0,0)
        for sign in [-1, 1]:
            self.wall([3.2*sign,1.31],[1.06*sign,1.31],0,2.48)
            self.wall([1.06*sign,1.31],[1.06*sign,2.37],0,2.48)
            self.wall([3.2*sign,0],[3.2*sign,1.65],0,2.52)
            u=1.9+sign*1.242
            self.wall(east([u,.4,0])[:2],east([u,1.63,0])[:2],0,2.48)
            self.wall(east([u,.4,0])[:2],east([1.9+sign*2.5,.4,0])[:2],0,2.48)
        for x,y,r in [(-13.06,-4.82,.49),(-9.81,-2.46,.51),(8.99,-2.46,.51),(10.02,-3.65,.49),
                      (*east([-6.96,-6.4,0])[:2],.56),(*east([5.74,-6.4,0])[:2],.56)]:
            self.block(x-r,x+r,y-r,y+r,-4.1,17.52)
            if self.foot((x,y))<-.015:
                self.mesh.add("plinth","雨廊柱脚",box(x-r,x+r,y-r,y+r,-4.1,0),'85847d')
        for x in (-1.10,4.88):
            self.ring([east([x+u,v,0])[:2] for u,v in [(-.51,-1.36),(.51,-1.36),(.51,-.32),(-.51,-.32)]],0,.62)
        # Pillars and shopfronts flanking the central public aisle.
        for a,b,c,d,h in [(-7.78,-4.24,4.4,8.63,2.38),(5.1,6.71,1.645,8.755,2.38),
                           (2.65,6.58,12.98,13.54,1.11),(-13.95,-4.16,23.6,24.61,3.6),
                           (4.42,10.04,23.8,24.01,4.03),(8.44,9.81,22.97,23.8,2.02),
                           (10.54,14.82,21.3,22.52,2.44),(15.34,23.74,22.15,25.26,3.1),
                           (23.38,26.49,14.2,22.60,3.1),(4.8,6.37,-.6,.21,2)]:
            self.block(a,b,c,d,0,h)
        self.block(21.36,24.47,18.49,35.3,4.8,8.2)

    def flights(self):
        # The climbing capsule meets a continuous grade through the tread
        # noses. Every visible tread remains in the model. Omit vertical
        # risers from contact to avoid interrupted input on a stair ascent.
        def flight(a,b,width):
            delta=np.subtract(b,a)
            edge=np.array([-delta[1],delta[0],0])*width/(2*np.linalg.norm(delta[:2]))
            self.floors.extend(quad(a-edge,a+edge,b+edge,b-edge))
        flight([0,12.8,0],[0,17,2.4],4.8)
        for s in [-1,1]:
            for h in [2.4,7.2]:
                flight([s*2.4,18.4,h],[s*6.6,18.4,h+2.4],2.8)
            flight([s*6.6,15.6,4.8],[s*2.4,15.6,7.2],2.8)
        for h in [0,4.8]:
            flight([15.465,28.9,h],[15.465,33.4,h+2.4],2.93)
            flight([18.535,33.4,h+2.4],[18.535,28.9,h+4.8],2.93)
        flight([35.2,40,0],[35.2,43.2,-1.64],2.4)
        flight([14.9,55.2925,0],[14.9,58.4425,-1.476],2.84)

    def rails(self):
        for h in [4.8,9.6]:
            self.wall([-9,21.69],[9,21.69],h,h+1.07)
            for s in [-1,1]:
                self.wall([s*9,.47],[s*9,14.2 if h<9 else 17],h,h+1.07)
                self.wall([s*9,19.8],[s*9,21.69],h,h+1.07)
                self.wall([s*6.6,19.8],[s*9,19.8],h,h+1.06)
        for s in [-1,1]:
            self.wall([s*2.4,12.8],[s*2.4,17],0,1.1,2.4)
            self.wall([s*6.6,14.2],[s*9,14.2],4.8,5.9)
            self.wall([s*6.6,17.06],[s*9,17.06],9.6,10.7)
            for y in [17.055,19.75]:
                self.wall([s*2.4,y],[s*6.6,y],2.4,3.48,4.8)
                self.wall([s*2.4,y],[s*6.6,y],7.2,8.28,9.6)
            for y in [14.2,16.94]:
                self.wall([s*2.4,y],[s*6.6,y],7.2,8.28,4.8)
        for y,h in [(14.2,7.2),(19.8,7.2),(19.8,2.4)]:
            self.wall([-2.4,y],[2.4,y],h,h+1.1)
        for h in [0,4.8]:
            for x,start,end in [(14.08,h,h+2.4),(16.85,h,h+2.4),(17.15,h+4.8,h+2.4),(19.92,h+4.8,h+2.4)]:
                self.wall([x,28.9],[x,33.4],start,start+1,end)
        self.wall([14,28.84],[17.07,28.84],9.6,10.66)
        for x in (34.08,36.32):
            self.wall([x,40],[x,43.2],0,1,-1.64)

    def approach(self, key, label, center, radius, start, distance, base, rise,
                 steps, end, rotate=False, direction=-1):
        """Actual treads + closed risers, recessed edge strips, level landing and a
        ruled apron. Last edge follows the live road/bed at 25 cm spacing."""
        def frame(u, d, h):
            q=[center+u, direction*d, h]
            return east(q) if rotate else np.array(q)
        def draw(geo, colour, floor=False):
            self.mesh.add(key,label,geo,colour)
            if floor:
                self.floors.extend(geo)
        for i in range(steps):
            a,b=start+distance*i,start+distance*(i+1)
            z=base+rise*(i+1)/steps
            prev=base+rise*i/steps
            A,B,D,E=[frame(u,d,z) for u,d in [(-radius,a),(radius,a),(radius,b),(-radius,b)]]
            draw(quad(A,B,D,E),'c3bfb6' if i%2 else 'bdbab2')
            draw(quad(A,B,frame(radius,a,prev),frame(-radius,a,prev)),'8c8a82')
            kerb=a+.03 if rise>0 else b-.06
            draw(quad(*[frame(u,d,z+.006) for u,d in [(-radius,kerb),(radius,kerb),
                      (radius,kerb+.03),(-radius,kerb+.03)]]),'626259')
            for u in [-radius,radius]:
                p,q=frame(u,a,z),frame(u,b,z)
                draw(quad(p,q,frame(u,b,-5),frame(u,a,-5)),'999891')
                self.wall(p[:2],q[:2],-5,z)
        t=start+steps*distance
        self.floors.extend(quad(frame(-radius,start,base),frame(radius,start,base),
                                frame(radius,t,base+rise),frame(-radius,t,base+rise)))
        for u in [-radius,radius]:
            # Continuous handrail outside the walking line.
            a,b=frame(u,start,base),frame(u,t,base+rise)
            self.wall(a[:2],b[:2],base,base+.98,base+rise)
            for d in np.linspace(start,t,steps//4+1):
                h=base+(d-start)*rise/(t-start)
                q=box(u-.03,u+.03,d-.03,d+.03,h-.18,h+.99)
                draw(np.array([[frame(*pt) for pt in tri] for tri in q]),'858884')
            for h in [.46,.99]:
                q=box(u-.035,u+.035,start,t,h-.033,h+.033)
                q[:,:,2]+=base+(q[:,:,1]-start)*rise/(t-start)
                draw(np.array([[frame(*pt) for pt in tri] for tri in q]),'b1b5b4')
        # A narrow foundation under the last riser closes descending flights.
        if rise<0:
            draw(quad(frame(-radius,t,base+rise),frame(radius,t,base+rise),
                      frame(radius,t,-5),frame(-radius,t,-5)),'8c8a82')
        def point(u,d):
            edge=frame(u,end,0)
            h=self.foot(edge[:2])+.021
            return frame(u,d,base+rise+(h-base-rise)*(d-t)/(end-t))
        samples=np.linspace(-radius,radius,1+int(np.ceil(radius*8)))
        for l,r in zip(samples,samples[1:]):
            draw(quad(point(l,t),point(r,t),point(r,end),point(l,end)),'b5b2a9',True)
            draw(quad(point(l,end),point(r,end),frame(r,end,-5),frame(l,end,-5)),'888782')
        for u in (-radius,radius):
            draw(quad(point(u,t),point(u,end),frame(u,end,-5),frame(u,t,-5)),'999891')

    def plaza(self):
        for left,right,y in [(-10.5,-3,-2.08),(-3,3,-1.96),(3,9.7,-2.08)]:
            slab=box(left,right,y,0,-4.,0.)
            self.mesh.add('south','金字门平台',slab,'b5b2aa')
            self.upward(slab)
            if left!=-3:
                self.wall((left,y),(right,y),-4,0)
        slab=east(box(-2.1,5.74,-2,0,-4,0))
        self.mesh.add('east','临街门平台',slab,'bbb8b2')
        self.upward(slab)
        for l,r in [(-2.1,-.5),(4.3,5.74)]:
            self.wall(east([l,-2,0])[:2],east([r,-2,0])[:2],-4,0)
        self.approach('street','金字门接思创二街',0,3,1.96,.28,0,2.72,16,8.24)
        self.approach('eaststep','临街门台阶',1.9,2.4,2,.29,0,-3.28,20,8.85,True)
        self.approach('exit','后通道接地',14.9,1.42,58.4425,.31,-1.476,-1.70,10,62.65,direction=1)
        self.approach('sideexit','侧梯接地',35.2,1.2,48.8,.31,-1.64,-1.72,10,53,direction=1)

    def record(self):
        def rows(geo, upward=False):
            points=world(np.asarray(geo)).round(4)
            if upward:
                n=np.cross(points[:,1]-points[:,0],points[:,2]-points[:,0])
                points[n[:,1]<0]=points[n[:,1]<0,::-1]
            return points.reshape(-1,9).tolist()
        road=[]
        for v in [-12.3,-10.9,-9.2]:
            x,_,z=world([0,v,0])
            road.append([round(x,4),round(self.height(x,z),4),round(z,4)])
        trees=[]
        # Accept either the signed parent or our own exact application. The
        # source side of the move must not change on a post-install rebuild.
        for original,x,z in [([7380,94720,-1264,-31950],977,-324),
                             ([7466,99920,-1812,-35470],999.23,-352)]:
            found=next(t for t in self.ground['trees'] if t[0]==original[0])
            move=[round(x*100),round(self.height(x,z)*100),round(z*100)]
            if found[1:4] not in (original[1:], move):
                raise ValueError(f'Re-survey changed tree {original[0]}')
            trees.append([*original,*move])
        return dict(key='heyuan77',title='荷园饭堂',p=ORIGIN.tolist(),
                    bounds=[*np.floor(self.mesh.lo[[0,2]]).tolist(), *np.ceil(self.mesh.hi[[0,2]]).tolist()],
                    entry=road[-1],target=world([0,0,5.45]).round(4).tolist(),road=road,
                    support=rows(self.floors,True),walls=rows(self.walls),trees=trees,physical=[],render=[])
