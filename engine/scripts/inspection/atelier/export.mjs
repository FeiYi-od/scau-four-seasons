// SPDX-License-Identifier: MIT
// node scripts/inspection/atelier/export.mjs qiao local/qiao.glb --blend
// node scripts/inspection/atelier/export.mjs local/look.json local/look.glb --json
// node scripts/inspection/atelier/export.mjs qiao local/figure.glb --body --demo --blend
// Keep this offline adapter outside both the game bundle and its save protocol.
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {constants} from 'node:fs'
import {copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join, resolve} from 'node:path'
import {parseArgs, promisify} from 'node:util'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {launch} from '../../chrome.mjs'
import {campusKits} from '../../../src/content/portrait.ts'
import {residentKit} from '../../../src/view/courtKit.ts'

const usage = 'node scripts/inspection/atelier/export.mjs <qiao|lin|ning|jun|portrait.json> <figure.glb> [--json] [--blend] [--body [--outfit '+campusKits.join('|')+'] [--demo]] [--size 2048] [--blender PATH]'

// Serialized into the browser bundle. Validate every field against the same
// contract as the game, including newly added expression and pigment controls.
export function recipe(doc, {isPortraitPatch,resolvePortrait}){
  const object = x => x && typeof x==='object' && !Array.isArray(x)
  if(!object(doc))throw Error('需要肖像参数对象')
  const wrapped = 'appearance' in doc
  if(wrapped && (doc.schema!==1 || !object(doc.appearance) ||
    Object.keys(doc).some(k=>!['schema','id','appearance'].includes(k))))throw Error('肖像文件格式错误')
  const source = wrapped?doc.appearance:doc
  const id = wrapped?doc.id:undefined
  if(id!==undefined && (typeof id!=='string' || !/^[a-zA-Z0-9._-]{1,96}$/.test(id)))throw Error('人物编号无效')
  if(!Object.hasOwn(source,'look'))throw Error('需要有效的 look')
  if(!isPortraitPatch(source))throw Error('肖像参数含未知字段、格式错误或超出范围')
  if(source.model&&source.model!=='atelier')throw Error('当前形象使用外部模型。请在工坊保存对应的 GLB，或返回捏脸后再导出工坊网格')
  return {schema:1,...id!==undefined&&{id},appearance:resolvePortrait(source)}
}

// Execute the actual mesh generators once. Retain the original quad indexing
// alongside the runtime triangle order. Chart and eyelid attributes are used
// for baking and never replace the artist's editable UV channel.
function atelier(THREE,portraits,{readCage,pigment},faceSurface,coiffure,fibre,recipe,dress){
  const parts = new Map()
  const list = v => Array.from(v.array)
  const decode = s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
  let material,clothes
  window.model = async ({binary,doc,body,style})=>{
    const settings = recipe(doc,portraits), p = settings.appearance
    const cage = readCage(decode(binary))
    material = fibre(p,pigment?.(cage)).material
    parts.set('Face',faceSurface(cage,p))
    parts.set('Hair',coiffure(p,true,cage))
    if(body)clothes=await dress(parts,cage,p,decode(body),style)
    const meshes = []
    for(const [name,g] of parts){
      const changes=clothes?.entries.get(name)
      if(name==='Body'||changes?.slot){
        meshes.push({name,regions:[],keys:[],quads:[],triangles:list(g.index),...changes})
        continue
      }
      const {position,chart} = g.attributes
      const keys = (g.morphAttributes.position??[]).map(list)
      if(!g.index || chart.itemSize!==4 || chart.count!==position.count ||
        name==='Face' && (!g.morphTargetsRelative || keys.length!==3) ||
        keys.some(a=>a.length!==position.array.length))throw Error('头部拓扑或形态键发生变化')
      meshes.push({name,points:list(position),triangles:list(g.index),keys,
        normals:changes?.normals??list(g.attributes.normal),
        reference:name==='Face'?Array.from(cage.forms[0]).filter((_,i)=>i%5<3):[],
        regions:name==='Face'?Array.from(cage.tag):[],
        tags:Array.from({length:position.count},(_,i)=>chart.getW(i)),
        quads:name==='Face'?Array.from(cage.quads):[],...changes})
    }
    // The game shares one material and overrides roughness per chart in fibre.
    // glTF and Blender use separate materials for the cornea and hair.
    const surfaces={Face:{roughness:material.roughness},Cornea:{roughness:.64},
      Hair:{roughness:.722},...clothes?.surfaces}
    return JSON.stringify({settings,surfaces,meshes,rig:clothes?.rig})
  }
  function pigmentShader(){
    const hooks = {uniforms:{},vertexShader:`attribute vec2 island;
        void main(){
          #include <begin_vertex>
          gl_Position=vec4(island*2.-1.,0.,1.);
        }`,
      fragmentShader:'#include <map_pars_fragment>'}
    material.onBeforeCompile(hooks)
    if(!hooks.fragmentShader.includes('wsAlbedo('))throw Error('未找到游戏配色着色器')
    // Output unlit sRGB albedo, avoiding any scene, profile, lights or camera.
    return {uniforms:hooks.uniforms,
      vertexShader:hooks.vertexShader,
      fragmentShader:`
        ${hooks.fragmentShader.replace('#include <map_pars_fragment>','')}
        void main(){gl_FragColor=vec4(clamp(wsAlbedo(),.001,1.),1.);}`
    }
  }
  window.bake = ({name,uv,size})=>{
    const coords=new Float32Array(decode(uv)),geometry=parts.get(name).toNonIndexed()
    if(coords.length!==geometry.attributes.position.count*2)throw Error('UV 与网格不匹配')
    geometry.setAttribute('island',new THREE.Float32BufferAttribute(coords,2))
    const program=clothes?.shaders[name]??pigmentShader()
    const shader=new THREE.ShaderMaterial({...program,side:THREE.DoubleSide,depthTest:false,depthWrite:false})
    const renderer = new THREE.WebGLRenderer({alpha:true,preserveDrawingBuffer:true})
    try{
      renderer.debug.onShaderError=(gl,prog,vs,fs)=>{
        throw Error(gl.getProgramInfoLog(prog)+' '+gl.getShaderInfoLog(vs)+' '+gl.getShaderInfoLog(fs))
      }
      renderer.setSize(size,size,false)
      const mesh=new THREE.Mesh(geometry,shader)
      mesh.frustumCulled=false
      renderer.render(mesh,new THREE.Camera())
      const canvas = document.createElement('canvas')
      canvas.width=canvas.height=size
      const ctx = canvas.getContext('2d')
      ctx.drawImage(renderer.domElement,0,0)
      const image=ctx.getImageData(0,0,size,size)
      const pixel=new Uint32Array(image.data.buffer),next=new Uint32Array(pixel.length)
      // Grow the islands into the gutters before mip generation in a DCC.
      let filled=0
      for(let pass=0;pass<Math.max(4,size/192);pass++){
        for(let i=0;i<pixel.length;i++){
          if(pixel[i]){
            if(!pass)filled++
            next[i]=pixel[i]
          }else next[i]=pixel[i-size]||pixel[i+size]||(i%size&&pixel[i-1])||((i+1)%size&&pixel[i+1])||0
        }
        pixel.set(next)
      }
      if(filled<size*size*.1)throw Error('UV 烘焙覆盖率过低')
      // Tiny neck triangles and bevels can sample very coarse mip levels.
      // Carry colour beyond the narrow gutters without painting black into
      // distant LODs. A doubling step fills even a 4K atlas in ten passes.
      for(let step=4;step<size;step*=2){
        for(let i=0;i<pixel.length;i++){
          next[i]=pixel[i]||(i%size>=step&&pixel[i-step])||(i%size+step<size&&pixel[i+step])||0
        }
        const line=step*size
        for(let i=0;i<pixel.length;i++)pixel[i]=next[i]||next[i-line]||next[i+line]||0
      }
      for(let i=3;i<image.data.length;i+=4)image.data[i]=255
      ctx.putImageData(image,0,0)
      return {png:canvas.toDataURL().split(',')[1],coverage:filled/pixel.length}
    }finally{
      geometry.dispose();shader.dispose();renderer.dispose();renderer.forceContextLoss()
    }
  }
}

// Blender's headless Python has numpy. No add-ons or extra Python packages.
// Never open a user scene or execute code carried inside an asset.
const studio = String.raw`
import bpy, json, sys, numpy as np
from pathlib import Path
root = Path(__file__).parent
data = json.loads((root/'model.json').read_bytes())
if 'rig' in data:
    sys.path.insert(0,str(root))
    import atelier_rig as rig
names = ['Blink','Speak','Smile']
doc = json.dumps(data['settings'],separators=(',',':'),ensure_ascii=False)
def empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def obj(row,loops,meters=False):
    name = row['name']
    mesh = bpy.data.meshes.new(name)
    xyz = np.array(row['points']).reshape(-1,3)
    if meters:
        xyz = xyz[:,[0,2,1]] * [.001,-.001,.001]
    mesh.from_pydata(xyz.tolist(),[],loops)
    ob = bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    mesh.uv_layers.new(name='UVMap')
    return ob

def layout(row):
    # One original cage loop per quad, followed by any extra triangular detail.
    faces,indices,corners = [],[],[]
    for a,b,c,d in np.array(row['quads']).reshape(-1,4).tolist():
        i = len(indices)
        faces.append([a,b,c] if c==d else [a,b,c,d])
        indices.extend([a,b,c])
        corners.extend([i,i+1,i+2])
        if c!=d:
            indices.extend([a,c,d])
            corners.append(i+5)
    tris = row['triangles']
    if tris[:len(indices)]!=indices:
        raise ValueError('Cage split differs from game topology')
    corners.extend(range(len(indices),len(tris)))
    faces.extend(np.array(tris[len(indices):]).reshape(-1,3).tolist())
    return faces,corners

def edit():
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
def done():
    bpy.ops.object.mode_set(mode='OBJECT')

def head_uv(row):
    faces,corners = layout(row)
    # Stable seam and UV layout across presets, even at maximum jaw/eye size.
    source=row['reference']+row['points'][len(row['reference']):]
    mesh = obj(dict(row,points=source),faces).data
    # A single seam from the nape over the back of the skull keeps the entire
    # eye, lips and cheek in one chart. Corneas are separate islands.
    pts = np.array(source).reshape(-1,3)
    for edge in mesh.edges:
        a,b = edge.vertices
        x,y,z = (pts[a]+pts[b])*.5
        if abs(x)<.1 and z<-52:
            edge.use_seam=True
    edit()
    bpy.ops.uv.unwrap(method='ANGLE_BASED',fill_holes=True,no_flip=True,
                      margin_method='FRACTION',margin=.012)
    done()
    uv = np.asarray([tuple(a.uv) for a in mesh.uv_layers.active.data])
    loops = []
    i=0
    for f in faces:
        loops.extend((i,i+1,i+2))
        if len(f)==4: loops.extend((i,i+2,i+3))
        i+=len(f)
    # Resolve concave UV quads under the *game's* diagonal around the ear.
    # Relax only incident texture coordinates. Shape-key positions never move.
    uv,rev=np.unique(uv,axis=0,return_inverse=True)
    lookup=rev.reshape(-1)[loops]
    tris=lookup.reshape(-1,3)
    for attempt in range(8):
        a,b,c=uv[tris].transpose(1,0,2)
        p,q=b-a,c-a
        bad=tris[p[:,0]*q[:,1]-p[:,1]*q[:,0]<=0]
        if not len(bad): break
        adjacent=tris[np.isin(tris,bad).any(axis=1)]
        affected=np.unique(adjacent)
        uv[affected]=[.5*(uv[i]+uv[np.unique(tris[(tris==i).any(axis=1)])].mean(0)) for i in affected]
    # Orient for texture painting. Blender is free to quarter-turn the
    # entire atlas when packing. Retain the UV handedness and island margins.
    atlas=uv[lookup]
    indices=np.array(row['triangles'])
    x,y,z=pts[indices].T
    cheeks=(np.abs(x)>20)&(np.abs(x)<40)&(z>3)&(y>-45)&(y<-15)
    dx=atlas[cheeks&(x>0)].mean(0)-atlas[cheeks&(x<0)].mean(0)
    turns=round(np.arctan2(dx[1],dx[0])/(np.pi*.5))
    for _ in range(turns%4):
        atlas=np.column_stack((atlas[:,1],1-atlas[:,0]))
    # Concentrate pixels around the brows, lids, nose and lips. Leave two
    # large front-facing corneal islands and an occluder for texture painting.
    def patch(mask,raw,origin,extent):
        if not mask.any(): return
        area=raw[mask]
        atlas[mask]=origin+(area-area.min(0))/np.maximum(np.ptp(area,axis=0),1.e-8)*extent
    tags=np.array(row['tags'])[indices]
    skin=(tags!=1)&(tags!=2)
    center=atlas[cheeks].mean(0)
    patch(skin,atlas+.31*np.tanh((atlas-center)*9),[.012,.174],[.976,.814])
    patch((tags==1)&(x<0),pts[indices,:2],[.012,.012],[.354,.14])
    patch((tags==1)&(x>0),pts[indices,:2],[.386,.012],[.354,.14])
    patch(tags==2,atlas,[.76,.012],[.228,.14])
    return atlas

def hair_uv(row):
    # Runtime cap, knots, ribbons and individual locks are disconnected
    # parametric grids, already split at their seams. Preserve each root-tip
    # direction. Unwrapping tapered strands as generic cones folds the ends.
    pts=np.array(row['points']).reshape(-1,3)
    ids=np.array(row['triangles']).reshape(-1,3)
    m=obj(row,ids.tolist()).data
    starts=np.maximum.accumulate(ids.max(axis=1))[:-1]
    ends=np.minimum.accumulate(ids.min(axis=1)[::-1])[::-1][1:]
    uv=np.zeros((len(pts),2))
    for seq in np.split(ids,np.where(starts<ends)[0]+1):
        lo,hi=seq.min(),seq.max()+1
        cols=abs(seq[0,2]-seq[0,0])
        rows=(hi-lo)//cols if cols else 0
        if min(rows,cols)<2 or cols*rows!=hi-lo or len(seq)!=2*(rows-1)*(cols-1):
            raise ValueError('Unexpected hair strip')
        xyz=pts[lo:hi].reshape(rows,cols,3)
        def length(axis):
            return max(3,np.linalg.norm(np.diff(xyz,axis=axis),axis=2).sum(axis=axis).mean())
        v,u=np.mgrid[:rows,:cols]
        if seq[0,2]<seq[0,0]: v=rows-1-v
        uv[lo:hi,0]=u.ravel()*length(1)/(cols-1)/1000
        uv[lo:hi,1]=v.ravel()*length(0)/(rows-1)/1000
    m.uv_layers.active.data.foreach_set('uv',uv[ids.ravel()].astype('f').ravel())
    edit()
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(shape_method='AABB',rotate_method='AXIS_ALIGNED',
                           margin_method='FRACTION',margin=.005)
    done()
    return np.array([tuple(a.uv) for a in m.uv_layers.active.data])

def unwrap():
    for row in data['meshes']:
        empty()
        if row['name']=='Hair': uv=hair_uv(row)
        elif 'rig' in data: uv=rig.unwrap(row,head_uv)
        else: uv=head_uv(row)
        if not (np.isfinite(uv).all() and uv.min()>=-1e-6 and uv.max()<=1.000001):
            raise ValueError('UV outside tile')
        a,b,c=uv.reshape(-1,3,2).transpose(1,0,2)
        p,q=b-a,c-a
        area=p[:,0]*q[:,1]-p[:,1]*q[:,0]
        if ((np.abs(area) if row['name']=='Body' else area)<=0).any():
            raise ValueError('Folded UV triangle in '+row['name'])
        uv.astype('<f4').tofile(root/(row['name']+'.uv'))

def clean_hair():
    # The runtime deliberately repeats the pole of a strip so every row
    # has the same width. Preserve that UV layout for painting, then drop
    # only zero-area faces and unused points from the interchange mesh.
    row=next(m for m in data['meshes'] if m['name']=='Hair')
    xyz=np.array(row['points']).reshape(-1,3)
    ids=np.array(row['triangles']).reshape(-1,3)
    a,b,c=xyz[ids].transpose(1,0,2)
    area=np.linalg.norm(np.cross(b-a,c-a),axis=1)
    if not np.isfinite(area).all():
        raise ValueError('Invalid hair coordinates')
    keep=area>1e-6 # twice area in square millimetres
    verts,order=np.unique(ids[keep],return_inverse=True)
    if not len(verts) or keep.mean()<.95:
        raise ValueError('Missing hair strips')
    uv=root/'Hair.uv'
    np.fromfile(uv,dtype='<f4').reshape(-1,6)[keep].tofile(uv)
    row['triangles']=order.ravel().tolist()
    for field in ['points','normals']:
        row[field]=np.array(row[field]).reshape(-1,3)[verts].ravel().tolist()
    stats=dict(vertices=len(verts),triangles=int(keep.sum()),collapsed=int((~keep).sum()))
    (root/'hair.json').write_text(json.dumps(stats))

def material(name,img,surface):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    mat.use_backface_culling=not name.startswith(('Hair','Collar'))
    tree=mat.node_tree
    bsdf=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=img
    tex.location=(bsdf.location.x-340,bsdf.location.y)
    bsdf.inputs['Roughness'].default_value=surface['roughness']
    bsdf.inputs['Metallic'].default_value=surface.get('metalness',0.)
    tree.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    return mat

def assemble(editable):
    empty()
    bpy.context.scene.unit_settings.system='METRIC'
    np.seterr(invalid='raise')
    for row in data['meshes']:
        name=row['name']
        uv=np.fromfile(root/(name+'.uv'),dtype='<f4').reshape(-1,2)
        faces,corners=layout(row) if editable else (np.array(row['triangles']).reshape(-1,3).tolist(),slice(None))
        ob=obj(row,faces,True)
        mesh=ob.data
        mesh.uv_layers.active.data.foreach_set('uv',uv[corners].ravel())
        mesh.shade_smooth()
        ob['wushanPortrait']=doc
        ob['wushanCage']='runtime'
        if row.get('slot'):
            ob['wushanSlot']=row['slot']
        if editable and row['regions']:
            coords=np.array(row['points']).reshape(-1,3)
            regions=np.array(row['regions'])
            for title,mask in [('Eye',regions==1),('Lid',(regions>=10)&(regions<20)),
               ('Lip',(regions>=20)&(regions<40)),('Neck',regions>=40),('Inside',regions==2)]:
                for half in (['.L','.R'] if title in ('Eye','Lid') else ['']):
                    verts=mask & ((coords[:len(regions),0]>0)==(half=='.L')) if half else mask
                    ids=np.flatnonzero(verts).tolist()
                    if ids: ob.vertex_groups.new(name=title+half).add(ids,1.,'REPLACE')
        image=bpy.data.images.load(str(root/(name+'.png')))
        image.pack()
        image.filepath='//'+name+'.png'
        # Blender keeps a second path inside the packed payload. Use a
        # portable unpack target, never the exporting machine's scratch path.
        for packed in image.packed_files:
            packed.filepath=image.filepath
        mesh.materials.append(material(name+' · Albedo',image,data['surfaces'][name]))
        if name=='Face':
            mesh.materials.append(material('Cornea',image,data['surfaces']['Cornea']))
            for poly in mesh.polygons:
                if .5<row['tags'][poly.vertices[0]]<1.5: poly.material_index=1
        if row['keys']:
            ob.shape_key_add(name='Basis')
            for key,delta in zip(names,row['keys'],strict=True):
                points=(np.array(row['points'])+np.array(delta)).reshape(-1,3)
                values=points[:,[0,2,1]]*[.001,-.001,.001]
                block=ob.shape_key_add(name=key,from_mix=False)
                block.data.foreach_set('co',values.astype('f').ravel())
                block.value=0
            ob.active_shape_key_index=0
        mesh.update()
        # Preserve the hand-smoothed skin, eyelid and hair seam normals even
        # when exporting the standalone head, including its editable quads.
        normals=np.array(row['normals']).reshape(-1,3)[:,[0,2,1]]*[1,-1,1]
        mesh.normals_split_custom_set_from_vertices(normals.tolist())
    full='rig' in data
    if full: rig.assemble(data)
    if editable:
        # Open on the face in material preview at metre scale, not the default
        # empty 20 m scene. All images and settings travel with the blend.
        focus=bpy.data.objects['Rig' if full else 'Face']
        bpy.ops.object.select_all(action='DESELECT')
        focus.select_set(True)
        bpy.context.view_layer.objects.active=focus
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type=='VIEW_3D':
                    space=area.spaces.active
                    space.clip_start=.001
                    space.overlay.show_overlays=False
                    space.region_3d.view_distance=data['settings']['appearance']['height']*.017 if full else .46
                    space.region_3d.view_location=(0,0,data['settings']['appearance']['height']*.005) if full else (0,.06,-.03)
                    space.region_3d.view_rotation=(.70710678,.70710678,0,0)
                    space.shading.type='MATERIAL'
        bpy.ops.wm.save_as_mainfile(filepath=str(root/'portrait.blend'),compress=True)
    else:
        result=bpy.ops.export_scene.gltf(filepath=str(root/'portrait.glb'),export_format='GLB',
            export_extras=True,export_image_format='AUTO',export_animations=data['demo'],export_skins=full,
            export_anim_single_armature=False,export_force_sampling=data['demo'],
            export_cameras=False,export_morph=True,export_morph_normal=True)
        if 'FINISHED' not in result: raise ValueError('GLB export failed')

def inspect(editable):
    empty()
    if editable:
        bpy.ops.wm.open_mainfile(filepath=str(root/'portrait.blend'),use_scripts=False)
    else:
        bpy.ops.import_scene.gltf(disable_bone_shape=True,filepath=str(root/'portrait.glb'))
    meshes={ob.name:ob for ob in bpy.context.scene.objects if ob.type=='MESH'}
    if set(meshes)!={r['name'] for r in data['meshes']}: raise ValueError('Missing separate parts')
    for row in data['meshes']:
        ob=meshes[row['name']]
        mesh=ob.data
        expected=len(layout(row)[0]) if editable else len(row['triangles'])//3
        if editable and not mesh.has_custom_normals:
            raise ValueError('Missing calibrated normals: '+row['name'])
        if len(mesh.polygons)!=expected or not mesh.uv_layers or ob.get('wushanPortrait')!=doc:
            raise ValueError('Invalid geometry or missing portrait: '+row['name'])
        if row.get('slot') and ob.get('wushanSlot')!=row['slot']:
            raise ValueError('Lost wardrobe slot: '+row['name'])
        if row['name']=='Hair' and any(poly.area<=0 for poly in mesh.polygons):
            raise ValueError('Degenerate hair polygon')
        for mat in mesh.materials:
            if row['name']=='Hair':
                bsdf=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
                alpha=bsdf.inputs['Alpha']
                if alpha.is_linked or alpha.default_value<1 or mat.use_backface_culling:
                    raise ValueError('Hair must be opaque and double-sided')
            imgs=[n.image for n in mat.node_tree.nodes if n.type=='TEX_IMAGE']
            if not imgs or not all(x and x.packed_file and x.size[0]==data['size'] for x in imgs):
                raise ValueError('Missing embedded texture: '+mat.name)
            if editable and any(not f.filepath.startswith('//') for x in imgs for f in x.packed_files):
                raise ValueError('External unpack path: '+mat.name)
        if row['keys']:
            blocks=mesh.shape_keys.key_blocks
            if list(blocks.keys())[1:]!=names: raise ValueError('Missing expressions')
            for key,delta in zip(names,row['keys'],strict=True):
                if blocks[key].value!=0: raise ValueError('Non-neutral expression: '+key)
                actual=max((v.co-u.co).length for u,v in zip(blocks[0].data,blocks[key].data))
                expected=np.linalg.norm(np.array(delta).reshape(-1,3),axis=1).max()/1000
                if actual<=0 or abs(actual-expected)>1e-6:
                    raise ValueError('Broken shape key: '+key)
    if 'rig' in data:
        rig.inspect(data,meshes,editable,root)

if sys.argv[-1]=='unwrap':
    unwrap()
else:
    clean_hair()
    assemble(False)
    inspect(False)
    if sys.argv[-1]=='blend':
        assemble(True)
        inspect(True)
`

async function loadDoc(input){
  if(/^[a-z]{1,24}$/.test(input))return {look:input}
  if(!/\.json$/i.test(input))throw Error('请选择本地 .json 肖像文件')
  const stat=await lstat(input)
  if(!stat.isFile()||stat.size>16384)throw Error('肖像 JSON 必须为 16 KiB 以内的本地文件')
  return JSON.parse(await readFile(input,'utf8'))
}
async function bundle(body){
  const kit=body?`
    import {costume} from ${JSON.stringify(fileURLToPath(new URL('./body.mjs',import.meta.url)))}
    import {makeHuman} from './src/view/avatar/human'
    import {attachNeck,neckline} from './src/view/atelier/join'
    import {frameRig} from './src/view/atelier/frameRig'
    import {coveredByHair} from './src/view/residentPortrait'
    import {torso,bakeTorso} from './src/view/atelier/torso'
    import {complexion} from './src/view/atelier/fibre'
    import {headOffset,proportion} from './src/view/atelier/surface'
    const dress=costume({makeHuman,attachNeck,neckline,complexion,headOffset,proportion,torso,bakeTorso,frameRig,coveredByHair})
  `:'const dress=undefined'

  const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
    import * as three from 'three'
    import * as portraits from './src/content/portrait'
    import * as cage from './src/view/atelier/cage'
    import {faceSurface} from './src/view/atelier/surface'
    import {coiffure} from './src/view/atelier/hair'
    import {fibre} from './src/view/atelier/fibre'
    ${kit}
    ;(${atelier})(three,portraits,cage,faceSurface,coiffure,fibre,${recipe},dress)
  `},write:false,bundle:true,format:'iife',minify:true})
  return outputFiles[0].text
}

export async function main(args){
  const {values,positionals:[input,dest,...extra]}=parseArgs({args,allowPositionals:true,options:{
    help:{type:'boolean'},json:{type:'boolean'},blend:{type:'boolean'},
    body:{type:'boolean'},outfit:{type:'string'},demo:{type:'boolean',default:false},
    size:{type:'string',default:'2048'},blender:{type:'string'}
  }})
  if(values.help){console.log(usage);return}
  if(!input||!dest||!/^.+\.glb$/i.test(dest)||extra.length)throw Error(usage)
  if(!values.body&&(values.outfit!==undefined||values.demo))throw Error('衣装和示范动作需要 --body')
  if(values.outfit!==undefined&&!campusKits.includes(values.outfit))throw Error('衣装可选 '+campusKits.join('、'))
  const size=Number(values.size)
  if(![512,1024,2048,4096].includes(size))throw Error('贴图尺寸须为 512、1024、2048 或 4096')
  const outputs={glb:resolve(dest)}
  if(values.json)outputs.json=resolve(dest.replace(/\.glb$/i,'.json'))
  if(values.blend)outputs.blend=resolve(dest.replace(/\.glb$/i,'.blend'))
  for(const path of Object.values(outputs)){
    try{await lstat(path);throw Error('文件已存在 '+path)}
    catch(e){if(e.code!=='ENOENT')throw e}
  }
  const doc=await loadDoc(input)
  // v6 also carries four cavity samples per vertex. readCage checks the exact byte count.
  const maxOutputLength=10+37*14000+8*65535+4*256*352*4
  const binary=gunzipSync(await readFile('public/models/atelier.bin.gz'),{maxOutputLength}).toString('base64')
  let body,style=values.outfit
  if(values.body){
    // A portable look may remember a resident's identity. The live desk
    // resolves 'authored' from the matching campus row, not from the face.
    if(!style&&doc?.id&&(!doc.appearance?.attire||doc.appearance.attire==='authored')){
      const pack=JSON.parse(await readFile('content/packs/campus.people.json','utf8'))
      const row=pack.entities.find(e=>e.id===doc.id)?.resident
      if(row)style=residentKit({outfit:row.outfit,face:row.face},true)
    }
    const raw=gunzipSync(await readFile('public/models/player.bin.gz'),{maxOutputLength:488017})
    if(createHash('sha256').update(raw).digest('hex')!=='9192bb77a1bfc3b369709e4c9930bab1934cbd3185d32b739f634c916e98bf87')
      throw Error('请使用 docs/avatar.md 中的 CC0 基础身体')
    body=raw.toString('base64')
  }
  const exe=values.blender||process.env.BLENDER_PATH||
    (process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender')
  const dir=await mkdtemp(join(tmpdir(),'wushan-atelier-'))
  const job=join(dir,'studio.py'),report={size, ...outputs}
  const blender=async mode=>{
    try{
      await promisify(execFile)(exe,['-b','--factory-startup','--disable-autoexec','--offline-mode','-t','2',
        '--python-exit-code','1','--python',job,'--',mode],{timeout:120000,maxBuffer:1024*1024})
    }catch(e){
      throw Error('Blender '+mode+' '+[e.message,e.stdout,e.stderr].filter(Boolean).join('\n').slice(-2400))
    }
  }
  try{
    const source=await bundle(values.body)
    if(body)await copyFile(new URL('./rig.py',import.meta.url),join(dir,'atelier_rig.py'))
    const browser=await launch()
    try{
      const page=await browser.newPage({offline:true,serviceWorkers:'block'})
      await page.route('**/*',r=>r.abort())
      await page.addScriptTag({content:source})
      const model=JSON.parse(await page.evaluate(x=>window.model(x),{binary,doc,body,style}))
      // An explicit override must survive re-opening the exported recipe.
      // Leave 'authored' alone when it was resolved from a resident ID.
      if(values.outfit)model.settings.appearance.attire=values.outfit
      await writeFile(job,studio)
      if(values.json)await writeFile(join(dir,'portrait.json'),JSON.stringify(model.settings,null,2)+'\n')
      await writeFile(join(dir,'model.json'),JSON.stringify({...model,size,demo:values.demo}))
      await blender('unwrap')
      for(const {name,points,triangles} of model.meshes){
        const raw=await readFile(join(dir,name+'.uv'))
        const {png,coverage}=await page.evaluate(x=>window.bake(x),{name,uv:raw.toString('base64'),size})
        await writeFile(join(dir,name+'.png'),Buffer.from(png,'base64'))
        report[name]={vertices:points.length/3,triangles:triangles.length/3,coverage:+coverage.toFixed(3)}
      }
    }finally{await browser.close()}
    await blender(values.blend?'blend':'glb')
    Object.assign(report.Hair,JSON.parse(await readFile(join(dir,'hair.json'),'utf8')))
    if(body)report.rig=JSON.parse(await readFile(join(dir,'report.json'),'utf8'))
    await mkdir(dirname(outputs.glb),{recursive:true})
    for(const [suffix,file] of Object.entries(outputs)){
      await copyFile(join(dir,'portrait.'+suffix),file,constants.COPYFILE_EXCL)
    }
    return report
  }finally{await rm(dir,{recursive:true,force:true})}
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  main(process.argv.slice(2)).then(report=>{if(report)console.log(JSON.stringify(report))})
    .catch(e=>{console.error(e.message);process.exitCode=1})
}
