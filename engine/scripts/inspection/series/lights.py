# SPDX-License-Identifier: MIT
"""Projector eyes, pressure vents, a continuous rear blade and grain motifs."""
from math import pi
import numpy as np
from scipy.interpolate import PchipInterpolator

from .mesh import unit,angle,orient,ease
from .body import FRONT,REAR


class Module:
    def __init__(self,s,k,end):
        self.s=s
        self.t=s.t
        self.c=s.c
        self.k=k
        self.end=end
        self.d=s.c*(.081 if end<0 else .073)
        self.out=[k,0,end]

    def point(self,f,y,lift=0.):
        return self.s.face(f,self.d+y,self.end,self.k,lift)

    def sweep(self,marks,n,depth=.006,rows=5):
        curve=np.asarray(marks)
        top=PchipInterpolator(curve[:,0],curve[:,1:])
        x=np.linspace(curve[0,0],curve[-1,0],n)
        low,high=top(x).T
        r=np.linspace(0,1,rows)
        return self.point(x[:,None],low[:,None]+(high-low)[:,None]*r,depth)

    def insert(self,marks,count,key,depth=.006,outline=None,bevel=.003,rows=5):
        part=self.sweep(marks,count,depth,rows)
        self.t.patch('body',key,part,self.out)
        if outline is not None:
            path=np.concatenate((part[:,0],part[::-1,-1]))
            self.t.bead('body',outline,path,bevel,5,True)
        return part

    def ribbon(self,role,key,a,b,width=.006,n=23,lift=.014):
        f0=np.array(a)[:,0]
        curve=PchipInterpolator(f0,np.array(a)[:,1])
        f=np.linspace(f0[0],f0[-1],n)
        y=curve(f)
        p=self.point(f,y,lift)
        q=self.point(f,y+width*np.interp(f,f0,b),lift)
        self.t.bridge(role,key,p,q,self.out)

    def projectors(self):
        s=self.s
        t=self.t
        # Aluminium lip, recessed dark mask and separate plano-convex
        # projectors. The inner and outer optics face forward, not sideways.
        outline=[(.425,.523,.532),(.469,.511,.555),(.605,.508,.619),(.782,.523,.696),
                 (.882,.539,.714),(.939,.558,.696),(.958,.611,.655),(.963,.624,.636)]
        if self.c:
            # A deeper brow, straighter heel and wrap-around corner
            # distinguish the high-roof model, keeping the three pupils.
            outline=[(.419,.548,.559),(.461,.532,.593),(.595,.524,.661),(.79,.529,.714),
                     (.869,.534,.738),(.942,.552,.715),(.965,.596,.669),(.968,.62,.645)]
        self.insert(outline,27,'frit',.005,'carbon',.0045)
        self.insert([(x,y+.004,z-.004) for x,y,z in outline],27,'inkBlue',.007,'gunmetal',.0021)
        d=.021*s.c
        for f,y,w in [(.672,.606,.031),(.798,.647,.039),(.891,.658,.032)]:
            p=self.point(f,y+d,.011)
            dx=self.point(f+.001,y+d)-self.point(f-.001,y+d)
            dy=self.point(f,y+d+.001)-self.point(f,y+d-.001)
            m=orient(unit(np.cross(dy,dx))*self.k)
            inner=p+m[:,2]*.004
            t.lens('body','carbon',p,[w*2.38,w*2.04,.014],m,16,7)
            t.ring('body','edge',inner+m[:,2]*.003,m,w-.002,.0028,20,5)
            t.lens('body','optic',inner,[w*1.81,w*1.69,.015],m,16,7)
            t.lens('headlamp','inkBlue',inner+m[:,2]*.007,[w*1.01,w*.89,.004],m,14,6)
            t.ring('headlamp','cerulean',inner+m[:,2]*.006,m,w*.653,.0016,18,5)
            t.lens('body','bright',inner+m@[.006,.007,.008],[.012,.005,.002],m,8,4)
        # Two tapered runners trace the upper and lower boundaries of the
        # eyes. Independent prismatic markers sit beneath the low runner.
        stripe=[(.447,.524),(.558,.539),(.711,.565),(.844,.59),(.94,.61)]
        if self.c:
            self.ribbon('headlamp','diode',[(.441,.55),(.604,.553),(.779,.568),(.91,.607),(.962,.637)],
                        [.25,.98,.98,1.,.59],.014,28,.021)
            self.ribbon('headlamp','daylight',[(.633,.64),(.771,.689),(.891,.717),(.953,.684)],
                        [.1,.88,1.,.35],.007,18,.02)
        else:
            self.ribbon('headlamp','diode',stripe,[.14,.82,1.,.938,.47],.013,24,.021)
            self.ribbon('headlamp','daylight',[(.836,.586),(.91,.606),(.942,.618),(.952,.646)],
                        [.28,.94,1.,.41],.009,15,.021)
        self.ribbon('headlamp','daylight',[(.574,.521+d),(.708,.524+d),(.865,.548+d),(.925,.571+d)],
                    [.18,.98,1.,.44],.0045,20,.016)
        for i in range(5):
            f=.752+i*.033
            p=self.point(f,.541+.0063*i+.014*s.c,.015)
            t.pad('signal','indicator',p,[.012,.003,.006],.0013,angle(1,-self.k*.487))
        cover=self.sweep(outline,27,.026,7)
        t.patch('glassOptic','glass',cover,self.out)
        for i in (0,-1):
            t.bridge('body','carbon',cover[:,i],self.sweep(outline,27,.002,2)[:,i],[0,float(i*2+1)*-1,0])
        # Lower throat and channels on each side have a wraparound shell;
        # this is not a flat grille projected across the nose.
        mouth=[(0.,.209,.375),(.415,.205,.395),(.536,.205,.378),(.71,.233,.286),(.733,.25,.259)]
        if self.c:
            mouth=[(0.,.218,.387),(.345,.215,.405),(.591,.226,.417),(.685,.237,.392),(.769,.266,.315)]
        self.insert(mouth,26,'shadow',.008,'gunmetal',.005)
        for i in range(4):
            y=.233+.033*i;z=.633-.043*i
            f=np.linspace(0,z,14)
            t.bead('body','carbon',self.point(f,y+.011*f,.016),.006)
        for j in range(1,10):
            f=.057*j
            t.bead('body','graphite',self.point(f,np.linspace(.23,.35,4),.011),.0036)
        if self.c:
            self.ribbon('body','alloy',[(0.,.203),(.549,.222),(.72,.247),(.82,.323)],
                        [.75,1.,.98,.47],.028,24,.027)
            for j in range(3):
                t.bead('body','gunmetal',self.point(np.linspace(.499,.691,10),.276+.037*j,.021),.0066)
        else:
            self.ribbon('body','coat',[(.386,.226),(.50,.272),(.564,.316),(.688,.268),(.754,.232)],
                        [.43,1,1,1,.05],.023,21,.025)
        self.insert([(.862,.412,.446),(.887,.359,.458),(.93,.288,.466),(.949,.312,.463),(.961,.414,.441)],
                    14,'frit',.008,'carbon',.003)
        t.bead('body','gunmetal',self.point(np.linspace(.946,.883,6),np.linspace(.316,.451,6),.013),.003)
        self.ribbon('body','ink',[(.0,.197),(.498,.194),(.81,.209),(.931,.228)],
                    [.685,.75,1.,.24],.016,24,.018)

    def tail(self):
        t=self.t
        # A continuous, high-mounted turn-back. A smoked edge protects the
        # narrow luminous blade. Red fins cut the broad end section.
        band=[(0.,.748,.794),(.339,.751,.795),(.591,.749,.804),(.739,.755,.85),(.864,.767,.862),
              (.955,.786,.855),(.982,.809,.839)]
        self.insert(band,40,'garnet',.006,'frit',.004)
        self.ribbon('brake','ember',[(0.,.758),(.393,.761),(.612,.758),(.774,.767),(.895,.785),(.975,.817)],
                    [1,1,1.,1.,1.,.39],.013,40,.015)
        self.ribbon('brake','ember',[(.562,.786),(.692,.824),(.813,.844),(.956,.839),(.975,.823)],
                    [.07,.73,1.,.94,.45],.012,26,.013)
        for j in range(10):
            f=.696+j*.0227
            y=.805+.014*np.sin(j*pi/12)
            path=self.point(np.array([f-.011,f+.008]),np.array([y-.009,y+.008]),.014)
            t.bead('brake','redLed',path,.0033,4)
        for i in range(6):
            f=.794+i*.023
            t.bead('signal','indicator',self.point(np.array([f,f+.016]),.796+i*.003,.014),.0024,4)
        self.insert([(.874,.611,.655),(.902,.535,.656),(.936,.434,.645),(.964,.496,.581)],
                    14,'carbon',.008,'gunmetal',.004)
        # Smoothly scalloped valance with a painted bridge above each fin.
        slot=[(0.,.179,.479),(.295,.183,.474),(.554,.194,.456),
              (.669,.195,.413),(.804,.221,.324),(.84,.238,.281)]
        self.insert(slot,29,'carbon',.008,'shadow',.006,9)
        self.ribbon('body','coat',[(.339,.262),(.42,.356),(.527,.387),(.637,.361),(.732,.248)],
                    [.4,.8,1.,.88,.34],.041,20,.022)
        self.ribbon('body','bordeaux',[(.414,.277),(.519,.284),(.68,.282)],
                    [.92,1.,.65],.019,14,.029)
        self.ribbon('brake','redLed',[(.418,.282),(.52,.289),(.677,.286)],
                    [.85,1.,.61],.005,12,.03)
        if self.c:
            self.ribbon('body','gunmetal',[(0.,.194),(.323,.19),(.539,.208),(.796,.235)],
                        [.86,.98,.87,.17],.036,22,.021)
        else:
            for f in [.214,.394,.725]:
                p=self.point(f,.188,.002)
                t.pad('body','ink',p,[.017,.07,.147],.006,angle(1,self.k*f*.333))
        # Tailgate shut line and rolled spoiler edge.
        f=np.array([0,.155,.31,.47,.562,.624,.673,.693,.726])
        y=np.array([.596,.596,.598,.601,.607,.625,.656,.712,.744])
        t.bead('body','inkBlue',self.point(f,y,.002),.0025)
        t.bead('body','inkBlue',self.point(np.linspace(.729,.778,8),np.linspace(.853,.953,8),.002),.002)
        # An overhang follows the spoiler rather than crossing the panel gap.
        t.bead('body','inkBlue',self.point(np.linspace(0.,.755,22),.941,.002),.0022)


def plaque(s,end):
    t=s.t
    q=Module(s,1,end)
    c=q.point(0.,.395 if end<0 else .389,.009)
    plane=angle(1,pi if end<0 else 0.)
    t.pad('body','carbon',c,[.44,.129,.028],.011,plane)
    p=c+plane[:,2]*.015
    t.pad('body','ink',p,[.425,.119,.005],.002,plane)
    c+=plane[:,2]*.019
    # Original model wordmark. The strokes stay on the oblique plate.
    glyph={
        's':[[(.9,1),(.12,1),(0,.82),(0,.63),(.12,.52),(.83,.52),(1,.388),(1,.154),(.863,0),(.03,0)]],
        'o':[[ (0,.2),(0,.849),(.147,1),(.841,1),(1,.84),(1,.173),(.824,0),(.163,0),(0,.2)]],
        '7':[[(0,1),(1,1),(.378,0)]],
        'u':[[(0,1),(0,.18),(.18,0),(.82,0),(1,.18),(1,1)]],
    }
    text='u7' if s.c else 'so7'
    for j,g in enumerate(text):
        start=(j+.5-len(text)*.5)*.079
        for line in glyph[g]:
            path=[c+plane@[start+(a-.5)*.054,(b-.5)*.064,0]for a,b in line]
            t.bead('body','bright',path,.004,6)


def lights(s):
    for k in [-1,1]:
        Module(s,k,FRONT).projectors()
        Module(s,k,REAR).tail()
    plaque(s,FRONT)
    plaque(s,REAR)
    s.t.emblem('body',s.nose_badge+[0,.003,0],orient([0,.939,-.344]),1.19)
    q=Module(s,1,REAR)
    s.t.emblem('body',q.point(0.,.859,.003),np.eye(3),1.27)
