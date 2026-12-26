# SPDX-License-Identifier: GPL-3.0-only
"""Walkable upper-deck spaces, purely illustrative, no crew. Dimensions in metres."""
import parts as p
from parts import B,tx,ty,tz,pipe,tube,pi,cos,sin,np
import bpy as b
# door centres reserve a full transverse aisle through each room
rooms=[(-10,'Forward',-8.41,'前部机务间'),(8,'Dynamo',10.52,'配电间'),(22,'Stores',22.61,'备品间'),(32,'Aft',32.08,'后部值班室')]
def house(x,z,l,w,h,top=True):
 _,tag,door,title=min(rooms,key=lambda q:abs(q[0]-x))
 a=x-l/2;c=x+l/2;r=w/2
 for t in (-1,1):
  # port and starboard bulkheads with a sill, lintel and recessed door track
  y=t*r;u=door-.51;v=door+.51
  for m,n in ((a,u),(v,c)):
   B((m+n)/2,y,z+h/2,n-m,.09,h,0)
   for line in [.45,.61]:tx((m+n)/2,y+.099*t,z+line,n-m-.056,.043,1,10)
  B(door,y,z+.049,1.023,.094,.098,1)
  B(door,y,z+(h+1.806)*.5,1.022,.094,h-1.806,1)
  B(door,y,z+1.801,1.11,.197,.069,6)
  B(door,y,z+.084,1.11,.197,.052,6)
  for off in (-.51,.51):B(door+off,y,z+.945,.07,.168,1.728,6)
  for xx in np.arange(a+.195,c-.08,.929):
   if abs(xx-door)>.56:B(xx,y+t*.054,z+h/2,.046,.028,h-.16,15)
  for xx in np.linspace(a+.79,c-.79,max(3,round(l/1.64))):
   if abs(xx-door)<.9:continue
   for side in [1,-1]:
    ty(xx,y+.064*t*side,z+1.374,.046,.19,6,20);ty(xx,y+.084*t*side,z+1.374,.025,.148,9,24)
   B(xx,y+.091*t,z+1.606,.49,.166,.042,1)
  bx=door+.513*(-1 if c-door<1.86 else 1)
  for ht in [.15,1.766]:
   B(bx,y-.149*t,z+ht,2.143,.086,.054,4)
  # isolated glTF node with its own local geometry and travel in metres
  store=p.buf
  p.start('Shell_Slide_'+tag+('_P' if t<0 else '_S'))
  B(0,0,.81,1.023,.054,1.631,15,.087)
  B(0,-.033*t,.81,.93,.027,1.55,0,.07)
  for side in [-1,1]:
   ty(0,side*.042,1.27,.078,.17,1,32);ty(0,side*.087,1.27,.023,.122,9,24)
   for k in range(10):ty(.144*cos(pi*k/5),side*.092,1.27+.144*sin(pi*k/5),.023,.012,6,6)
   g=-.341 if bx>door else .341
   for hh in [.662,.9]:ty(g,side*.096,hh,.119,.022,7,10)
   tz(g,side*.155,.781,.266,.023,7,12)
   for hh in (.26,.37,.48):B(0,side*.043,hh,.542,.019,.025,1)
  ob=p.done();p.buf=store
  ob.location=(door,y-.174*t,z+.124)
  ob['travelX']=1.034 if bx>door else -1.034
  ob['zoneName']=title
  # a lifebuoy secured where it clears the door
  xx=a+.97
  if abs(xx-door)>1.15:
   from vessel import ring
   ring((xx,y+.198*t,z+1.06),.302,1,12,.074,24)
   for k in range(4):
    q=pi*k*.5
    tube((xx+.302*cos(q)-.063*sin(q),y+.198*t,z+1.06+.302*sin(q)+.063*cos(q)),(xx+.302*cos(q)+.063*sin(q),y+.198*t,z+1.06+.302*sin(q)-.063*cos(q)),.078,8,8)
 for xx in [a,c]:B(xx,0,z+h/2,.101,w,h,0)
 B(x,0,z+.019,l,w,.032,17)
 B(x,0,z+h-.066,l+.14,w+.16,.084,1)
 if top:B(x,0,z+h,l+.34,w+.43,.123,17)
 for xx in np.arange(a+.31,c-.18,.79):
  B(xx,0,z+.036,.015,w-.17,.009,6)
  B(xx,0,z+h-.117,.064,w-.09,.059,0)
 for xx in np.linspace(a+1.082,c-1.16,3):
  B(xx,0,z+h-.14,.243,.886,.08,1,.03)
  B(xx,0,z+h-.176,.152,.81,.042,8)
 for t in (-1,1):
  tx(x,t*(r-.371),z+h-.136,l-.15,.048,7,12)
  for xx in np.arange(a+.61,c,.933):tx(xx,t*(r-.371),z+h-.136,.049,.065,6,12)
 if tag in ['Forward','Dynamo']:
  for j in (-1,1):
   y=j*.827
   for i in range(4):
    xx=a+.76+i*.97
    B(xx,y,z+.214,.914,.831,.378,1,.064)
    if tag=='Forward':
     for radius,ht,length,m in [(.371,.491,.884,26),(.258,1.29,.746,6),(.198,1.546,.71,1)]:
      tx(xx,y,z+ht,length,radius,m,18)
     for k in range(4):tx(xx-.304+k*.205,y,z+.49,.053,.392,1,18)
     for dy in (-.119,0,.119):
      pipe([(xx,y+dy,z+.48),(xx+.19,y+dy,z+1.16),(xx,y+dy,z+1.42)],.043,7,10)
    else:
     B(xx,y,z+.934,.91,.805,1.361,26,.039)
     B(xx,y-.415*j,z+.99,.822,.044,1.119,15,.028)
     for dy in (-.167,.167):
      ty(xx+dy,y-.455*j,z+1.264,.056,.129,1,24)
      ty(xx+dy,y-.492*j,z+1.264,.025,.102,8,24)
      tube((xx+dy,y-.51*j,z+1.264),(xx+dy+.044,y-.51*j,z+1.33),.007,10,6)
     for k in range(4):
      ty(xx-.241+.161*k,y-.481*j,z+.891,.107,.054,12 if k==1 else 4,12)
      B(xx,y-.457*j,z+.52+.063*k,.59,.046,.018,1)
  for j in [-1,1]:
   y=j*.657
   pipe([(a+.332,y,z+.18),(a+.332,y,z+h-.292),(door-1.104,y,z+h-.292),(door-1.104,y,z+.374)],.092,7)
 elif tag=='Stores':
  for j in [-1,1]:
   y=j*.935
   for xx in [a+.38,a+2.36]:
    for dy in [-.319,.319]:tz(xx,y+dy,z+.84,1.59,.031,6)
   for k in range(4):
    B(a+1.37,y,z+.23+k*.412,2.11,.776,.042,0)
    for i in range(3):
     xx=a+.71+i*.651
     B(xx,y,z+.42+k*.41,.603,.573,.319,14 if i!=1 else 26,.032)
     for bnd in [-.173,.173]:B(xx+bnd,y,z+.42+k*.41,.029,.583,.327,1)
 else:
  # Folded berths, lockers and workbench
  for j in [-1,1]:
   y=j*1.76
   for i in [0,1]:
    for k in [0,1]:
     xx=a+1.3+i*2.12;ht=z+.397+k*.693
     B(xx,y,ht,1.951,.731,.097,1,.044)
     B(xx,y,ht+.118,1.91,.71,.167,24,.067)
     B(xx-.723,y,ht+.243,.416,.614,.098,8,.044)
     B(xx+.538,y,ht+.218,.673,.724,.066,26,.023)
     for t in [-1,1]:tz(xx+t*.973,y-j*.363,z+.716,1.367,.026,6)
   for xx in np.arange(c-3.18,c-.34,.611):
    B(xx,y,z+.824,.596,.712,1.572,1,.062)
    B(xx,y-.37*j,z+.824,.529,.044,1.492,15,.032)
    for k in range(5):B(xx,y-.401*j,z+1.122+k*.066,.305,.044,.016,1)
    tz(xx+.173,y-.42*j,z+.838,.166,.026,7)
  B(c-.77,0,z+.752,.89,2.12,.061,14,.019)
  for t in [-1,1]:B(c-.77,t*.807,z+.376,.653,.369,.749,1)
  B(c-.81,0,z+.787,.592,.827,.009,8)
