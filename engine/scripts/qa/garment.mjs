// SPDX-License-Identifier: MIT
// Run with node scripts/qa/garment.mjs. No server or map is needed.
// Read the actual vertex deformation back from WebGL, before skinning.
import {launch} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {register} from 'tsx/esm/api'
register()
const {createAvatar}=await import('../../src/view/avatar.ts')
const {drapeField,drapeVertex}=await import('../../src/view/avatar/drape.ts')

function sweep({p,arm,index,vertex}){
  const gl=document.createElement('canvas').getContext('webgl2')
  if(!gl)throw Error('WebGL2 unavailable')
  const program=gl.createProgram()
  function attach(type,source){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+source)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  attach(gl.VERTEX_SHADER,vertex)
  attach(gl.FRAGMENT_SHADER,'out vec4 c;void main(){c=vec4(1.);}')
  gl.transformFeedbackVaryings(program,['result'],gl.SEPARATE_ATTRIBS)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  for(const [i,arr] of [p,arm].entries()){
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW)
    gl.vertexAttribPointer(i,i?1:3,gl.FLOAT,false,0,0)
    gl.enableVertexAttribArray(i)
  }
  const target=gl.createBuffer(),posed=new Float32Array(p.length)
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,target)
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,posed.byteLength,gl.STREAM_READ)
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,target)
  gl.enable(gl.RASTERIZER_DISCARD)
  const strain=gl.getUniformLocation(program,'strain')
  const seen=new Map(),duplicates=[],faces=[]
  for(let i=0;i<p.length;i+=3){
    const key=p.slice(i,i+3).join()
    if(seen.has(key))duplicates.push([i,seen.get(key)])
    else seen.set(key,i)
  }
  function normal(v,a,b,c){
    const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2]
    const i=v[c]-v[a],j=v[c+1]-v[a+1],k=v[c+2]-v[a+2]
    const nx=y*k-z*j,ny=z*i-x*k,nz=x*j-y*i
    const length=Math.hypot(nx,ny,nz)
    if(length<1e-9)return null
    return [nx/length,ny/length,nz/length]
  }
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=index.slice(i,i+3).map(id=>3*id)
    const reference=normal(p,a,b,c)
    if(reference)faces.push([a,b,c,reference])
  }
  let maxOffset=0,minCos=1,poses=0
  for(const l of [0,.5,1])for(const r of [0,.5,1])for(const bend of [-1,0,1])for(const twist of [-1,0,1]){
    poses++
    gl.uniform4f(strain,l,r,bend,twist)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS,0,p.length/3)
    gl.endTransformFeedback()
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,posed)
    for(let i=0;i<p.length;i+=3){
      maxOffset=Math.max(maxOffset,Math.hypot(p[i]-posed[i],p[i+1]-posed[i+1],p[i+2]-posed[i+2]))
    }
    for(const [i,j] of duplicates){
      if(posed[i]!==posed[j]||posed[i+1]!==posed[j+1]||posed[i+2]!==posed[j+2])throw Error('Open seam at '+i/3)
    }
    for(const [a,b,c,rest] of faces){
      const v=normal(posed,a,b,c)
      if(!v)throw Error('Collapsed face at '+a/3)
      minCos=Math.min(minCos,v[0]*rest[0]+v[1]*rest[1]+v[2]*rest[2])
    }
  }
  return {error:gl.getError(),maxOffset,minCos,poses,faces:faces.length*poses,splitVertices:duplicates.length}
}

const player=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
const browser=await launch()
try{
  const page=await browser.newPage()
  const g=player.root.getObjectByName('player-skin').geometry
  const data={
    p:Array.from(g.attributes.position.array),arm:Array.from(g.attributes.sleeve.array),index:Array.from(g.index.array),
    vertex:`layout(location=0) in vec3 position;
      layout(location=1) in float sleeve;
      out vec3 result;
      ${drapeField}
      void main(){
        vec3 transformed=position;
        ${drapeVertex}
        result=transformed;
        gl_Position=vec4(position,1.);
      }`
  }
  const result=await page.evaluate(sweep,data)
  assert.equal(result.error,0)
  assert(result.poses===81&&result.faces>0&&result.splitVertices>0,'empty drape sweep')
  assert(result.maxOffset>.003&&result.maxOffset<.011,'garment displacement '+result.maxOffset)
  assert(result.minCos>.5,'collapsed or inverted garment, cosine '+result.minCos)
  console.log('PASS',JSON.stringify(result))
}finally{player.dispose();await browser.close()}
