// SPDX-License-Identifier: MIT
import {proportion} from '../src/view/atelier/surface'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Euler,SkinnedMesh,Vector3} from 'three'
import {basePortrait,looks,type Portrait} from '../src/content/portrait'
import {lookbook} from '../src/content/portraitPresets'
import {portraitVariation} from '../src/content/portraitVariation'
import {makeHuman} from '../src/view/avatar/human'
import {readCage} from '../src/view/atelier/cage'
import {neckline,prepareBody} from '../src/view/atelier/join'
import {bindHead} from '../src/view/atelier/model'
import {faceSurface} from '../src/view/atelier/surface'

function data(name:string){
  return Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
}

test('atelier / shared portrait body has a continuous collar outside both garment displacement bands',()=>{
  const human=makeHuman(data('player')),skin=human.rig.hip.parent as SkinnedMesh
  const raw=skin.geometry,body=prepareBody(raw)
  try{
    const original=neckline(raw),seam=neckline(body),p=body.getAttribute('position')
    assert.deepEqual(seam,original)
    assert.equal(seam.indices.length,39)
    for(const key of ['position','normal','skinIndex','skinWeight']){
      assert.notEqual(body.getAttribute(key).array,raw.getAttribute(key).array,key)
    }
    for(const i of seam.indices){
      assert.ok(p.getY(i)>1.480&&p.getY(i)<1.482,'moving fabric splits the weld at '+i)
      assert.ok(Math.abs(p.getX(i))<.072,'rim flares into the shoulder')
    }
    // The original indexed body remains in use by the player. Neither
    // the shirt cut nor any of the shoulder faces should reverse winding.
    const face=(mesh:typeof raw,i:number)=>{
      const at=(j:number)=>new Vector3().fromBufferAttribute(mesh.getAttribute('position'),mesh.index!.getX(i+j))
      const a=at(0)
      return at(1).sub(a).cross(at(2).sub(a))
    }
    for(let i=0;i<seam.count;i+=3)assert.ok(face(body,i).dot(face(raw,i))>=0,'inverted shoulder at '+i)
  }finally{
    body.dispose()
    human.dispose()
  }
})

const cage=readCage(data('atelier'))
function checkTurns(p:Portrait){
  const human=makeHuman(data('player')),{rig}=human,skin=rig.hip.parent as SkinnedMesh
  skin.skeleton.pose()
  skin.geometry=prepareBody(skin.geometry)
  human.root.scale.set(p.build,proportion(p).bodyY,p.build)
  const model=bindHead(cage,p,rig,skin,false),{head}=model
  const geometry=head.geometry,source=faceSurface(cage,p)
  const {indices:rim}=neckline(skin.geometry),n=cage.tag.length
  const origin=rig.head.position.clone().sub(rig.neck.position)
  const turn=(yaw:number,pitch:number)=>{
    function rotate(t:number){return new Euler(pitch*t*Math.PI/180,yaw*t*Math.PI/180,0,'YXZ')}
    rig.neck.quaternion.setFromEuler(rotate(.414))
    rig.head.quaternion.setFromEuler(rotate(1))
    rig.head.position.copy(origin).applyQuaternion(rig.neck.quaternion).add(rig.neck.position)
    human.root.updateMatrixWorld(true)
    skin.skeleton.update()
  }
  try{
    turn(0,0)
    for(const a of [...Object.values(geometry.attributes),...geometry.morphAttributes.position!]){
      assert.equal(a.count,n+rim.length)
    }
    const cavity=geometry.getAttribute('cavity').array
    assert.deepEqual(cavity.slice(0,n),source.getAttribute('cavity').array)
    assert.ok(cavity.slice(n).every(x=>x===0))
    const points=new Map<number,Vector3>()
    function at(i:number){
      if(!points.has(i))points.set(i,head.getVertexPosition(i,new Vector3()))
      return points.get(i)!
    }
    const edge=new Vector3(),face=(a:number,b:number,c:number)=>
      new Vector3().subVectors(at(b),at(a)).cross(edge.subVectors(at(c),at(a)))
    const triangles=[],index=geometry.index!.array
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2]
      // Include mixed jaw/neck triangles, where the first ring can
      // tuck through the jaw even when all entire rings still look sound.
      if([a,b,c].some(k=>k>=n||cage.tag[k]>=40))triangles.push({a,b,c,normal:face(a,b,c)})
    }
    assert.ok(triangles.length>500)
    const v=new Vector3()
    const talk=geometry.morphAttributes.position![1]
    assert.ok(cage.tag.some((t,i)=>t===40&&talk.getY(i)<-.001),'jaw fails to move the upper throat')
    for(let k=n;k<talk.count;k++)assert.equal(talk.getY(k),0,'talk moves the shirt seam')
    for(const yaw of [0,46,-46,55,-55,62,-62])for(const pitch of [-23,-12,0,15,25])for(const speech of [0,1]){
      model.pose(0,0,0,speech,speech*.4)
      turn(yaw,pitch)
      for(const [i,point] of points)head.getVertexPosition(i,point)
      const label=[p.look,p.height,p.headSize,p.build,p.neckWidth,p.neckLength].join('/')+' '+yaw+'/'+pitch+' speech '+speech
      for(const [j,k] of rim.entries())assert.ok(skin.getVertexPosition(k,v).distanceTo(at(n+j))<1e-6,label+' split seam')
      for(const {a,b,c,normal} of triangles){
        const posed=face(a,b,c)
        assert.ok(normal.dot(posed)>0,label+' turned through 90 degrees at '+a)
        assert.ok(posed.length()>.2*normal.length(),label+' collapsed at '+a)
      }
    }
  }finally{
    model.dispose()
    source.dispose()
    skin.geometry.dispose()
    human.dispose()
  }
}

test('atelier / the four presets keep the jaw, neck and body joined under large simultaneous nods and turns',()=>{
  for(const look of looks)checkTurns(basePortrait(look))
})
test('atelier / narrow and broad shoulders also work at opposing stature and neck limits during speech',()=>{
  for(const look of looks){
    checkTurns({...basePortrait(look),height:205,build:.84,headSize:1.15,neckWidth:1,neckLength:-1})
    checkTurns({...basePortrait(look),height:145,build:1.14,headSize:.88,neckWidth:-1,neckLength:1})
  }
})

test('atelier / short, broad necks clear the corner below either ear',()=>{
  for(const look of ['jun','lin'] as const)for(const headSize of [.88,1.15]){
    checkTurns({...basePortrait(look),height:145,build:1.14,headSize,neckWidth:1,neckLength:-1})
  }
})

// Optional full fitting matrix. Each fitting exercises 70 turn / nod / speech combinations.
if(process.env.ATELIER_STRESS==='1')test('atelier / 18 designs, 32 seeded faces and 128 limit combinations',()=>{
  for(const {model} of lookbook)checkTurns(model)
  for(let i=0;i<32;i++)checkTurns(portraitVariation(basePortrait('qiao'),1000+i,'cast',1,{gender:'any'}))
  for(const look of looks)for(const height of [145,205])for(const neckLength of [-1,1])
    for(const neckWidth of [-1,1])for(const build of [.84,1.14])for(const headSize of [.88,1.15]){
      checkTurns({...basePortrait(look),height,neckLength,neckWidth,build,headSize})
    }
})

test('atelier / an elongated jaw leaves the shortest throat room to compress while speaking',()=>{
  for(const height of [145,205])checkTurns({...basePortrait('lin'),height,build:.84,headSize:1.15,
    neckWidth:1,neckLength:-1,length:1,chin:1,chinDepth:1,jawAngle:1})
})
