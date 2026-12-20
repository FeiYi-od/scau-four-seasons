# SPDX-License-Identifier: MIT
"""Seat foams, driver controls, sill returns and the centre display.

The front cushion, hand positions, eye and two pedals all use the same
coordinates as the runtime passenger transfer. No human is baked in.
"""
from math import pi
import numpy as np
from .mesh import angle,orient,xyz,unit
from .body import leaf,B,COWL

CAB='cockpit'


def couch(t,p,key,rings,expo=.59,steps=24,role=CAB):
    """A closed cushion built from rounded rectangular horizontal loops."""
    a=np.linspace(0.,2*pi,steps+1)
    def power(x):return np.sign(x)*np.abs(x)**expo
    dy,width,depth,shift=np.asarray(rings).T[:,:,None]
    g=xyz(width*power(np.sin(a)),dy,shift+depth*power(np.cos(a)))+p
    d=np.gradient(g,axis=0)
    tangent=np.roll(g[:,:-1],-1,axis=1)-np.roll(g[:,:-1],1,axis=1)
    tangent=np.concatenate([tangent,tangent[:,:1]],axis=1)
    n=unit(np.cross(tangent,d))
    t.patch(role,key,g,n,-n)
    j=np.arange(1,steps-1)
    for i,step in [(0,-1),(-1,1)]:
        ends=g[i][np.stack([j*0,j,j+1],1)]
        t.add(role,key,ends[:,::step])


def seats(s):
    t=s.t
    x0,h,z=s.s['seat']
    floor=s.sill
    t.pad(CAB,'carpet',[0.,floor-.028,-.006],[1.593,.047,2.093],.01)
    t.pad(CAB,'shadow',[0.,floor-.058,0],[1.601,.054,2.139],.012)
    for side in [-1.,1.]:
        x=abs(x0)*side
        p=np.array([x,h,z])
        for k in [-1,1]:
            t.pad(CAB,'gunmetal',[x+k*.162,floor+.012,z],[.038,.034,.576],.006)
        t.pad(CAB,'ink',[x,(floor+h)*.5-.029,z],[.461,h-floor-.065,.423],.032)
        # The front centre is 405/538 mm above ground. The bolsters rise
        # outside the leg envelope with a broad, dark shadow beneath.
        couch(t,p,'leather',[(-.109,.21,.188,0),(-.089,.242,.214,0),(-.051,.258,.232,0),(-.02,.235,.216,0)])
        couch(t,p,'ivory',[(-.066,.226,.206,-.012),(-.046,.249,.218,-.024),(-.021,.248,.227,-.024),
                           (-.004,.213,.215,-.021),(0,.159,.19,-.015)])
        couch(t,p,'oat',[(-.018,.161,.19,-.022),(-.006,.165,.189,-.022),(.0005,.149,.163,-.028)])
        for i in [-1,1]:
            pos=p+[i*.203,-.025,-.023]
            t.lens(CAB,'ivory',pos,[.109,.104,.426],angle(0,.032),16,7)
            t.rod(CAB,'piping',pos+[-.032*i,.038,-.122],pos+[-.032*i,.038,.122],.002)
        # Tapered shell with integrated shoulder wings and an ivory insert.
        back=p+[0,0,.194]
        profile=np.array([[-.026,.217,.077,0],[.012,.258,.082,.006],[.168,.259,.084,.036],
                   [.304,.241,.079,.069],[.394,.242,.075,.089],[.486,.217,.071,.109],
                   [.551,.172,.064,.118],[.566,.147,.057,.121]])
        couch(t,back+[0,.003,.03],'satin',profile)
        couch(t,back+[0,0,-.018],'ivory',profile)
        core=profile.copy()
        core[:,1]*=.689
        core[:,2]*=.62
        core[-2:,0]-=.032
        couch(t,back+[0,0,-.054],'oat',core)
        for i in [-1,1]:
            line=back+xyz(i*profile[:,1]*.70,profile[:,0],profile[:,3]-profile[:,2]-.019)
            t.bead(CAB,'piping',line,.0025)
            # Upper seat-belt webbing remains on the fixed pillar.
            if i==side:
                start=np.array([side*.741,h+.56,B+.082])
                stop=np.array([side*.695,h-.043,z+.045])
                path=np.linspace(start,stop,6)
                t.pad(CAB,'graphite',start,[.035,.076,.061],.011)
                t.bridge(CAB,'belt',path,path+[0.,0.,.041],[-side,0,0])
            else:
                latch=p+[i*.269,-.011,.046]
                t.pad(CAB,'leather',latch,[.04,.115,.062],.012)
                t.pad(CAB,'redLed',latch+[0,.058,0],[.034,.007,.046],.0025)
        for i in [-1,1]:
            a=back+[i*.075,.526,.122]
            t.rod(CAB,'metal',a,a+[0,.085,0],.008)
        top=back+[0.,.661,.12]
        t.pad(CAB,'satin',top,[.316,.213,.147],.056,angle(0,.11))
        t.pad(CAB,'ivory',top+[0,.005,-.035],[.308,.202,.129],.055,angle(0,.122))
        # Stitched taper on the centre panel.
        for off in (.162,.224,.286,.348):
            origin=back+[0.,off,off*.209-.106]
            t.bead(CAB,'oat',[origin+[-.135,.035,.004],origin+[0.,0.,0.],origin+[.135,.035,.004]],.002)
    # Rear bench is set inside both rear wheel wells.
    r=h-.018
    couch(t,np.array([0.,r,.841]),'ivory',[(-.106,.609,.198,.018),(-.043,.66,.226,0.),(.0,.641,.205,0.)])
    t.pad(CAB,'graphite',[0,r+.134,1.17],[1.33,.586,.205],.026,angle(0,.207))
    for k in (-1.,1.):
        x=k*.334
        t.pad(CAB,'ivory',[x,r+.202,1.048],[.642,.508,.128],.056,angle(0,.231))
        t.pad(CAB,'oat',[x,r+.184,.992],[.456,.408,.062],.029,angle(0,.231))
        t.pad(CAB,'ivory',[x,r+.512,1.105],[.298,.202,.152],.058)
    t.pad(CAB,'graphite',[0.,r+.411,1.447],[1.349,.061,.595],.018)
    t.pad(CAB,'leather',[0.,r+.444,1.507],[1.473,.032,.594],.014)
    # Dark sight-line seals wrap around the rear arches.
    for k in (-1,1):
        pts=np.array([[k*.676,r-.165,.94],[k*.678,r+.27,.986],
                      [k*.679,r+.401,1.139],[k*.669,r+.419,1.741]])
        t.bridge(CAB,'satin',pts,pts+[k*.121,.133,.0],[-k,1,0])


def console(s):
    t=s.t
    x,h,z=s.s['seat']
    origin=np.array([0.,h,-.054])
    def pad(key,c,size,rad=.009,m=None):
        t.pad(CAB,key,origin+c,size,rad,m)
    pad('leather',[0.,-.074,0.],[.241,.185,1.14],.035)
    pad('gunmetal',[0.,.019,0.],[.261,.036,1.065],.016)
    pad('piano',[0.,.037,0.],[.242,.026,1.039],.012)
    pad('ivory',[0.,.086,.241],[.25,.09,.464],.042)
    pad('leather',[0.,.128,.239],[.22,.011,.431],.005)
    for u in [-.055,.055]:
        p=origin+[u,.053,-.069]
        t.ring(CAB,'alloy',p,angle(0,-pi*.5),.046,.003,18,5)
        t.rod(CAB,'ink',p,p-[0,.028,0],.044,20)
    pad('carbon',[0.,.052,-.289],[.224,.012,.226],.004)
    for i in [-1,1]:pad('rubber',[i*.057,.061,-.291],[.10,.011,.177],.004)
    pad('alloy',[0.,.108,-.457],[.229,.048,.097],.019,angle(0,-.37))
    for i in range(5):pad('ink',[(i-2)*.041,.123,-.447],[.033,.028,.046],.007,angle(0,-.37))
    for i in [-1,1]:
        # Driver pedal faces lie just forward of the shoe soles.
        foot=np.array(s.s['foot'])+[0,.062,-.158]
        p=foot.copy()
        p[0]=x+i*.118
        t.pad(CAB,'gunmetal',p,[.087,.127,.029],.008,angle(0,-.37))
        for j in [-1,0,1]:t.pad(CAB,'rubber',p+[j*.023,0,.014],[.012,.107,.008],0,angle(0,-.37))


def controls(s):
    t=s.t
    spec=s.s
    role='steering'
    axle=np.array(spec['steeringPivot'])
    m=orient(spec['steeringAxis'])
    def pad(key,local,size,r=.005,theta=0.):
        t.pad(role,key,axle+m@local,size,r,m@angle(2,theta))
    def rod(key,a,b,r=.003):
        t.rod(role,key,axle+m@a,axle+m@b,r)
    t.ring(role,'leather',axle,m,.169,.0185,60,10)
    t.ring(role,'gunmetal',axle+m@[0,0,.002],m,.151,.0032,42,5)
    t.ring(role,'oat',axle+m@[0,0,.012],m,.157,.0017,46,5)
    # Three spokes separate the stationary stalks from the moving thumb controls.
    for side in [-1.,1.]:
        a=side*pi*.5-pi*.5
        t.ring(role,'graphite',axle,m,.169,.021,11,8,a-.352,a+.352)
        pad('gunmetal',[side*.101,-.007,0],[.138,.071,.023],.01,side*.174)
        pad('ink',[side*.107,-.007,.015],[.088,.06,.026],.011,side*.174)
        pad('alloy',[side*.103,-.009,.029],[.009,.021,.004],.001,side*.174)
        for j in (-1,1):
            pad('bright',[side*.127,.008*j,.029],[.006,.0018,.002],0)
            pad('stripe',[side*.084,j*.014-.006,.029],[.011,.008,.002],0)
        pad('metal',[side*.026,-.112,-.01],[.018,.115,.016],.006,side*.252)
        button=axle+m@[side*.103,-.063,.006]
        t.rod(role,'carbon',button-m[:,2]*.019,button+m[:,2]*.01,.022,15)
        t.rod(role,'ceramicBrake' if side<0 else 'gunmetal',button+m[:,2]*.01,button+m[:,2]*.014,.016,15)
        t.ring(role,'alloy',button+m[:,2]*.012,m,.019,.002,16,5)
        t.rod(CAB,'graphite',axle+m@[0.,0.,-.096],axle+m@[side*.185,.036,-.112],.012)
        t.rod(CAB,'leather',axle+m@[side*.138,.027,-.107],axle+m@[side*.199,.039,-.114],.015)
    t.rod(CAB,'graphite',axle+m@[0,0,-.025],axle+m@[0,0,-.296],.045,18)
    t.rod(role,'gunmetal',axle-m[:,2]*.025,axle+m[:,2]*.031,.079,32)
    t.rod(role,'leather',axle+m[:,2]*.02,axle+m[:,2]*.041,.0755,32)
    t.ring(role,'stripe',axle+m[:,2]*.041,m,.071,.0015,28,5)
    t.emblem(role,axle+m[:,2]*.042,m,.84)
    t.ring(role,'oat',axle,m,.169,.0205,4,12,pi*.5-.043,pi*.5+.043)


def dashboard(s):
    t=s.t
    x,h,z=s.s['seat']
    level=.724+.113*s.c
    def pad(key,c,d,r=.008,rot=None,role=CAB):
        t.pad(role,key,c,d,r,rot)
    # Bulkhead, scuttle shelf and fitted rear wall prevent the transparent
    # windscreen from showing the lamp backs or the road through the footwell.
    pad('ink',[0.,level-.253,-.928],[1.601,.61,.221],.041)
    pad('graphite',[0.,level-.088,-.853],[1.623,.253,.292],.048)
    pad('leather',[0.,level+.019,-.907],[1.596,.135,.454],.054)
    pad('nubuck',[0.,level+.064,-1.017],[1.477,.064,.265],.026,angle(0,.147))
    rim=s.roof(COWL,np.linspace(-.987,.987,42))
    q=rim.copy()
    q[:,1]=level+.056
    q[:,2]=-.895
    t.bridge(CAB,'leather',q,rim-[0,.002,0],[0,1,0])
    t.bead(CAB,'graphite',rim-[0,.002,0],.012)
    pad('oat',[0.,level-.151,-.721],[1.56,.164,.132],.036)
    pad('piano',[0.,level-.029,-.674],[1.549,.07,.049],.024)
    pad('alloy',[0.,level-.056,-.641],[1.494,.009,.021],.004)
    pad('cerulean',[0.,level-.001,-.65],[1.472,.004,.008],.001,role='instruments')
    for i in [-1,1]:
        for j in [-1,0,1]:
            pad('stripe',[i*.449,level-.031+j*.011,-.644],[.442,.003,.017],0.)
        pad('metal',[i*.604,level-.033,-.635],[.025,.021,.011],.004)
        pad('ink',[i*.53,level+.081,-1.027],[.193,.019,.097],.008)
        for j in range(8):pad('graphite',[i*.53+j*.018-.06,level+.092,-1.027],[.005,.004,.082],0.)
    # The centre screen occupies a physical aperture. The runtime paints
    # gear, speed and time in the clear area according to the same state.
    d=s.s['dashboard']
    q=np.array(d['center'])
    m=orient(d['normal'])
    def screen(key,local,dim,rad=.003,role=CAB):
        t.pad(role,key,q+m@local,dim,rad,m)
    screen('metal',[0,0,-.027],[.357,.19,.029],.014)
    screen('ink',[0,0,-.014],[.349,.183,.019],.008)
    screen('lcd',[0,0,-.006],[.335,.169,.007],.003)
    screen('stripe',[0,-.069,-.002],[.312,.0015,.001],0.)
    for j in range(7):
        screen('cerulean' if j==2 else 'metal',[(j-3)*.036,-.076,-.001],[.019,.003,.001],0.,'instruments')
    # The driver strip shares the display normal and remains visible
    # above the top of the steering wheel.
    q=np.array(d['strip']['center'])
    screen('leather',[0,-.022,-.056],[.272,.133,.094],.041)
    screen('gunmetal',[0,0,-.021],[.259,.078,.028],.012)
    screen('piano',[0,0,-.011],[.253,.072,.016],.007)
    screen('lcd',[0,0,-.004],[.234,.057,.006],.003)
    # Continuous headliner inside the windscreen header.
    g=s.roof(-.2,np.linspace(-.98,.98,19))
    t.bead(CAB,'leather',g+[0,-.008,0],.019)
    for k in (-1,1):
        # Interior door fittings move as one with the outer slab and glass.
        role=leaf(k)
        xx=(.742+.014*s.c)*k
        pad('ivory',[xx,h+.148,-.31],[.039,.266,1.089],.018,role=role)
        pad('leather',[xx,h+.316,-.31],[.043,.101,1.136],.019,role=role)
        pad('oat',[xx-k*.033,h+.117,-.242],[.064,.056,.674],.026,role=role)
        pad('metal',[xx-k*.024,h+.276,-.416],[.009,.021,.177],.003,role=role)
        pad('piano',[xx-k*.022,h+.264,-.321],[.017,.011,.811],.004,role=role)
        pad('stripe',[xx-k*.018,h-.046,-.521],[.019,.139,.241],.009,role=role)
        pad('leather',[k*.746,h+.134,.669],[.061,.46,.643],.029)
        pad('ivory',[k*.724,h+.135,.668],[.042,.208,.597],.019)


def cabin(s):
    seats(s)
    console(s)
    dashboard(s)
    controls(s)
