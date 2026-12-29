// SPDX-License-Identifier: MIT
import {foliage} from './foliage.mjs'
// 小五山宿舍外的林荫阶道。距离从快递柜端算起，正偏距为下行左侧。
// 与 terrain74 的 1021160080、1021160079 共用中线，保留原有踏步与路口。
const spine = [
  [-629.402, 346.061], [-645.376, 349.239], [-649.738, 354.444], [-661.084, 360.945],
  [-665.887, 376.572], [-673.300, 394.791], [-682.035, 400.007], [-694.825, 402.554],
]
const parts = []
let distance = 0
for (let i = 1; i < spine.length; ++i) {
  const [x, z] = spine[i - 1]
  const dx = spine[i][0] - x, dz = spine[i][1] - z, len = Math.hypot(dx, dz)
  parts.push({ x, z, dx: dx / len, dz: dz / len, from: distance, to: distance + len })
  distance += len
}

function at(s, d) {
  const p = parts.find(part => part.to >= s)
  return [p.x + p.dx * (s - p.from) + p.dz * d, p.z + p.dz * (s - p.from) - p.dx * d]
}

// 台阶面高程来自地图的静态网格。2 m 高程格在此处只适合估计路边土面，
// 与踏面有数厘米的高差，用于落叶会使其浮空。
const flights = [
  [7.18, 1.317, [406,469,554,651,754,857,957,1051,1149,1253,1358,1463,1567,1668,1767,1863,1953,2032]],
  [41.05, 1.319, [2408,2475,2553,2642,2738,2841,2950,3064,3181,3301,3423,3547,3672,3797,3921,4042,
    4160,4273,4380,4480,4574,4661,4741,4816,4885,4955,5028,5104,5179,5250]],
]

export function trail(ctx) {
  const { T, root, box, rod, ground, block, night } = ctx
  let seed = 39717
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pick = a => a[Math.floor(rand() * a.length)]
  const tau = Math.PI * 2
  const steel = new T.MeshStandardMaterial({color: 0xbac6c7, metalness: 0.56, roughness: 0.26})
  const stone = [0x9e9b8f, 0x99978d, 0x94948c, 0xa2a094]
  const lampMetal = new T.MeshStandardMaterial({color: 0x293630, metalness: 0.42, roughness: 0.46})
  const light = new T.MeshStandardMaterial({
    color: 0xf3e4ba, emissive: 0xffdc91, emissiveIntensity: night ? 1.85 : 0.06, roughness: 0.44,
  })
  function span([x, z], [u, v], y, h, width, material, solid = false) {
    const args = [(x + u) / 2, y, (z + v) / 2, Math.hypot(x - u, z - v), h, width]
    const yaw = Math.atan2(z - v, u - x)
    if (solid) block(...args, yaw)
    return box(...args, material, yaw)
  }

  // 快递柜尽头的高台和不锈钢折栏。侧边封在台上，阶道净宽不变。
  function parapet(a, b, top, join = false) {
    const [x, z] = a, [u, v] = b
    const count = Math.ceil(Math.hypot(x - u, z - v) / 1.37)
    const post = i => [x + (u - x) * i / count, z + (v - z) * i / count]
    block((x + u) / 2, top + 0.25, (z + v) / 2, Math.hypot(x - u, z - v), 1.36, 0.36, Math.atan2(z - v, u - x))
    for (let i = 0; i < count; i++) {
      const p = post(i), q = post(i + 1)
      span(p, q, top - 0.318, 0.52, 0.364, pick(stone))
      span(p, q, top - 0.064, 0.024, 0.392, 0x706d63)
      span(p, q, top - 0.029, 0.058, 0.412, pick([0xb6b4a6, 0xbab9ac]))
    }
    for (let i = join ? 1 : 0; i <= count; ++i) {
      const [px, pz] = post(i)
      rod([px,top,pz], [px,top + 0.953,pz], 0.031, steel, 12)
      rod([px,top,pz], [px,top + 0.042,pz], 0.069, steel, 12)
    }
    for (const h of [0.18, 0.325, 0.47, 0.615, 0.76, 0.95])
      rod([x,top + h,z], [u,top + h,v], h >= 0.94 ? 0.036 : 0.014, steel, 10)
  }
  const elbow = at(8.4, 1.59)
  parapet(at(3.56, 1.59), elbow, -0.025)
  parapet(elbow, at(8.4, 2.74), -0.025, true)
  span(at(3.66, 2.27), at(8.4, 2.27), -0.30, 0.52, 1.14, 0x85817a)

  // 粉化石缘分段找坡，靠近踏步处顺着每一级的高程落下。
  for (const side of [-1, 1]) {
    if (side < 0) {
      for (let i = 0; i < 5; i++)
        span(at(3.1 + i * 0.81, -1.46), at(3.9 + i * 0.81, -1.46), -0.375, 0.39, 0.275, pick(stone))
    }
    for (let i = side > 0 ? 1 : 0; i < 6; ++i) {
      const s = flights[0][0] + i * flights[0][1]
      const h = -flights[0][2][i] / 1000
      const a = at(s, 1.48 * side), b = at(s + 1.307, 1.48 * side)
      span(a, b, h - 0.068, 0.36, 0.27, pick(stone))
      span(a, b, h + 0.13, 0.04, 0.29, 0xb0ac9f)
    }
  }

  // 宿舍院墙沿折线分段跌落。使用小幅可平铺灰砖纹理，砖缝按米对齐。
  const pixels = new Uint8Array(256 * 128 * 4)
  const shades = Array.from({length: 8}, () => rand() * 12 - 6)
  for (let row = 0; row < 128; ++row) {
    const course = Math.floor(row / 32)
    for (let col = 0; col < 256; ++col) {
      const local = (col + 64 * (course % 2)) % 256
      const value = (row % 32 < 3 || local % 128 < 3) ? 167 :
        107 + shades[course * 2 + Math.floor(local / 128)] + rand() * 11
      pixels.set([value, value + 7, value + 3, 255], 4 * (row * 256 + col))
    }
  }
  const brick = new T.DataTexture(pixels, 256, 128)
  brick.colorSpace = T.SRGBColorSpace
  brick.wrapS = brick.wrapT = T.RepeatWrapping
  brick.magFilter = T.LinearFilter
  brick.minFilter = T.LinearMipmapLinearFilter
  brick.generateMipmaps = true
  brick.needsUpdate = true
  const brickMat = new T.MeshStandardMaterial({map:brick, roughness:0.92})
  const wall = [[-632.6,349.08], [-637.25,350.58], [-643.57,352.17], [-647.39,356.84], [-654.8,361.02]]
  for (let i = 1; i < wall.length; ++i) {
    const [x, z] = wall[i-1], [u, v] = wall[i]
    const len = Math.hypot(u-x, v-z), dx = (u-x)/len, dz = (v-z)/len
    const n = Math.ceil(len / 3.5)
    const here = (s, d = 0) => [x + dx * s + dz * d, z + dz * s - dx * d]
    for (let j = 0; j < n; ++j) {
      const a = here(len*j/n), b = here(len*(j+1)/n)
      const y = ground(...a)
      const panel = span(a, b, y + 0.73, 2.34, 0.248, brickMat, true)
      const uv = panel.geometry.attributes.uv
      for (let k = 0; k < uv.count; ++k)
        uv.setXY(k, uv.getX(k) * len / n / 0.52, uv.getY(k) * 9)
      span(a, b, y - 0.04, 0.71, 0.31, 0x817971)
      span(a, b, y + 0.31, 0.052, 0.326, 0x999286)
      span(a, b, y + 1.83, 0.186, 0.299, 0xa8ab98)
      span(a, b, y + 1.932, 0.07, 0.381, 0xc1bda8)
      const yaw = Math.atan2(-dz, dx)
      const pillars = (i === wall.length-1 && j === n-1) ? [a,b] : [a]
      for (const [px, pz] of pillars) {
        box(px, y+0.72, pz, 0.353,2.59,0.353,0xb5b39e,yaw)
        box(px, y+2.028, pz, 0.395,0.09,0.395,0x677466,yaw)
      }
      span(a, b, y + 2.102, 0.105, 0.104, 0x425552)
      for (const side of [1,-1]) {
        const p = here(len*j/n,side*0.121), q = here(len*(j+1)/n,side*0.121)
        span(p, q, y+2.007, 0.065, 0.285, 0x425552).rotateX(-side * 0.46)
        const tiles = Math.round(len / n / 0.157)
        for (let k = 0; k < tiles; ++k) {
          const s = len * (j + (k + 0.5)/tiles) / n
          const [ax,az] = here(s), [bx,bz] = here(s,side*0.264)
          rod([ax,y+2.092,az], [bx,y+1.966,bz], 0.039, pick([0x4b615d,0x405451,0x526761]), 7)
        }
      }
    }
  }

  // 路灯只点亮灯罩，夜景不额外增加逐帧光源。
  function lamp(s, d) {
    const [x, z] = at(s, d), y = ground(x, z)
    function tier(lo, hi, a, b, mat = lampMetal, count = 10) {
      const part = new T.Mesh(new T.CylinderGeometry(b, a, hi - lo, count), mat)
      part.position.set(x, y + (lo + hi) / 2, z)
      root.add(part)
    }
    box(x, y + 0.01, z, 0.42, 0.23, 0.42, 0x878278, -0.15)
    tier(0.12, 0.18, 0.171, 0.163)
    tier(0.18, 0.23, 0.139, 0.10)
    tier(0.23, 0.65, 0.10, 0.078)
    tier(0.64, 0.70, 0.095, 0.073)
    tier(0.70, 2.58, 0.061, 0.047)
    tier(2.55, 2.62, 0.068, 0.068)
    tier(2.62, 2.74, 0.058, 0.147, lampMetal, 6)
    tier(2.74, 3.07, 0.135, 0.222, light, 6)
    for (let i = 0; i < 6; ++i) {
      const u = Math.sin(tau * i / 6), v = Math.cos(tau * i / 6)
      rod([x + u*0.136,y + 2.733,z + v*0.136], [x + u*0.222,y + 3.072,z + v*0.222], 0.011, lampMetal, 6)
    }
    tier(3.07, 3.11, 0.285, 0.285, lampMetal, 6)
    tier(3.11, 3.23, 0.285, 0.058, lampMetal, 6)
    tier(3.23, 3.31, 0.053, 0.019)
    block(x, y + 1.35, z, 0.22, 2.70, 0.22)
  }
  lamp(9.25, 1.98)
  lamp(29.5, 2.04)
  lamp(55.5, -1.90)
  lamp(79.7, 2.03)

  // 苏铁、树根和落叶共用一张非索引网格。绿篱另用随坡起伏的叶片层。
  const pos = [], rgb = [], tint = new T.Color()
  function triangle(a, b, c, color, k = 1) {
    pos.push(...a, ...b, ...c)
    tint.setHex(color).multiplyScalar(k)
    for (let i = 0; i < 3; ++i) rgb.push(tint.r, tint.g, tint.b)
  }
  function leaf(x,y,z,angle,length,width,rise,col,fold) {
    const u = Math.cos(angle), v = Math.sin(angle)
    const midX = x+u*length*0.47, midZ = z+v*length*0.47, midY = y+rise*0.45+fold
    const a = [x,y,z], b = [x+u*length,y+rise,z+v*length]
    const l = [midX+v*width,midY,midZ-u*width], r = [midX-v*width,midY,midZ+u*width]
    triangle(a,b,l,col,0.80)
    triangle(b,a,r,col)
  }

  const shrubs=foliage(ctx,621)
  function hedge(s0,s1,offset,high){
    // Put the underlayer below the leaf tips and let it follow every bend.
    shrubs.hedge(s1-s0,(i,d)=>{
      const [x,z]=at(s0+i,offset+d)
      return [x,ground(x,z),z]
    },.78,high)
  }
  // 在分岔、灯座和较粗的树根处断开。
  for (const row of [
    [3.4,9.6,-2.16,0.81], [10.1,15.4,-2.22,0.68], [17.1,21.9,-2.12,0.50],
    [11.0,14.7,2.13,0.58], [24.9,28.6,2.12,0.51],
    [42.3,49.2,2.05,0.64], [47.1,51.6,-2.20,0.58], [53.1,60.1,2.08,0.61],
    [56.1,63.2,-2.06,0.72], [62.1,69.8,2.11,0.70], [65.6,71.8,-2.12,0.60],
    [73.2,80.9,-2.16,0.68], [73.7,78.9,2.07,0.57], [83.1,88.1,2.04,0.69],
    [83.3,87.2,-2.11,0.68],
  ]) hedge(...row)
  shrubs.finish()

  // 围墙与拐弯之间的矮苏铁，叶子沿弧形主脉两列生长。
  function cycad(s,d,scale) {
    const [x,z] = at(s,d), y = ground(x,z)
    rod([x,y-0.13,z], [x,y+scale*0.59,z], scale*0.095, 0x65533a, 8)
    for (let f = 0; f < 17; f++) {
      const a = f*2.4, u = Math.cos(a), v = Math.sin(a), reach = scale*(0.40+f*0.025)
      const color = pick([0x396c37,0x265b32,0x427441,0x3c693a])
      const rib = t => [x+reach*u*t,y+scale*(0.56+t*(1.37-0.041*f)-0.89*t*t),z+reach*v*t]
      for (let j = 0; j < 6; ++j) rod(rib(j/6),rib((j+1)/6),0.008*scale,color,4)
      for (let j = 0; j < 22; j++) {
        const t = 0.19+j/28
        const [px,py,pz] = rib(t)
        for (const dir of [-1,1])
          leaf(px,py,pz,a+dir*1.06,0.18*scale*Math.sin(Math.PI*t),0.014*scale,0.05-t*0.087,color,0.022)
      }
    }
  }
  cycad(20.7,2.12,0.77)
  cycad(23.96,2.41,0.90)
  cycad(31.1,2.61,0.64)

  const dried = [0xa57945,0x927041,0x916544,0xbca364,0x766444,0x957f4d,0x815e3e]
  function fallen(x,y,z) {
    leaf(x,y,z,rand()*tau,0.049+rand()*0.069,0.014+rand()*0.012,rand()*0.009,pick(dried),rand()*0.013)
  }
  // 与现有树干的中心对齐，沿地面采点收尖，不另立一排树。
  function roots(x,z,size) {
    const bare = [0x6a5038,0x69543f,0x786046,0x695039]
    const start = [x,ground(x,z)+0.028,z]
    let previous
    for(let i = 0; i <= 23; ++i) {
      const a = i*tau/23, r = size*((i===0 || i===23) ? 1 : 0.86+rand()*0.36)
      const px = x+r*Math.cos(a), pz = z+r*Math.sin(a)
      const edge = [px,ground(px,pz)-0.009,pz]
      if (previous) triangle(start,previous,edge,pick(bare))
      previous = edge
    }
    for (let n = 0; n < 8; ++n) {
      const a = (n+rand()*0.78)*tau/8, length = size*(0.82+rand()*0.59)
      let prev
      for (let j = 0; j <= 5; ++j) {
        const t = j/5, r = 0.15+t*length, dir = a+Math.sin(j+n)*0.15
        const u = Math.cos(dir), v = Math.sin(dir), px = x+r*u, pz = z+r*v
        const h = ground(px,pz), w = size*(0.132-0.12*t)
        const next = [[px-v*w,h-0.04,pz+u*w], [px,h+w*(1.79-t)-0.015,pz], [px+v*w,h-0.04,pz-u*w]]
        if (prev) for (let k = 0; k < 2; ++k) {
          triangle(prev[k],prev[k+1],next[k],0x513925)
          triangle(next[k],prev[k+1],next[k+1],0x564130)
        }
        prev = next
      }
    }
    for(let j = 0; j < 86; ++j) {
      const a = rand()*tau, r = size*(0.55+rand()*1.1)
      const px = x+r*Math.cos(a), pz = z+r*Math.sin(a)
      fallen(px,ground(px,pz)+0.019,pz)
    }
  }
  for (const tree of [
    [-659.4,350.7,0.82],[-652.5,364.6,1.1],[-659.3,367.2,1.32],[-668.4,368.7,1.3],
    [-659.1,373.5,1.55],[-671.3,375.8,1.36],[-669.5,401,1.6],[-687.1,397,1.1],
  ]) roots(...tree)
  // 拐角不铺贴花，保留原网格的斜切缝。其余踏步仅在两侧模拟积叶。
  for (const [start, depth, levels] of flights)
    levels.forEach((mm,index)=>{
      const mid = start+(index+0.5)*depth
      if (parts.some(p => Math.abs(p.to-mid)<1.12)) return
      for (let i = 0; i < 8; ++i) {
        const d = (rand()<0.5 ? -1 : 1) * (rand()<0.83 ? 0.88+rand()*0.23 : rand()*0.9)
        const [x,z] = at(mid+(rand()-0.5)*0.97,d)
        fallen(x,0.006-mm/1000,z)
      }
    })
  // 林下三岔口，落叶止于通道边缘，保留另一支台阶。
  for(const [start,end,d] of [[25,30,-1.66],[30,34,1.83],[38,42,1.89],[41,46,-1.85],[70,71,1.92]]) {
    for(let i = 0; i < 65; ++i) {
      const [x,z] = at(start+rand()*(end-start),d+(rand()-0.5)*0.70)
      fallen(x,ground(x,z)+0.017,z)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const undergrowth = new T.Mesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:0.93}))
  undergrowth.name = '阶道 / 苏铁、树根和落叶'
  undergrowth.receiveShadow = true
  root.add(undergrowth)
}
