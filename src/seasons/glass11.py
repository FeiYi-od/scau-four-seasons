# SPDX-License-Identifier: GPL-3.0-only
"""Administrative hall south facade. Dimensions in local metres.
Invoke once after wear.apply(common). The spaces behind the apertures
are daylight and parallax studies, not a survey of individual offices.
"""
import bpy, bmesh
from math import pi,sin,cos
from random import Random
import architecture as ar

# A continuous masonry pier separates each of the two types of bay.
WINGS=((6.917,30.359,-7.633,7,33.628,1.22),(24.29,39.361,-12.436,4,26.367,.93))
FILM='分片净玻';COATING='中庭镀膜';GRAY='续接明框';CHROME='铝合金外饰'
DARK='密封条';BACK='窗后隔断';LOUVER='格栅背衬';BRONZE='烟灰铝板'
def _materials():
    ar.palette.update({
      GRAY:('34515C',.285,.44,''),CHROME:('C7C7B8',.39,.37,''),DARK:('232728',.61,.04,''),
      BACK:('C3B9AA',.87,0,''),LOUVER:('373736',.63,.08,''),BRONZE:('786967',.465,.27,''),
      '浅烟灰铝板':('8D8081',.44,.24,''),'褶边冷帘':('BCD4DE',.86,0,''),
      '褶边粉帘':('CEC3B7',.86,0,''),'褶边白帘':('E2E5DE',.89,0,''),
      '褶边灰帘':('7C979D',.85,0,''),'隔断木门':('7A553B',.58,0,''),
      '柜面书蓝':('275B7C',.62,0,''),'柜面黄褐':('977B4A',.65,0,''),
      '内窗暗灰':('4E5F62',.46,.14,'')})
    # Each pane has measured-space warping, an island-indexed thin film,
    # angle-dependent reflectance and a small rain-trace roughness term.
    from wear import Layer
    for key,trans,reflection,coat in (
        (FILM,'F4FCFB','ECF6F6',.017),
        (COATING,'EBF6F8','DEF1F8',.064)):
        mat=bpy.data.materials.new('五山 | '+key)
        mat.use_nodes=True;mat.node_tree.nodes.clear()
        mat.diffuse_color=ar.rgb('566E74')
        out=mat.node_tree.nodes.new('ShaderNodeOutputMaterial')
        out.location=(-1250,-740)
        r=Layer(mat)
        seed=r.geo['Random Per Island']
        dust=r.remap(r.noise((9.,9.,1.8),2.7,2,'竖向水渍'),.39,.76,.0,.105,3)
        small=r.calc('MULTIPLY_ADD',4,seed,.027,coat)
        fres=r.node('Fresnel',4,'空气与钠钙玻璃')
        fres.inputs['IOR'].default_value=1.516
        fac=r.calc('MULTIPLY_ADD',6,r.calc('SUBTRACT',5,1.,small),fres.outputs[0],small)
        tr=r.node('BsdfTransparent',7,'薄玻璃透射')
        tr.inputs[0].default_value=ar.rgb(trans)
        r.coat('A5A2A0',dust,5,'水印吸收',tr.inputs[0])
        gloss=r.node('BsdfAnisotropic',7,'玻璃反射')
        gloss.inputs['Color'].default_value=ar.rgb(reflection)
        r.link(r.calc('MULTIPLY_ADD',5,dust,.8,.036),gloss.inputs['Roughness'])
        mix=r.node('MixShader',8,'分片反射率')
        r.link(fac,mix.inputs[0]);r.link(tr.outputs[0],mix.inputs[1]);r.link(gloss.outputs[0],mix.inputs[2])
        out.location=(mix.location.x+240,240)
        r.link(mix.outputs[0],out.inputs['Surface'])

def _open(ob,kind):
    """Remove complete connected parts, never leave partial boxes or duplicate glass."""
    m=bmesh.new();m.from_mesh(ob.data)
    done=set();remove=[];modified=0
    for v in m.verts:
        if v in done:continue
        piece=[v];done.add(v)
        for u in piece:
            for e in u.link_edges:
                q=e.other_vert(u)
                if q not in done:
                    done.add(q);piece.append(q)
        xmin,ymin,zmin=[min(q.co[k] for q in piece) for k in range(3)]
        xmax,ymax,zmax=[max(q.co[k] for q in piece) for k in range(3)]
        x,y,z=abs(.5*(xmin+xmax)),.5*(ymin+ymax),.5*(zmin+zmax)
        if kind=='前楼墙体':
            if zmax-zmin>16 and ymax-ymin>7 and abs(zmin-9.26)<.01:
                for q in piece:
                    if q.co.y<ymin+.01:q.co.y+=2.33
                modified+=1
        elif kind in ('窗洞与百叶','镀膜玻璃','窗框与分格','冷凝器与托架','窗间金属板'):
            if any(l-.15<x<r+.15 and top+.1>z>9.53 and front-.65<y<front+.37
                   for l,r,front,n,top,delta in WINGS):
                remove.extend(piece)
        elif kind=='南立面通高中庭':
            if 14.25<z<32.8 and y<-.5 and xmax-xmin<14 and zmax-zmin<4:
                remove.extend(piece)
        elif kind in ('幕墙内侧遮阳与背漆','通透幕墙分片'):
            if -7.1<y<-6.5 and z>14.6:remove.extend(piece)
        elif kind=='幕墙明框与楼板带':
            if -7.3<y<-6.5 and zmax>14.62:
                if zmin<5:
                    for q in piece:
                        if q.co.z>15:q.co.z=14.041
                else:remove.extend(piece)
    if remove:bmesh.ops.delete(m,geom=remove,context='VERTS')
    m.to_mesh(ob.data);m.free();ob.data.update()
    if kind=='前楼墙体':assert modified==4,modified
    return len(remove)

def _pane(m,rng,x,y,z,w,h,key=FILM,tip=0.):
    # Slightly nonplanar glazing, anchored in the perimeter gasket.
    # Positive tip means top-hung outward glazing. Its true pivot is fixed.
    ex=rng.uniform(-.0034,.0034);ez=rng.uniform(-.003,.003)
    bow=rng.uniform(-.00195,.00195)*min(w,h)
    rows=[]
    for a in range(4):
        t=a/3;v=t-.5;row=[]
        for k in range(4):
            u=k/3-.5
            yo=ex*u+ez*v+bow*(1-4*u*u)*(1-4*v*v)
            row.append((x+w*u,y-(1-t)*tip+yo,z+h*v))
        rows.append(row)
    m.g('中庭双曲玻璃' if key==COATING else '开启与固定玻扇')
    m.skin(rows,key,True)

def _drape(m,rng,x,y,z,w,h,portion,col):
    phase=rng.random()*pi
    for sign in (-1,1):
        amt=min(.496,portion*.528*rng.uniform(.84,1.19))
        if amt<.018:continue
        start=x+sign*w*.506
        width=w*amt
        rows=[]
        count=max(25,int(width*50))
        for k in range(6):
            v=k/5
            row=[]
            for j in range(count+1):
                u=j/count
                t=u*max(21.,width*49)+phase+.7*sin(7*u+v)
                depth=.028*sin(t)+.007*sin(t*2.01+phase)+.01*cos(24*u+.73*v)
                row.append((start-sign*width*u*(1+.05*(1-v)*cos(phase)),y+depth+.01*sin(v*4+phase),z+h*(v-.5)+.005*cos(31*u)*(1-v)))
            rows.append(row)
        m.g('办公褶帘');m.skin(rows,col,True)

def _window(m,rng,x,f,z,isolated,stats):
    b=m.box
    y=f+.091 if isolated else f+.04
    w,h=2.036,1.733
    # Detached rooms, daylight from the real aperture and nothing else.
    m.g('窗后隔断与天花')
    b(x,f+2.57,z,2.54,.092,3.562,BACK)
    for sign in (-1,1):
        b(x+sign*1.172,f+1.408,z,.115,2.35,3.58,BACK)
        b(x,f+1.432,z+sign*1.79,2.479,2.375,.098,BACK)
    # Reveal and lintel below the isolated windows.
    if not isolated:
        b(x,f+.32,z+.957,2.371,.39,.161,'走廊米白漆')
    # Narrow jambs and a returned metal sill terminate the window at masonry.
    m.g('窗套与回水',.0035)
    for sign in (-1,1):
        b(x+sign*1.062,y+.126,z,.116,.36,h+.095,GRAY)
    b(x,y-.064,z-.923,w+.147,.301,.068,CHROME)
    b(x,y-.21,z-.962,w+.147,.022,.063,CHROME)
    m.g('分格铝框',.002)
    for u in (-w/2,-w/6,w/6,w/2):
        b(x+u,y-.025,z,.053,.113,h+.058,GRAY)
    for ht in (-h/2,.473,h/2):
        b(x,y-.021,z+ht,w,.107,.06,GRAY)
    # The installed transom is fixed. A smaller, operable sash below it
    # pivots about the upper hinge. No second glass sheet behind an open sash.
    opt=rng.random()
    open_sash=rng.choice((-1,1)) if opt<.193 else None
    wide=open_sash is not None
    stats['窗洞']+=1;stats['外开']+=int(wide)
    for j in (-1,0,1):
        xx=x+j*w/3;wid=w/3-.071
        _pane(m,rng,xx,y,z+.669,wid+.032,.364)
        tip=rng.uniform(.145,.424) if j==open_sash else 0.
        span=(1.281**2-tip**2)**.5;top=z+.443;bottom=top-span
        _pane(m,rng,xx,y-.019,(bottom+top)/2,wid,span,tip=tip)
        m.g('压线与开扇')
        b(xx,y-.019-tip,bottom+.011,wid+.02,.049,.039,GRAY)
        b(xx,y-.05-tip,bottom+.011,wid+.016,.009,.012,CHROME)
        for k in (-1,1):
            pos=xx+k*(wid*.5+.008)
            m.rod((pos,y-.023,top),(pos,y-.023-tip,bottom),.018,GRAY,4)
            if tip:
                m.rod((pos,y,bottom+.08),(pos,y-.023-tip*.78,bottom+.22*span),.008,CHROME,5)
        if j:
            b(xx-.16*j,y-.018-tip+.053,bottom+.094,.103,.02,.019,CHROME)
    # Several neighbouring slats drawn aside form a single optical opening.
    m.g('窗后隔断与天花')
    b(x,y+.182,z+.926,2.234,.056,.063,CHROME)
    portion=rng.choices((.06,.19,.48,.77,1.05),(.115,.16,.17,.215,.34))[0]
    if wide:portion*=.38
    col=rng.choices(('褶边白帘','褶边冷帘','褶边灰帘','褶边粉帘'),(5,4,2,1))[0]
    _drape(m,rng,x,y+.148,z-.058,2.15,1.932,portion,col)
    # Louvered blinds drop independently of curtain position in a few offices.
    slots=Random(round(x*103+z*1007))
    if portion<.75 and not wide and slots.random()<.31:
        m.g('卷帘盒与遮光横片')
        n=slots.randint(5,28)
        shade=slots.choice(['褶边白帘','褶边冷帘','褶边粉帘'])
        b(x,y+.254,z+.87,2.061,.064,.112,CHROME)
        for k in range(n):
            t=z+.81-.053*k
            m.skin([[(x+d*1.017,y+.254+v,t+r) for d in (-1,1)] for v,r in [(-.037,-.021),(.0,.009),(.036,.022)]],shade)
        b(x,y+.254,t-.041,2.04,.048,.051,GRAY)
    if portion<.8:
        m.g('柜架与台面')
        sign=rng.choice((-1,1));xx=x+sign*.632
        b(xx,f+2.24,z-.319,.785,.483,1.948,'隔断木门')
        for j in range(4):
            b(xx,f+1.991,z-.652+.334*j,.718,.022,.267,'内窗暗灰')
        b(x-.255*sign,f+1.161,z-.816,1.384,.56,.045,'隔断木门')
        if rng.random()<.62:
            b(x-.34*sign,f+1.23,z-.507,.54,.062,.314,DARK,rng.uniform(-.5,.45))
            b(x-.34*sign,f+1.23,z-.736,.075,.075,.154,DARK)
        for k in range(rng.randrange(2,7)):
            b(x+sign*(.35+k*.054),f+.545,z-.706,.049,.198,rng.uniform(.19,.292),rng.choice(('柜面书蓝','柜面黄褐','褶边白帘')))
    if isolated:return
    # The recess below the sash has two distinct bands in the SCAU photograph.
    # Fan coils sit inside the shadowed top band, viewed through blade gaps.
    m.g('窗下格栅与托板')
    b(x,f+.175,z-1.836,2.522,.129,1.833,LOUVER)
    for sign in (-1,1):
        b(x+sign*.582,f+.033,z-2.274,1.151,.169,.903,rng.choice((BRONZE,BRONZE,'浅烟灰铝板')))
        b(x+sign*1.114,f+.022,z-1.379,.052,.189,.88,GRAY)
        b(x+sign*.595,f+.093,z-1.389,1.,.024,.701,rng.choice(('空调机箱',LOUVER,LOUVER)))
    for j in range(8):
        zz=z-1.062-j*.098
        m.skin([[(x+sg*1.12,f+u,zz+q) for sg in (-1,1)] for u,q in ((.051,.047),(-.074,-.016),(-.076,-.036))],CHROME)
    b(x,f-.032,z-1.395,.064,.113,.833,CHROME)
    b(x,f-.094,z-1.408,.05,.017,.242,'柜面书蓝')

def _atrium(m,rng):
    b=m.box
    y=-6.924;w=14.115;step=w/14
    # Floor beams, guard rails and recessed doors sit behind the glazing.
    # The three dark strips above the portico align with the new floors.
    m.g('中庭楼板')
    for i in range(6):
        z=14.397+i*3.604
        b(0,-3.256,z,13.733,6.702,.228,'门厅砂岩')
        if i==5:continue
        for sign in (-1,1):
            b(3.657*sign,-6.388,z+1.768,.696,.553,3.567,'走廊米白漆')
            b(5.408*sign,-3.399,z+1.801,.217,5.945,3.586,'门厅砂岩')
            b(2.30*sign,-.175,z+1.258,1.158,.214,2.383,'隔断木门')
            b(2.30*sign,-.303,z+1.675,.792,.045,1.067,'内窗暗灰')
        for j in range(4):
            b(0,-6.441,z+.31+.285*j,13.563,.054,.046,GRAY)
        for j in range(11):
            b((j-5)*1.304,-6.441,z+.631,.047,.047,1.151,GRAY)
        # Recessed screens, mounting extrusions and cassette channels, located behind glazing.
        m.g('中央卷帘与轨道')
        drop=[(.11,.42,.87,.25),(.13,.12,.12,.12),(.65,.22,.12,.75),(.43,.45,.84,.85),(.18,.18,.24,.19)][i]
        for it,ratio in enumerate(drop):
            sign=(-1,1)[it//2]
            center=sign*(5.34 if it in (0,3) else 1.789)
            length=ratio*2.83
            b(center,-6.612,z+3.126,3.395,.122,.102,CHROME)
            if i==1:continue
            b(center,-6.651,z+3.107-length/2,3.323,.016,length,('褶边冷帘','褶边白帘','褶边灰帘','褶边粉帘')[(i+it//2)%4])
            b(center,-6.655,z+3.107-length,3.337,.035,.032,GRAY)
        if i==1:
            _drape(m,rng,-4.364,-6.694,z+1.852,5.059,2.753,1.01,'褶边冷帘')
            _drape(m,rng,4.687,-6.672,z+1.778,4.584,2.785,.97,'褶边粉帘')
        elif i>1:
            for j in (-1,1):
                b(j*3.511,-6.742,z+2.947,7.009,.122,.481,'走廊米白漆')
    m.g('中庭横带与内衬',.006)
    for i in range(6):
        z=14.397+i*3.604
        if i==0:continue
        for j in range(6):
            b((j-2.5)*w/6,y-.115,z,w/6-.014,.15,.884,BRONZE)
        b(0,y-.184,z-.434,w,.091,.054,GRAY)
    # Slim transom at floor head; continuous horizontal lines at rail height.
    for i in range(5):
        z=14.397+i*3.604
        cuts=[14.041 if not i else z+.437,z+1.173,z+2.482,z+3.162]
        for j in range(14):
            x=(j-6.5)*step
            for a,d in zip(cuts,cuts[1:]):
                _pane(m,rng,x,y,(a+d)/2,step-.012,d-a-.008,COATING)
            m.g('中庭外压条')
            b(x-step/2,y-.061,(cuts[0]+cuts[-1])/2,.103 if j in (3,11,7) else .064,.133,cuts[-1]-cuts[0]+.025,ar.iron)
        b(w/2,y-.061,(cuts[0]+cuts[-1])/2,.068,.133,cuts[-1]-cuts[0]+.025,ar.iron)
        for hz in cuts:
            b(0,y-.063,hz,w,.147,.069,ar.iron)
    m.g('中庭外压条')
    b(0,y+.022,33.044,w,.095,.434,BRONZE)

def apply(common):
    objects={o.name.split('｜',1)[1]:o for o in common.all_objects if o.name.startswith('行政楼｜')}
    root=objects['前楼墙体']
    if root.get('十一轮窗洞'):return
    _materials()
    counts={}
    for k in ('前楼墙体','窗间金属板','镀膜玻璃','窗洞与百叶','窗框与分格','冷凝器与托架',
              '南立面通高中庭','通透幕墙分片','幕墙内侧遮阳与背漆','幕墙明框与楼板带'):
        counts[k]=_open(objects[k],k)
    rng=Random(711938)
    m=ar.Build('行政楼复核')
    stats={'窗洞':0,'外开':0}
    for sign in (-1,1):
        for l,r,f,n,top,delta in WINGS:
            step=(r-l)/n
            for j in range(n):
                x=sign*(l+step*(j+.5)+(.31 if j==0 else -.31 if j==n-1 else 0.))
                for k in range(7):
                    z=top-1.81-delta if k==0 else top-5.426-delta-3.58*(k-1)
                    if z<9.5:break
                    # Two inner bays are hidden below the forward towers.
                    if l<7 and abs(x)>24.29 and z<25.5:continue
                    _window(m,rng,x,f,z,k==0,stats)
                    if k>0:
                        m.g('窗洞收边')
                        for sg in (-1,1):
                            m.box(x+sg*1.29,f+.209,z-.941,.348,.229,3.58,BRONZE)
            m.g('顶层窗下砖过梁',.009)
            m.box(sign*(l+r)/2,f+.093,top-3.923-delta,r-l,.465,1.174,ar.red)
            m.g('窗洞收边')
            # Seal the daylight slots below the lowest fascia, through to the return.
            low=top-5.426-delta-(4 if n==7 else 2)*3.58
            m.box(sign*(l+r)/2,f+.203,(low-2.638+9.238)*.5,r-l,.212,low-2.638-9.238,ar.red)
            for xx in (l+.22,r-.22):
                m.box(sign*xx,f+1.388,(top+9.24)/2,.435,2.562,top-9.24,ar.red)
    _atrium(m,rng)
    # Retain the heavily recessed clerestory, give it a less mirrored coating.
    for ob in (objects['通透幕墙分片'],objects['镀膜玻璃']):
        for i,mat in enumerate(ob.data.materials):
            if '厅窗' in mat.name:ob.data.materials[i]=ar.material(COATING)
    group=bpy.data.collections.new('行政楼 · 南向窗洞与幕墙')
    root.users_collection[0].children.link(group)
    for ob in m.finish():
        for col in list(ob.users_collection):col.objects.unlink(ob)
        group.objects.link(ob);ob.location=root.location.copy()
    root['十一轮窗洞']=True
    group['开扇数']=stats['外开'];group['试验窗洞数']=stats['窗洞']
    group['几何说明']='依据校方正面照拟合。办公室内仅重建窗后二米余采光区，开扇、幕墙分隔、室内陈设为暂定。'
    print('GLAZING',stats,counts,flush=True)
    return stats
