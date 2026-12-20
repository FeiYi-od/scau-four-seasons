# SPDX-License-Identifier: MIT
"""Shared building details. Profiles, caps, glass, ramps, seats and repeatable furniture."""
from mesh import *

IVORY='f3f0e6'
INK='283339'
OAK='bf8454'
BRASS='dba654'
ASH='c3bbaa'
SILVER='929d9b'
TEAL='165354'
WHITE='f7f5ee'
WARM='ffefcc'

def glazing(s,x,y,z,width,height,pitch=1.4,frame=INK,glass='8bc7cb',depth=.068,hit=True):
    s.box(x,y,z,width,.021,height,glass,'pane','shell' if hit else None)
    div=max(1,round(width/pitch))
    for k in range(div+1):s.box(x-width/2+k*(width/div),y,z,depth,depth+.019,height,frame,'metal')
    for dz in (-1,1):s.box(x,y,z+dz*(height-.06)*.5,width,.08,.06,frame,'metal')

def slats(s,x,y,z,width,height,step=.15,blade=.036,depth=.07,color='bf8759',m='wood',angle=0):
    n=max(1,round(width/step))
    for i in range(n):s.box(x+width*((i+.5)/n-.5),y,z,blade,depth,height,color,m,rot=angle)

def skirting(s,x,y,z,w,h,base='61584b'):
    s.box(x,y,z+.06,w,.055,.12,base,'wood')
    s.box(x,y,z+h-.06,w,.1,.12,'ddd5bf')

def tile_lines(s,x,y,z,w,d,pitch=1.,color='a29988'):
    # Shallow grout, no overlapping coplanar quads or extra contacts.
    for i in range(1,max(1,round(w/pitch))):
        a=x+w*(i/round(w/pitch)-.5)
        s.quad([[a-.004,y-d/2,z+.003],[a+.004,y-d/2,z+.003],[a+.004,y+d/2,z+.003],[a-.004,y+d/2,z+.003]],color)
    for i in range(1,max(1,round(d/pitch))):
        b=y+d*(i/round(d/pitch)-.5)
        s.quad([[x-w/2,b-.004,z+.003],[x+w/2,b-.004,z+.003],[x+w/2,b+.004,z+.003],[x-w/2,b+.004,z+.003]],color)

def guard(s,a,b,h=1.04,c='424d4e',cap=OAK,rods=2):
    p,q=np.array(a),np.array(b)
    s.bar(p+[0,0,h],q+[0,0,h],.078,.063,cap,'wood')
    n=max(1,int(np.ceil(np.linalg.norm(p-q)/1.48)))
    for v in np.linspace(p,q,n+1):s.box(*list(v+[0,0,h*.5]),.054,.054,h,c,'metal')
    for j in range(1,rods+1):
        y=.09+(h-.22)*j/(rods+1)
        s.bar(p+[0,0,y],q+[0,0,y],.028,.035,c)
    # Continuous barrier under the horizontal cap, matching the raked handrail.
    s.quad([p,q,q+[0,0,h],p+[0,0,h]],None,hit='shell')

def rake(s,x,y,w,d,low,high,t=.18,c='b1a89b',joints=0,solid=True,draw=True):
    top=np.array([[x-w/2,y,low],[x+w/2,y,low],[x+w/2,y+d,high],[x-w/2,y+d,high]])
    if solid:s.quad(top,None,hit='floor')
    if not draw:return
    s.quad(top,c,'stone')
    bottom=top-[0,0,t]
    s.quad(bottom[::-1],c,'stone')
    for i in range(4):
        j=(i+1)%4
        s.quad([bottom[i],bottom[j],top[j],top[i]],c,'stone','shell' if solid else None)
    for r in range(1,joints):
        a=np.array([x,y+d*r/joints,low+(high-low)*r/joints+.004])
        s.box(*a,w,.012,.004,'665e58')

def flight(s,x,y,w,d,z0,z1,n=None,col='cec8bc',rails=(1,-1),solid=False,cap=OAK):
    if z1<=z0:raise ValueError('Stairs need a rise')
    n=n or max(1,round((z1-z0)/.16))
    run=d/n;rise=(z1-z0)/n
    # Visible nosings follow the same run and rise as the continuous walk surface.
    rake(s,x,y,w,d,z0,z1,.235,'a9a395',solid=True)
    for j in range(n):
        z=z0+(j+1)*rise
        sy=y+(j+.5)*run
        h=z-z0+.19 if solid else rise+.065
        s.box(x,sy,z-h*.5,w,run,h,col,'stone')
        s.box(x,sy-run*.5+.036,z+.004,w-.06,.033,.009,'7c7064','metal')
    for side in rails:
        a=x+side*(w/2-.058)
        guard(s,[a,y,z0+rise],[a,y+d,z1+.01],.993,cap=cap)
    if solid:
        for side in (-1,1):
            a=x+side*w*.5
            s.quad([[a,y,z0-.2],[a,y+d,z0-.2],[a,y+d,z1],[a,y,z0]],None,hit='shell')

def linked(s,kind,build,reach=56):s.site.place(s,kind,build,reach)
def chair(s,key,style='black'):
    def make(q):
        # Curved back, dish seat, splayed legs and underside rail.
        shell,leg,metal={
            'black':('424945','242a2e',True),'ash':('9d9b94','bd8d5e',False),
            'moss':('546d65','a8784d',False),'rust':('ac644e','542e26',False),
            'light':('dfaf70','a97644',False),'cream':('ddd4bd','b69967',False)
        }[style]
        for a in (-1,1):
            for b in (-1,1):
                q.bar([a*.203,b*.194,.012],[a*.151,b*.158,.432],.033,.035,leg,'metal' if metal else 'wood')
            q.bar([a*.17,.163,.385],[a*.19,.25,.825],.029,.035,leg,'metal' if metal else 'wood')
        q.box(0,0,.397,.413,.338,.044,leg,'wood')
        q.box(0,0,.435,.458,.43,.047,shell)
        if style=='light':
            q.bar([0,.195,.451],[0,.263,.789],.04,.058,leg,'wood')
        for j in range(-2,3):
            x=j*.09
            y=.254-x*x*.94
            q.box(x,y,.762,.096,.039,.088 if style=='light'else .218,shell,rot=-x*1.65)
        q.box(0,-.209,.438,.428,.035,.039,shell)
    linked(s,'chair-'+style,make,48)
    s.site.bench(s,key,.46,.43,.458)

def meal_table(q,w=1.48,d=.8,top='e0bb81',leg='5a5045',mode='four'):
    q.box(0,0,.739,w,d,.055,top,'wood')
    q.box(0,0,.691,w-.08,d-.064,.045,'866647','wood')
    for x in ([-.36*w,.36*w] if mode!='pedestal' else [0]):
        if mode=='four':
            for z in (-1,1):q.box(x,z*d*.392,.354,.055,.7*.088,.704,leg,'metal')
        else:
            q.box(x,0,.354,.081,.11,.704,leg,'metal')
            q.box(x,0,.029,.56 if mode=='pedestal'else .1,d*.91,.052,leg,'metal')
    q.box(0,0,.39,w-.034,d-.024,.78,None,hit='shell')

def documents(q):
    q.box(0,.008,.025,.36,.225,.05,'265852','wood')
    q.box(.009,.008,.025,.354,.211,.03,'e6dfce')
    q.box(.029,.017,.063,.28,.21,.02,'eab653',rot=.18)
    q.box(.027,.012,.075,.25,.2,.004,'fff9e6',rot=.18)
    q.box(.06,.05,.082,.185,.012,.011,'293438',rot=.5)
    q.pole(-.318,.01,0,.039,.143,'f1e8d5',n=9,top=.05)
    q.pole(-.318,.01,.141,.041,.004,'5b3527',n=9)

def planter(q):
    q.pole(0,0,0,.192,.404,'e1dac8','paint',n=10,top=.26)
    q.pole(0,0,.385,.265,.044,'c5bba5','paint',n=10)
    q.pole(0,0,.427,.234,.01,'514539','soil',n=10)
    for i in range(13):
        a=i*2.4
        scope=q.at(0,0,.43,a)
        z=.19+.09*(i%6)
        width=.058+.03*(i%3);v=.39-.04*(i%4)
        c=('337147','477e4b','589747','26674a','719c51')[i%5]
        center=[0,v*.62,z];tip=[0,v,z*(1.32 if i%2 else .88)]
        for side in (-1,1):
            scope.quad([[0,0,0],[width*side,v*.54,z*.855],tip,center],c)
        scope.bar([0,0,0],center,.008,.009,'9aab52','paint')

def bookrack(q,w=1.42):
    q.box(0,.132,1.031,w,.04,2.06,'795644','wood')
    for i in (-1,1):q.box((w-.04)/2*i,0,1.032,.04,.36,2.064,'c69160','wood')
    palette=['4a736a','cba348','a04a40','234463','dcc8a1','efdfba','5c9480']
    for j in range(6):
        z=.095+.387*j
        q.box(0,0,z,w-.06,.338,.036,'d8a97b','wood')
        if j==5:break
        for k in range(8 if j%2 else 11):
            h=.204+.037*((k*5+j)%4)
            x=-w/2+.105+k*.109
            q.box(x,-.035,z+.019+h/2,.093,.205,h,palette[(j*3+k*2)%7])
            if k%3==1:q.box(x,-.139,z+.064,.085,.005,.015,IVORY)
    q.box(0,0,1.02,w,.332,2.04,None,hit='shell')

def bench(s,key,w=2,count=3,base='d7d2c5',seat='be8f60'):
    s.box(0,0,.211,w-.14,.42,.408,base,'stone')
    for j in range(4):s.box(0,(j-1.5)*.124,.433,w,.114,.065,seat,'wood')
    s.site.bench(s,key,w,.485,.465,count)
