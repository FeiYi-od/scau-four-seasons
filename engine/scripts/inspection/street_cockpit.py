# SPDX-License-Identifier: MIT
"""A moulded cockpit, trim and fitted controls sized against the rig."""
from math import pi, sin, cos
import numpy as np

from .street_trim import angle,orient,circle


def seats(t,r,s):
    # Height is the exact top of the cushion. Keep a flatter centre and
    # raised side bolsters, reclined upper shell and separate head restraint.
    side,h,z=s['seat'];floor=s['steps'][0][1]
    zback=.933 if r['kind'] in ('wagon','sedan') else .862
    body='cockpit'
    def pad(key,c,size,rad=.008,m=None):t.pad(body,key,c,size,rad,m)
    def rod(key,p,q,rad=.012,n=8):t.rod(body,key,p,q,rad,n)
    pad('ink',[0.,floor-.027,.1],[r['width']-.335,.054,2.866],.012)
    # Seat runners, backs, warm textile centre, lateral support and seams.
    for sign in (-1,1):
        for back in (False,True):
            x=abs(side)*sign*(.895 if back else 1.)
            y=h-(.028 if back else 0.)
            seat=zback if back else z
            w=.527 if back else .502
            d=.472
            rise=(.475 if r['kind'] in ('sedan','fastback') else .529)-(.11 if back else 0.)
            if not back:
                for dir in (-1,1):
                    pad('metal',[x+dir*.164,floor+.014,seat],[.042,.031,.52],.003)
            pad('rubber',[x,(y+floor)*.5-.017,seat],[w-.04,max(.052,y-floor-.044),d-.03],.016)
            pad('oak',[x,y-.053,seat],[w,.106,d],.041)
            pad('fabric',[x,y-.012,seat-.058],[w-.121,.024,d-.18],.01)
            m=angle(0,.203)
            rear=np.array([x,y+rise*.43,seat+.182])
            def roll(key,local,size,b=.018):
                pad(key,rear+m@local,size,b,m)
            roll('graphite',[0.,0.,.036],[w,.58 if not back else .43,.09],.044)
            roll('oak',[0.,0.,-.014],[w-.014,rise+.061,.108],.042)
            roll('fabric',[0.,0.,-.071],[w-.137,rise-.008,.024],.011)
            for dir in (-1,1):
                pad('amber',[x+dir*(w*.5-.038),y-.018,seat-.033],[.073,.089,d-.091],.028)
                roll('amber',[dir*(w*.5-.042),.005,-.068],[.084,rise-.008,.096],.038)
                if not back:
                    for j in range(5):
                        roll('oak',[dir*.058,-rise*.42+j*.068,-.085],[.108,.006,.005],0)
                    roll('seam',[dir*(w*.5-.09),.001,-.091],[.005,rise-.031,.005],0)
                pad('seam',[x+dir*(w*.5-.092),y+.001,seat-.071],[.004,.004,.261],0)
            top=rear+m@[0.,rise*.53,0.]
            for dir in (-1,1):
                u=top+[dir*.078,0.,0.]
                rod('metal',u,u+[0.,.105,0.],.008)
            pad('leather',top+[0.,.133,.013],[.296,.202,.128],.049,m)
            pad('oak',top+[0.,.134,-.048],[.269,.169,.049],.021,m)
            if not back:
                pad('rubber',[x-sign*.265,y-.025,seat+.057],[.035,.111,.048],.011)
                pad('redLed',[x-sign*.265,y+.033,seat+.057],[.027,.009,.032],.003)
                # Seat belt reel by B pillar, outside the shoulder line.
                anchor=np.array([sign*(r['width']*.5-.204),y+.568,s['door']['tip'][2]+.034])
                pad('ink',anchor,[.054,.094,.063],.019)
                rod('belt',anchor,anchor+[-sign*.024,-.589,.005],.015,6)
    # Central tunnel, storage lid, dial, cup holders, pedals and tray.
    pad('vinyl',[0.,floor+.075,.002],[.248,.155,1.505],.036)
    pad('leather',[0.,h-.041,.035],[.241,.152,.413],.032)
    pad('oak',[0.,h+.039,.053],[.231,.065,.37],.026)
    pad('graphite',[0.,h-.052,-.4],[.24,.14,.453],.024)
    pad('metal',[0.,h+.016,-.398],[.211,.009,.395],.004)
    pad('piano',[0.,h+.022,-.398],[.202,.009,.385],.004)
    for x in (-.053,.053):
        rod('ink',[x,h+.02,-.274],[x,h+.031,-.274],.043,16)
        t.ring(body,'stripe',np.array([x,h+.033,-.274]),angle(0,-pi*.5),.042,.004,16,5)
    pad('leather',[-.039,h+.062,-.441],[.075,.099,.132],.026)
    pad('metal',[-.039,h+.11,-.441],[.063,.016,.114],.007)
    pad('graphite',[-.039,h+.119,-.441],[.057,.015,.101],.007)
    rod('metal',[.05,h+.02,-.424],[.05,h+.054,-.424],.027,16)
    rod('piano',[.05,h+.053,-.424],[.05,h+.06,-.424],.024,16)
    for x,w in ((side-.117,.093),(side+.122,.069)):
        pad('metal',[x,floor+.073,z-.721],[w,.136,.036],.006,angle(0,-.36))
        for j in (-1,0,1):pad('rubber',[x+j*w*.28,floor+.078,z-.701],[.01,.114,.008],0,angle(0,-.36))


def wheel(t,s):
    # 338 mm grip circle, local Z axis points towards the driver's chest.
    a=np.array(s['steeringAxis'])
    p=np.array(s['steeringPivot'])
    m=orient(a)
    role='steering'
    at=lambda x,y,z:p+m@[x,y,z]
    def pad(key,offset,size,r=.007,tilt=0.):
        t.pad(role,key,at(*offset),size,r,m@angle(2,tilt))
    t.ring(role,'leather',p,m,.169,.0175,48,10)
    t.ring(role,'stripe',at(0.,0.,.006),m,.154,.004,44,6)
    for side in (-1,1):
        theta=0. if side>0 else pi
        t.ring(role,'rubber',p,m,.168,.021,12,8,theta-.287,theta+.287)
        pad('metal',[side*.108,-.016,.001],[.13,.069,.024],.011,side*.15)
        pad('graphite',[side*.111,-.011,.016],[.091,.053,.022],.009,side*.15)
        for y in (-.013,.0,.013):
            pad('stripe',[side*.105,y-.01,.028],[.032,.012,.009],.003,side*.15)
        pad('silver',[side*.106,-.01,.033],[.024,.005,.003],0)
        pad('metal',[side*.027,-.108,-.001],[.022,.125,.018],.008,side*.248)
    pad('graphite',[0.,-.01,.001],[.164,.146,.066],.028)
    pad('leather',[0.,-.01,.026],[.156,.129,.037],.017)
    pad('metal',[0.,-.011,.046],[.048,.008,.005],.002)
    t.ring(role,'amber',p,m,.169,.0182,4,8,pi*.5-.039,pi*.5+.039)
    # The fixed hub and stalks are independent of rim rotation.
    t.rod('cockpit','graphite',at(0.,0.,-.016),at(0.,0.,-.295),.049,16)
    for side in (-1,1):
        t.rod('cockpit','rubber',at(0.,0.,-.103),at(side*.156,.026,-.114),.011)
        t.rod('cockpit','graphite',at(side*.143,.023,-.112),at(side*.198,.032,-.112),.017,10)


def dashboard(t,r,s):
    # Dashboard bulkhead blocks the backs of the headlamps and arches.
    x,y,z=s['steeringPivot']
    sx,sy,sz=s['seat']
    q=np.array(s['dashboard']['center'])
    w,h=s['dashboard']['size']
    m=orient(s['dashboard']['normal'])
    width=r['width']*.5
    cap=min(t0[2] for t0 in r['sections'] if .74<t0[0]<.889)
    top=cap-.062
    role='cockpit'
    def pad(key,c,dim,rad=.009,rot=None,group=role):t.pad(group,key,c,dim,rad,rot)
    def frame(key,ds,size,rad=.003,group=role):
        pad(key,q+m@ds,size,rad,m,group)
    pad('graphite',[0.,(top+.258)*.5,-.912],[width*1.778,top-.236,.445],.058)
    pad('rubber',[0.,top,-.926],[width*1.734,.112,.543],.049)
    pad('graphite',[0.,top+.008,-1.136],[width*1.667,.126,.248],.026,angle(0,.147))
    pad('ink',[0.,top-.147,-1.181],[width*1.61,.312,.182],.018)
    pad('vinyl',[0.,top-.138,-.746],[width*1.702,.181,.228],.038)
    pad('metal',[0.,top-.084,-.624],[width*1.663,.016,.023],.007)
    pad('oak',[.428,top-.158,-.628],[.462,.092,.026],.012)
    pad('ink',[.39,top-.267,-.641],[.391,.014,.02],0)
    pad('stripe',[.38,top-.267,-.627],[.14,.019,.012],.003)
    for sign in (-1,1):
        for i in (.444,.487,.528):
            pad('ink',[sign*i,top+.056,-1.023],[.032,.005,.059],0)
        vx=sign*(width-.231)
        pad('metal',[vx,top-.059,-.648],[.138,.118,.046],.017)
        pad('ink',[vx,top-.059,-.627],[.122,.102,.028],.01)
        for k in range(5):pad('stripe',[vx,top-.095+k*.018,-.612],[.11,.008,.021],0)
        pad('silver',[vx,top-.059,-.597],[.046,.012,.013],.003)
    # A small instrument cowl, two analogue arc scales and a moving speed
    # readout on a separate display, always to the right of the wheel rim.
    panel=np.array([x,y-.011,z-.177])
    dm=orient([0.,.547,1.])
    pad('graphite',panel,[.358,.162,.073],.029,dm)
    pad('piano',panel+dm@[0.,0.,.038],[.326,.131,.016],.007,dm)
    for side in (-1,1):
        c=panel+dm@[side*.093,.002,.047]
        t.ring(role,'metal',c,dm,.052,.004,24,6)
        t.ring('instruments','tick',c+dm[:,2]*.002,dm,.045,.0018,18,4,-.61,3.77)
        for a in np.linspace(-.55,3.68,13):
            d=dm@[cos(a),sin(a),.041]
            t.rod('instruments','tick',c+d*.039,c+d*.045,.001,4)
        end=dm@([.032,.018,.005] if side>0 else [-.027,-.012,.005])
        t.rod('instruments','indicator',c+dm[:,2]*.004,c+end,.002,5)
    frame('metal',[0.,0.,-.037],[w+.042,h+.043,.061],.014)
    frame('piano',[0.,0.,-.012],[w+.034,h+.038,.019],.008)
    frame('lcd',[0.,0.,-.003],[w+.004,h+.004,.005],0)
    frame('rubber',[0.,-.132,-.055],[w+.029,.14,.107],.027)
    frame('metal',[0.,-.093,0.],[w+.018,.036,.017],.005)
    for j in range(3):
        frame('ink',[0.,-.103+j*.011,.008],[w+.007,.007,.007],0)
    frame('redLed',[0.,-.094,.013],[.023,.024,.012],.004)
    for x0 in (-.079,.079):
        t.rod(role,'metal',*circle(q+m@[x0,-.151,.007],m,.027,.024),16)
        t.rod(role,'piano',*circle(q+m@[x0,-.151,.021],m,.023,.007),16)
        frame('tick',[x0,-.14,.025],[.002,.011,.001],0,'instruments')
    frame('ink',[0.,-.15,.004],[.082,.052,.014],.006)
    for k in range(4):
        frame('tick',[(k-1.5)*.015,-.15,.013],[.008,.002+.003*k,.004],0,'instruments')
    # A centrally mounted mirror, with no external texture or branding.
    top=r['height']-.133
    t.rod(role,'leather',[0.,top+.075,-.37],[0.,top-.03,-.36],.013)
    pad('graphite',[0.,top-.03,-.331],[.247,.074,.042],.017,angle(1,-.175))
    pad('mirror',[0.,top-.03,-.311],[.231,.057,.016],.007,angle(1,-.175))
    pad('leather',[0.,s['seat'][1]+.132,1.52],[1.321,.079,.434],.031)
