// SPDX-License-Identifier: MIT
// 独立试骑场景，单位为米。标线仅作参照，不参与碰撞。
import * as T from 'three'

export function makeTrack(scene) {
  const { sin, cos, PI } = Math
  const root = new T.Group()
  root.name = '榕荫试骑场'
  scene.add(root)
  let seed = 83672
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  const between = (lo, hi) => lo + (hi - lo) * rand()
  const pick = list => list[Math.floor(rand() * list.length)]
  const vec = (x, y, z) => new T.Vector3(x, y, z)
  const up = vec(0, 1, 0)
  const yaw = a => new T.Quaternion().setFromAxisAngle(up, a)
  const lit = options => new T.MeshLambertMaterial(options)

  // 所有图样在本地一次生成，离线浏览也无需读外部贴图。
  function paint(size, draw) {
    const c = document.createElement('canvas')
    c.width = c.height = size
    draw(c.getContext('2d'), size)
    const tex = new T.CanvasTexture(c)
    tex.colorSpace = T.SRGBColorSpace
    return tex
  }
  const grain = paint(512, (p, size) => {
    const pixels = p.createImageData(size, size)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const g = 216 + 29 * (rand() + rand() - 1) + (rand() < 0.05 ? between(-68, 35) : 0)
      pixels.data.set([g, g, g, 255], i)
    }
    p.putImageData(pixels, 0, 0)
    for (let i = 0; i < 2900; i++) {
      p.fillStyle = i % 3 ? 'rgba(52,50,48,.14)' : 'rgba(255,255,255,.27)'
      p.fillRect(size * rand(), size * rand(), between(.3, 2.5), between(.3, 2))
    }
  })
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.anisotropy = 8
  const haze = paint(128, p => {
    const grad = p.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, '#fff')
    grad.addColorStop(.3, 'rgba(255,255,255,.66)')
    grad.addColorStop(.72, 'rgba(255,255,255,.13)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    p.fillStyle = grad
    p.fillRect(0, 0, 128, 128)
  })
  const spray = paint(256, p => {
    // 枝叶外缘保留空隙，内层叠成一团，避免榕冠看成整块球面。
    for (let i = 0; i < 67; i++) {
      const a = i * 2.4, r = Math.sqrt(rand()) * 91
      const x = 128 + r * cos(a), y = 128 + r * sin(a)
      const v = 64 - .16 * y + between(0, 21)
      for (let j = 0; j < 52; j++) {
        const t = 2 * PI * rand(), d = Math.sqrt(rand()) * 29
        p.fillStyle = 'hsl(80,15%,' + (v + between(-8, 12)) + '%)'
        p.beginPath()
        p.ellipse(x + d * cos(t), y + d * sin(t), between(4, 10), between(2, 5), t, 0, 2 * PI)
        p.fill()
      }
    }
  })
  const plain = lit()
  const leaves = lit({ map: spray, alphaTest: .34, side: T.DoubleSide,
    emissive: 0x303a18, emissiveIntensity: .55 })
  const glass = lit({ color: 0xffffff, emissive: 0xffcb84, emissiveIntensity: 0 })
  const lamps = lit({ color: 0xffffff, emissive: 0xffebbc, emissiveIntensity: 0 })
  const shade = new T.MeshBasicMaterial({
    map: haze, transparent: true, depthWrite: false, opacity: .59, color: 0x142222
  })
  const glow = new T.MeshBasicMaterial({
    map: haze, transparent: true, depthWrite: false, opacity: 0, color: 0xffc775,
    blending: T.AdditiveBlending, side: T.DoubleSide
  })
  const cube = new T.BoxGeometry()
  const plane = new T.PlaneGeometry()
  const flat = new T.PlaneGeometry().rotateX(-PI / 2)
  const stem = new T.CylinderGeometry(.72, 1, 1, 7)
  const branch = new T.CylinderGeometry(.54, 1, 1, 6, 1, true)
  const crown = new T.IcosahedronGeometry(1, 1)
  // 保留平滑的球面法线，轮廓轻微扰动，避免树冠出现规则折面。
  const verts = crown.attributes.position
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i), y = verts.getY(i), z = verts.getZ(i)
    const r = 1 + .08 * sin(5 * x + 3 * z) * cos(8 * y - z)
    verts.setXYZ(i, x * r, y * r, z * r)
  }
  const batches = new Map()
  function put(geometry, mat, tint, position, scale, rotation = yaw(0), cast = false) {
    const key = [geometry.id, mat.id, cast].join('/')
    if (!batches.has(key)) batches.set(key, { geometry, mat, cast, parts: [] })
    const matrix = new T.Matrix4().compose(position, rotation, scale)
    batches.get(key).parts.push({ matrix, color: new T.Color(tint) })
  }
  function box(color, x, y, z, w, h, d, angle = 0, mat = plain, cast = false) {
    put(cube, mat, color, vec(x, y, z), vec(w, h, d), yaw(angle), cast)
  }
  function stick(a, b, radius, color, geo = branch) {
    const delta = b.clone().sub(a)
    const turn = new T.Quaternion().setFromUnitVectors(up, delta.clone().normalize())
    put(geo, plain, color, a.clone().lerp(b, .5), vec(radius, delta.length(), radius), turn, true)
  }
  function spot(mat, x, z, w, d, height = .012) {
    put(flat, mat, 0xffffff, vec(x, height, z), vec(w, 1, d))
  }
  function mesh(geo, mat, name) {
    const m = new T.Mesh(geo, mat)
    m.name = name
    m.receiveShadow = true
    root.add(m)
    return m
  }

  // 单一平面接收车身、车轮和灯光的阴影。各区以轻微色差区分材料。
  // 在车道、步道交界局部加密，草地及楼背后只需少数顶点。
  const xs = [-110, -60, -40, -39.4, -39, -36.74, -36.6]
  for (let i = -36; i < -5; i += 3) xs.push(i)
  xs.push(-5.1, -4.95, -3, -2, -1.33, -1, -.65, 0)
  xs.push(...xs.slice(0, -1).reverse().map(x => -x))
  const zs = [-150, -98, -85, -84.4, -84, -81.74, -81.6]
  for (let i = -81; i < 0; i += 3) zs.push(i)
  zs.push(0, ...zs.slice().reverse().map(z => -z))
  const ground = new T.PlaneGeometry(220, 300, xs.length - 1, zs.length - 1).rotateX(-PI / 2)
  const pos = ground.attributes.position
  const colors = []
  for (let i = 0; i < pos.count; i++) {
    const x = xs[i % xs.length], z = zs[Math.floor(i / xs.length)]
    pos.setXYZ(i, x, 0, z)
    const ax = Math.abs(x), az = Math.abs(z)
    const col = new T.Color(ax > 39 || az > 84 ? 0x879c6b : ax > 36.6 || az > 81.6 ? 0xc2b8a9 :
      ax < 5 && az < 70 ? 0x777e81 : 0x898e8f)
    const wear = Math.exp(-((ax - .9) ** 2) / .12)
    col.multiplyScalar(.99 + .025 * sin(.33 * z + x) + .015 * cos(.7 * x) - .06 * wear + between(-.035, .035))
    colors.push(col.r, col.g, col.b)
    ground.attributes.uv.setXY(i, x / 5.5, z / 5.5)
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh(ground, lit({ map: grain, vertexColors: true }), '沥青试车道与步道')

  // 用一组几何面绘制白漆、黄边、弧形路线和箭头，没有深度或物理厚度。
  const points = [], tints = [], uv = []
  const white = 0xf4f2df, yellow = 0xe7b655, faint = 0xbabfbc
  function tri(color, a, b, c) {
    const tint = new T.Color(color)
    for (const [x, z] of [a, b, c]) {
      points.push(x, .002, z)
      tints.push(tint.r, tint.g, tint.b)
      uv.push(x / 5.5, z / 5.5)
    }
  }
  function line(color, x, z, u, v, width) {
    const s = width / (2 * Math.hypot(u - x, v - z))
    const a = (v - z) * s, b = (x - u) * s
    const p = [x + a, z + b], q = [x - a, z - b], r = [u - a, v - b], t = [u + a, v + b]
    tri(color, p, q, r)
    tri(color, p, r, t)
  }
  function arc(color, x, z, radius, from, sweep, width, steps) {
    for (let j = 0; j < steps; j++) {
      const a = from + j * sweep / steps, b = a + sweep / steps
      line(color, x + radius * cos(a), z + radius * sin(a), x + radius * cos(b), z + radius * sin(b), width)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 4.5
    line(yellow, x, -68, x, 68, .13)
    line(faint, x * 1.1, -68, x * 1.1, 68, .075)
    for (let z = -66; z < 67; z += 6) {
      line(white, side * 1.69, z - 1.42, side * 1.69, z + 1.42, .12)
    }
    for (let z = -60; z <= 60; z += 10) {
      line(white, x - side * .45, z, x - side * .14, z, .19)
    }
    // 两侧环形练习线，圆头回转区和中央直道互不交叠。
    for (const k of [-1, 1]) {
      const u = side * 19 + k * 10
      line(faint, u, -54, u, 54, .095)
      arc(faint, side * 19, k * 54, 10, 0, k * PI, .095, 42)
      for (let i = 0; i < 7; i++) {
        const lane = side * 19 + 1.6 * (i - 3)
        line(white, lane, k * 40, lane, k * 40.45, .11)
      }
    }
    // 限制线之外是人行道。车道端部小段梳齿线给出减速参照。
    line(yellow, side * 34.8, -79.8, side * 34.8, 79.8, .16)
    line(yellow, -34.8, side * 79.8, 34.8, side * 79.8, .16)
    for (let j = -4; j <= 4; j++) {
      const u = j * .9
      line(white, u, side * 69.8, u, side * 72.1, .43)
    }
  }
  for (const z of [-56, -32, -8, 8, 32, 56]) {
    const s = Math.sign(z)
    tri(white, [-.56, z], [.56, z], [0, z + 1.6 * s])
    line(white, 0, z, 0, z - 1.45 * s, .24)
  }
  // 直道两端的单车图记，纵向拉伸以便从低视角识别。
  for (const sign of [-1, 1]) {
    const p = (x, y) => [-sign * x, sign * (26 + 1.9 * y)]
    const stroke = (x, y, u, v) => line(white, ...p(x, y), ...p(u, v), .079)
    for (const hub of [-.63, .63]) {
      for (let j = 0; j < 24; j++) {
        const a = PI * j / 12, b = a + PI / 12
        stroke(hub + .355 * cos(a), .355 * sin(a), hub + .355 * cos(b), .355 * sin(b))
      }
    }
    stroke(-.63, 0, -.27, .5)
    stroke(-.63, 0, -.05, 0)
    stroke(-.05, 0, -.32, .69)
    stroke(-.48, .69, -.21, .69)
    stroke(-.05, 0, .45, .5)
    stroke(-.27, .5, .45, .5)
    stroke(.63, 0, .39, .75)
    stroke(.39, .75, .69, .75)
  }
  const stripes = new T.BufferGeometry()
  stripes.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  stripes.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  stripes.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  stripes.computeVertexNormals()
  const paintLines = lit({ map: grain, vertexColors: true, side: T.DoubleSide,
    emissive: 0x253346, emissiveIntensity: 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  mesh(stripes, paintLines, '试骑标线')

  // 局部 +Z 指向场内。教学楼按开间搭出深窗、出挑连廊、柱廊和瓦檐。
  function facade(x, z, angle, bays, floors, main = false) {
    const bay = 3.62, width = bay * bays, h = 3.58 * floors
    const px = (u, v) => x + u * cos(angle) + v * sin(angle)
    const pz = (u, v) => z - u * sin(angle) + v * cos(angle)
    const block = (col, u, y, v, w, t, d, mat, cast) =>
      box(col, px(u, v), y, pz(u, v), w, t, d, angle, mat, cast)
    const stone = 0xe1d1b3, rail = 0x526765, red = pick([0xa45440, 0xa05a47, 0x994b36])
    block(red, 0, h / 2, -6, width, h, 12, plain, true)
    block(0x886251, 0, .43, 0, width, .86, .17)
    for (let floor = 0; floor < floors; floor++) {
      const y = floor * 3.58
      block(stone, 0, y + .18, .67, width + .44, .23, 1.8)
      block(rail, 0, y + 1.08, 1.41, width, .077, .082)
      block(0xb39677, 0, y + .66, 1.4, width, .11, .075)
      for (let j = 0; j < bays; j++) {
        const u = (j - (bays - 1) / 2) * bay
        const active = rand() < .41
        block(0x513e36, u, y + 1.91, .054, 2.79, 2.38, .16)
        block(pick([0x416369, 0x53747c, 0x39535c]), u, y + 1.9, .162, 2.51, 2.12, .08,
          active ? glass : plain)
        block(stone, u, y + .78, .255, 2.88, .125, .33)
        block(0xb4bbb0, u, y + 1.93, .242, .065, 2.12, .06)
        block(0xc8c7b4, u, y + 2.43, .243, 2.5, .075, .06)
        block(rail, u, y + .69, 1.405, .068, .76, .08)
      }
    }
    for (let j = 0; j <= bays; j++) {
      const u = j * bay - width / 2
      block(stone, u, h / 2, 1.25, .32, h, .43)
      block(0xb18f70, u, .43, 1.25, .53, .86, .56)
    }
    block(stone, 0, h + .035, -5, width + 1.4, .38, 13.83)
    for (const s of [-1, 1]) {
      const roof = yaw(angle).multiply(new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), s * .25))
      put(cube, plain, 0x3d5353, vec(px(0, -5 + s * 3.55), h + 1.07, pz(0, -5 + s * 3.55)),
        vec(width + 2, .36, 7.49), roof)
    }
    block(0x536866, 0, h + 2, -5, width + 2.3, .36, .34)
    if (main) {
      block(red, 0, h / 2 + 1.5, 1.92, 10.6, h + 3, 3.28, plain, true)
      for (let i = -1; i < 2; i++) {
        block(0x264149, i * 3.1, 3.12, 3.6, 2.57, 5.79, .14)
        block(0x3b575c, i * 3.1, 3.06, 3.71, 2.41, 4.53, .056, glass)
        block(0xb0ac9d, i * 3.1, 2.97, 3.76, .092, 4.73, .09)
        block(0xb0ac9d, i * 3.1, 3.9, 3.76, 2.54, .092, .09)
        block(0x576365, i * 3.1, 1.76, 3.78, 2.46, .12, .11)
        for (let j = 0; j < 5; j++) {
          block(0x9fafa7, i * 3.1, 7.6 + j * 1.16, 3.75, 1.67, .083, .1)
        }
        block(0x578086, i * 3.1, 9.83, 3.6, 1.65, 6.22, .25, i === 0 ? glass : plain)
        block(stone, i * 3.1, 9.83, 3.75, .15, 6.22, .11)
      }
      for (let j = 0; j < 4; j++) {
        block(0xc2b8a1, 0, .08 + j * .165, 4.91, 12.53 - j * .18, .165, 6.54 - j * .84)
      }
      block(stone, 0, 6.39, 4, 11.7, .36, 4.88)
      block(0x344640, 0, 6.76, 4, 12.03, .28, 5.05)
      for (const s of [-1, 1]) {
        block(stone, s * 4.8, 3.21, 5.63, .72, 6.42, .72)
        block(stone, s * 5.06, h * .5 + 1.43, 3.53, .56, h + 2.86, .43)
      }
      block(stone, 0, h + 3, 1.91, 11.26, .5, 4.15)
      block(0x405351, 0, h + 3.46, 1.91, 11.78, .44, 4.72)
      // 门楼圆钟。这里只用固定指针作为校园地标。
      const disc = new T.CircleGeometry(1, 36)
      for (const [r, dz, color] of [[1.61, 3.67, 0x543d30], [1.41, 3.72, 0xffefd0]]) {
        put(disc, plain, color, vec(px(0, dz), h + .62, pz(0, dz)), vec(r, r, 1), yaw(angle))
      }
      for (const [a, length] of [[1.07, 1.18], [-.76, .94]]) {
        const pt = vec(px(0, 3.85), h + .62, pz(0, 3.85))
        stick(pt, pt.clone().add(vec(sin(a) * length, cos(a) * length, 0)), .086, 0x253331, stem)
      }
    }
  }
  facade(0, -96, 0, 17, 4, true)
  facade(-17, 101, PI, 12, 4)
  facade(29, 102, PI, 11, 3)
  for (const s of [-1, 1]) {
    facade(57 * s, -52, -s * PI / 2, 14, 4)
    facade(60 * s, 9, -s * PI / 2, 11, 5)
    facade(54 * s, 63, -s * PI / 2, 13, 3)
  }

  // 每棵树独立分叉，侧枝带垂根。体块上叠不同朝向的叶簇以软化剪影。
  function banyan(x, z, k) {
    const at = (dx, y, dz) => vec(x + dx * k, y * k, z + dz * k)
    const trunk = pick([0x705d49, 0x635645, 0x6a6454])
    const fork = at(between(-.36, .36), 2.75, between(-.34, .34))
    stick(at(0, 0, 0), fork, .54 * k, trunk, stem)
    spot(shade, x, z, 12 * k, 10 * k)
    for (let i = 0; i < 5; i++) {
      const a = i * PI * .4 + rand() * .64
      const dx = cos(a), dz = sin(a)
      const dy = between(4, 5.35)
      const elbow = at(dx * 1.46, dy - .83, dz * 1.46)
      const end = at(dx * 3.33, dy, dz * 3.33)
      stick(at(.94 * dx, .014, .94 * dz), at(0, 1.35, 0), .21 * k, trunk)
      stick(fork, elbow, .235 * k, trunk)
      stick(elbow, end, .153 * k, trunk)
      if (rand() < .57) {
        const drop = elbow.clone().lerp(end, .34)
        stick(drop, drop.clone().add(vec(.035, -between(1.05, 2.23) * k, .06)), .035 * k, trunk)
      }
      const y = dy + 1.06, col = pick([0x4a7144, 0x557849, 0x43673b, 0x4d723a])
      put(crown, plain, col, at(2.4 * dx, y, 2.4 * dz), vec(2.18 * k, 1.38 * k, 2.22 * k), yaw(a), true)
      for (let j = 0; j < 9; j++) {
        const t = a + j * 2.4, r = between(2.13, 2.48)
        const center = at(2.4 * dx + r * cos(t), y + between(-.76, .88), 2.4 * dz + r * sin(t))
        const rot = yaw(PI / 2 - t).multiply(new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), -.42))
        put(plane, leaves, pick([0x91ae62, 0x82a15c, 0x7e9958, 0x7fa568]), center,
          vec(3.65 * k, 3.07 * k, 1), rot)
      }
    }
    put(crown, plain, 0x597949, at(0, 6.15, 0), vec(3.55 * k, 1.97 * k, 3.5 * k), yaw(rand()), true)
    for (let i = 0; i < 8; i++) {
      const a = PI * i * .25
      put(plane, leaves, 0x9bb367, at(cos(a) * 2, 7.1, sin(a) * 2), vec(4 * k, 3.68 * k, 1), yaw(a))
    }
  }
  function lamp(x, z, nx, nz) {
    const at = (t, y) => vec(x + nx * t, y, z + nz * t)
    const angle = Math.atan2(nx, nz)
    const steel = 0x35494b
    stick(at(0, 0), at(0, 5.97), .095, steel, stem)
    stick(at(0, 0), at(0, .94), .183, 0x576663, stem)
    stick(at(0, 5.72), at(1.32, 6.29), .081, steel, stem)
    stick(at(0, 5.27), at(.84, 6.08), .045, steel, stem)
    const head = at(1.53, 6.29)
    box(steel, head.x, head.y, head.z, .56, .19, 1.06, angle)
    box(0xfff6d9, head.x, head.y - .125, head.z, .47, .095, .91, angle, lamps)
    for (let i = 0; i < 2; i++) {
      put(plane, glow, 0xffeed0, at(1.53, 6.12), vec(2.66, 2.12, 1), yaw(angle + i * PI / 2))
    }
    spot(glow, x + nx * 4.4, z + nz * 4.4, 15, 15)
    spot(shade, x, z, 1.7, 1.7)
  }
  for (const s of [-1, 1]) {
    box(0xb9b5a0, 36.74 * s, .048, 0, .26, .096, 163.2)
    box(0xb9b5a0, 0, .048, 81.74 * s, 73.74, .096, .26)
    for (let i = -4; i <= 4; i++) lamp(38 * s, 18 * i, -s, 0)
    for (const x of [-32, -18, -6, 6, 18, 32]) lamp(x, 83.4 * s, 0, -s)
    for (let i = -4; i < 4; i++) {
      const z = 18 * i + between(7, 11)
      banyan(s * between(41.8, 43.7), z, between(.91, 1.22))
      const hedge = s * 40.3
      box(0x45683e, hedge, .39, z, 1.5, .78, 10.5)
      for (let j = 0; j < 10; j++) {
        const dz = z + j * 1.04 - 4.7
        put(plane, leaves, pick([0x91ac5c, 0x729353, 0x83a44b]),
          vec(hedge - s * .76, between(.48, .71), dz), vec(between(2.33, 3.14), 1.4, 1), yaw(-s * PI / 2 + rand() * .2))
      }
    }
    for (const x of [-40, -24, -11, 11, 24, 40]) {
      banyan(x + between(-1, 1), 86.7 * s, between(.82, 1.03))
    }
  }
  // 楼间远处连续的校园树带遮住场地边缘，复用枝叶与树冠批次。
  for (const s of [-1, 1]) {
    function grove(x, z, angle) {
      const k = between(4.5, 8.5), tint = pick([0x466847, 0x4e7455, 0x6e9050])
      put(crown, plain, tint, vec(x, k * .4, z), vec(9, k * .91, 8), yaw(angle))
      put(plane, leaves, 0x8aab63, vec(x, k, z), vec(16, k * 1.45, 1), yaw(angle))
    }
    for (let z = -112; z <= 112; z += 7) grove(s * between(83, 90), z, -s * PI / 2)
    for (let x = -84; x <= 84; x += 7) grove(x, s * between(125, 133), s < 0 ? 0 : PI)
  }
  for (const { geometry, mat, cast, parts } of batches.values()) {
    const set = new T.InstancedMesh(geometry, mat, parts.length)
    set.name = '试骑场 · ' + geometry.type
    set.castShadow = cast
    set.receiveShadow = !mat.transparent
    set.renderOrder = mat === glow ? 2 : mat === shade ? 1 : 0
    parts.forEach(({ matrix, color }, i) => {
      set.setMatrixAt(i, matrix)
      set.setColorAt(i, color)
    })
    root.add(set)
  }

  function update(x, z, night) {
    const amount = T.MathUtils.clamp(night, 0, 1)
    paintLines.emissiveIntensity = .5 * amount
    glass.emissiveIntensity = .89 * amount
    leaves.emissiveIntensity = .55 - .43 * amount
    lamps.emissiveIntensity = 3.8 * amount
    glow.opacity = .39 * amount
    glow.visible = amount > .001
    shade.opacity = .59 - .22 * amount
  }
  update(0, 0, 0)
  return { update, fence: '平地试骑区宽 70 米、长 160 米，横向 ±35 米，纵向 ±80 米。' }
}
