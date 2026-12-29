// Local visual damage in the giant sandbox. Never change the survey or the
// world's rigid bodies: walking the campus after reset uses the original map.
function upload(attr, first, end) {
  const a = first * attr.itemSize, b = end * attr.itemSize
  const range = attr.updateRanges[0]
  if (range) {
    const last = Math.max(b, range.start + range.count)
    range.start = Math.min(a, range.start)
    range.count = last - range.start
  } else attr.addUpdateRange(a, b - a)
  attr.needsUpdate = true
}

// Trunks and crowns share an instance buffer. Slots move between LOD and
// reflection batches, so bind damage to survey IDs, never to draw indices.
function forest(T, woods, add) {
  if (!woods?.roots || !woods?.data?.trees) return {}
  const fallen = new Map(), dirty = new Map()
  const populate = woods.populate
  const scratch = new T.Matrix4()
  function sync(groups) {
    for (const batch of groups) {
      const {wood, ids} = batch
      let applied = dirty.get(batch)
      if (!applied) dirty.set(batch, applied = new Map())
      for (const [slot, old] of applied) {
        if (ids[slot] === old.id && slot < wood.count) continue
        if (ids[slot] === old.id) {
          wood.setMatrixAt(slot, old.rest)
          upload(wood.instanceMatrix, slot, slot + 1)
        }
        applied.delete(slot)
      }
      for (let i=0; i<wood.count; ++i) {
        const t = fallen.get(ids[i])
        if (!t || (applied.get(i) === t && !t.changed)) continue
        if (!t.rest) wood.getMatrixAt(i, t.rest = new T.Matrix4())
        wood.setMatrixAt(i, scratch.multiplyMatrices(t.transform, t.rest))
        upload(wood.instanceMatrix, i, i + 1)
        applied.set(i, t)
      }
    }
  }
  function populateFallen(groups, ...args) {
    const count = populate.call(this, groups, ...args)
    sync(groups)
    return count
  }
  for (const buf of [woods.roots, woods.data.trees]) {
    const offset = buf === woods.roots ? 0 : woods.roots.length / 6
    for (let i = 0; i < buf.length; i += 6) {
      const width = buf[i+3], h = buf[i+4]
      if (h <= 0) continue
      add({id: offset + i/6, x: buf[i], y: buf[i+1], z: buf[i+2], h,
        radius: Math.min(width*.22, .8), canopy:width,
        limit: Math.atan2(h*.87, width*.72), kind: 'tree'})
    }
  }
  let changed = false
  return {
    set(t) {
      if (!fallen.size && populate) woods.populate = populateFallen
      fallen.set(t.id, t)
      t.changed = changed = true
    },
    flush() {
      if (!changed) return
      sync(woods.model)
      if (woods.indirect) sync(woods.indirect.groups)
      changed = false
      for (const t of fallen.values()) t.changed = false
    },
    reset() {
      if (woods.populate === populateFallen) woods.populate = populate
      for (const [{wood,ids}, slots] of dirty) for (const [i,t] of slots) {
        if (ids[i] !== t.id) continue
        wood.setMatrixAt(i, t.rest)
        upload(wood.instanceMatrix, i, i + 1)
      }
      dirty.clear()
      fallen.clear()
      changed = false
    }
  }
}

// The two goal frames are one draw, ordered north then south. Rotate only
// the struck half and its own deformable net about their shared ground edge.
function goals(T, view, add) {
  for (const {field, root, nets} of view.pitch?.grounds ?? []) {
    const frame = root.getObjectByName(field.id + '.frames')
    if (!frame) continue
    const {length, goal:[width,h,depth]} = field.pitch
    for (const {dir,mesh} of nets) {
      const centre = root.localToWorld(new T.Vector3(0,0,dir*(length+depth)*.5))
      const forward = new T.Vector3(0,0,1).transformDirection(root.matrixWorld)
      add({x:centre.x,y:centre.y,z:centre.z,h, radius:width*.5, halfZ:depth*.5, kind:'goal',
        prepare(t,dx,dz) {
          const sign = dx*forward.x + dz*forward.z >= 0 ? 1 : -1
          const edge = dir*(length*.5 + (sign === dir ? depth : 0))
          const group = new T.Group()
          const half = frame.clone()
          half.geometry = frame.geometry.clone()
          const n = (half.geometry.index ?? half.geometry.attributes.position).count / 2
          const start = dir < 0 ? n : 0
          frame.geometry.setDrawRange(start, frame.geometry.drawRange.count === n ? 0 : n)
          half.geometry.setDrawRange(n-start, n)
          group.position.z = edge
          root.add(group)
          group.add(half, mesh)
          half.position.z = -edge
          mesh.position.z -= edge
          t.apply = () => { group.rotation.x = sign*t.angle; group.visible = !t.destroyed }
          t.restore = () => {
            root.add(mesh)
            mesh.position.z = dir*length*.5
            root.remove(group)
            half.geometry.dispose()
            frame.geometry.setDrawRange(0, Infinity)
          }
        }})
    }
  }
}

// Shared arena instance meshes have the same local origin for board,
// support and net. Give each assembled stand a tipping edge on its base.
function baskets(T, view, add) {
  const group = view.scene.getObjectByName('instance-basket')
  if (!group) return
  group.updateWorldMatrix(true, true)
  const parts = group.children.filter(o => o.isInstancedMesh)
  for (let i=0; i<(parts[0]?.count ?? 0); ++i) {
    const rest = new T.Matrix4()
    parts[0].getMatrixAt(i, rest)
    rest.premultiply(parts[0].matrixWorld)
    const centre = new T.Vector3(2.5,0,0).applyMatrix4(rest)
    add({kind:'hoop', x:centre.x,y:centre.y,z:centre.z,h:4.76,radius:2.6,halfZ:.94,
      prepare(t,dx,dz) {
        const lateral = new T.Vector3(0,0,1).transformDirection(rest)
        const sign = dx*lateral.x + dz*lateral.z >= 0 ? 1 : -1
        t.axis.set(sign*lateral.z,0,-sign*lateral.x)
        t.pivot.addScaledVector(lateral,sign*.93)
        const matrices = parts.map(o => {
          const base = new T.Matrix4()
          o.getMatrixAt(i, base)
          return {o, base, world:o.matrixWorld.clone().multiply(base), inverse:o.matrixWorld.clone().invert()}
        })
        const m = new T.Matrix4()
        t.apply = reset => {
          for (const {o,base,world,inverse} of matrices) {
            o.setMatrixAt(i, reset ? base : m.multiplyMatrices(inverse,t.transform).multiply(world))
            upload(o.instanceMatrix, i, i+1)
          }
        }
        t.restore = () => t.apply(true)
      }})
  }
}

// Street furniture is packed into static campus tiles. Identify only the
// surveyed lamp's mast, housing and lens across all adjacent chunks; do
// not rotate the surrounding pavement, signs or the whole draw batch.
function lamps(T, landscape, add) {
  const street = landscape?.street, stage = landscape?.stage
  if (!street || !stage) return {}
  const fallen = new Set(), pt = new T.Vector3()
  function attach(t, mesh) {
    if (!mesh.name.startsWith('campus.1.') || t.parts.has(mesh)) return
    const {position:p, ink:c} = mesh.geometry.attributes
    // Distance/planting masks may index this tile while another camera is
    // active. The underlying source triangles are still consecutive.
    if (!p || !(c?.array instanceof Uint8Array)) return
    const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix)
    if (box.distanceToPoint(t.head) > 1.3) return
    const rows = []
    for (let i=0;i<p.count;i+=3) {
      const j = 4*i, rgb = c.array[j]*65536+c.array[j+1]*256+c.array[j+2]
      const mast = rgb === 0x565e5f
      if (!mast && rgb !== 0xa9afad && rgb !== 0xf3f1e8) continue
      for (let k = i; k < i+3; k++) {
        pt.fromBufferAttribute(p,k).applyMatrix4(mesh.matrix)
        if (Math.hypot(pt.x-t.head.x,pt.z-t.head.z)>1.18 ||
            pt.y > t.head.y+.4 || pt.y < t.head.y-(mast?7:.3)) break
        if (k === i+2) rows.push(i,i+1,i+2)
      }
    }
    if (!rows.length) return
    // Moving a pole near the packed tile edge in-place can overflow its
    // Int16 coordinates. Split those few triangles out, preserving their
    // paint and vertex layout, and animate a local rigid transform.
    const g = new T.BufferGeometry()
    for (const [name,attr] of Object.entries(mesh.geometry.attributes)) {
      const n = attr.itemSize
      const a = new attr.array.constructor(rows.length*n)
      rows.forEach((row,i) => a.set(attr.array.subarray(row*n,(row+1)*n),i*n))
      g.setAttribute(name,new T.BufferAttribute(a,n,attr.normalized))
    }
    const part = new T.Mesh(g,mesh.material)
    part.name = '五山 · 路灯'
    part.receiveShadow = mesh.receiveShadow
    part.castShadow = mesh.castShadow
    part.matrixAutoUpdate = false
    // Parent tiles are culled at the old position of the elevated lamp.
    // Test the fallen fragments against their transformed bounds instead.
    stage.add(part)
    for (const row of rows) p.setXYZ(row,0,0,0)
    upload(p,rows[0],rows.at(-1)+1)
    const apply = reset => {
      if (!reset) {
        part.visible = !t.destroyed
        part.matrix.multiplyMatrices(t.transform,mesh.matrix)
        part.matrixWorldNeedsUpdate = true
        return
      }
      rows.forEach((row,i)=>p.copyAt(row,g.attributes.position,i))
      upload(p,rows[0],rows.at(-1)+1)
      stage.remove(part)
      g.dispose()
    }
    t.parts.set(mesh,apply)
    if (t.angle || t.destroyed) apply()
  }
  let count=0
  const added = e => {for (const t of fallen) attach(t,e.child)}
  const removed = e => {
    for (const t of fallen) {
      t.parts.get(e.child)?.(true)
      t.parts.delete(e.child)
    }
  }
  const update = () => {
    for (;count<street.sources.length; ++count) {
      const source = street.sources[count]
      if (source.source !== 'road') continue
      const x = Math.abs(source.role)-2, z = Math.sign(source.role)*Math.sqrt(Math.max(0,1-x*x))
      const head = new T.Vector3(source.x,source.y,source.z)
      add({kind:'lamp', x:head.x-.755*x,y:head.y-5.87,z:head.z-.755*z,head,h:6.06,radius:.26,
        prepare(t,dx,dz) {
          if (!fallen.size) {
            stage.addEventListener('childadded',added)
            stage.addEventListener('childremoved',removed)
          }
          fallen.add(t)
          t.parts = new Map()
          for (const o of stage.children) attach(t,o)
          // Preserve contact along rising verges and the lip of the kerb.
          const data = landscape.woods?.data
          t.pivot.y += .11
          const toe = .13 + .76*Math.max(0,dx*x+dz*z)
          const grade = data?.height?.(t.x+5.9*dx,t.z+5.9*dz)
          const slope = ((Number.isFinite(grade) ? grade : t.y) - t.pivot.y + toe)/5.9
          t.limit = Math.acos(Math.max(-.07, Math.min(.65,slope)))
          t.apply = () => {
            for (const move of t.parts.values()) move()
            // Keep the nighttime halo on the actual fallen lens.
            pt.copy(head).applyMatrix4(t.transform)
            source.x=t.destroyed ? -20000 : pt.x; source.y=pt.y; source.z=pt.z
            street.cell.x = -20000
          }
          t.restore = () => {
            for (const move of t.parts.values()) move(true)
            t.parts.clear()
            source.x=head.x;source.y=head.y;source.z=head.z
            street.cell.x = -20000
          }
        }})
    }
  }
  return {update,reset(){
    stage.removeEventListener('childadded',added)
    stage.removeEventListener('childremoved',removed)
    fallen.clear()
  }}
}

// Liuyi's GLB batches the two small practice nets, the floodlights and
// perimeter fencing by material. Isolate surveyed subassemblies in world
// space, then bend neither the neighbouring fence nor the concrete plinth.
function pitchProps(T, view, add) {
  const pieces = [
    // x, grade, z, height, signed offset of the back stanchion (nets only)
    [-265.56,-2.92,-686.10,2.04, 1.11],
    [-303.56,-2.92,-686.21,2.04,-1.11],
    [-334.47,-2.51,-648.80,15.93,0],
    [-334.61,-2.51,-598.80,15.93,0],
    [-229.82, -.33,-592.50,16.22,0]
  ]
  for (const [x,y,z,h,back] of pieces) {
    add({x,y,z,h,radius:back ? 1.6 : .23,halfX:back ? .6 : .24,shiftX:back*.5,
      prepare(t,dx,dz) {
        if (back) {
          t.axis.set(0,0,dx >= 0 ? -1 : 1)
          if (back*dx>0) t.pivot.x += back
        } else {
          // Rest the outer end of the light bar on the ground.
          t.limit = Math.acos((.24 + Math.abs(dz)*2)/h)
        }
        const edits = []
        for (const name of ['liuyipropsmetal','liuyipropspaint']) {
          const mesh = view.scene.getObjectByName(name)
          if (!mesh) continue
          mesh.updateWorldMatrix(true,false)
          const {position,normal} = mesh.geometry.attributes
          const vertices=[], p = new T.Vector3()
          for (let i=0; i<position.count; ++i) {
            p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
            if (p.y<y-.1 || p.y>y+h+.15) continue
            if (back ? Math.abs(p.x-x-back*.5)>.68 || Math.abs(p.z-z)>1.7
                : Math.abs(p.x-x)>.34 || Math.abs(p.z-z)>(p.y<y+12 ? .34 : 2.18)) continue
            vertices.push([i,new T.Vector3().fromBufferAttribute(position,i),
              normal && new T.Vector3().fromBufferAttribute(normal,i)])
          }
          if (!vertices.length) continue
          const m = new T.Matrix4(), nm = new T.Matrix3(), inv = mesh.matrixWorld.clone().invert()
          edits.push(reset=>{
            m.multiplyMatrices(inv,t.transform).multiply(mesh.matrixWorld)
            nm.getNormalMatrix(m)
            for (const [i,point,n] of vertices) {
              p.copy(point)
              if (!reset) p.applyMatrix4(m)
              position.setXYZ(i,p.x,p.y,p.z)
              if (!n) continue
              p.copy(n)
              if (!reset) p.applyNormalMatrix(nm)
              normal.setXYZ(i,p.x,p.y,p.z)
            }
            upload(position,vertices[0][0],vertices.at(-1)[0]+1)
            if (normal) upload(normal,vertices[0][0],vertices.at(-1)[0]+1)
          })
        }
        t.apply = () => {for (const edit of edits) edit(false)}
        t.restore = () => {for (const edit of edits) edit(true)}
      }})
  }
}

export function topple({T,view},rig) {
  const cells = new Map(), active = new Set(), fallen = new Set()
  const targets = []
  function add(t) {
    t.key = targets.push(t)
    const id = Math.floor(t.x/24)*65536 + Math.floor(t.z/24)
    if (!cells.has(id)) cells.set(id,[])
    t.stop = t.limit ?? Math.PI*.5
    cells.get(id).push(t)
  }
  const trees = forest(T,view.landscape?.woods,add)
  goals(T,view,add)
  pitchProps(T,view,add)
  baskets(T,view,add)
  const lights = lamps(T,view.landscape,add)
  const v = new T.Vector3(), move = new T.Matrix4()
  function strike(point,radius,height,s) {
    const {x,y,z} = point, r = radius+4
    for (let i=Math.floor((x-r)/24); i<=Math.floor((x+r)/24); ++i)
      for (let j=Math.floor((z-r)/24); j<=Math.floor((z+r)/24); ++j) {
        const list = cells.get(i*65536+j)
        if (!list) continue
        for (const t of list) {
          if (fallen.has(t) || y>t.y+t.h || y+height<t.y) continue
          let dx=t.x-x,dz=t.z-z
          if (dx*dx+dz*dz>(radius+t.radius)**2) continue
          if (s) {dx+=s.vx*.48;dz+=s.vz*.48}
          const d=Math.hypot(dx,dz)
          if (d>.01) {dx/=d;dz/=d}
          else {dx=Math.sin(s?.yaw??0);dz=Math.cos(s?.yaw??0)}
          t.axis=new T.Vector3(dz,0,-dx)
          t.pivot=new T.Vector3(t.x,t.y,t.z)
          t.transform=new T.Matrix4()
          t.limit=t.stop
          t.angle=0
          t.speed=1.28 + (s ? Math.min(2, Math.hypot(s.vx,s.vy,s.vz)*.06) : 2)
          t.prepare?.(t,dx,dz)
          active.add(t)
          fallen.add(t)
        }
      }
  }
  // IDs are distinct from forest indices and stay stable as pages stream.
  const box = new T.Box3(), line = new T.Ray(), intercept = new T.Vector3()
  function ray(from,dir,range) {
    if (!(range>0) || !dir.lengthSq()) return null
    lights.update?.()
    line.origin.copy(from)
    line.direction.copy(dir).normalize()
    let nearest = range, id = 0
    const end = line.at(range, v)
    const left=Math.min(from.x,end.x)-10, right=Math.max(from.x,end.x)+10
    const near=Math.min(from.z,end.z)-10, far=Math.max(from.z,end.z)+10
    for (const t of targets) {
      if (t.x<left || t.x>right || t.z<near || t.z>far || fallen.has(t)) continue
      const x = t.x + (t.shiftX || 0), z = t.z
      const dx = t.halfX ?? t.radius, dz = t.halfZ ?? t.radius
      const hit = (rx,rz,bottom,top) => {
        box.min.set(x-rx,bottom,z-rz)
        box.max.set(x+rx,top,z+rz)
        if (!line.intersectBox(box,intercept)) return
        const d = from.distanceTo(intercept)
        if (d <= nearest) {nearest=d; id=t.key}
      }
      hit(dx,dz,t.y,t.y+t.h)
      if (t.canopy) hit(t.canopy,t.canopy,t.y+t.h*.42,t.y+t.h)
      if (t.kind==='lamp') hit(1,1,t.y+t.h-.4,t.y+t.h)
      if (t.h>15 && !t.canopy) hit(.35,2.05,t.y+t.h-1.6,t.y+t.h)
    }
    return id ? {id,distance:nearest} : null
  }
  function destroy(id) {
    const t = targets[id-1]
    if (!t || fallen.has(t)) return false
    t.axis = new T.Vector3(0,0,-1)
    t.pivot = new T.Vector3(t.x,t.y,t.z)
    t.transform = new T.Matrix4()
    t.angle = 0
    t.destroyed = true
    t.prepare?.(t,1,0)
    fallen.add(t)
    if (t.kind==='tree') {
      // Preserve a non-singular basis for bark normals and bank roots.
      t.transform.makeTranslation(0,-4096,0)
      trees.set(t)
      trees.flush()
    } else {
      t.transform.makeScale(.00001,.00001,.00001).setPosition(t.x,t.y-.2,t.z)
      t.apply()
    }
    return true
  }
  function knock(point,radius) {
    lights.update?.()
    strike(v.copy(point).setY(point.y-radius),radius,2*radius)
  }
  function step(s,dt) {
    lights.update?.()
    // Feet follow the animated skeleton. A low central sweep catches a
    // crossbar or crown between strides without mowing terrain in flight.
    strike(s,4.6,9,s)
    for (const foot of rig.feet) strike(foot.getWorldPosition(v),3,4,s)
    for (const t of active) {
      // Angular acceleration of a uniform rod under gravity, hinged at the root.
      t.speed += 1.5*9.81/Math.max(1,t.h)*Math.sin(t.angle)*dt
      t.angle += t.speed*dt
      if (t.angle >= t.limit) {
        t.angle=t.limit
        t.speed*=-.16
        if (Math.abs(t.speed)<.18) active.delete(t)
      }
      const p=t.pivot
      t.transform.makeRotationAxis(t.axis,t.angle)
        .multiply(move.makeTranslation(-p.x,-p.y,-p.z))
        .premultiply(move.makeTranslation(p.x,p.y,p.z))
      if (t.kind==='tree') trees.set(t)
      else t.apply()
    }
    trees.flush?.()
  }
  function reset() {
    trees.reset?.()
    for (const t of fallen) {
      t.restore?.()
      t.destroyed=false
      t.apply=t.restore=t.transform=t.rest=null
    }
    lights.reset?.()
    active.clear()
    fallen.clear()
  }
  return {step,reset,knock,ray,destroy,get count(){return fallen.size}}
}
