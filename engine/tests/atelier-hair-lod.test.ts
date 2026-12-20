// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Float32BufferAttribute} from 'three'
import {basePortrait,looks,styles} from '../src/content/portrait'
import {readCage} from '../src/view/atelier/cage'
import {coiffure} from '../src/view/atelier/hair'
import {hairLod} from '../src/view/atelier/hairLod'

test('hair LOD / all fitted cuts retain the near indices and live attributes in both source tiers',()=>{
  const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
  for(const look of looks)for(const style of styles)for(const fine of [true,false]){
    const g=coiffure({...basePortrait(look),style},fine,cage)
    const src=g.index!.array.slice(),n=src.length,attrs={...g.attributes}
    const normals=attrs.normal.array.slice(),positions=attrs.position.array.slice()
    const flow=attrs.wsFlow
    assert.equal(flow.count,attrs.position.count)
    for(let i=0;i<flow.count;i++){
      const t=attrs.chart.getW(i)
      if(t===4||t===5)assert.ok(Math.abs(flow.getX(i)**2+flow.getY(i)**2+flow.getZ(i)**2-1)<1e-4,style+' '+i)
    }
    const detail=hairLod(g),index=g.index!
    assert.deepEqual(g.drawRange,{start:0,count:n})
    assert.deepEqual(index.array.subarray(0,n),src)
    const far=index.count-n,ratio=far/n
    if(style==='fade'&&!fine){
      // Keep the entire coarse scalp instead of exposing the head in the distance.
      assert.ok(far/3<=2950&&far<n)
      assert.deepEqual(index.array.subarray(n,n+2400),src.subarray(0,2400))
    }else assert.ok(ratio>=.25&&ratio<=.38,[look,style,fine,ratio].join(' '))
    assert.equal(far%3,0)
    for(let i=n;i<index.count;i++){
      const v=index.array[i]
      assert.ok(v<attrs.position.count&&attrs.chart.getW(v)!==5)
    }
    for(let i=0;i<6;i++){
      detail(false);assert.deepEqual(g.drawRange,{start:n,count:far})
      detail(true);assert.deepEqual(g.drawRange,{start:0,count:n})
    }
    assert.equal(g.index,index)
    for(const [name,value] of Object.entries(attrs))assert.equal(g.attributes[name],value)
    assert.deepEqual(attrs.normal.array,normals)
    assert.deepEqual(attrs.position.array,positions)
    g.dispose()
  }
})

function strips(spec:number[][]){
  const points:number[]=[],chart:number[]=[],triangles:number[]=[]
  const sheets=spec.map(([tag,n,m])=>{
    const base=points.length/3,first=triangles.length
    for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
      points.push(j,i,i===2?30:0)
      chart.push(j/n,i/m,0,tag)
      if(i<m&&j<n){
        const a=base+i*(n+1)+j,b=a+n+1
        triangles.push(a,a+1,b,b,a+1,b+1)
      }
    }
    return {base,tag,n,m,src:triangles.slice(first)}
  })
  const g=new BufferGeometry()
  g.setIndex(new BufferAttribute(new Uint32Array(triangles),1))
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('chart',new Float32BufferAttribute(chart,4))
  return {g,sheets}
}

test('hair LOD / no cross-patch triangles, missing seams or reversed faces on mixed-width strips',()=>{
  const {g,sheets}=strips([[3,31,12],[4,8,17],[4,5,9],[5,4,5],[6,18,10],[7,8,12]])
  const n=g.index!.count,detail=hairLod(g),index=g.index!
  assert.ok(index.array instanceof Uint32Array)
  detail(false)
  const vertices=index.array.subarray(n)
  for(const {base,n,m,tag,src} of sheets){
    const stride=n+1,end=base+(m+1)*stride
    const ids=Array.from(vertices).filter(i=>i>=base&&i<end)
    if(tag===5){assert.equal(ids.length,0);continue}
    if(tag===7){assert.deepEqual(ids,src);continue}
    const rows=new Map<number,Set<number>>()
    let area2=0
    for(let i=0;i<ids.length;i+=3){
      const [a,b,c]=ids.slice(i,i+3).map(k=>[(k-base)%stride,Math.floor((k-base)/stride)])
      const cross=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
      assert.ok(cross>0)
      area2+=cross
      for(const [x,y] of [a,b,c]){
        if(!rows.has(y))rows.set(y,new Set())
        rows.get(y)!.add(x)
      }
    }
    assert.equal(area2,n*m*2)
    assert.ok(rows.has(0)&&rows.has(m)&&rows.has(2),'both ends and the sharp bend survive')
    for(const [y,xs] of rows){
      assert.ok(xs.has(0)&&xs.has(n)&&xs.size>=5)
      if(tag!==4&&(y===0||y===m))assert.equal(xs.size,n+1)
    }
  }
  // A live sway edit must be visible through both ranges, even after reattaching.
  const pos=g.attributes.position,v=vertices[0]
  pos.setZ(v,17)
  hairLod(g)(false)
  assert.equal(g.index,index)
  assert.equal(pos.getZ(index.array[g.drawRange.start]),17)
  detail(true)
  assert.equal(pos.getZ(index.array[g.drawRange.start]),17)
  g.dispose()
})

test('hair LOD / an invalid strip falls back to the untouched mesh, and detail-only hair can vanish',()=>{
  const {g}=strips([[3,16,7],[4,5,3]])
  const before=g.index!
  before.setX(before.count-1,0)
  hairLod(g)(false)
  assert.equal(g.index,before)
  assert.deepEqual(g.drawRange,{start:0,count:Infinity})
  g.dispose()
  const {g:flyaways}=strips([[5,4,3]])
  const n=flyaways.index!.count,detail=hairLod(flyaways)
  detail(false);assert.deepEqual(flyaways.drawRange,{start:n,count:0})
  detail(true);assert.deepEqual(flyaways.drawRange,{start:0,count:n})
  flyaways.dispose()
})
