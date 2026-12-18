# SPDX-License-Identifier: GPL-3.0-only

# Instances of a branching tree, a clump of bamboo and a feather palm.
plantings=[]
def plant(kind,x,y,z,h,r,angle=0):
    plantings.append((kind,(x,y+getattr(K,'east_offset',0),z),(r,r,h),angle))
def leaves(a,b,width,rng):
    a,b=Vector(a),Vector(b)
    t=rng.random()*pi
    d=Vector((cos(t),sin(t),rng.uniform(-.3,.3)))*width
    p=a.lerp(b,.47)
    m=rng.choice(['foliage','foliage_lt','leaf_olive','leaf_teal'])
    K.face(T,[tuple(v) for v in (a,p+d,b,p-d)],m)
MAT_SPEC['leaf_olive']=dict(kind='plain',c='667339',rough=.68)
MAT_SPEC['leaf_teal']=dict(kind='plain',c='244832',rough=.78)
def tree():
    rng=random.Random(916)
    K.cyl(T,0,0,0,.157,5.3,'bark',12,r_top=.085)
    for i in range(22):
        t=i*2.4
        p=Vector((0,0,rng.uniform(3.25,5.2)))
        r=rng.uniform(.87,2.45)
        q=Vector((r*cos(t),r*sin(t),rng.uniform(6.9,8.37)-r*.44))
        mid=p.lerp(q,.51)+Vector((0,0,.41))
        pipe(p,mid,.046,'bark',T,6)
        pipe(mid,q,.023,'bark',T,5)
        for j in range(12):
            tt=rng.random()*pi*2
            v=q+Vector((.74*cos(tt),.74*sin(tt),rng.uniform(-.6,.9)))
            pipe(q,v,.01,'bark',T,4)
            for k in range(60):
                a=v+Vector((rng.gauss(0,.29),rng.gauss(0,.29),rng.gauss(0,.22)))
                tt=rng.random()*pi*2
                leaves(a,a+Vector((.26*cos(tt),.26*sin(tt),rng.uniform(-.27,.16))),.092,rng)
def palm():
    rng=random.Random(18)
    for j in range(5):
        t=2.4*j
        p=Vector((cos(t)*.31,sin(t)*.31,0))
        q=Vector((cos(t)*.74,sin(t)*.74,rng.uniform(4.35,7)))
        pipe(p,q,.056,'bark',T,9)
        for k in range(18):
            phi=t+k*2.4
            out=Vector((cos(phi),sin(phi),0))
            cross=Vector((-sin(phi),cos(phi),0))
            def pt(u):return q+out*(1.86*u)+Vector((0,0,(3.1-k*.158)*u-2.1*u*u))
            for i in range(6):pipe(pt(i/6),pt((i+1)/6),.012,'leaf_olive',T,4)
            for i in range(24):
                u=.1+.9*i/24
                for sg in [-1,1]:
                    a=pt(u)
                    leaves(a,a+cross*(sg*.48*sin(pi*u)**.6)+out*.24-Vector((0,0,.28)),.044,rng)
def bamboo():
    rng=random.Random(916)
    for i in range(28):
        t=i*2.4
        p=Vector((.41*cos(t),.41*sin(t),0))
        q=Vector((1.5*cos(t),1.5*sin(t),rng.uniform(3.4,6.1)))
        pipe(p,q,.018,'leaf_olive',T,5)
        for j in range(12):
            a=p.lerp(q,rng.uniform(.42,1))
            tt=rng.random()*2*pi
            v=a+Vector((.58*cos(tt),.58*sin(tt),.34))
            pipe(a,v,.009,'leaf_olive',T,4)
            for k in range(21):
                tt=rng.random()*2*pi
                b=v+Vector((.43*cos(tt),.43*sin(tt),rng.uniform(-.55,.13)))
                leaves(a.lerp(v,rng.uniform(.4,1)),b,.052,rng)
for kind,fn in [('乔木',tree),('散尾葵',palm),('竹丛',bamboo)]:
    NO_BEVEL.add(kind)
    with K.tag(kind,zone='场地',layer='场地'):fn()
for x in (20.3,26.4,32.5):
    for y in (19.35,25.55):plant('乔木',x,y,.396-2.4,2.37+.26*cos(x+y),.39+.033*sin(x),x+y)
for x,y in [(76.19,18.19),(78.32,17.86),(79.99,18.41),(76.58,20.74),(78.97,20.98),(79.84,22.42),(77.88,22.06)]:
    plant('竹丛',x,y,.06,.61+.07*cos(x*y),.468,x)
for x in [46.47,63.03]:
    plant('散尾葵',x,41.22 if x>50 else 41.87,.13,.93,.56,x)
    for y in ((40.42,40.97,41.6) if x>50 else (40.74,41.24,42.44)):plant('竹丛',x,y,.14,.17,.51,y)
for x,y in [(87.89,6.51),(88.9,14.15),(100.5,48.29),(96.9,46.3),(94.58,47.73),(91.65,49.12),(104.94,16.37),(89.83,16.52)]:
    plant('乔木',x,y,-.48,1.43,.97,x)
for x,y in ((82.78,16.31),(83.44,18.27)):
    plant('竹丛',x,y,-.39,1.14,.82,x)
for x,y in ((86.41,17.79),(87.07,19.03),(87.9,12.65),(89.81,10.74)):
    plant('乔木',x,y,-.41,1.42+.28*sin(y),1.15,x)
    plant('竹丛',x,y,-.42,1.15,.67,x)
for x,y in [(103.12,21.56),(101.91,23.46),(101.5,20.68),(99.55,21.96),(96.18,21.07),(91.62,19.67),(94,18.05),(96,16.8),(98.5,17.85),(90,20.18),(91.21,14.4),(94.19,12.47)]:
    plant('乔木',x,y,-.48,1.68+.25*sin(y),1.18,x)
    plant('竹丛',x-.3,y-.7,-.48,.94,.82,x)
for x,y in [(1,53),(21,54),(31,54),(35,56),(82,54.8),(85,55),(87,48),(106,16.8),(112,16.1),(132,56),(122.6,23.51),(132.1,51.7),(108,10),(103,9),(-10,2),(-9,2.2),(-8,39),(8,-6),(25,-6),(41,-6),(63,-6),(77,-6),(93,-6),(134,50),(131,7)]:
    plant('乔木',x,y,-2.90 if x<0 and 4<y<42 else -.5,1.28+.52*cos(x+y),1.07,x)
for x,y in [(63.19,-6.48),(66.51,-5.8),(69.75,-6.16),(97.74,47.89),(95.15,48.6),(101.7,24.51),(100.11,24.68),(85.8,17.58)]:
    plant('竹丛',x,y,-.49,1.44,.91,x)
plant('乔木',117.91,22.49,-.31,1.85,.74,1.4)
for j in range(10):
    plant('乔木',-24.7-3.1*sin(j),13+3.25*j,-.5,1.34+.3*sin(j),1.09,j)
    plant('竹丛',-23.87-1.12*cos(j),13+3.25*j,-.5,.52,.78,j)
for x,y in ((82.17,-5.57),(86.21,-5.23)):
    plant('乔木',x,y,-.41,1.69+.14*cos(y),.84,x)
plant('乔木',-7.21,29.4,-2.877,1.85,1.07,2.66)
plant('散尾葵',-2.2,2.47,-2.875,1.5,1.34,5)
plant('乔木',104.82,19.81,-.47,1.65,.92,4)
plant('乔木',89.17,52.41,-.48,1.37,.9,1)
plant('散尾葵',88.6,48.25,-.48,1.37,.78,0)
plant('散尾葵',100.63,18.02,-.47,1.13,.84,0)
plant('竹丛',104.1,44.21,-.47,.8,.66,1)
for x in (102,105,108,110):
    plant('散尾葵',x,12.6,-.47,.49+.14*sin(x),.76,x)
    plant('竹丛',x,12.9,-.45,.26,.85,x)
for x,y in [(136,52.3),(110,57.32),(132.4,57.6),(111,8.8),(114,10.31),(125,13)]:
    plant('乔木',x,y,-.5,1.95,1.45,y)
for x in range(-20,140,7):
    for y in (-22,81):
        plant('乔木',x+1.4*cos(x),y+8*sin(x),-.5,1.16+.32*cos(x+y),1.53+.31*sin(x),x+y)
for x in (-19,145):
    for y in range(-18,73,6):
        plant('乔木',x+cos(y)*2,y,-2.9 if x<0 and 4<y<42 else -.5,1.45+.28*sin(y),1.45,y)
def place_garden(obs):
    originals={}
    for k,p,scale,angle in plantings:
        if k not in originals:
            orig=next(o for o in obs if o.name=='场地_场地_'+k)
            originals[k]=(orig,orig.location.copy())
            o=orig
        else:
            orig,center=originals[k]
            o=orig.copy()
            orig.users_collection[0].objects.link(o)
        center=originals[k][1]
        o.scale=scale
        o.rotation_euler.z=angle
        offset=o.rotation_euler.to_matrix()@Vector([center[i]*scale[i] for i in range(3)])
        o.location=Vector(p)+offset
