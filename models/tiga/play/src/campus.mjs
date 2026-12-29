// Giant-only contact adapter. The immutable campus survey already has roof
// meshes (including pitched surfaces, courtyards and replacement buildings).
// Never activate Rapier stream tiles or infer height from a map bounding box.
const STEP = 4.5, EPS = .025, CELL = 16

// Return a height on the roof triangle directly under the foot or at the
// nearest point on its rim. Reject vertical skirts and the empty part of an
// L-shaped footprint, even when they share the same survey page.
function onFace(v, i, x, z, radius) {
  const ax = v[i], az = v[i+2], bx = v[i+3], bz = v[i+5], cx = v[i+6], cz = v[i+8]
  if (x + radius < Math.min(ax,bx,cx) || x - radius > Math.max(ax,bx,cx) ||
      z + radius < Math.min(az,bz,cz) || z - radius > Math.max(az,bz,cz)) return -Infinity
  const det = (bx-ax)*(cz-az) - (cx-ax)*(bz-az)
  const u = ((x-ax)*(cz-az) - (z-az)*(cx-ax)) / det
  const w = ((z-az)*(bx-ax) - (x-ax)*(bz-az)) / det
  if (u>=0 && w>=0 && u+w<=1) return v[i+1]*(1-u-w) + v[i+4]*u + v[i+7]*w
  let nearest = radius*radius, h = -Infinity
  for (let j=i; j<i+9; j+=3) {
    const k = j===i+6 ? i : j+3
    const dx=v[k]-v[j], dz=v[k+2]-v[j+2], px=x-v[j], pz=z-v[j+2]
    const t = Math.max(0, Math.min(1, (px*dx+pz*dz)/(dx*dx+dz*dz)))
    const d = (px-t*dx)**2 + (pz-t*dz)**2
    if (d <= nearest) {
      nearest = d
      h = v[j+1] + (v[k+1]-v[j+1])*t
    }
  }
  return h
}

// Highest point of a triangle inside the footprint. The nearest point on
// a pitched face can be several metres *below* the uphill sole. A linear
// height reaches its maximum on the uphill arc or on a clipped edge.
function crown(v,i,x,z,r) {
  const h=onFace(v,i,x,z,r)
  if (!r || h===-Infinity || (v[i+1]===v[i+4] && v[i+1]===v[i+7])) return h
  const dx=v[i+3]-v[i], dz=v[i+5]-v[i+2], dy=v[i+4]-v[i+1]
  const ex=v[i+6]-v[i], ez=v[i+8]-v[i+2], ey=v[i+7]-v[i+1]
  const det=dx*ez-dz*ex, gx=(dy*ez-ey*dz)/det, gz=(dx*ey-ex*dy)/det
  const scale=r/Math.hypot(gx,gz)
  let high=Math.max(h,onFace(v,i,x+gx*scale,z+gz*scale,0))
  for(let j=i;j<i+9;j+=3) {
    const k=j===i+6?i:j+3
    const a=v[k]-v[j], b=v[k+2]-v[j+2], px=x-v[j], pz=z-v[j+2]
    const len=a*a+b*b, dot=px*a+pz*b
    const span=r*r*len-(px*b-pz*a)**2
    if(span<0)continue
    const side=Math.sqrt(span), from=Math.max(0,(dot-side)/len), to=Math.min(1,(dot+side)/len)
    if(from>to)continue
    const delta=v[k+1]-v[j+1]
    high=Math.max(high,v[j+1]+delta*(delta>0?to:from))
  }
  return high
}

// Extra load-bearing triangles do not own buildings. Keep them out of the
// damage/raycast index, and leave loose props, posts and rails to topple().
function indexPlatforms(data,grid) {
  const platforms=new Map(),seen=new Set()
  for(const pages of data.pages.values())for(const row of pages) {
    if(seen.has(row.key))continue
    seen.add(row.key)
    const type=row.kind
    if(!/^(?:deck|floor|land|footing|art24-wall|hsreal-college|buildings-.*-shell)$/.test(type) &&
       !(row.support && /(?:^|-)(?:balcony|floor|deck|walk|steps|approach|paving|platform)(?:-|$)/.test(type)))continue
    if(/^(?:gates-|taishan-(?:eastwall|entry)-)/.test(type))continue
    const v=data.triangles(row)
    const balcony=type.startsWith('architecture-balcony-')?'campus.plot.'+type.slice(21):''
    for(let i=0;i<v.length;i+=9) {
      const ax=v[i],az=v[i+2],bx=v[i+3],bz=v[i+5],cx=v[i+6],cz=v[i+8]
      const dx=bx-ax,dz=bz-az,ex=cx-ax,ez=cz-az
      const area=Math.abs(dx*ez-dz*ex),dy=v[i+4]-v[i+1],ey=v[i+7]-v[i+1]
      if(area<.05 || Math.hypot(dy*ez-dz*ey,dx*ey-dy*ex)>area)continue
      const x=(ax+bx+cx)/3,z=(az+bz+cz)/3
      const high=Math.max(v[i+1],v[i+4],v[i+7]),low=data.height(x,z)
      if(high<low-.05)continue
      const id=balcony || (high>low+.4 && owner(grid,x,z,high)) || row.key
      const face={v,i,id,high,low}
      for(let a=Math.floor(Math.min(ax,bx,cx)/CELL);a<=Math.floor(Math.max(ax,bx,cx)/CELL);++a)
        for(let b=Math.floor(Math.min(az,bz,cz)/CELL);b<=Math.floor(Math.max(az,bz,cz)/CELL);++b){
          const key=a*65536+b
          if(!platforms.has(key))platforms.set(key,[])
          platforms.get(key).push(face)
        }
    }
  }
  return platforms
}

// Index each unique contact page once. A page can be referenced from several
// stream tiles; the original roof and its replacement must not both survive.
function indexRoofs(w, data) {
  const plots = new Map(w.def.entities.filter(e=>e.plot).map(e=>[e.id,e.plot]))
  const grid = new Map(), buildings = new Map(), seen = new Set(), fitted = new Map()
  for (const site of data.layers?.cuts?.all ?? []) {
    if (site.retire?.length === 1 && site.retire[0].endsWith('.roof'))
      fitted.set(site.asset, site.retire[0].slice(0,-5))
  }
  for (const pages of data.pages.values()) for (const row of pages) {
    if (seen.has(row.key) || !/(?:^|-)roof(?:-|$)/.test(row.kind)) continue
    seen.add(row.key)
    // Fences, stadium perimeter screens and gateways are not buildings.
    if (/^(?:gates-|taishan-(?:eastwall|entry)-)/.test(row.kind)) continue
    const [,key] = row.kind.split('-roof-')
    const id = key ? 'campus.plot.'+key : fitted.get(row.kind.split('-').at(-2)) ?? 'surface.'+row.kind
    const v = data.triangles(row)
    const base = plots.get(id)?.base
    let b = buildings.get(id)
    if (!b) b = {id, minX:Infinity, maxX:-Infinity, minZ:Infinity, maxZ:-Infinity,
      low:Infinity, high:-Infinity, rows:[]}
    const indices=[]
    const cells = new Map()
    for (let i=0; i<v.length; i+=9) {
      const a=v[i], c=v[i+2], d=v[i+3], f=v[i+5], g=v[i+6], j=v[i+8]
      if (Math.abs((d-a)*(j-c)-(g-a)*(f-c)) < 1e-6) continue
      const high = Math.max(v[i+1],v[i+4],v[i+7])
      const low = base ?? data.height((a+d+g)/3,(c+f+j)/3)
      if (high-low <= .4) continue
      const x0=Math.min(a,d,g), x1=Math.max(a,d,g), z0=Math.min(c,f,j), z1=Math.max(c,f,j)
      b.minX=Math.min(b.minX,x0); b.maxX=Math.max(b.maxX,x1)
      b.minZ=Math.min(b.minZ,z0); b.maxZ=Math.max(b.maxZ,z1)
      b.low=Math.min(b.low,low); b.high=Math.max(b.high,high)
      indices.push(i)
      for(let x=Math.floor(x0/CELL); x<=Math.floor(x1/CELL); ++x)
        for(let z=Math.floor(z0/CELL); z<=Math.floor(z1/CELL); ++z) {
          const k=x*65536+z
          if (!cells.has(k)) cells.set(k,[])
          cells.get(k).push(i)
        }
    }
    if (!indices.length) continue
    b.rows.push({v,indices})
    buildings.set(id,b)
    for(const [k,indices] of cells) {
      if (!grid.has(k)) grid.set(k,[])
      grid.get(k).push({b,v,indices})
    }
  }
  return {grid,buildings}
}

// Clip a segment against a vertical prism under a surveyed triangle.
// A roof-only raycast would miss walls; a volume per plot would also hit
// empty courtyards and the sky above lower wings.
function hitPrism(p, d, limit, v, i, base) {
  const ax=v[i], ay=v[i+1], az=v[i+2]
  const ux=v[i+3]-ax, uy=v[i+4]-ay, uz=v[i+5]-az
  const vx=v[i+6]-ax, vy=v[i+7]-ay, vz=v[i+8]-az
  const det=ux*vz-uz*vx
  const u=((p.x-ax)*vz-(p.z-az)*vx)/det, du=(d.x*vz-d.z*vx)/det
  const w=((p.z-az)*ux-(p.x-ax)*uz)/det, dw=(d.z*ux-d.x*uz)/det
  let t0=0, t1=limit
  function clip(value,slope) {
    if (slope>0) t0=Math.max(t0,-value/slope)
    else if (slope<0) t1=Math.min(t1,-value/slope)
    else if (value<0) return false
    return t0<=t1
  }
  return clip(u,du) && clip(w,dw) && clip(1-u-w,-du-dw) && clip(p.y-base,d.y) &&
    clip(ay+uy*u+vy*w-p.y,uy*du+vy*dw-d.y) ? t0 : Infinity
}
function trace(T, buildings, removed) {
  const ray = new T.Ray(), box = new T.Box3(), point = new T.Vector3()
  return function(from, dir, range) {
    if (range<=0 || dir.lengthSq()===0) return null
    ray.origin.copy(from)
    ray.direction.copy(dir).normalize()
    let id='', distance=range
    for (const b of buildings.values()) {
      if (removed.has(b.id)) continue
      box.min.set(b.minX,b.low,b.minZ)
      box.max.set(b.maxX,b.high,b.maxZ)
      if (!box.containsPoint(from) && (!ray.intersectBox(box,point) || point.distanceTo(from)>distance)) continue
      for (const {indices,v} of b.rows) for (const i of indices) {
        const t=hitPrism(from,ray.direction,distance,v,i,b.low)
        if (t<=distance) {id=b.id; distance=t}
      }
    }
    return id ? {id,distance} : null
  }
}

// For a shared render page, decide the owner per face. Only the part near
// a matching surveyed roof is eligible. Never hide the whole page or write
// into its position buffer (also used for cars, terrain and site swaps).
function owner(grid, x, z, y) {
  let winner='', reach=2.25
  for(let i=Math.floor((x-reach)/CELL); i<=Math.floor((x+reach)/CELL); ++i)
    for(let j=Math.floor((z-reach)/CELL); j<=Math.floor((z+reach)/CELL); ++j) {
      const rows=grid.get(i*65536+j)
      if (!rows) continue
      for(const {b,v,indices} of rows) {
        if (y<b.low-.4 || y>b.high+6) continue
        for(const k of indices) {
          if (onFace(v,k,x,z,reach)===-Infinity) continue
          if (onFace(v,k,x,z,0)!==-Infinity) return b.id
          winner=b.id
        }
      }
    }
  return winner
}

function maskPage(T,grid,mesh,b,state,data) {
  const g=mesh.geometry, a=g.attributes.position.array, ink=g.attributes.ink?.array
  const {x,y,z}=mesh.position, k=mesh.scale.x
  if (!k || !a || a.length%9) return
  let found=false
  for(let i=0; i<a.length; i+=9) {
    const cx=x+(a[i]+a[i+3]+a[i+6])*k/3
    if (cx<b.minX-2.25 || cx>b.maxX+2.25) continue
    const cz=z+(a[i+2]+a[i+5]+a[i+8])*k/3
    if (cz<b.minZ-2.25 || cz>b.maxZ+2.25) continue
    const tag=ink instanceof Uint8Array ? ink[i*4/3+3] : 0
    if (tag===4 || tag===5 || tag===7 || tag===9 || (tag>=96 && tag<=103)) continue
    const top=y+Math.max(a[i+1],a[i+4],a[i+7])*k
    if (top<b.low+.22 || top>b.high+6) continue
    // The land and the facade are sometimes in the very same opaque chunk.
    // Protect the local grade even when a sloping plot base is far below it.
    const cy=y+(a[i+1]+a[i+4]+a[i+7])*k/3
    if (Math.abs(cy-data.height(cx,cz))<.14 && top-cy<.45) continue
    if (owner(grid,cx,cz,top)!==b.id) continue
    if (!state.drop) state.drop=new Uint8Array(a.length/9)
    state.drop[i/9]=1
    found=true
  }
  state.done.add(b.id)
  if (found) applyIndex(T,g,state)
}

function applyIndex(T,g,state) {
  if (g.index!==state.mask) {
    state.original=g.index
    const size=g.attributes.position.count
    const array=state.original ? state.original.array.slice() :
      (size>65535 ? new Uint32Array(size) : new Uint16Array(size))
    if (!state.original) for (let i=0;i<size;++i) array[i]=i
    state.mask=new T.BufferAttribute(array,1)
  }
  const index=state.mask.array
  for (let i=0;i<index.length;i+=3) if (state.drop[Math.floor(index[i]/3)]) {
    index[i+1]=index[i+2]=index[i]
  }
  state.mask.needsUpdate=true
  g.setIndex(state.mask)
}

function effects(T,stream,buildings,grid,removed,data) {
  // The streamed Huashan GLBs retain the survey key on each building mesh.
  // A file may include several plots, lamps and a shared road. Match only
  // the surveyed parts, even if the runtime placement omits source.retire.
  const shared=new Set(), slotFor=new Map(), districts=[]
  for (const slot of stream?.models?.slots??[]) {
    if (/^hs[a-z]+$/.test(slot.record.asset)) {
      districts.push(slot)
      continue
    }
    const ids=slot.record.source.retire?.map(id=>id.replace(/\.roof$/,'')) ?? []
    if (ids.length>1) for (const id of ids) shared.add(id)
    else if (ids.length) slotFor.set(ids[0],slot)
    else if (buildings.has('surface.'+slot.record.asset+'-roof'))
      slotFor.set('surface.'+slot.record.asset+'-roof',slot)
  }
  let masks=new WeakMap(), hidden=new WeakMap()
  function districtParts(reset=false) {
    for(const slot of districts) slot.visible?.root.traverse(node=>{
      const match=/^hs[a-z]+-(\d+)-\d+$/.exec(node.name)
      if (!match || !removed.has('campus.plot.'+match[1])) return
      if (!reset) hide(node)
      else if(hidden.has(node)) node.visible=hidden.get(node)
    })
  }
  // The lakeside galleries use a second, independently streamed buffer
  // containing both the upper facade and ground-level paving. Keep the
  // latter and all plant instances. The builder binds these three wings
  // to plots 694564807, 694564808 and 694564809 respectively.
  function galleries(reset=false) {
    for (const {group} of stream.aprons?.batches??[]) {
      if (!group) continue
      const match=/^hslakeside([123])(?:-|$)/.exec(group.userData.frontage)
      if (!match) continue
      const id='campus.plot.'+(694564806+Number(match[1]))
      if (!removed.has(id)) continue
      const mesh=group.children[0], g=mesh.geometry
      const prior=masks.get(g)
      if (reset) {
        if (prior?.mask && g.index===prior.mask) g.setIndex(prior.original)
      } else if (!prior) {
        const v=g.attributes.position.array, drop=new Uint8Array(v.length/9)
        for(let k=0;k<v.length;k+=9) {
          const high=group.position.y+mesh.scale.y*Math.max(v[k+1],v[k+4],v[k+7])
          if (high>buildings.get(id).low+1.4) drop[k/9]=1
        }
        const state={drop}
        applyIndex(T,g,state)
        masks.set(g,state)
      }
    }
  }
  const children=new Set()
  function hide(root) {
    if (!root) return
    if (!hidden.has(root)) hidden.set(root,root.visible)
    root.visible=false
  }
  function update() {
    if (!removed.size || !stream) return
    districtParts()
    galleries()
    for (const id of removed) {
      const b=buildings.get(id)
      if (!b) continue
      const slot=slotFor.get(id)
      if (slot) {
        if(slot.visible?.root) children.add(slot.visible.root)
        if(slot.shell?.mesh) children.add(slot.shell.mesh)
        hide(slot.visible?.root)
        hide(slot.shell?.mesh)
        for(const m of slot.masks) m.set(true)
        continue
      }
      for (const entry of stream.loaded) {
        if (entry.box.max.x<b.minX-2.25 || entry.box.min.x>b.maxX+2.25 ||
            entry.box.max.z<b.minZ-2.25 || entry.box.min.z>b.maxZ+2.25) continue
        for (const {mesh,box} of entry.resident??[]) {
          if (box.max.x<b.minX-2.25 || box.min.x>b.maxX+2.25 ||
              box.max.z<b.minZ-2.25 || box.min.z>b.maxZ+2.25 || box.max.y<b.low+.22) continue
          const g=mesh.geometry
          let state=masks.get(g)
          if (!state) masks.set(g,state={done:new Set()})
          // When a near site unloads, its archived fallback faces come back.
          if (state.version!==g.attributes.position.version) {
            state.version=g.attributes.position.version
            state.done.clear()
          }
          if (!state.done.has(id)) maskPage(T,grid,mesh,b,state,data)
          else if (state.mask && g.index!==state.mask) applyIndex(T,g,state)
        }
      }
    }
    for (const {loaded,ref} of stream.details?.slots??[]) if (loaded && removed.has(ref.host)) {
      for (const piece of loaded.pieces) {children.add(piece.mesh);hide(piece.mesh)}
    }
  }
  function demolish(id) {
    if (!buildings.has(id) || shared.has(id) || removed.has(id)) return false
    removed.add(id)
    update()
    return true
  }
  function reset() {
    for (const entry of stream?.loaded??[]) for (const {mesh} of entry.resident??[]) {
      const state=masks.get(mesh.geometry)
      if (state?.mask && mesh.geometry.index===state.mask) mesh.geometry.setIndex(state.original)
    }
    districtParts(true)
    galleries(true)
    for (const root of children) root.visible=hidden.get(root)
    children.clear()
    for (const id of removed) {
      const slot=slotFor.get(id)
      if (slot) for(const m of slot.masks) m.set(!!slot.visible || !!slot.shell?.visible)
    }
    masks=new WeakMap()
    hidden=new WeakMap()
    removed.clear()
  }
  return {demolish,update,reset}
}

export function campus({T,w,view}) {
  const data = w.physics.stream.data, h=data.shape
  const bounds = {minX:h.x, minZ:h.z, maxX:h.x+h.width, maxZ:h.z+h.height}
  const {grid,buildings} = indexRoofs(w,data), removed = new Set()
  const platforms=indexPlatforms(data,grid)
  function sample(x,z,y,radius=6,top=y+53,step=STEP) {
    const ground = data.height(x,z)
    let roof=-Infinity,roofId='',block='',floor=ground,support=''
    // Probe the uphill side as well as the pelvis. The stance spans ~13.7 m.
    // A fixed ring avoids bobbing vertically when turning on a slope.
    if(radius>0) {
      const r=radius*.71,d=r*Math.SQRT1_2
      floor=Math.max(ground,data.height(x-r,z),data.height(x+r,z),data.height(x,z-r),data.height(x,z+r),
        data.height(x-d,z-d),data.height(x+d,z-d),data.height(x-d,z+d),data.height(x+d,z+d))
    }
    // A neighbouring tall wall must not erase the support from a lower
    // wing. Only faces below the permitted step can be landed/walked on.
    function contact(h,id,low){
      if(h<=ground || top<=low+EPS)return
      if(h>roof){roof=h;roofId=id}
      if(h>y+step+EPS){if(h===roof)block=id}
      else if(h>floor){floor=h;support=id}
    }
    for (let i=Math.floor((x-radius)/CELL); i<=Math.floor((x+radius)/CELL); ++i)
      for (let j=Math.floor((z-radius)/CELL); j<=Math.floor((z+radius)/CELL); ++j) {
        const key=i*65536+j
        const extras=platforms.get(key)
        if(extras)for(const {v,i:k,id,high,low} of extras) {
          if(high<=floor || removed.has(id))continue
          contact(crown(v,k,x,z,radius),id,low)
        }
        const rows = grid.get(key)
        if (!rows) continue
        for (const {b,v,indices} of rows) {
          if (removed.has(b.id) || b.high<=floor) continue
          for (const k of indices) {
            contact(crown(v,k,x,z,radius),b.id,b.low)
          }
        }
      }
    return {ground,roof,roofId,block,floor,support}
  }
  return {bounds,sample,removed,buildings,ray:trace(T,buildings,removed),
    ...effects(T,view?.layer?.stream,buildings,grid,removed,data)}
}
