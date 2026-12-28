// SPDX-License-Identifier: MIT
import * as T from 'three'
import {createShore} from './shore.mjs'

function campusMesh(parent, geometry, options) {
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial(options))
  parent.add(mesh)
  mesh.receiveShadow = true
  return mesh
}

function buildings(parent, bytes, count) {
  // Packed coordinates are absolute world centimetres in 36 byte planes.
  const vertices = new Float32Array(count * 9)
  const colors = new Uint8Array(count * 9)
  const linear = Array.from({length:256}, (_, i) => 255 * T.ColorManagement.colorSpaceToWorking(
    new T.Color(i / 255, 0, 0), T.SRGBColorSpace).r)
  for (let j = 0; j < 9; j++) {
    const p = j * 4 * count
    for (let k = 0; k < count; k++) {
      const offset = p + k
      vertices[9*k+j] = .01 * (bytes[offset] | bytes[offset+count]<<8 |
        bytes[offset+2*count]<<16 | bytes[offset+3*count]<<24)
      colors[9*k+j] = Math.round(linear[bytes[(36+j%3)*count+k]])
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3,true))
  geometry.computeVertexNormals()
  const mesh = campusMesh(parent,geometry,{vertexColors:true, side:T.DoubleSide})
  mesh.castShadow = true
}

function forest(parent, data, count) {
  const bark = new T.MeshLambertMaterial({color:0x67503b})
  const foliage = new T.MeshLambertMaterial({flatShading:true})
  const trunks = new T.InstancedMesh(new T.CylinderGeometry(.12,.21,1,5,1,true),bark,count)
  const canopy = new T.InstancedMesh(new T.DodecahedronGeometry(1,0),foliage,count)
  const colors = [0x547638,0x608045,0x407557,0x759544,0x788f3e,0x58844c,0x78924f,0x527046]
  const pose = new T.Object3D()
  for (let i = 0; i < count; i++) {
    const k = i*6
    const x = data[k]*.1, y = data[k+1]*.01, z = data[k+2]*.1
    const r = data[k+3]*.009, h = data[k+4]*.01
    pose.position.set(x, y+.34*h, z)
    pose.scale.set(1,h*.72,1)
    pose.rotation.set(0,0,0)
    pose.updateMatrix()
    trunks.setMatrixAt(i,pose.matrix)
    pose.position.y = y+.68*h
    pose.rotation.set(.18*Math.sin(i),i*.51,.25*Math.cos(i))
    pose.scale.set(r,.36*h,r*.96)
    pose.updateMatrix()
    canopy.setMatrixAt(i,pose.matrix)
    const color = new T.Color(colors[Math.abs(data[k+5])%colors.length])
    canopy.setColorAt(i,color.multiplyScalar(.92+.18*Math.sin(i*26.33)))
  }
  canopy.castShadow = canopy.receiveShadow = true
  parent.add(trunks,canopy)
}

async function campus(scene, raw, plate, shape) {
  const {origin:[x0,z0], step, rows, cols, trees, triangles} = shape
  const grid = new Int16Array(raw,0,cols*rows)
  const planting = new Int16Array(raw,grid.byteLength,trees*6)
  const pixels = await createImageBitmap(new Blob([plate]))
  const texture = new T.Texture(pixels)
  texture.colorSpace = T.SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 8
  texture.needsUpdate = true
  buildings(scene,new Uint8Array(raw,grid.byteLength+planting.byteLength),triangles)
  forest(scene,planting,trees)

  // Draw only the nearby ground at full 2 m resolution.
  const side = 480
  const tile = new T.PlaneGeometry(step*side,step*side,side,side)
  tile.rotateX(-Math.PI/2)
  const ground = campusMesh(scene,tile,{map:texture})
  return function centerOn(x,z) {
    const ix = T.MathUtils.clamp(Math.round((x-x0)/step)-side/2,0,cols-1-side)
    const iz = T.MathUtils.clamp(Math.round((z-z0)/step)-side/2,0,rows-1-side)
    const {position,uv} = tile.attributes
    for (let j=0,k=0; j<=side; j++) for (let i=0; i<=side; i++,k++) {
      position.setY(k,grid[(j+iz)*cols + i+ix]*.01)
      uv.setXY(k,(i+ix)/(cols-1),(j+iz)/(rows-1))
    }
    position.needsUpdate = uv.needsUpdate = true
    tile.computeVertexNormals()
    tile.computeBoundingSphere()
    ground.position.set(x0+(ix+side/2)*step,0,z0+(iz+side/2)*step)
  }
}

// Keep the ship, player, guns and their collision volumes in deck coordinates.
// Apply the inverse horizontal ship transform to the campus, as with the wake.
function waterMask(lake) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const ctx = canvas.getContext('2d')
  const vertices = lake.faces.flat()
  const extent = new T.Box2().setFromPoints(vertices.map(([x,,z]) => new T.Vector2(x,z)))
  extent.expandByScalar(1)
  const {x,y:z} = extent.min
  const size = extent.getSize(new T.Vector2())
  const k = canvas.width / size.x, l = canvas.height / size.y
  ctx.fillStyle = '#fff'
  // Draw as one path, normalising winding to avoid seams inside the triangles.
  ctx.beginPath()
  for (const [[u,,v],[a,,b],[c,,d]] of lake.faces) {
    ctx.moveTo((u-x)*k,(v-z)*l)
    if ((a-u)*(d-v) > (c-u)*(b-v)) {
      ctx.lineTo((a-x)*k,(b-z)*l)
      ctx.lineTo((c-x)*k,(d-z)*l)
    } else {
      ctx.lineTo((c-x)*k,(d-z)*l)
      ctx.lineTo((a-x)*k,(b-z)*l)
    }
    ctx.closePath()
  }
  ctx.fill()
  const mask = new T.CanvasTexture(canvas)
  mask.flipY = false
  mask.generateMipmaps = false
  mask.minFilter = T.LinearFilter
  return {mask, bounds:new T.Vector4(x,z,1/size.x,1/size.y)}
}

function chart(lake) {
  const canvas = document.createElement('canvas')
  canvas.id = 'lakeChart'
  canvas.width = 432
  canvas.height = 230
  canvas.setAttribute('aria-label','洪泽湖水面和舰位，北向上')
  document.querySelector('.shipbar').append(canvas)
  const ctx = canvas.getContext('2d')
  const points = lake.faces.flat().map(([x,,z])=>new T.Vector2(x,z))
  const box = new T.Box2().setFromPoints(points)
  const center = box.getCenter(new T.Vector2())
  const size = box.getSize(new T.Vector2())
  const k = Math.min(386/size.x,196/size.y)
  const water = new Path2D()
  for (const [[x,,z],[a,,b],[c,,d]] of lake.faces) {
    water.moveTo(x,z)
    water.lineTo(a,b)
    water.lineTo(c,d)
    water.closePath()
  }
  const [length,width] = lake.modelXZ
  return s => {
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,432,230)
    ctx.fillStyle='#fff7df'
    ctx.font='bold 23px sans-serif'
    ctx.fillText('洪泽湖',3,27)
    ctx.fillText('↑ N',382,27)
    ctx.setTransform(k,0,0,k,216-k*center.x,115-k*center.y)
    ctx.fillStyle='#568f88'
    ctx.fill(water)
    ctx.translate(s.x,s.z)
    ctx.rotate(-s.heading)
    const x=length/2, z=width/2
    ctx.fillStyle='#ffcd70'
    ctx.beginPath()
    ctx.moveTo(-x,0)
    ctx.lineTo(-x+16,-z)
    ctx.lineTo(x,-z)
    ctx.lineTo(x,z)
    ctx.lineTo(-x+16,z)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle='#fff'
    ctx.fillRect(-x+14,-z,6,width)
  }
}

export async function lakeTrial(inflate) {
  const {lake,shape}=JSON.parse(document.getElementById('survey').textContent)
  const shore = createShore(lake)
  const ground = new T.Group(), frame = new T.Group()
  frame.name = 'Hongze'
  frame.add(ground)
  const [raw,plate] = await Promise.all([inflate('scenery'),inflate('plate')])
  const centerOn = await campus(ground,raw,plate,shape)
  centerOn(lake.start.x,lake.start.z)
  const draw = chart(lake)
  let last = -1
  return {
    ...waterMask(lake), frame, shore,
    connect(s) {
      shore.reset(s)
      const query = new URLSearchParams(location.search)
      if (window.parent === window || query.get('campus') !== '1' || !/^https?:$/.test(location.protocol)) return
      const pose=['x','z','yaw'].map(id=>Number(query.get(id)))
      if(['x','z','yaw'].every(id=>query.has(id)) && pose.every(Number.isFinite) &&
         shore.clear(...pose)) [s.x,s.z,s.heading]=pose
      const back = document.createElement('button')
      back.textContent='返回校园'
      back.id='campusReturn'
      back.onclick=()=>parent.postMessage({type:'yukikaze:return',x:s.x,z:s.z,yaw:s.heading},location.origin)
      document.getElementById('wide').hidden=true
      document.querySelector('.tools').prepend(back)
      parent.postMessage({type:'yukikaze:ready'},location.origin)
    },
    update(s) {
      frame.rotation.y=-s.heading
      ground.position.set(-s.x,-lake.level,-s.z)
      if (Math.abs(s.time-last)>.07) {draw(s); last=s.time}
    }
  }
}
