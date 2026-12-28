// SPDX-License-Identifier: MIT
import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'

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

export async function campus(scene, raw, plate, shape) {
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

const ripple = {
  uniforms: {color:{value:null}, tDiffuse:{value:null}, textureMatrix:{value:null}},
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 screen;
    varying vec3 world;
    void main() {
      world = (modelMatrix*vec4(position,1.)).xyz;
      screen = textureMatrix*vec4(position,1.);
      gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
  fragmentShader: `
    varying vec4 screen;
    varying vec3 world;
    uniform sampler2D tDiffuse;
    float hash(vec2 v) {
      vec3 p = fract(v.xyx*vec3(.132,.115,.117));
      p += dot(p,p.zxy+31.3);
      return fract((p.x+p.y)*p.z);
    }
    float wave(vec2 p) {
      vec2 f=fract(p), i=floor(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main() {
      vec2 p=world.xz;
      float a=wave(p*vec2(.54,1.4)),b=wave(p*vec2(1.28,3.5)+a);
      float c=wave(p*vec2(2.72,6.5)+b);
      float r=.48*a+.32*b+.2*c;
      vec2 warp=vec2((b-.5)*.004,(r-.5)*.013);
      vec3 sky=texture2D(tDiffuse,screen.xy/screen.w+warp,1.1).rgb;
      float glancing=1.-abs(normalize(cameraPosition-world).y);
      vec3 lake=mix(vec3(.012,.058,.048),vec3(.042,.141,.119),r+.13*wave(p*.12));
      vec3 water=mix(lake,sky,.148+.4*pow(glancing,2.));
      water+=.16*smoothstep(.78,.96,r);
      gl_FragColor=vec4(water,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}

export function createLake(scene, lake) {
  const geometry = new T.BufferGeometry()
  const vertices = []
  for (const face of lake.faces) {
    const [[x,,z],[u,,v],[s,,t]] = face
    vertices.push(x,-z,0,u,-v,0,s,-t,0)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  const water = new Reflector(geometry,{
    shader:ripple, textureWidth:896, textureHeight:896, clipBias:.0001, multisample:0
  })
  const reflection = water.getRenderTarget().texture
  reflection.generateMipmaps = true
  reflection.minFilter = T.LinearMipmapLinearFilter
  water.rotation.x = -Math.PI/2
  water.position.y = lake.level
  water.material.side = T.DoubleSide
  const shade = new T.Mesh(geometry,new T.ShadowMaterial({opacity:.36, color:0x132c2b, side:T.DoubleSide}))
  shade.receiveShadow = true
  shade.rotation.x = water.rotation.x
  shade.position.y = lake.level+.012
  scene.add(water,shade)
  return () => {
    scene.remove(water,shade)
    water.dispose()
    shade.material.dispose()
    geometry.dispose()
  }
}
