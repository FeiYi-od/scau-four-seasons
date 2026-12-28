// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Vector3,MathUtils} from 'three'
import {SurfaceData} from '../src/content/surface'
import {bankRoots} from '../src/view/botany/bankRoots'
import {tree,families,family} from '../src/view/botany/forms'

const row=14952,i=6*row
const desktop=[0,1].flatMap(b=>families.map(f=>tree(f,b,false).wood))
const mobile=[0,1].flatMap(b=>families.map(f=>tree(f,b,true).wood))

// The native 2 m cells around the measured root (columns 820,822,824).
// Only the farthest tip of the desktop flare crosses the wet-cell edge.
function shore(cfg:{cut?:boolean;seat?:number;stale?:boolean;reserved?:boolean;index?:number;shift?:number}={}){
  const at=(cfg.index??row)*6
  const a=new Float32Array(at+6)
  a.set([821.7+(cfg.shift??0),-6.93,424.9,7.97,16.64,1],at)
  const x=a[at],y=a[at+1],z=a[at+2],width=a[at+3],h=a[at+4]
  const seed=((Math.imul((x*10)|0,34712189)^Math.imul((z*10)|0,8489509))>>>0)/4294967296
  const matrix=new Matrix4().makeRotationY(i*.243+seed*2.31)
    .scale(new Vector3(width*.25,h*.1,width*(.219+.061*seed))).setPosition(x,y,z)
  const fan=(page:string,chunk:number)=>page==='48a86ba74b82e287'&&chunk===7&&!cfg.stale?
    [page,7,11740,415,423,1280,[],[[285,[],[-15150,cfg.seat??1035,6950]]]]:undefined
  let calls=0
  const surface={
    trees:a,cols:3,rows:2,shape:{x:820,z:424,step:2,width:4,height:2},
    grid:Int16Array.of(-672,-700,-1089,-665,-695,-1089),wet:Uint8Array.of(36),gaps:Uint8Array.of(cfg.cut?2:0),
    inBounds:SurfaceData.prototype.inBounds,isWet:SurfaceData.prototype.isWet,omitted:SurfaceData.prototype.omitted,
    height(this:SurfaceData,u:number,v:number){calls++;return SurfaceData.prototype.height.call(this,u,v)},
    layers:{relief:{fan,spec:{reservedRows:cfg.reserved?[row]:[]}}}
  } as unknown as SurfaceData
  return {surface,at,matrix,calls:()=>calls}
}

test('Zhiyuan / return the exposed desktop tip along its own ray into the dry bank',()=>{
  const {surface,matrix,calls}=shore()
  const centre=matrix.clone(),trees=surface.trees.slice(),resolve=bankRoots(surface,desktop)
  const code=resolve(i,matrix),n=calls()
  assert.equal(code,95)
  const scale=1-.61*MathUtils.smoothstep(code/255,0,.62)
  let wet=0,total=0
  for(const band of [0,1]){
    const p=desktop[family(1)+families.length*band].getAttribute('position')
    for(let j=0;j<p.count;j++)if(p.getY(j)<-.2){
      const v=new Vector3().fromBufferAttribute(p,j),old=v.clone().applyMatrix4(matrix)
      wet+=Number(surface.isWet(old.x,old.z))
      v.x*=scale;v.z*=scale;v.y-=1.125*code/255/matrix.elements[5]
      v.applyMatrix4(matrix)
      assert.ok(!surface.isWet(v.x,v.z)&&surface.inBounds(v.x,v.z))
      assert.ok(v.y<=surface.height(v.x,v.z)-.04)
      total++
    }
  }
  assert.equal(wet,1);assert.equal(total,18)
  for(let k=0;k<20;k++)assert.equal(resolve(i,matrix),code)
  assert.equal(calls(),n+total)
  assert.deepEqual(matrix,centre);assert.deepEqual(surface.trees,trees)
})

test('Zhiyuan / keep original mobile root, other trees, absent seats and protected strata untouched',()=>{
  const {surface,matrix}=shore()
  assert.equal(bankRoots(surface,mobile)(i,matrix),184)
  for(const cfg of [{cut:true},{stale:true},{seat:1036},{reserved:true},{index:14951},{shift:.002}]){
    const p=shore(cfg)
    assert.equal(bankRoots(p.surface,desktop)(p.at,p.matrix),0,JSON.stringify(cfg))
  }
})
