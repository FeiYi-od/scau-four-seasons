# SPDX-License-Identifier: MIT
"""South-specific Blender finishes. All parameters use metres. Each material
belongs exclusively to the new south geometry; no existing campus user is
modified. Caches are keyed by finish, swatch and mapping direction."""
from math import hypot, cos, sin, atan2, pi

BRICKS={'#B5674E','#9B533E','#BC7258','#B88161','#A55F49','#A85D43'}
UV='South finish (m)'
HALL_YAW=atan2(.487,51.865)


def channels(key):
    return tuple((v/255.)**2.2 for v in bytes.fromhex(key.removeprefix('#')))


def mapped(mesh,orientation='wall'):
    layer=mesh.uv_layers.get(UV) or mesh.uv_layers.new(name=UV)
    sx,sy=cos(HALL_YAW),sin(HALL_YAW)
    for p in mesh.polygons:
        u,v,w=p.normal
        norm=hypot(u,v)
        for j in p.loop_indices:
            x,y,z=mesh.vertices[mesh.loops[j].vertex_index].co
            if orientation=='wall':
                coords=((u*y-v*x)/norm,z) if norm>.8 else (x,y)
            else:
                a,b=sx*x+sy*y,-sy*x+sx*y
                if orientation in ('南','北'):
                    coords=a,b
                else:
                    coords=b,a
            layer.data[j].uv=coords


def mapped_apron(mesh):
    """Apron axes in metres. The mounting origin is the R74.4 parcel centroid."""
    layer=mesh.uv_layers.get(UV) or mesh.uv_layers.new(name=UV)
    key='South stone wetting'
    wet=mesh.attributes.get(key) or mesh.attributes.new(key,'FLOAT','POINT')
    yaw=atan2(-38.962,39.506)
    ca,sa=cos(yaw),sin(yaw)
    relief=[]
    for i,p in enumerate(mesh.vertices):
        u,v,w=p.co
        u+=40.757328
        v+=10.053077
        x,y=u*ca+v*sa,v*ca-u*sa
        # The two existing R74.4 iron grates stand beyond the ends of the
        # apron. Only the fall-off of their weathering reaches these slabs.
        grate=min(hypot(x-20.562,y+11.860),hypot(x-43.011,y+13.116))
        gutter=max(0.,1.-abs(y+10.515+.05595*x)/1.095)
        planter=min(abs(x-a) for a in (23.084,27.812,36.06,40.788))
        soil=max(0.,1.-planter/1.495)*max(0.,1.-abs(y+6.86)/2.117)
        wet.data[i].value=min(1.,.864*max(0.,1.-grate/3.174)+.31*gutter+.737*soil)
        relief.append((x-22.137,y+6.86))
    for i,loop in enumerate(mesh.loops):
        layer.data[i].uv=relief[loop.vertex_index]


class Finish:
    def __init__(self,name,base,roughness):
        import bpy
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        self.mat=mat
        self.tree=mat.node_tree
        self.link=self.tree.links.new
        self.base=channels(base)
        mat.diffuse_color=self.base+(1.,)
        self.bs=next(n for n in self.tree.nodes if n.type=='BSDF_PRINCIPLED')
        self.out=next(n for n in self.tree.nodes if n.type=='OUTPUT_MATERIAL')
        self.bs.location=(410,151)
        self.out.location=(888,183)
        self.bs.inputs['Roughness'].default_value=roughness
        self.bs.inputs['Base Color'].default_value=self.base+(1.,)

    def node(self,kind,x,y,label=''):
        n=self.tree.nodes.new('ShaderNode'+kind)
        n.location=(x,y)
        n.label=label
        return n

    def vector(self,mapping=False):
        if mapping:
            n=self.node('UVMap',-2300,410)
            n.uv_map=UV
            return n.outputs[0]
        return self.node('TexCoord',-2300,350).outputs['Object']

    def ratio(self,codes):
        return tuple(c*p for c,p in zip(self.base,codes))+(1.,)

    def multiply(self,socket,axes,x,y):
        n=self.node('VectorMath',x,y)
        n.operation='MULTIPLY'
        self.link(socket,n.inputs[0])
        n.inputs[1].default_value=axes
        return n.outputs[0]

    def noise(self,socket,scale,detail,x,y):
        n=self.node('TexNoise',x,y)
        n.inputs['Scale'].default_value=scale
        n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=.604
        self.link(socket,n.inputs['Vector'])
        return n.outputs['Fac']

    def tint(self,value,a,b,t0,t1,x,y):
        n=self.node('ValToRGB',x,y)
        for item,t,c in zip(n.color_ramp.elements,(t0,t1),(a,b)):
            item.position=t
            item.color=c if isinstance(c,tuple) else channels(c)+(1.,)
        self.link(value,n.inputs['Fac'])
        return n.outputs['Color']

    def mix(self,a,b,amount,x,y,mode='MIX'):
        n=self.node('MixRGB',x,y)
        n.blend_type=mode
        for i,item in enumerate((amount,a,b)):
            if isinstance(item,str):
                n.inputs[i].default_value=channels(item)+(1.,)
            elif isinstance(item,(tuple,float,int)):
                n.inputs[i].default_value=item
            else:
                self.link(item,n.inputs[i])
        return n.outputs[0]

    def bump(self,socket,distance,strength,x,y,invert=False,normal=None):
        n=self.node('Bump',x,y)
        n.invert=invert
        n.inputs['Strength'].default_value=strength
        n.inputs['Distance'].default_value=distance
        self.link(socket,n.inputs['Height'])
        if normal is not None:
            self.link(normal,n.inputs['Normal'])
        return n.outputs[0]

    def rain(self,texture,uv,strength):
        # Wall runoff has long vertical grain with occasional narrow capillary
        # tracks. The material is never baked against an invented sky.
        v=self.multiply(uv,(12.6,.642,1.),-1870,-438)
        streak=self.noise(v,1.34,3.83,-1598,-478)
        scatter=self.noise(uv,.73,4.16,-1610,-822)
        weather=self.mix(streak,scatter,.237,-1262,-675)
        alpha=self.tint(weather,(0.,0.,0.,1.),(strength,strength,strength,1.),
                        .494,.712,-926,-634)
        return self.mix(texture,'#554335',alpha,-258,183)

    def brick(self,key):
        old=key in ('#B88161','#A55F49','#A85D43')
        uv=self.vector(True)
        brick=self.node('TexBrick',-1816,665,'顺砌错缝 · 砖长约 24 cm')
        brick.offset=.5
        brick.offset_frequency=2
        brick.inputs['Scale'].default_value=1
        brick.inputs['Brick Width'].default_value=.247 if old else .237
        brick.inputs['Row Height'].default_value=.069 if old else .063
        brick.inputs['Mortar Size'].default_value=.003 if old else .0021
        brick.inputs['Mortar Smooth'].default_value=.536
        brick.inputs['Color1'].default_value=self.ratio((1.287,1.264,1.123) if old else (.97,.805,.748))
        brick.inputs['Color2'].default_value=self.ratio((.573,.513,.41) if old else (.518,.344,.329))
        brick.inputs['Mortar'].default_value=channels('#B99C87' if old else '#825948')+(1.,)
        self.link(uv,brick.inputs['Vector'])
        micro=self.noise(uv,116.,3.23,-1425,-95)
        dust=self.noise(uv,1.53,5.27,-1265,493)
        aged=self.mix(brick.outputs[0],dust,.67,-753,389,'OVERLAY')
        # Uneven old lime bloom and damp patches, confined to the historic wall.
        if key=='#B88161':
            lime=self.noise(uv,1.201,7.43,-1785,1089)
            flake=self.noise(uv,53.17,3.92,-1780,1472)
            patches=self.mix(lime,flake,.221,-1427,997)
            age=self.tint(patches,(0.,)*3+(1.,),(.694,)*3+(1.,),.496,.678,-1063,965)
            aged=self.mix(aged,'#D7BDAB',age,-583,964)
        self.link(self.rain(aged,uv,.451 if old else .542),self.bs.inputs['Base Color'])
        rough=self.tint(micro,(.46,)*3+(1.,),(.88,)*3+(1.,),.16,.76,-739,-93)
        self.link(rough,self.bs.inputs['Roughness'])
        grain=self.bump(micro,.00152,.236,-474,-249)
        normal=self.bump(brick.outputs['Fac'],.0057,.481,-123,-168,True,grain)
        self.link(normal,self.bs.inputs['Normal'])

    def weathered(self,kind):
        uv=self.vector(kind in ('檐板','分带','木料','深漆'))
        metal=kind in ('檐板','深漆','氧化铝')
        if kind in ('木料','深漆'):
            stretched=self.multiply(uv,(93.,4.87,1.),-1945,546)
            grain=self.noise(stretched,1.10,2.91,-1329,546)
        else:
            grain=self.noise(uv,81.7 if metal else 143.,3.19,-1253,487)
        scatter=self.noise(uv,.936 if not metal else 2.817,4.41,-1362,95)
        base=self.tint(scatter,self.ratio((.598,.607,.618)),self.ratio((1.168,1.19,1.163)),
                       .224,.753,-932,395)
        texture=self.mix(base,grain,.24 if kind!='木料' else .51,-568,349,'OVERLAY')
        if kind in ('檐板','分带','木料','深漆'):
            texture=self.rain(texture,uv,.298 if not metal else .363)
        self.link(texture,self.bs.inputs['Base Color'])
        self.link(self.bump(grain,.00047 if metal else .0024,.245,-128,-197),self.bs.inputs['Normal'])
        if metal:
            self.bs.inputs['Metallic'].default_value=.51 if kind!='深漆' else .226
        if kind in ('木料','深漆'):
            self.bs.inputs['Coat Weight'].default_value=.247
        if kind=='屋面':
            a=self.noise(uv,.236,6.84,-1577,-851)
            r=self.tint(a,(.337,)*3+(1.,),(.843,)*3+(1.,),.175,.698,-742,-754)
            self.link(r,self.bs.inputs['Roughness'])

    def glass(self,amount):
        # Two interfaces in one closed pane. Preserve layered reflections,
        # the rail of each lowered shade, and daylight through the vestibule.
        self.bs.inputs['Metallic'].default_value=.469
        self.bs.inputs['Coat Weight'].default_value=.583
        self.bs.inputs['Coat Roughness'].default_value=.096
        self.bs.inputs['IOR'].default_value=1.51
        tex=self.vector()
        dirt=self.noise(tex,3.617,4.68,-1479,40)
        rough=self.tint(dirt,(.056,)*3+(1.,),(.214,)*3+(1.,),.257,.807,-732,35)
        self.link(rough,self.bs.inputs['Roughness'])
        pane=self.node('BsdfTransparent',356,461)
        pane.inputs[0].default_value=(.938,.989,.974,1.)
        combine=self.node('MixShader',726,442)
        combine.inputs[0].default_value=amount
        self.link(self.bs.outputs[0],combine.inputs[1])
        self.link(pane.outputs[0],combine.inputs[2])
        self.link(combine.outputs[0],self.out.inputs['Surface'])


    def tile(self,pitch):
        uv=self.vector(True)
        brick=self.node('TexBrick',-1812,582,'筒瓦错缝与瓦当')
        brick.offset=.0
        brick.inputs['Scale'].default_value=1.
        brick.inputs['Brick Width'].default_value=pitch
        brick.inputs['Row Height'].default_value=.289
        brick.inputs['Mortar Size'].default_value=.0035
        brick.inputs['Mortar Smooth'].default_value=.477
        brick.inputs['Color1'].default_value=channels('#75927A')+(1.,)
        brick.inputs['Color2'].default_value=channels('#426F61')+(1.,)
        brick.inputs['Mortar'].default_value=channels('#375447')+(1.,)
        self.link(uv,brick.inputs['Vector'])
        grain=self.noise(uv,18.36,3.19,-1342,-122)
        patina=self.noise(uv,2.229,4.761,-1223,300)
        old=self.mix(brick.outputs[0],patina,.57,-655,302,'OVERLAY')
        self.link(old,self.bs.inputs['Base Color'])
        self.bs.inputs['Coat Weight'].default_value=.294
        self.bs.inputs['Coat Roughness'].default_value=.284
        dust=self.bump(grain,.00175,.251,-757,-122)
        self.link(self.bump(brick.outputs[1],.0071,.584,-234,-143,True,dust),self.bs.inputs['Normal'])

    def gravel(self):
        # The photographed patio is fine crushed aggregate, dry and matte.
        tex=self.vector()
        cell=self.node('TexVoronoi',-1742,684,'砾石颗粒，边长约 15 mm')
        cell.feature='F1'
        cell.inputs['Scale'].default_value=67.
        self.link(tex,cell.inputs['Vector'])
        colours=self.tint(cell.outputs['Color'],'#363C45','#ADB1AE',.139,.846,-1333,664)
        grit=self.noise(tex,291.4,2.716,-1335,178)
        cracks=self.tint(cell.outputs['Distance'],(.0,)*3+(1.,),(.72,)*3+(1.,),
                         .432,.781,-937,304)
        shadow=self.mix(colours,'#373739',cracks,-468,663)
        base=self.mix(shadow,grit,.772,-236,452,'OVERLAY')
        self.link(base,self.bs.inputs['Base Color'])
        grain=self.bump(grit,.00124,.512,-772,-133)
        self.link(self.bump(cell.outputs['Distance'],.0064,.87,-344,-107,True,grain),
                  self.bs.inputs['Normal'])

    def textile(self):
        tex=self.vector()
        texel=self.noise(tex,274.,2.04,-1323,-52)
        faded=self.noise(tex,4.74,3.81,-1491,422)
        tone=self.tint(faded,self.ratio((.516,.562,.472)),self.ratio((1.27,1.248,1.154)),
                       .159,.806,-878,431)
        self.link(self.mix(tone,texel,.214,-442,344,'OVERLAY'),self.bs.inputs['Base Color'])
        self.link(self.bump(texel,.00076,.318,-233,-133),self.bs.inputs['Normal'])
        self.bs.inputs['Sheen Weight'].default_value=.241
        self.bs.inputs['Sheen Roughness'].default_value=.612

    def granite(self):
        uv=self.vector(True)
        stone=self.node('TexBrick',-1901,584,'门前石板 · 约 61 cm 见方')
        stone.offset=0.
        stone.inputs['Scale'].default_value=1.
        stone.inputs['Brick Width'].default_value=.6126
        stone.inputs['Row Height'].default_value=.607
        stone.inputs['Mortar Size'].default_value=.0038
        stone.inputs['Mortar Smooth'].default_value=.319
        stone.inputs['Color1'].default_value=channels('#AEABA0')+(1.,)
        stone.inputs['Color2'].default_value=channels('#929291')+(1.,)
        stone.inputs['Mortar'].default_value=channels('#685D55')+(1.,)
        self.link(uv,stone.inputs['Vector'])
        grit=self.noise(uv,156.48,3.812,-1769,-227)
        pits=self.tint(grit,'#73726B','#BBBBB0',.339,.691,-1309,-249)
        coat=self.mix(stone.outputs['Color'],pits,.24,-933,402,'OVERLAY')
        # Irregular, localized moisture at planter outlets and curb traps.
        wet=self.node('Attribute',-1910,1148,'路缘及种植槽边积尘')
        wet.attribute_name='South stone wetting'
        dust=self.noise(uv,1.729,6.41,-1590,854)
        mask=self.tint(dust,(.015,)*3+(1.,),(.592,)*3+(1.,),.311,.719,-1214,845)
        stain=self.mix(mask,wet.outputs['Fac'],1.,-738,883,'MULTIPLY')
        age=self.mix(coat,'#5A5245',stain,-327,541,'MULTIPLY')
        self.link(age,self.bs.inputs['Base Color'])
        rough=self.mix((.759,)*3+(1.,),(.411,)*3+(1.,),stain,-337,1048)
        self.link(rough,self.bs.inputs['Roughness'])
        rock=self.bump(grit,.00141,.271,-612,-166)
        self.link(self.bump(stone.outputs['Fac'],.0059,.491,-231,-71,True,rock),self.bs.inputs['Normal'])

    def plaque(self):
        density=self.node('Attribute',-1811,509,'按斜牌刻蚀深度分色')
        density.attribute_name='South etch depth'
        pale=self.tint(density.outputs['Fac'],'#98775D','#DCCBB1',.103,.682,-1237,382)
        noise=self.noise(self.vector(),166.7,4.82,-1182,9)
        self.link(self.mix(pale,noise,.43,-541,334,'OVERLAY'),self.bs.inputs['Base Color'])
        self.link(self.bump(noise,.000141,.19,-538,51),self.bs.inputs['Normal'])
        self.bs.inputs['Metallic'].default_value=.419

    def limestone(self):
        v=self.vector()
        normalised=self.multiply(v,(1.31,.994,.644),-2050,471)
        seam=self.noise(normalised,7.5,6.81,-1677,385)
        layers=self.noise(v,2.577,5.128,-1740,60)
        coarse=self.tint(seam,'#393834','#BDB6A7',.349,.693,-1242,446)
        mineral=self.tint(layers,'#63695C','#D3CDBC',.46,.51,-1266,79)
        weather=self.mix(coarse,mineral,.33,-866,407,'MULTIPLY')
        z=self.node('SeparateXYZ',-1781,824)
        self.link(v,z.inputs[0])
        foot=self.tint(z.outputs[2],(.861,)*3+(1.,),(.0,)*3+(1.,),.21,.502,-1257,829)
        wet=self.mix(weather,'#48432F',foot,-481,404,'MULTIPLY')
        self.link(wet,self.bs.inputs['Base Color'])
        grit=self.noise(v,132.1,3.61,-1227,-350)
        grain=self.bump(grit,.00281,.326,-702,-269)
        relief=self.bump(seam,.0231,.535,-252,-126,False,grain)
        self.link(relief,self.bs.inputs['Normal'])
        self.link(self.tint(z.outputs[2],(.218,)*3+(1.,),(.767,)*3+(1.,),.261,.421,-503,834),self.bs.inputs['Roughness'])

    def water(self):
        tex=self.vector()
        ripple=self.noise(tex,8.671,3.16,-1328,67)
        self.bs.inputs['Metallic'].default_value=.274
        self.bs.inputs['IOR'].default_value=1.333
        self.bs.inputs['Coat Weight'].default_value=.414
        self.bs.inputs['Coat Roughness'].default_value=.089
        self.link(self.bump(ripple,.00737,.327,-379,10),self.bs.inputs['Normal'])


def choose(label,key):
    if label=='宽阶 · 前沿缓坡':
        return '防滑石坪',.739
    if label=='门口 · 铜牌浅蚀残迹':
        return '淡刻铜牌',.412
    if label=='门前 · 池石':
        return '池石',.729
    if key=='#9A9994':
        return '碎砾',.858
    if key in ('#28584B','#2C6251'):
        return '帆布',.773
    if key in ('#F2C58F','#F4D5A6'):
        return '展陈灯',.438
    if key in ('#B69A67','#D1B882','#A17C4E','#927751','#AD9061','#956A46','#C5A369'):
        return '铜件',.266
    if key in BRICKS:
        return '红砖',.717
    if label.endswith('曲面琉璃筒瓦'):
        return '琉璃瓦',.376
    if key=='#9EAFAE':
        return '北门',.116
    if label.startswith('正门 · 带窗玻璃') or label=='平台 · 玻璃门':
        return '带窗',.119
    if any(a in label for a in ('窗玻','窗玻璃','固定玻扇','外开玻扇','钢窗 · 侧向',
                                '木门 · 门上亮窗','木门 · 门芯玻璃','木门 · 侧扇小窗',
                                '平台 · 玻璃门','夹层玻璃','亮窗玻璃')):
        return ('夹层' if '夹层玻璃' in label else ('钢窗玻璃' if '钢窗' in label else '窗玻璃')),.136
    if any(a in label for a in ('内凹水面','浅水面')):
        return '池水',.156
    if key in ('#A6A6A0','#CFCFC6','#DCDDD8'):
        return '屋面',.631
    if any(a in label for a in ('门廊 · 金属侧板','雨棚 · 银灰封边','雨棚 · 东侧封边','雨棚 · 顶折板')):
        return '檐板',.411
    if key in ('#854D37','#9C633F','#7D4438','#986A4C','#835C46','#675E50','#51483F','#574F45','#796D5B','#A6714F'):
        return '木料',.509
    if key in ('#372D29','#433F39','#4B4238','#504D45','#272729','#37332F'):
        return '深漆',.371
    if key in ('#B9BBB3','#7D8584','#9D9993'):
        return '氧化铝',.298
    if key in ('#D8B68E','#BAA385','#A39786','#AF8063','#B09C82'):
        return '分带',.546
    return None,0.


def dress(obj):
    """Apply only swatches used in the two south districts."""
    import bpy
    if obj.type!='MESH' or obj.get('site') not in ('south-sixth','south-xiangyuan'):
        return
    key=obj.get('swatch','').upper()
    label=obj.get('part','')
    kind,rough=choose(label,key)
    if not kind:
        return
    if kind in ('红砖','檐板','分带','木料','深漆'):
        mapped(obj.data)
    if kind=='琉璃瓦':
        side=label.split('坡')[0][-1]
        mapped(obj.data,side)
        # Corrugated surfaces are already formed explicitly. Avoid altering
        # the upturned hip joints by automatically beveling individual rolls.
        for m in list(obj.modifiers):
            if m.type=='BEVEL':
                obj.modifiers.remove(m)
        # The ends and wings have slightly different row pitches.
        span=(30.78 if label.startswith('正厅') else 16.339) if side in ('南','北') else (
              13.28 if label.startswith('正厅') else 10.822)
        pitch=span/round(span/.24)
    if kind=='防滑石坪':
        mapped_apron(obj.data)
        for m in list(obj.modifiers):
            if m.type=='BEVEL':
                obj.modifiers.remove(m)
    if kind=='淡刻铜牌':
        key_name='South etch depth'
        a=obj.data.attributes.get(key_name) or obj.data.attributes.new(key_name,'FLOAT','POINT')
        v=obj.data.vertices
        n=len(v)//2
        for j in range(n):
            a.data[j].value=max(0.,min(1.,((v[j].co-v[n+j].co).length-.0076)/.00061))
    if kind in ('池石','淡刻铜牌'):
        for p in obj.data.polygons:
            p.use_smooth=True
        for m in list(obj.modifiers):
            if m.type in ('BEVEL','WEIGHTED_NORMAL'):
                obj.modifiers.remove(m)
    name='R78 · 南区 · '+kind+' '+key
    if kind=='琉璃瓦':
        name+=' %.4f'%pitch
    mat=bpy.data.materials.get(name)
    if not mat:
        finish=Finish(name,key,rough)
        if kind=='红砖':
            finish.brick(key)
        elif kind=='琉璃瓦':
            finish.tile(pitch)
        elif kind in ('北门','窗玻璃','钢窗玻璃','夹层','带窗'):
            finish.glass({'北门':.908,'窗玻璃':.531,'钢窗玻璃':.657,'夹层':.766,'带窗':.772}[kind])
        elif kind=='碎砾':
            finish.gravel()
        elif kind=='帆布':
            finish.textile()
        elif kind=='展陈灯':
            finish.bs.inputs['Emission Color'].default_value=channels(key)+(1.,)
            finish.bs.inputs['Emission Strength'].default_value=5.3 if key=='#F4D5A6' else 2.9
        elif kind=='铜件':
            finish.bs.inputs['Metallic'].default_value=.729
            finish.bs.inputs['Coat Weight'].default_value=.253
        elif kind=='防滑石坪':
            finish.granite()
        elif kind=='淡刻铜牌':
            finish.plaque()
        elif kind=='池石':
            finish.limestone()
        elif kind=='池水':
            finish.water()
        else:
            finish.weathered(kind)
        mat=finish.mat
    if len(obj.data.materials):
        obj.data.materials[0]=mat
    else:
        obj.data.materials.append(mat)
