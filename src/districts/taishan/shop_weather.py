# SPDX-License-Identifier: GPL-3.0-only
"""图 280 的挂灰、淋水痕迹和不同干湿度。使用局部坐标及程序材质，不贴图。"""


def satin(sg,key,shade,wet=False,deck=False):
    swatch=shade.lstrip('#')
    code='13'+key+swatch
    sg.PALETTE[code]=(swatch,.37 if deck else .23,.1 if wet else .31)
    mat=sg.material(code)
    if mat.get('ts13'):
        return mat
    mat['ts13']=True
    t=mat.node_tree
    wire=t.links.new
    shader=t.nodes.get('Principled BSDF')
    def node(name,u,v):
        x=t.nodes.new('ShaderNode'+name)
        x.location=(u,v)
        return x
    uv=node('TexCoord',-1640,20)
    def noise(y,dims,distortion):
        v=node('VectorMath',-1420,y)
        v.operation='MULTIPLY';v.inputs[1].default_value=dims
        wire(uv.outputs['Object'],v.inputs[0])
        n=node('TexNoise',-1200,y)
        n.inputs['Scale'].default_value=1.38
        n.inputs['Detail'].default_value=4.86
        n.inputs['Distortion'].default_value=distortion
        n.inputs['Roughness'].default_value=.66
        wire(v.outputs[0],n.inputs['Vector'])
        return n.outputs['Fac']
    def curve(src,y,points):
        a=node('ValToRGB',-508,y)
        values=a.color_ramp.elements
        for j,(position,col) in enumerate(points):
            item=values[j] if j<2 else values.new(position)
            item.position=position
            item.color=col
        wire(src,a.inputs[0])
        return a.outputs[0]
    def combined(a,b,factor):
        out=node('MixRGB',-783,210)
        out.inputs[0].default_value=factor
        wire(a,out.inputs[1]);wire(b,out.inputs[2])
        return out.outputs[0]
    if wet:
        base=noise(521,(1.351,1.531,1.492),.466)
        fine=noise(-197,(126.,147.,155.),.18)
        stains=noise(141,(7.09,7.611,6.28),.472)
        rough=(.104,.137,.296,.382)
        intensity=(.728,.834,1.011,1.143)
        bump=.00066
        shader.inputs['Coat Weight'].default_value=.61
    elif deck:
        base=noise(521,(7.27,.438,.377),.698)
        fine=noise(-197,(139.,3.83,153.),.526)
        stains=noise(141,(68.42,1.39,4.67),.853)
        rough=(.255,.316,.446,.531)
        intensity=(.601,.85,.972,1.269)
        bump=.00081
        shader.inputs['Coat Weight'].default_value=.194
    else:
        base=noise(521,(.079,2.38,.169),.249)
        fine=noise(-197,(2.71,87.3,.866),.207)
        stains=noise(141,(1.249,16.869,.823),.614)
        rough=(.536,.448,.369,.312)
        intensity=(.601,.787,1.073,1.27)
        bump=.00047
        shader.inputs['Metallic'].default_value=.344
        shader.inputs['Coat Weight'].default_value=.102
    field=combined(base,stains,.311 if wet else .447)
    if not (deck or wet):
        # 板中央的雨痕很淡，檐口和滴水边才积灰。几何来自西侧楼原标高。
        xyz=node('SeparateXYZ',-1370,-621)
        wire(uv.outputs['Object'],xyz.inputs[0])
        d=node('Math',-1180,-645)
        d.operation='SUBTRACT';d.inputs[1].default_value=2.481
        wire(xyz.outputs[2],d.inputs[0])
        ax=node('Math',-956,-657)
        ax.operation='ABSOLUTE'
        wire(d.outputs[0],ax.inputs[0])
        strip=node('MapRange',-796,-633)
        strip.clamp=True
        strip.inputs[1].default_value=.227
        strip.inputs[2].default_value=.746
        strip.inputs[3].default_value=.132
        strip.inputs[4].default_value=.968
        wire(ax.outputs[0],strip.inputs[0])
        edge=node('MixRGB',-651,-235)
        edge.inputs[1].default_value=(.515,.515,.515,1.)
        wire(strip.outputs[0],edge.inputs[0])
        wire(field,edge.inputs[2])
        field=edge.outputs[0]
    points=(.311,.414,.542,.691)
    def gray(x):
        return (x,x,x,1.)
    rgb=sg.rgb(swatch)[:3]
    shade=curve(field,427,[(x,tuple(min(.993,q*v)for q in rgb)+(1.,)) for x,v in zip(points,intensity)])
    roughness=curve(field,132,[(x,gray(v)) for x,v in zip(points,rough)])
    wire(shade,shader.inputs['Base Color'])
    wire(roughness,shader.inputs['Roughness'])
    wire(roughness,shader.inputs['Coat Roughness'])
    b=node('Bump',-284,-132)
    b.inputs['Distance'].default_value=bump
    b.inputs['Strength'].default_value=.297
    wire(fine,b.inputs['Height']);wire(b.outputs[0],shader.inputs['Normal'])
    wire(b.outputs[0],shader.inputs['Coat Normal'])
    return mat


def apply(parent,sg):
    for ob in parent.objects:
        if ob.type!='MESH' or ob.get('site')!='ts-shop-13':
            continue
        part=ob.get('part','')
        if part=='横向灰金属招牌':
            mat=satin(sg,'店楣','#6E6C68')
        elif part in ('雨后灰石板','门厅宽阶','路缘灰石顺坡','踏步侧铺石'):
            mat=satin(sg,'石面',ob['swatch'],wet=True)
        elif part=='木平台窄板':
            mat=satin(sg,'平台',ob['swatch'],deck=True)
        else:
            continue
        if len(ob.data.materials):
            ob.data.materials[0]=mat
        else:
            ob.data.materials.append(mat)
