# SPDX-License-Identifier: GPL-3.0-only
"""Rebatch LS-027 by finish, with the source identity of every triangle."""
from collections import defaultdict
from io import BytesIO
import re
import struct
import numpy as np
from PIL import Image
from shapely import Polygon, constrained_delaunay_triangles, get_parts, union_all

from common import compact, zipped
from gzip_stamp import pinned
from inspection.gates.geometry import Archive
from inlays import carve, clear_tower
from campus import P, ASSET, ORIGIN, PARTS, LINK, ID

SOURCE = 'src/districts/history/art_college/'
ZONE = {'01':'首层台基','02':'东南弧楼','03':'主楼梯间','04':'东廊','05':'东北塔楼','06':'北翼','07':'西南翼',
        '08':'楼名与院名','11':'一楼门厅','12':'一楼美术馆','13':'主楼梯与连廊','16':'东门与中庭'}
LABEL = {'foyer_bench':'门厅长凳','museum1f_bench':'展厅长凳','entry_steps':'六级花岗岩踏步',
         'entry_apron':'东门广场','west_courtyard':'中庭石坪','walk_tiles':'粤汉路步行接坡',
         'foyer_glass_doors':'门厅玻璃双扇门','foyer_glass_panes':'门厅固定玻璃','museum1f_floor':'弧形展厅地面',
         'link_monument_cols':'白色环缝柱','foyer_wood_slats':'木格栅吊顶','museum1f_pendants_body':'吊灯',
         'museum1f_scrolls':'展龛挂画','museum1f_curved_wall':'弧形展墙','stair_wall_s':'展厅侧楼梯墙',
         'atrium_planters':'西中庭花池','west_entry_steps':'中庭台阶','west_retaining_wall':'西挡墙',
         'sign_chenruiqiu':'陳瑞球','sign_kanglidalou':'伉儷大樓','sign_linmanzhen':'林滿珍',
         'breezeway_2f_tile':'二楼连廊地面','breezeway_3f_tile':'三楼连廊地面'}
STYLES = {'tile_grid':'porcelain','brick':'brick','brick_vert':'brick','stone':'masonry',
          'granite':'granite','wood':'timber','glass_clear':'clear','glass':'glazing','frosted':'glazing',
          'roof_metal':'metal','metal':'metal','emissive_light':'light'}
FINISH = {'metal':(.33,.47),'glazing':(.17,.26),'clear':(.11,.02),'brick':(.7,0),
          'porcelain':(.39,0),'granite':(.57,0),'timber':(.61,0),'sign':(.29,.28)}
TILING = {'brick':(2.24,1.6),'porcelain':(3.2,3.2),'masonry':(3.2,1.6),'granite':(3.2,3.2),'timber':(2.4,1.2)}


def finish(part):
    if part.collection.startswith('08'):
        return 'sign'
    return STYLES.get(PARTS[part.material]['kind'],'body')


def role(name, style):
    if style == 'sign':
        return 'sign'
    if style == 'light':
        return 'lighting'
    if name in ('foyer_bench','museum1f_bench'):
        return 'seat'
    for token,category in [('step','stair'),('rail','rail'),('col','column'),
                           ('apron','paving'),('walk_','paving'),('door','gate'),('floor','floor'),
                           ('wall','wall'),('glass','window'),('roof','roof'),('ac_','appliance')]:
        if token in name:
            return category
    return 'other'


def texels(key):
    # These small metric textures carry material detail only. No time, shadow,
    # weather, photo or site lighting is baked into the facade.
    size = 256
    y,x = np.indices((size,size))
    rng = np.random.default_rng(24027)
    noise = rng.standard_normal(x.shape)
    v = 239 + noise*4
    if key == 'timber':
        v += np.sin(y*.687+np.sin(x*np.pi/64.)*.92)*5 + np.sin(y*.148)*8
        v[y%32==0] -= 29
    else:
        cell = 32 if key in ('brick','masonry') else 64
        high = 16 if key=='brick' else cell
        row = y//high
        u = (x+(row%2)*(cell//2 if key=='brick' else 0))%size
        v += rng.normal(0,5,(size//high,size//cell))[row,u//cell]
        v += (np.sin(x*np.pi/32)+np.cos(y*np.pi/32))*1.8
        v[(u%cell==0)|(y%high==0)] -= (35 if key=='brick' else 58)
        if key == 'granite':
            v -= np.square(noise)*4
    blob=BytesIO()
    Image.fromarray(np.clip(np.rint(v),0,255).astype('u1')).save(blob,format='PNG',compress_level=9)
    return blob.getvalue()


def triangles(mesh):
    """The source only emits planar quads or triangles, with metric loop UV."""
    vertices = np.array(mesh.verts)
    faces, uvs = [], []
    for face, uv in zip(mesh.faces,mesh.face_uvs,strict=True):
        if len(face) not in (3,4):
            raise ValueError('Unexpected polygon in '+mesh.name)
        for j in range(1,len(face)-1):
            faces.append((face[0],face[j],face[j+1]))
            uvs.append((uv[0],uv[j],uv[j+1]))
    p, uv = vertices[faces], np.asarray(uvs)
    if mesh.name.startswith('art24.rotunda_'):
        return clear_tower(p, uv, P.STAIR_TOWER)
    return p, uv


def separate(parts):
    """Carve inlay boundaries instead of stacking nearly coincident planes.
    Only affect the rendered top of the solid foundations, never the tread
    height, facade shape or the measured membership of the buildings.
    """
    plinths, inserts = {}, []
    for key,(p,uv) in parts.items():
        name = key[1].split('.')[1]
        if name.startswith('plinth_'):
            hit = (abs(p[:,:,2]-.84)<1e-6).all(1)
            plinths[key] = (hit,union_all([Polygon(t) for t in p[hit,:,:2]]))
        elif name in ('foyer_floor','museum1f_floor','museum1f_threshold','stair_landing_1f','sill_1f'):
            inserts.extend(Polygon(t[:,:2]) for t in p if np.ptp(t[:,2])<1e-6 and t[0,2]>.849)
    seen = union_all(inserts)
    for key,(hit,area) in plinths.items():
        p,uv=parts[key]
        top = area.difference(seen)
        seen = seen.union(area)
        faces=[]
        for cell in get_parts(constrained_delaunay_triangles(top)):
            if cell.area > .0000001:
                face = np.asarray(cell.exterior.coords)[:3]
                faces.append(face if cell.exterior.is_ccw else face[::-1])
        if faces:
            q=np.empty((len(faces),3,3))
            q[:,:,:2],q[:,:,2]=faces,.84
            parts[key] = np.concatenate((p[~hit],q)),np.concatenate((uv[~hit],q[:,:,:2]))
        else:
            parts[key]=p[~hit],uv[~hit]


class College(Archive):
    def __init__(self):
        super().__init__(ID,ASSET,ORIGIN)
        self.gl['asset'].update(generator='Wushan / LS-027', copyright='Wushan · GPL-3.0-only · © OpenStreetMap contributors')
        self.gl.update(textures=[], images=[], samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)])
        self.parts, self.labels, self.parents, self.roles = [],[],{},{}
        self.triangles = 0

    def add_part(self, mesh, p, uv):
        name = mesh.name.split('.')[1]
        style = finish(mesh)
        # Local double coordinates to glTF Y-up once. Store only a rigid
        # owner transform in the pack. No signed floor offset in vertices.
        xyz = p[:,:,[0,2,1]]*[1,1,-1]
        normal = np.cross(xyz[:,1]-xyz[:,0],xyz[:,2]-xyz[:,0])
        norm = np.linalg.norm(normal,axis=1)
        if np.min(norm)<1e-10:
            raise ValueError('Degenerate triangle in '+mesh.name)
        normal /= norm[:,None]
        rgb = np.array(PARTS[mesh.material]['base_color'][:3])
        if style in TILING:
            uv = uv/TILING[style]
            if mesh.material=='terracotta_dark':
                uv=uv[:,:,::-1]
        if style=='glazing':
            # A dark recess behind a sky-tinted pane. The opaque backing
            # keeps the sealed rooms private from either side.
            rgb=rgb*.78+[.012,.041,.064]
        if style=='brick':
            rgb = rgb * [1.32,1.52,1.5]
        if style=='clear':
            rgb = np.array([.59,.8,.83])
        zone=mesh.collection[:2]
        key = f'art24.{zone}.{name}.{mesh.material}'.lower()
        key = key.replace('艺','yi').replace('术','shu').replace('学','xue').replace('院','yuan')
        if len(key)>100 or key in self.parents:
            raise ValueError('Duplicate component '+key)
        label = ZONE[zone]+' · '+LABEL.get(name,name.replace('_',' '))
        draw = self.batches[style]
        first = draw[-1][0]+len(draw[-1][2]) if draw else 0
        draw.append((first,key,xyz,normal,rgb,uv))
        self.triangles+=len(xyz)
        if mesh.material not in self.labels:
            self.labels.append(mesh.material)
        source = ('inscriptions.json.gz' if name.startswith('sign_') else
                  'campus.py' if mesh.collection==LINK else 'interior_geometry.py' if zone in ('11','12','13') else 'geometry.py')
        self.parents[key]=dict(source=SOURCE+source,collection=mesh.collection,mesh=mesh.name,materials=[self.labels.index(mesh.material)])
        self.roles[key]=role(name,style)
        self.parts.append(dict(id=key,name=label,asset=ASSET,node='art24.'+style,firstFace=first,
                    faces=len(xyz),min=(xyz.min((0,1))+ORIGIN).round(5).tolist(),
                    max=(xyz.max((0,1))+ORIGIN).round(5).tolist()))

        if zone in ('11','12'):
            self.parts[-1].update(room='门厅' if zone=='11' else '一楼美术馆',floors=[1])
        elif zone=='13':
            level = re.search(r'(?:_|^)([1-5])f(?:_|$)',name)
            floors = [int(level[1])] if level else [1,2,3,4,5]
            if name.startswith('stair_run_') and level:
                floors.append(int(level[1])+1)
            self.parts[-1].update(room='连廊' if 'breezeway' in name else '楼梯间',floors=floors)

    def emit(self, style, batch):
        spans,groups=[],[]
        for first,key,xyz,normal,rgb,uv in batch:
            spans.append([first,len(xyz),key])
            fields=[xyz.reshape(-1,3),np.repeat(normal,3,axis=0),
                    np.broadcast_to(rgb,(len(xyz)*3,3))]
            if style in TILING:
                fields.append(uv.reshape(-1,2))
            groups.append(np.column_stack(fields))
        raw=np.vstack(groups)
        # Quantize normals and colours before indexing to share only true
        # duplicates (including UVs). Keep sub-mm sign geometry intact.
        raw[:,:3]=raw[:,:3].round(5)
        raw[:,3:6]=np.clip(raw[:,3:6]*127,-127,127).round()
        raw[:,6:9]=np.clip(raw[:,6:9]*65535,0,65535).round()
        v,ix = np.unique(raw.astype('<f4'),axis=0,return_inverse=True)
        pos=v[:,:3]
        attrs=dict(POSITION=self.field(pos,'VEC3',min=pos.min(0).tolist(),max=pos.max(0).tolist()),
                   NORMAL=self.field(v[:,3:6].astype('i1'),'VEC3',normalized=True),
                   COLOR_0=self.field(v[:,6:9].astype('<u2'),'VEC3',normalized=True))
        rough,metal=FINISH.get(style,(.68,.01))
        props=dict(roughnessFactor=rough,metallicFactor=metal)
        mat=dict(name='art24.'+style,pbrMetallicRoughness=props,doubleSided=True)
        if style in TILING:
            attrs['TEXCOORD_0']=self.field(v[:,9:11],'VEC2')
            image=len(self.gl['images'])
            self.gl['images'].append(dict(bufferView=self.view(texels(style)),mimeType='image/png'))
            self.gl['textures'].append(dict(sampler=0,source=image))
            props['baseColorTexture']=dict(index=image)
        if style=='clear':
            mat['alphaMode']='BLEND'
            props['baseColorFactor']=[1.,1.,1.,.16]
        if style=='light':
            mat['emissiveFactor']=[.70,.64,.55]
        slot=len(self.gl['materials'])
        self.gl['materials'].append(mat)
        meta=dict(sourceSpans=spans,siteZone='sign' if style=='sign' else 'shell')
        if style=='sign':
            meta['keepGlyphs']=True
        self.batch('art24.'+style,attrs,ix.reshape(-1),slot,[0,0,0],meta)

    def bake(self, asm):
        parts = {k:triangles(m) for k,m in asm.parts.items()}
        separate(parts)
        carve(parts)
        for key,(p,uv) in parts.items():
            self.add_part(asm.parts[key],p,uv)
        for style,items in self.batches.items():
            self.emit(style,items)
        self.gl['buffers']=[dict(byteLength=len(self.buf))]
        header=compact(self.gl)
        header+=b' '*(-len(header)%4)
        raw=struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(self.buf),len(header),b'JSON')
        raw+=header+struct.pack('<I4s',len(self.buf),b'BIN\0')+self.buf
        return pinned(zipped(raw,8))
