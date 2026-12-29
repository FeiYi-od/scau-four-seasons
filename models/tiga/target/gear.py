# SPDX-License-Identifier: GPL-3.0-only
"""Early M1 running gear. Coordinates in m. T156 envelope from AFV Database.
All mesh origins are on their pivot. Left and right tracks can animate independently.
"""
from math import atan2, acos, cos, sin, tau, pi, hypot, sqrt
import json
from pathlib import Path
import bpy
from mathutils import Vector
from forge import mat, node

COUNT = 78
SAMPLES = 20
PITCH = .193675  # 7 5/8"
HALF_SPAN = 4.575/2
Y = 1.422
ROAD_R = .324
NEUTRAL = .063
BED = .040
ROAD_Z = ROAD_R+NEUTRAL+BED
DRIVE_R = PITCH*11/tau
TOP = 1.195


def _path(end):
    """Ordered outer tangents and wraps. Shoe local Z is outward."""
    wheels = ((HALF_SPAN, ROAD_Z, ROAD_R+BED), (-HALF_SPAN, ROAD_Z, ROAD_R+BED),
              (-end, TOP-DRIVE_R, DRIVE_R), (end, TOP-ROAD_R-BED, ROAD_R+BED))
    tangents = []
    for (x,z,r), (u,v,t) in zip(wheels,wheels[1:]+wheels[:1]):
        d = hypot(u-x, v-z)
        ang = atan2(v-z,u-x) + acos((r-t)/d)
        tangents.append((ang,sqrt(d*d-(r-t)**2)))
    segments = []
    length = 0
    for i,(a,l) in enumerate(tangents):
        x,z,r = wheels[i]
        segments.append((length,x+r*cos(a),z+r*sin(a),0,a))
        length += l
        j = (i+1)%len(wheels)
        x,z,r = wheels[j]
        segments.append((length,x,z,r,a))
        length += ((a-tangents[j][0])%tau)*r
    return length,segments


def _solve():
    # Fit equal nose and tail overhangs to an integer number of pitches.
    lo,hi = 2.95,3.28
    for _ in range(42):
        end = (lo+hi)*.5
        if _path(end)[0] < PITCH*COUNT:
            lo = end
        else:
            hi = end
    length,segments = _path(end)
    assert abs(length-PITCH*COUNT)<1e-8
    points = []
    for i in range(COUNT*SAMPLES):
        s = i*PITCH/SAMPLES
        start,x,z,r,a = next(p for p in reversed(segments) if p[0]<=s)
        u = s-start
        if r:
            a -= u/r
            x += r*cos(a)
            z += r*sin(a)
        else:
            x += u*sin(a)
            z -= u*cos(a)
        points.append([round(v,8) for v in (x,z,(pi/2-a)%tau)])
    # Align sprocket teeth with spaces in the end connectors.
    s,_,_,_,a = segments[3]
    phase = (a+s/DRIVE_R)%(tau/11)
    return end,phase,points


class _Mesh:
    def __init__(self):
        self.v,self.f,self.ids,self.sm,self.keys = [],[],[],[],{}

    def face(self,f,k,smooth=False):
        self.f.append(tuple(f))
        self.ids.append(self.keys.setdefault(k,len(self.keys)))
        self.sm.append(smooth)

    def loft(self,rings,keys,smooth=False,closed=False,caps=True):
        """Rings wind counterclockwise looking along the negative loft axis."""
        n = len(rings[0])
        base = len(self.v)
        for row in rings:
            self.v.extend(row)
        if isinstance(keys,str):
            keys = [keys]*len(rings)
        if caps and not closed:
            a = base+(len(rings)-1)*n
            self.face(reversed(range(base,base+n)),keys[0])
            self.face(range(a,a+n),keys[-1])
        for j in range(len(rings) if closed else len(rings)-1):
            a = base+j*n
            b = base+((j+1)%len(rings))*n
            for p in range(n):
                q = (p+1)%n
                self.face((a+p,a+q,b+q,b+p),keys[j],smooth)

    def turn(self,profile,keys,n=48,closed=False,x=0,z=0):
        """Lathe around Y. Clockwise in (axis, radius) plane."""
        unit = [(cos(tau*i/n),-sin(tau*i/n)) for i in range(n)]
        rings = [[(x+u*r,y,z+v*r) for u,v in unit] for y,r in profile]
        self.loft(rings,keys,n>8,closed)

    def rod(self,a,b,r,k,n=12,r2=None):
        a,b = Vector(a),Vector(b)
        v = (b-a).normalized()
        t = v.cross(Vector((0,0,1) if abs(v.z)<.95 else (1,0,0))).normalized()
        p = v.cross(t)
        offsets = [t*cos(i*tau/n)+p*sin(i*tau/n) for i in range(n)]
        self.loft([[tuple(c+d*u) for u in offsets] for c,d in [(a,r),(b,r2 or r)]],k,n>8)

    def bake(self,name,mirror=False):
        me = bpy.data.meshes.new(name)
        if mirror:
            me.from_pydata([(x,-y,z) for x,y,z in self.v],[],[f[::-1] for f in self.f])
        else:
            me.from_pydata(self.v,[],self.f)
        for k in self.keys:
            me.materials.append(mat(k))
        me.polygons.foreach_set('material_index',self.ids)
        me.polygons.foreach_set('use_smooth',self.sm)
        me.update()
        # Keep the machined shoulders crisp without faceting the tyre.
        me.set_sharp_from_angle(angle=.64)
        return me


def _shoe():
    b = _Mesh()
    def chamfer(z,x0,x1,y0,y1,c):
        return [(x0+c,y0,z),(x1-c,y0,z),(x1,y0+c,z),(x1,y1-c,z),
                (x1-c,y1,z),(x0+c,y1,z),(x0,y1-c,z),(x0,y0+c,z)]
    def slab(bottom,top,x,y0,y1,k,c=.013,lip=.004):
        b.loft([chamfer(bottom,-x,x,y0,y1,c),chamfer(top-lip,-x,x,y0,y1,c),
                chamfer(top,lip-x,x-lip,y0+lip,y1-lip,c)],k)

    # Paired shoes, integral pads and inner running strips, continuous pins.
    for side in (-1,1):
        def span(a,c):
            return (a,c) if side>0 else (-c,-a)
        slab(-.035,.027,.080,*span(.018,.247),'track')
        slab(-.040,-.031,.075,*span(.027,.232),'steel',.009,.002)
        # Crown the pad: shoulders clear the contact plane as the link tips
        # off a road wheel. Keep the central tread on the ground.
        l,h = span(.024,.243)
        b.loft([chamfer(.021,-.078,.078,l,h,.017),
                chamfer(.051,-.078,.078,l,h,.017),
                chamfer(.057,-.069,.069,l+.008,h-.008,.015),
                chamfer(.061,-.039,.039,l+.009,h-.009,.010),
                chamfer(NEUTRAL,-.009,.009,l+.010,h-.010,.004)],'pad')
    for x in (-.065,.065):
        b.turn([(-.316,.015),(-.311,.019),(.311,.019),(.316,.015)],'steel',10,x=x)
        b.turn([(-.252,.026),(.252,.026)],'track',10,x=x)
    # Two-pin end connectors. The opening between connectors receives a sprocket tooth.
    for side in (-1,1):
        x = PITCH/2
        ring = [(x+u,v) for u,v in [(-.060,0),(-.052,.023),(-.034,.030),(.034,.030),
                                     (.052,.023),(.060,0),(.052,-.023),(.034,-.030),
                                     (-.034,-.030),(-.052,-.023)]]
        ends = sorted([side*.254,side*.307])
        b.loft([[(u,y,v) for u,v in ring] for y in ends],'track')
        for c in (-.065,.065):
            ends = sorted([side*.304,side*.3175])
            b.turn([(ends[0],.013),(ends[1],.013)],'dark',6,x=c)
        b.rod((x,.28*side,-.031),(x,.28*side,.036),.013,'steel',6)
    # Tapered guide through the gap in the dual wheels.
    b.loft([chamfer(z,-u,u,-v,v,c) for z,u,v,c in [
        (-.132,.022,.010,.004),(-.125,.030,.012,.005),(-.045,.051,.020,.009),
        (-.026,.072,.027,.012),(.020,.072,.027,.012)]],['steel','track','track','track'])
    return b


def _studs(b,n,r,y,size,base='shade',cap='light',phase=0):
    for i in range(n):
        a = phase + tau*i/n
        x,z = r*cos(a),r*sin(a)
        b.turn([(y-.002,size*1.4),(y+.005,size*1.4)],base,10,x=x,z=z)
        b.turn([(y+.004,size),(y+.015,size),(y+.017,size*.8)],cap,6,x=x,z=z)


def _road():
    b = _Mesh()
    # Tyres with a shallow pressed bead and cast-aluminium rims.
    for side in (1,-1):
        n = 56 if side==1 else 36
        def turn(profile,keys):
            if side==-1:
                profile = [(-y,r) for y,r in reversed(profile)]
                keys = keys[-2::-1]+[keys[-1]]
            b.turn(profile,keys,n,True)
        turn([(.033,.281),(.033,.314),(.040,.322),(.054,.324),(.175,.324),
              (.189,.322),(.196,.314),(.196,.302),(.193,.299),(.193,.282)],
             ['rubber','rubber','rubber','rubber','rubber','rubber','rubber','pad','rubber','rubber'])
        turn([(.046,.095),(.047,.241),(.030,.277),(.032,.284),(.187,.284),
              (.198,.281),(.201,.269),(.194,.264),(.164,.260),(.139,.234),
              (.132,.206),(.132,.163),(.139,.144),(.159,.131),(.161,.095)],
             ['shade','shade','paint','paint','light','paint','light','shade','paint',
              'paint','paint','paint','light','paint','shade'])
    b.turn([(-.189,.078),(-.158,.101),(.146,.102),(.156,.135),(.166,.136),
            (.175,.126),(.175,.093),(.186,.086),(.202,.081),(.225,.080),
            (.233,.071),(.234,.056),(.241,.049),(.244,.033)],
           ['dark','shade','shade','shade','light','paint','shade','paint',
            'paint','light','paint','shade','light'],40)
    _studs(b,10,.109,.175,.013)
    _studs(b,6,.063,.234,.007,'bolt','paint',.12)
    b.turn([(.241,.033),(.247,.033),(.249,.027)],['bolt','steel'],24)
    b.turn([(.247,.022),(.251,.022)],'dark',24)
    b.turn([(.250,.010),(.253,.010)],'bolt',6)
    # Pressure plug and witness mark break rotational symmetry.
    b.turn([(.128,.013),(.137,.013),(.141,.010)],['shade','bolt'],8,x=.185,z=.029)
    b.turn([(.134,.007),(.151,.007)],'steel',6,x=.185,z=.029)
    return b


def _drive(phase):
    b = _Mesh()
    # Double eleven-tooth sprocket. Open webs between hub and tooth rings.
    b.turn([(-.286,.111),(-.238,.140),(-.212,.121),(-.182,.119),(-.140,.086),
            (.140,.086),(.212,.120),(.264,.142),(.290,.138),(.292,.127),(.302,.096),
            (.317,.089),(.319,.057)],
           ['shade','paint','dark','shade','shade','shade','paint','paint','light',
            'shade','paint','light'],44)
    for side in (1,-1):
        angles = [tau*(i+u)/11-phase for i in range(11)
                  for u in [-.50,-.30,-.23,-.19,-.14,-.08,.08,.14,.19,.23,.30]]
        radii = [.292,.293,.296,.303,.345,.365,.365,.345,.303,.296,.293]*11
        rings = []
        for y,values in [(-.026,[.233]*121),(-.026,[r-.005 for r in radii]),
                         (-.021,radii),(.021,radii),(.026,[r-.005 for r in radii]),
                         (.026,[.233]*121)]:
            rings.append([(r*cos(a),side*.280+y,-r*sin(a)) for r,a in zip(values,angles)])
        b.loft(rings,['shade','steel','track','steel','paint','shade'],closed=True)
        # Eleven pressed spokes with flared roots and toes.
        for i in range(11):
            a = tau*i/11-phase
            ends = sorted((side*.188,side*.267))
            rows = []
            for y in ends:
                outline = [(.116,-.054),(.151,-.044),(.191,-.036),(.227,-.048),
                           (.247,-.061),(.251,.061),(.227,.048),(.191,.036),
                           (.151,.044),(.116,.054)]
                yy = (lambda r: y+side*.085*(r-.170))
                rows.append([(r*cos(a)-v*sin(a),yy(r),-r*sin(a)-v*cos(a)) for r,v in outline])
            b.loft(rows,'paint')
        profile = [(.203,.223),(.210,.238),(.219,.258),(.247,.265),
                   (.257,.263),(.257,.233),(.250,.222)]
        b.turn(profile if side==1 else [(-y,r) for y,r in profile[::-1]],'shade',55,True)
    _studs(b,11,.233,.306,.010,'track','bolt',phase)
    _studs(b,11,.114,.298,.011,'bolt','light',phase)
    b.turn([(.317,.056),(.327,.055),(.332,.043)],['shade','paint'],32)
    b.turn([(.327,.024),(.338,.024)],'bolt',8)
    # Retaining hoop on the first-generation drive.
    b.turn([(.312,.257),(.312,.281),(.315,.285),(.324,.284),(.328,.277),
            (.328,.258),(.324,.251),(.315,.251)],
           ['dark','track','steel','track','shade','light','shade','track'],66,True)
    for i in range(11):
        a = phase+tau*(i+.5)/11
        b.turn([(.303,.016),(.313,.016)],'shade',10,x=.265*cos(a),z=.265*sin(a))
    _studs(b,11,.266,.328,.009,'shade','paint',phase+pi/11)
    return b


def _roller():
    b = _Mesh()
    b.turn([(-.235,.067),(-.228,.096),(-.215,.101),(-.072,.101),
            (-.060,.095),(-.060,.071),(-.052,.058)],
           ['shade','rubber','rubber','rubber','shade','paint'],32)
    return b


def _suspension(end):
    # Local y=0 is the shoe centreline. All cast arms stay inboard of inner rims.
    b = _Mesh()
    for i in range(7):
        x = HALF_SPAN*(1-i/3)
        z = ROAD_Z
        u = x+.334
        v = z+.237
        b.turn([(-.377,.110),(-.348,.124),(-.289,.122),(-.268,.111),
                (-.250,.101),(-.237,.067)],['dark','shade','shade','paint','shade'],20,x=u,z=v)
        b.rod((u,-.293,v),(x,-.290,z),.075,'shade',12,.094)
        b.rod((u,-.235,v),(x,-.235,z),.027,'paint',10)
        b.turn([(-.357,.083),(-.331,.114),(-.251,.115),(-.228,.103),
                (-.221,.079),(-.150,.072)],['shade','shade','paint','dark','steel'],24,x=x,z=z)
        if i in (0,1,6):
            base = Vector((x-.05,-.282,z+.034))
            top = Vector((x-.237,-.306,.918))
            b.rod(base,top,.033,'steel')
            b.rod(base.lerp(top,.41),top,.063,'dark')
            b.rod(base.lerp(top,.41),base.lerp(top,.46),.064,'shade')
            b.rod((top.x,-.396,top.z),(top.x,-.232,top.z),.080,'shade')
    for x,z in ((end,TOP-ROAD_R-BED),(-end,TOP-DRIVE_R)):
        b.turn([(-.390,.191),(-.344,.190),(-.328,.153),(-.305,.147),
                (-.286,.095),(-.150,.077)],['shade','shade','paint','dark','steel'],32,x=x,z=z)
    b.rod((end-.388,-.273,.759),(end,-.273,TOP-ROAD_R-BED),.074,'shade')
    for s in (-1,1):
        x,z = s*1.28,TOP-BED-.101
        b.rod((x,-.389,z),(x,-.195,z),.065,'shade')
    return b


def build(parent):
    end,phase,points = _solve()
    data = {'length':COUNT*PITCH,'pitch':PITCH,'points':points,'sides':[]}
    shoe = _shoe().bake('T156_double_pin')
    road,drive,roller,arm = _road(),_drive(phase),_roller(),_suspension(end)
    for side,sign in [('L',1),('R',-1)]:
        y = sign*Y
        mirror = sign<0
        group = {'side':side,'y':y,'links':[],'wheels':[]}
        data['sides'].append(group)
        node('Suspension_'+side,parent,(0,y,0),arm.bake('Suspension_'+side,mirror))
        for i,(x,z,theta) in enumerate(points[::SAMPLES]):
            obj = node(f'Shoe_{side}_{i:02}',parent,(x,y,z),shoe)
            obj.rotation_euler.y = theta
            group['links'].append(obj.name)

        def wheel(kind,x,z,r,mesh):
            obj = node(kind+'_'+side,parent,(x,y,z),mesh)
            group['wheels'].append({'name':obj.name,'x':x,'z':z,'r':r})
        road_mesh = road.bake('Roadwheel_'+side,mirror)
        for i in range(7):
            wheel(f'Road_{i+1}',HALF_SPAN*(1-i/3),ROAD_Z,ROAD_R,road_mesh)
        wheel('Idler',end,TOP-ROAD_R-BED,ROAD_R,road_mesh)
        wheel('Drive',-end,TOP-DRIVE_R,DRIVE_R,drive.bake('Drive_'+side,mirror))
        roller_mesh = roller.bake('Roller_'+side,mirror)
        for i in (0,1):
            wheel(f'Return_{i+1}',(1-i*2)*1.28,TOP-BED-.101,.101,roller_mesh)
    Path(__file__).with_name('track.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf-8')
    return data
