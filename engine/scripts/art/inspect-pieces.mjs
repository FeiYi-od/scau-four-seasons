// SPDX-License-Identifier: MIT
// The fitter hashes packed float32 attributes, then uint32 face indices.
// Recompute these values and skinned boundaries from the delivered bytes.
// Rendering never pays the price of this validation.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const formats={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}
function attribute({doc,bin},index,type,components,allowed=[5126]){
  const row=doc.accessors[index],v=doc.bufferViews[row?.bufferView]
  assert(v&&row.type===type&&allowed.includes(row.componentType)&&!row.normalized&&!row.sparse,
    'Unexpected wardrobe accessor')
  const n=row.count*components,kind=formats[row.componentType],width=kind.BYTES_PER_ELEMENT
  const start=row.byteOffset??0
  assert(Number.isSafeInteger(row.count)&&row.count>0&&row.count<=1800000&&
    Number.isSafeInteger(start)&&start>=0&&start+width*n<=v.byteLength&&!v.byteStride,
    'Expected a packed garment attribute')
  const data=new kind(bin.buffer,bin.byteOffset+(v.byteOffset??0)+start,n)
  if(kind===Float32Array)for(const value of data)assert(Number.isFinite(value),'Non-finite garment attribute')
  return data
}

function boundary(position,joints,weights,indices){
  // Collapse UV splits for edge counting. Retain the exact coordinates
  // and skin influences for comparing the open edges to another piece.
  const seen=new Map(),edges=new Map(),max=position.length/3
  const key=new Uint32Array(max)
  for(let i=0;i<max;i++){
    const at=[0,1,2].map(j=>Math.round(position[3*i+j]*1e7)).join(',')
    if(!seen.has(at))seen.set(at,seen.size)
    key[i]=seen.get(at)
  }
  for(let i=0;i<indices.length;i++){
    const a=indices[i],b=indices[i%3===2?i-2:i+1]
    assert(a<max,'Out-of-range garment vertex')
    const l=key[a],r=key[b],edge=Math.min(l,r)*max+Math.max(l,r)
    const pair=edges.get(edge)
    if(pair===undefined)edges.set(edge,[a,b])
    else if(pair)edges.set(edge,null)
  }
  const point=i=>{
    const influences=[]
    for(let k=4*i;k<4*i+4;k++)if(weights[k]>1e-7)influences.push(joints[k]+':'+weights[k])
    return position.subarray(3*i,3*i+3).join(',')+'@'+influences.sort().join(',')
  }
  const out=[]
  for(const pair of edges.values())if(pair)out.push([point(pair[0]),point(pair[1])])
  return out
}

export function inspectPieces(file){
  const {doc}=file,meta=doc.asset.extras.wushan
  assert.equal(doc.skins.length,1)
  const skin=doc.skins[0],bind=attribute(file,skin.inverseBindMatrices,'MAT4',16)
  assert.equal(bind.length,16*skin.joints.length)
  const nodes=skin.joints.map(i=>{
    const {name,matrix,children=[]}=doc.nodes[i]
    assert(matrix?.length===16&&matrix.every(Number.isFinite))
    return {name,children,matrix:matrix.map(x=>Math.round(x*1e6))}
  })
  const skeleton=JSON.stringify([nodes,Array.from(bind,x=>Math.round(x*1e6))])
  const rings=[],layers=[]
  const meshes=doc.nodes.filter(o=>o.mesh!==undefined)
  assert.equal(meshes.length,doc.meshes.length)
  for(const o of meshes){
    const mesh=doc.meshes[o.mesh],q=mesh.primitives[0]
    assert.equal(o.name,mesh.name)
    assert(!o.matrix&&!o.scale&&!o.rotation&&!o.translation&&o.skin===0&&!q.targets&&
      (q.mode??4)===4,'Unexpected garment transform')
    const a=q.attributes
    const p=attribute(file,a.POSITION,'VEC3',3),n=attribute(file,a.NORMAL,'VEC3',3)
    const uv=attribute(file,a.TEXCOORD_0,'VEC2',2)
    const j=attribute(file,a.JOINTS_0,'VEC4',4,[5123]),w=attribute(file,a.WEIGHTS_0,'VEC4',4)
    const tri=attribute(file,q.indices,'SCALAR',1,[5123,5125])
    assert(tri.length%3===0&&p.length===n.length&&p.length/3===uv.length/2&&
      j.length===w.length&&w.length/4===p.length/3,'Mismatched garment buffers')
    for(let k=0;k<j.length;k+=4){
      let sum=0
      for(let d=k;d<k+4;d++){
        assert(j[d]<skin.joints.length&&w[d]>=0&&w[d]<=1,'Invalid skin influence')
        sum+=w[d]
      }
      assert(Math.abs(sum-1)<.0001,'Unnormalised weights')
    }
    const digest=createHash('sha256').update(p).update(n).update(uv)
      .update(Float32Array.from(j)).update(w).update(Uint32Array.from(tri)).digest('hex')
    assert.equal(digest,meta.identity[o.name],'Incorrect vertex fingerprint for '+meta.outfit+' / '+o.name)
    for(const [a,b] of boundary(p,j,w,tri)){
      if(o.name==='outer')layers.push(b+'|'+a)
      else rings.push(a+'|'+b)
    }
  }
  const edge=arr=>createHash('sha256').update(arr.sort().join('\n')).digest('hex')
  assert.equal(layers.length,meta.seamEdges,'Incorrect number of jacket seam edges')
  if(meta.part==='body'){
    assert.equal(rings.length,layers.length,'Incorrect number of body seam edges')
    assert.equal(edge(rings),edge(layers),'Jacket does not close at the body')
  }
  return {edge:edge(layers),skeleton}
}
