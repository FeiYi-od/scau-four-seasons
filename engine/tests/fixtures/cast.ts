// SPDX-License-Identifier: MIT
import {Bone,Group} from 'three'
import type {ModelAdapter,BodyRig,FaceExpression} from '../../src/view/avatar/identity'
import type {WardrobeInfo} from '../../src/view/avatar/wardrobe'
import type {Character} from '../../src/view/art/cast'

const sha=(n:number)=>n.toString(16).padStart(64,'0')
export const rows:Character[]=['a','b','c'].map((id,i)=>({
  id,name:id,location:'campus',height:1.7,body:id,head:sha(20+i),master:sha(30+i),
  clothes:[0,1,2,3,4].map(j=>({id:id+'-'+j,asset:sha(60+i*10+j),color:'#123456',name:String(j),
    ...(j?{path:id+'-'+j}:{})}))
}))

export function specimen(path:string){
  const [id,layer]=path.split('-')
  const row=rows.find(b=>b.id===id)!
  const part=layer?'outer':'body'
  const root=new Group()
  const appearance:WardrobeInfo={fit:'campus-a1',part,actor:id,outfit:row.clothes[Number(layer??0)].id,
    height:row.height,master:row.master,identity:{head:row.head,'hand.L':sha(2),'hand.R':sha(3),lower:sha(4),
      outer:sha(5+Number(layer??0))},seamEdges:134,matchedEdges:134}
  for(const key of layer?['outer']:Object.keys(appearance.identity)){
    const n=new Group();n.name=key;root.add(n)
  }
  const state={retired:0,near:false,frame:null as BodyRig|null,face:null as FaceExpression|null}
  const model:ModelAdapter={kind:'skinned',root,appearance,title:id,
    update(rig){state.frame=rig},firstPerson(value){state.near=value},
    setExpression(value){state.face=value},dispose(){state.retired++}}
  return {model,state}
}
export const rig=()=>({head:new Bone()}) as unknown as BodyRig
