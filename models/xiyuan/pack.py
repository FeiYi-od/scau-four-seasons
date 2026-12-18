# SPDX-License-Identifier: MIT
"""Build a self-contained, Y-up GLB with metric coordinates from the same panels as Blender."""
import io,json,struct,sys
white='--white' in sys.argv
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
root=Path(__file__).resolve().parent
cache=root/'cache'
v11='--v11' in sys.argv
detail=v11 or '--detail' in sys.argv
if detail:
    import finishes
    cache=cache/('v11' if v11 else 'detail')
out=root/'output'
out.mkdir(exist_ok=True)
tags=json.loads((cache/'parts.json').read_text('utf8'))
survey=json.loads((cache/'plan.json').read_text('utf8'))['survey']
doc={'asset':{'version':'2.0','generator':'Xiyuan • architectural study 07'},
 'scene':0,'scenes':[{'nodes':[],'name':'西园 / 米','extras':{'surveyXY':survey}}],
 'nodes':[],'meshes':[],'materials':[],'images':[],'textures':[],'bufferViews':[],'accessors':[]}
buf=bytearray()
def add(key,item):
    i=len(doc[key]);doc[key].append(item);return i
def view(data,target=None):
    v=dict(buffer=0,byteOffset=len(buf),byteLength=len(data))
    if target:v['target']=target
    buf.extend(data)
    buf.extend(b'\0'*(-len(buf)%4))
    return add('bufferViews',v)
def attr(x,unit,typ,coords=False):
    args=dict(bufferView=view(x.tobytes(),34962),componentType=unit,count=len(x),type=typ)
    if coords:args.update(min=x.min(axis=0).tolist(),max=x.max(axis=0).tolist())
    if unit==5121:args['normalized']=True
    return add('accessors',args)
if not white:
    for name in ['facade','signs']:
        img=Image.open(cache/(name+'.png'))
        tmp=io.BytesIO()
        if name=='facade':
            img.convert('RGB').save(tmp,'JPEG',quality=93,subsampling=0)
        else:
            img.thumbnail((3072,3072))
            img.quantize(256,method=Image.Quantize.FASTOCTREE).save(tmp,'PNG')
        idx=add('images',dict(name=name,bufferView=view(tmp.getvalue()),mimeType='image/jpeg' if name=='facade' else 'image/png'))
        add('textures',dict(source=idx))
    # Bake soft contact shadows onto the flat floor finish so a cutaway
    # has grounded furniture even with the roof hidden. No ambient lights
    # or extensions are required in an external glTF viewer.
    def contact_map():
        resolution=3072
        def vertices(key):
            a=np.fromfile(cache/(key+'.bin'),np.float32).reshape(-1,3,10)[:,:,:3]
            z=a[:,:,2]
            return a[(z.min(axis=1)>.07)&(z.max(axis=1)<2.65)]
        tris=np.concatenate([vertices(k) for k in ('floor','building')])
        # Store in the same metric XY basis as the UVs below.
        raster=((tris[:,:,:2]+[25,9])*(resolution/108)).astype(np.int32)
        dest=np.full((resolution,resolution),255.,np.float32)
        for height,blur,strength in [(.17,.056,60),(.59,.174,48),(2.65,.41,49)]:
            mask=Image.new('L',(resolution,resolution))
            draw=ImageDraw.Draw(mask)
            for p in raster[tris[:,:,2].min(axis=1)<height]:
                draw.polygon(p.ravel().tolist(),fill=255)
            soft=mask.filter(ImageFilter.GaussianBlur(blur*resolution/108))
            dest-=np.asarray(soft,dtype=np.float32)*(strength/255.)
        img=Image.fromarray(dest.astype(np.uint8))
        data=io.BytesIO()
        img.save(data,'PNG',optimize=True)
        idx=add('images',dict(name='餐区地面遮蔽',bufferView=view(data.getvalue()),mimeType='image/png'))
        return add('textures',dict(source=idx))
    floor_shadow=contact_map()
def mat(name,rough=.72,metal=0.,alpha=1,texture=None):
    p=dict(roughnessFactor=rough,metallicFactor=metal,baseColorFactor=[1.,1.,1.,alpha])
    m=dict(name=name,pbrMetallicRoughness=p,doubleSided=True)
    if alpha<1:m['alphaMode']='BLEND'
    if texture is not None:
        p['baseColorTexture']=dict(index=texture)
        if texture==1:m.update(alphaMode='MASK',alphaCutoff=.38)
    if name=='灯管':m['emissiveFactor']=[.78,.76,.67]
    return add('materials',m)
if not white:
    mat('墙体与桌椅')
    mat('抛光金属',.34,.34)
    mat('窗框与玻璃',.29,.15)
    mat('弧形绿玻璃',.21,.07,.61)
    mat('店铺玻璃',.27,.03,.22)
    mat('灯管')
    mat('门楣',texture=0)
    mat('灯箱',texture=1)
    mat('薄荷色雨棚',.39,.04,.73)
    mat('面砖',.55)
    mat('木地板',.62)
    mat('窗带玻璃',.18,.08,.41)
    mat('地面砖',.28)
    mat('遮阳网',.81,.02)
    mat('地面砖二层',.32,texture=floor_shadow)
    mat('地面砖小方砖',.62)
else:
    doc['asset']['generator']='Xiyuan / white study'
    del doc['images'],doc['textures']
    for name,shade,opacity in [('白模',.85,1.),('透明隔断',.66,.16),('地坪',.64,1.),('金属框',.48,1.),('外窗玻璃',.22,.53),('凹入面',.14,1.),('次层板',.395,1.),('灯面',.99,1.),('浅灰面',.695,1.),('玻璃门',.55,.17),('深灰字',.054,1.)]:
        idx=mat(name,.9,0,opacity)
        doc['materials'][idx]['pbrMetallicRoughness']['baseColorFactor']=[shade,shade,shade,opacity]
if detail:
    doc['asset']['generator']='Xiyuan / photo study'
    firstFine=len(doc['materials'])
    def texture(name):
        img=cache/name
        index=add('images',dict(name=name,bufferView=view(img.read_bytes()),mimeType='image/png' if name.endswith('.png') else 'image/jpeg'))
        return add('textures',dict(source=index))
    for name,strength in zip(finishes.NAMES,finishes.STRENGTH):
        if name=='trim':
            mat('梯口实拍立牌',.62,texture=texture('trim.png'))
            continue
        i=mat('西园 / '+name,1.,texture=texture(name+'.jpg'))
        m=doc['materials'][i]
        m['normalTexture']=dict(index=texture(name+'-n.jpg'),scale=strength)
        m['pbrMetallicRoughness']['metallicRoughnessTexture']=dict(index=texture(name+'-orm.jpg'))
    lightbox=mat('自发光招牌',.38,texture=0)
    doc['materials'][lightbox].update(emissiveTexture=dict(index=0),emissiveFactor=[.47,.49,.52])
levels=['01 湖侧层','02 临路层','03 露台层','04 屋顶','05 通高构件','06 室外地形','07 乔木']
for key in levels:
    doc['scenes'][0]['nodes'].append(add('nodes',dict(name=key,children=[])))
nt=0
for filename in ['floor','building','signs','fabric']:
    if white and filename=="signs": continue
    mesh=np.fromfile(cache/(filename+'.bin'),np.float32).reshape(-1,3,10)
    n=len(mesh)
    points=mesh[:,:,:3]
    assert np.isfinite(mesh).all()
    codes=np.rint(mesh[:,0,6]).astype(int)
    z=points[:,:,2].mean(axis=1)
    level=np.digitize(z,[-.14,4.89,9.83])
    if filename=='floor':level[z>-.14]=1
    level[(np.ptp(points[:,:,2],axis=1)>5.3)|(codes==146)]=4
    mt=np.zeros(n,int)
    mt[codes==150]=15
    if v11:mt[codes==115]=4
    for i,vals in enumerate([[145],[6,106],[146],[15],[12,139],[141,154],[90,91],[142],[140],[144],[149],[143],[148]],1):mt[np.isin(codes,vals)]=i
    if filename=='floor':
        mt[(codes==0)&(np.max(np.abs(points[:,:,2]-.063),axis=1)<.008)]=14
        mt[(codes==2)&(np.ptp(mesh[:,0,3:6],axis=1)<16)]=1
    if white:
        mt=np.select([np.isin(mt,[3,4,8,11]),np.isin(mt,[12,14,15]),mt==1,mt==6],[1,2,3,-1],default=0)
        if filename=='floor':
            # Interior relief, planter rims, glass and shadow reveals.
            for ident in range(55,61):mt[codes==ident]=ident-50
        if filename=='building':
            mt[codes==149]=4
            for ident in range(55,61):mt[codes==100+ident]=ident-50
    if detail:
        recipe,uvs=finishes.assign(filename,mesh,tags,cache)
        mt[recipe>=0]=firstFine+recipe[recipe>=0]
        mt[(codes==168)&(mesh[:,0,3]>.63)]=5
        mt[(codes==141)&(mesh[:,0,4]<.142)&(mesh[:,0,3]<.5)]=lightbox
    tags0=tags.get(filename,[[0,'天篷' if filename=='fabric' else '档口标识']])
    for idx,(start,name) in enumerate(tags0):
        stop=tags0[idx+1][0] if idx+1<len(tags0) else n
        # Keep both triangles of the short tower sill on one layer. The
        # 9.83 m split otherwise draws a diagonal across the tiled face.
        if name=='三楼入口 · 梯塔分色墙面':
            piece=level[start:stop]
            piece[points[start:stop,:,2].min(axis=1)>9.55]=3
        if name.startswith('场地'):level[start:stop]=5
        if name.startswith('乔木'):level[start:stop]=6
        for layer in np.unique(level[start:stop]):
            prim=[]
            idxs=np.flatnonzero(level[start:stop]==layer)+start
            for k in np.unique(mt[idxs]):
                if k<0:continue
                section=mesh[idxs[mt[idxs]==k]]
                pos=section[:,:,[0,2,1]].reshape(-1,3).copy()
                pos[:,2]*=-1
                # Millimetre units are preserved even for very thin handrails.
                pos=np.round(pos,5)
                a={'POSITION':attr(pos,5126,'VEC3',True)}
                if white:pass
                elif k in (6,7) or (detail and k==lightbox):
                    a['TEXCOORD_0']=attr(section[:,:,3:5].reshape(-1,2),5126,'VEC2')
                else:
                    if detail and k>=firstFine:
                        uv=uvs[idxs[mt[idxs]==k]].reshape(-1,2).copy()
                        uv[:,1]=1-uv[:,1]
                        a['TEXCOORD_0']=attr(uv,5126,'VEC2')
                        normal=section[:,:,[7,9,8]].reshape(-1,3).copy()
                        normal[:,2]*=-1
                        norm=np.linalg.norm(normal,axis=1)
                        normal[norm==0]=[0,1,0]
                        normal/=np.linalg.norm(normal,axis=1)[:,None]
                        a['NORMAL']=attr(normal,5126,'VEC3')
                    elif k==14:
                        uv=(section[:,:,:2].reshape(-1,2)+np.array([25.,9.],dtype=np.float32))/108
                        a['TEXCOORD_0']=attr(uv,5126,'VEC2')
                    rgb=section[:,:,3:6].reshape(-1,3)
                    if filename=='floor':rgb=rgb/255
                    if k==3:rgb=np.tile([.035,.65,.55],(len(pos),1))
                    col=np.full((len(pos),4),255,dtype='uint8')
                    col[:,:3]=np.rint(np.clip(rgb,0,1)**2.18*255)
                    a['COLOR_0']=attr(col,5121,'VEC4')
                nt+=len(pos)//3
                prim.append(dict(attributes=a,material=int(k),mode=4))
            if prim:
                mi=add('meshes',dict(name=name,primitives=prim))
                node=add('nodes',dict(mesh=mi,name=name))
                doc['nodes'][layer]['children'].append(node)
if v11:
    import v11_export
    nt+=v11_export.extend(globals())
doc['buffers']=[{'byteLength':len(buf)}]
data=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode('utf8')
data+=b' '*(-len(data)%4)
with open(out/('Xiyuan-v11.glb' if v11 else 'Xiyuan-detail.glb' if detail else 'Xiyuan-white.glb' if white else 'Xiyuan.glb'),'wb') as f:
    f.write(struct.pack('<4sII',b'glTF',2,28+len(data)+len(buf)))
    f.write(struct.pack('<I4s',len(data),b'JSON'));f.write(data)
    f.write(struct.pack('<I4s',len(buf),b'BIN\0'));f.write(buf)
print(nt,'triangles',len(doc['meshes']),'parts')
