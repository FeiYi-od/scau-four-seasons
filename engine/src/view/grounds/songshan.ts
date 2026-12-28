// SPDX-License-Identifier: MIT
import type {Atlas,SurfaceData} from '../../content/surface'
import {songshanParts} from '../../content/songshan'
import {streetSlabs} from '../../content/landscape'
import {signWord,songshanBase} from '../../content/songshanLedger'
import ledger from '../../content/songshanLedger.json'
import type {Fragment} from '../pageGeometry'

type Spans=[number,number,number[],number[],number[]?,number[]?]
const entries=ledger.render as unknown as Record<string,Record<number,Spans>>
const near='5116cf0728f2e6ea'

export function songshanReserve(s:SurfaceData,key:string){
  return key===near?2*((songshanParts(s,3)?.inks.length??0)+(songshanParts(s,4)?.inks.length??0)):0
}

// Preserve parent indices and the near/far page handoff. The list covers
// several LODs, so the mismatched old paving cannot return on zoom-out.
export function fitSongshan(atlas:Pick<Atlas,'geometry'>,s:SurfaceData,key:string,chunk:number,
  part:Fragment,p:Int16Array,col:Uint8Array,split?:Uint32Array){
  const row=entries[key]?.[chunk]
  if(!row||atlas.geometry.sha256!==ledger.geometry||!songshanBase(s))return
  const [count,stamp,drop,level,court=[],steps=[]]=row
  const [n,,y,,step]=part
  let check=2166136261
  // These arrays are in original face order. Validate everything first.
  for(const spans of [drop,level,court,steps])for(let i=0;i<spans.length;i+=2){
    for(let f=spans[i],e=f+spans[i+1];f<e;f++){
      check=signWord(check,f)
      for(let j=9*f;j<9*f+9;j++)check=signWord(check,p[j])
      for(let j=12*f;j<12*f+4;j++)check=signWord(check,col[j])
    }
  }
  if(n!==count||check!==stamp)throw Error('Review Songshan paving '+key+'/'+chunk+': '+check)
  const retire=(f:number)=>{
    const a=f*9
    p.copyWithin(a+3,a,a+3);p.copyWithin(a+6,a,a+3)
  }
  for(let i=0;i<drop.length;i+=2){
    const end=drop[i]+drop[i+1]
    for(let f=drop[i];f<end;f++)retire(f)
    // A former path may have been cut into several pieces by the relief
    // pass. A remaining child face would flicker through the shop plaza.
    if(split)for(let j=0;j<split.length;j++){
      if(split[j]>=drop[i]&&split[j]<end){
        // Each parent is a quad encoded as a pair of child triangles.
        retire(n+2*j);retire(n+2*j+1)
      }
    }
  }
  // The apron was an untextured ochre polygon over a second tiled path.
  // Use the same paving material as the adjoining walk and distinguish
  // the ten stone treads from the dark returns at eye height.
  for(const spans of [court,steps])for(let i=0;i<spans.length;i+=2){
    for(let f=spans[i],e=f+spans[i+1];f<e;f++){
      const a=f*9
      const up=(p[a+5]-p[a+2])*(p[a+6]-p[a])-(p[a+3]-p[a])*(p[a+8]-p[a+2])
      const v=spans===court?streetSlabs[1]:up>0?streetSlabs[0]:0x82796d
      for(let j=12*f;j<12*f+12;j+=4){
        col[j]=v>>16;col[j+1]=v>>8;col[j+2]=v
      }
    }
  }
  for(let i=0;i<level.length;i+=2){
    for(let f=level[i],e=f+level[i+1];f<e;f++)
      for(let j=f*9+1;j<f*9+9;j+=3)if(y+p[j]*step>1.76)p[j]=Math.round((1.922-y)/step)
  }
  const fill=key===near?songshanParts(s,chunk):undefined
  if(!fill)return
  const {coords,inks}=fill,extra=inks.length*2
  const position=new Int16Array(p.length+coords.length),ink=new Uint8Array(col.length+12*extra)
  const parents=new Uint32Array((split?.length??0)+inks.length)
  position.set(p);ink.set(col)
  if(split)parents.set(split)
  parents.fill(chunk===3?158:383,split?.length??0)
  for(let i=0;i<coords.length;i++){
    const v=Math.round((coords[i]-part[1+i%3])/step)
    if(!(v>=-32768&&v<=32767))throw Error('Outside Songshan source cell')
    position[p.length+i]=v
  }
  for(let i=0;i<inks.length;i++){
    const v=inks[i]
    for(let j=col.length+i*24,end=j+24;j<end;j+=4){
      ink[j]=v>>16;ink[j+1]=v>>8;ink[j+2]=v
    }
  }
  return {position,ink,parents,extra}
}
