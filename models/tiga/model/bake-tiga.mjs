// The original GLB BIN chunk is an immutable prefix of the result.
import { readFileSync, writeFileSync } from 'node:fs'
import * as T from '../../../engine/node_modules/three/build/three.module.js'
import { GLTFLoader } from '../../../engine/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import { output as local } from './output.cjs'
import assert from 'node:assert/strict'
import { pack, unpack } from './glb.cjs'
import {walkStride as stride,runStride,forms} from '../play/src/forms.mjs'
import {moves} from '../play/src/skillList.mjs'
import { beamPhase,FIRE,END,RELEASE } from '../play/src/beamTiming.mjs'
import { makeTiga } from '../play/src/tiga.mjs'

const credit = 'Wushan · newly built geometry from supplied photos. Rig proportions reference Extrazhang · https://blendswap.com/blend/26877 · CC BY-NC 4.0'
const output = '迪迦复合型-53米'

async function loadRig({ json, bin }) {
  // No DOM in Node. Skip PNG decoding in this disposable loader copy only.
  const copy = structuredClone(json)
  for (const m of copy.materials) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.emissiveTexture }
  delete copy.images
  delete copy.textures
  delete copy.samplers
  const result = await new GLTFLoader().parseAsync(pack(copy, bin).buffer, '')
  const objects = new Map()
  result.scene.traverse(o => {
    // GLTFLoader sanitizes periods in bone names. Bind channels by glTF index.
    const index = result.parser.associations.get(o)?.nodes
    if (index !== undefined) objects.set(index, o)
  })
  assert.equal(objects.size, json.nodes.length)
  return { ...result, objects }
}

const source = unpack(readFileSync(local('new.glb')))
const json = structuredClone(source.json)
const { scene, objects } = await loadRig(source)
const { root, pose } = makeTiga(T, scene)
const motion = new T.Group()
motion.add(root)

// Reproduce every live transform above the imported armature, including
// GLTFLoader's own scene group. Helper lights and contact markers stay in JS.
const sceneDef = json.scenes[json.scene ?? 0]
const wrapperNames = ['TigaModel', 'TigaRig', 'TigaPlacement']
for (let node = scene, i = 0; ; node = node.parent, ++i) {
  assert.ok(node, 'The original scene must be a descendant of the live rig')
  const name = node === motion ? 'TigaMotion' : wrapperNames[i] ?? 'TigaGroup' + i
  const id = json.nodes.push({ name, children: sceneDef.nodes }) - 1
  objects.set(id, node)
  sceneDef.nodes = [id]
  if (node === motion) break
}
json.asset.extras = { ...json.asset.extras, credit, license: 'https://creativecommons.org/licenses/by-nc/4.0/' }
sceneDef.extras = { ...sceneDef.extras, credit, forward: '-Z', up: '+Y', units: 'metres', height: 53 }
json.animations ??= []

const FPS=30, speed=forms.multi.walk, runSpeed=forms.multi.run, gravity=9.81
const growth = 4.65 * .505, idle = 8
const ease = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t))
// Export the six combinations using the same impulses as live input.
function jumpClip(name,big,second=null) {
  const f=forms.multi, takeoff=big?.28:.19
  const launchSpeed=big?f.jump:f.hop, secondLaunch=second===null?0:second?f.double:f.hop2
  const boost=takeoff+launchSpeed/gravity, apex=boost+secondLaunch/gravity
  const firstHeight=launchSpeed**2/(2*gravity), peak=firstHeight+secondLaunch**2/(2*gravity)
  const landing=apex+Math.sqrt(2*peak/gravity)
  return {
    name,duration:landing+.6,
    extras:{gravity,launchSpeed,takeoff,apex,landing,peak,...(secondLaunch?{boost,secondLaunch}:{})},
    checks:[0,takeoff,...(secondLaunch?[boost,boost+.36]:[]),apex,landing,landing+.105,landing+.6],
    sample(t){
      const boosted=!!secondLaunch&&t>=boost
      const d=Math.max(0,Math.min(landing,t)-(boosted?boost:takeoff))
      const v=boosted?secondLaunch:launchSpeed
      const y=Math.max(0,(boosted?firstHeight:0)+v*d-gravity*d*d/2)
      const crouch=(big?.82:.40)*(t<takeoff?Math.sin(t/takeoff*Math.PI/2):Math.exp(-8*(t-takeoff)))
      const absorb=Math.min(1,Math.sqrt(2*gravity*peak)/24)
      return {crouch,landing:absorb*ease((t-landing)/.105)*(1-ease((t-landing-.105)/.495)),
        y,air:Math.min(1,y/2.8),jumpStage:boosted?2:1,bigJump:boosted?second:big,
        priorLaunch:boosted?{big,vy:0,age:launchSpeed/gravity}:null,
        verticalSpeed:v-gravity*d,launchAge:d}
    }
  }
}
const loopKeys=d=>[0,.25,.5,.75,1].map(u=>u*d)
const clips = [
  {
    name: 'Idle', duration: idle,
    sample: t => ({ time: t }),
    checks: [0, 1, 2, 3, 4, 6, idle]
  },
  ...Object.entries(moves).map(([kind,{duration,clip}])=>({
    name:clip,duration,extras:{skillKind:kind},sample:(t,u)=>({skillKind:kind,skillPhase:u}),
    checks:[0,.22,.45,.60,.79,1].map(u=>duration*u)
  })),
  {
    name: 'Stride', duration: stride / speed, extras: { travel: [0, 0, -stride], speed },
    sample: (t, u) => ({ phase: 2 * Math.PI * u, walk: 1, lean: speed / 16, z: -stride * u }),
    checks: [0, .25, .5, .75, 1].map(u => u * stride / speed)
  },
  {
    name: 'StrideInPlace', duration: stride / speed, extras: { speed },
    sample: (t, u) => ({ phase: 2 * Math.PI * u, walk: 1, lean: speed / 16 }),
    checks: [0, .25, .5, .75, 1].map(u => u * stride / speed)
  },
  ...['Run','RunInPlace'].map((name,i)=>({
    name, duration:runStride/runSpeed, extras:{speed:runSpeed, travel:[0,0,i?0:-runStride]},
    sample:(t,u)=>({phase:2*Math.PI*u,walk:1,lean:1,run:1,z:i?0:-runStride*u}),
    checks:loopKeys(runStride/runSpeed)
  })),
  jumpClip('Jump',true),jumpClip('DoubleJump',true,true),
  jumpClip('Hop',false),jumpClip('DoubleHop',false,false),
  jumpClip('HopThenJump',false,true),jumpClip('JumpThenHop',true,false),
  ...[
    ['FlightHover',8,(t,u)=>({time:t})],
    ['FlightAccelerate',1,(t,u)=>({cruise:ease(u), climb:.5*Math.sin(Math.PI*u)})],
    ['FlightCruise',8,(t,u)=>({time:t,cruise:1})],
    ['FlightBankLeft',2,(t,u)=>({cruise:1,bank:Math.sin(Math.PI*u)**2})],
    ['FlightBankRight',2,(t,u)=>({cruise:1,bank:-(Math.sin(Math.PI*u)**2)})],
    ['FlightClimb',2,(t,u)=>({cruise:1,climb:Math.sin(Math.PI*u)**2})],
    ['FlightDive',2,(t,u)=>({cruise:1,climb:-(Math.sin(Math.PI*u)**2)})],
    ['FlightVerticalUp',2,(t,u)=>({cruise:1,climb:1,diveAngle:-Math.PI/2,y:t*forms.multi.lift})],
    ['FlightVerticalDown',2,(t,u)=>({cruise:1,climb:-1,diveAngle:Math.PI/2,y:(2-t)*forms.multi.lift})],
    ['FlightBrake',1,(t,u)=>({cruise:1-ease(u)})],
    ['FlightTakeoff',1.2,(t,u)=>({crouch:.74*Math.sin(Math.PI*Math.min(1,t/.56))**2,
      flight:ease((t-.28)/.67),y:12*ease((t-.28)/.92)})],
    ['FlightLand',1.45,(t,u)=>({y:27*(1-Math.min(1,t/.81)**1.48),cruise:1-ease(t/.65),
      flight:1-ease((t-.59)/.22), landing:ease((t-.74)/.16)*(1-ease((t-.90)/.55))})]
  ].map(([name,duration,sample])=>({
    name,duration,sample:(t,u)=>({flight:1,...sample(t,u)}),
    checks:name==='FlightLand'?[0,.5,.81,.90,1.45]:loopKeys(duration)
  })),
  ...[['Punch','punch',.62,.46,'Mid2_R'],['Kick','kick',.88,.52,'Foot_R']].map(([name,melee,duration,hit,joint])=>({
    name,duration,extras:{melee,joint,hit:hit*duration},
    sample:(t,u)=>({melee,meleePhase:u}),checks:[0,.23,hit,.73,1].map(u=>u*duration)
  })),
  {
    name: 'TypeSky', duration: 1.48, extras:{colourSwitch:.70},
    sample: t=>({shiftTime:t,shiftTarget:'sky'}), checks:[0,.595,.70,1.046,1.48]
  },
  {
    name: 'TypePower', duration: 1.48, extras:{colourSwitch:.70},
    sample: t=>({shiftTime:t,shiftTarget:'power'}), checks:[0,.595,.70,1.046,1.48]
  },
  {
    name: 'TypeChange', duration: 1.48, extras: {colourSwitch: .70, note:'Pose only. Set the desired suit palette in the host at 0.70 s.'},
    sample: t => ({ shiftTime:t }),
    checks: [0,.25,.595,.70,.82,1.046,1.48]
  },
  {
    name: 'ZeperionBeam', duration: RELEASE, extras: {charge:0, fire:FIRE, finish:END, note:'Pose. Effects attach to the right forearm in the game.'},
    sample: t => ({ beamTime:beamPhase(t) }),
    checks: [0,.75,1.58,2.18,2.99,FIRE,END,RELEASE]
  },
  {
    name: 'Revert', duration: 2.05,
    sample: t => ({size: .032 + .968*ease((1-t/2.05-.495)/.505)}),
    checks: [0,.51,1.04,2.05]
  },
  {
    name: 'Transform', duration: growth + 1.33,
    sample: t => ({ entry: 1 - ease((t - growth - .75) / .58), size: .032 + .968 * ease(t / growth) }),
    checks: [0, growth / 2, growth, growth+.75, growth+1.33]
  }
]

assert.equal(clips.length,41)
assert.equal(new Set(clips.map(c=>c.name)).size, clips.length)

function apply({ z = 0, y = 0, size = 1, ...s }) {
  motion.position.set(0, y, z)
  motion.scale.setScalar(size)
  pose({ time: 0, phase: 0, walk: 0, lean: 0, crouch: 0, air: 0, entry: 0, ...s })
  motion.updateMatrixWorld(true)
}

const properties = { translation: 'position', rotation: 'quaternion', scale: 'scale' }
const curves = []
apply({})
for (const [id, node] of objects) {
  const def = json.nodes[id]
  assert.equal(def.matrix, undefined)
  for (const [path, key] of Object.entries(properties)) {
    const rest = node[key].toArray()
    const base = def[path] ?? (path === 'translation' ? [0, 0, 0] : path === 'scale' ? [1, 1, 1] : [0, 0, 0, 1])
    if (rest.some((v, i) => Math.abs(v - base[i]) > 1e-8)) def[path] = rest
    curves.push({ id, node, path, key, rest })
  }
}

const chunks = [source.bin]
let offset = source.bin.length
function floats(values, width) {
  assert.ok(values.every(Number.isFinite))
  const data = Buffer.from(Float32Array.from(values).buffer)
  const bufferView = json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length }) - 1
  chunks.push(data)
  offset += data.length
  const accessor = { bufferView, componentType: 5126, count: values.length / width, type: width === 1 ? 'SCALAR' : 'VEC' + width }
  if (width === 1) {
    accessor.min = [Math.fround(values[0])]
    accessor.max = [Math.fround(values.at(-1))]
  }
  return json.accessors.push(accessor) - 1
}

function bake(clip) {
  const { name, duration, checks, sample } = clip
  // Add exact sub-frame event keys without stretching the 30 Hz clock.
  const times = [...new Set([...Array.from({ length: Math.ceil(duration * FPS) }, (_, i) => i / FPS), ...checks]
    .map(Math.fround))].sort((a, b) => a - b)
  const input = floats(times, 1)
  const animation = { name, extras: { fps: FPS, ...clip.extras }, channels: [], samplers: [] }
  for (const c of curves) c.values = []
  for (const t of times) {
    const exact = checks.find(x => Math.fround(x) === t) ?? t
    apply(sample(exact, exact / duration))
    for (const { node, key, path, values } of curves) {
      if (path !== 'rotation') {
        node[key].toArray(values, values.length)
        continue
      }
      // Keep quaternion signs continuous across the shortest arc.
      const q = node.quaternion.clone().normalize()
      if (values.length && q.dot(new T.Quaternion().fromArray(values, values.length - 4)) < 0) {
        q.set(-q.x, -q.y, -q.z, -q.w)
      }
      q.toArray(values, values.length)
    }
  }
  for (const { id, path, rest, values } of curves) {
    if (!values.some((v, i) => Math.abs(v - rest[i % rest.length]) > 1e-7)) continue
    const output = floats(values, rest.length)
    const sampler = animation.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1
    animation.channels.push({ sampler, target: { node: id, path } })
  }
  assert.ok(animation.channels.length, 'Empty action ' + name)
  json.animations.push(animation)
}
for (const clip of clips) bake(clip)
json.buffers[0].byteLength = offset
const glb = pack(json, Buffer.concat(chunks, offset))

async function validate(bytes) {
  const file = unpack(bytes)
  assert.ok(file.bin.subarray(0, source.bin.length).equals(source.bin), 'Source BIN changed')
  for (const key of ['skins', 'meshes', 'images', 'materials', 'samplers', 'textures']) {
    assert.deepEqual(file.json[key], source.json[key])
  }
  for (const key of ['accessors', 'bufferViews']) {
    assert.deepEqual(file.json[key].slice(0, source.json[key].length), source.json[key])
  }
  for (const [id, original] of source.json.nodes.entries()) {
    for (const key of ['name', 'children', 'skin', 'mesh']) assert.deepEqual(file.json.nodes[id][key], original[key])
  }

  const imported = await loadRig(file)
  const meshes = []
  imported.scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o) })
  assert.equal(meshes.length, 3)
  for (const mesh of meshes) assert.equal(mesh.skeleton.bones.length, 111)
  assert.equal(imported.animations.length, clips.length)
  const round = x => +x.toFixed(5)
  const info = {
    file: output + '.glb', bytes: bytes.length, credit, sculptBinPreserved: true,
    skinJoints: meshes[0].skeleton.bones.length, skinnedPrimitives: meshes.length,
    originalMeshes: json.meshes.length, materials: json.materials.length,
    texture: json.images[0].name, unit: 'm', fps: FPS, clips: []
  }
  const mixer = new T.AnimationMixer(imported.scene)
  const rootMotion = imported.scene.getObjectByName('TigaMotion')
  for (const [index, c] of clips.entries()) {
    const animation = imported.animations[index]
    assert.equal(animation.name, c.name)
    assert.ok(animation.validate())
    assert.equal(animation.tracks.length, json.animations[index].channels.length)
    const action = mixer.clipAction(animation).setLoop(T.LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    let maxError = 0
    const report = {
      name: c.name, duration: round(animation.duration), tracks: animation.tracks.length,
      frames: animation.tracks[0].times.length, ...c.extras, bounds: []
    }
    for (const t of animation.tracks[0].times) {
      const exact = c.checks.find(x => Math.fround(x) === t)
      const sec = exact ?? t
      apply(c.sample(sec, sec / c.duration))
      mixer.setTime(t)
      imported.scene.updateMatrixWorld(true)
      // Compare every joint and attachment at every keyframe after decoding.
      for (const [id, object] of imported.objects) {
        const a = objects.get(id).matrixWorld.elements, b = object.matrixWorld.elements
        for (let i = 0; i < 16; ++i) maxError = Math.max(maxError, Math.abs(a[i] - b[i]))
      }
      if (exact === undefined) continue
      // Precise mode evaluates the posed skin, not its undeformed bounds.
      const box = new T.Box3().setFromObject(imported.scene, true)
      const height = box.max.y - box.min.y
      assert.ok(Number.isFinite(height) && height > 1 && height < 65)
      const values = v => v.toArray().map(round)
      report.bounds.push({
        time: round(t), position: values(rootMotion.position), height: round(height),
        min: values(box.min), max: values(box.max)
      })
    }
    assert.equal(report.bounds.length, c.checks.length)
    assert.ok(maxError < .001, c.name + ' world matrix drift ' + maxError)
    report.maxWorldMatrixError = +maxError.toPrecision(5)
    const start = report.bounds[0], end = report.bounds.at(-1)
    if (c.name === 'Idle') {
      assert.ok(Math.abs(start.height - 53) < .001)
      assert.ok(Math.abs(start.min[1]) < .1)
    }
    if (c.name === 'Stride') {
      assert.equal(end.position[2], -stride)
      // Sample between keys too: the IK target of each stance ankle is fixed.
      const floor = [], ankle = new T.Vector3(), point = new T.Vector3()
      const contact = [new T.Box3(), new T.Box3(), new T.Box3()]
      const left = imported.scene.getObjectByName('Foot_L'), right = imported.scene.getObjectByName('Foot_R')
      action.reset().play()
      for (let i = 0; i <= 120; i++) {
        mixer.setTime(animation.duration * i / 120)
        imported.scene.updateMatrixWorld(true)
        floor.push(new T.Box3().setFromObject(imported.scene, true).min.y)
        if (i <= 30) contact[0].expandByPoint(right.getWorldPosition(ankle))
        if (i >= 30 && i <= 90) contact[1].expandByPoint(left.getWorldPosition(ankle))
        if (i >= 90) contact[2].expandByPoint(right.getWorldPosition(ankle))
      }
      report.contactSamples = floor.length
      report.supportY = [Math.min(...floor), Math.max(...floor)].map(round)
      report.stanceAnkleRange = contact.map(box => box.getSize(point).toArray().map(round))
      assert.ok(floor.every(y => Math.abs(y) < .02), 'Unexpected loss of ground contact '+report.supportY)
    }
    if(c.extras?.peak) {
      const key=c.checks.indexOf(c.extras.apex)
      assert.ok(Math.abs(report.bounds[key].position[1]-c.extras.peak)<.01,c.name+' apex')
    }
    if (c.name === 'Run') assert.equal(end.position[2],-runStride)
    if (c.name === 'FlightCruise') assert.ok(start.min[2] < -28 && start.max[2] > 28 && start.height<25)
    if (c.name === 'Punch' || c.name === 'Kick') assert.ok(report.bounds[2].min[2] < -19)
    if (c.name === 'Transform') assert.ok(Math.abs(end.height - 53) < .1 && start.height < 2)
    info.clips.push(report)
    action.stop()
  }
  return info
}

const info = await validate(glb)
writeFileSync(local(output + '.glb'), glb)
writeFileSync(local(output + '.json'), JSON.stringify(info, null, 2) + '\n')
console.log(info.file,info.bytes,info.skinJoints,"joints,",info.clips.length,"verified clips")
