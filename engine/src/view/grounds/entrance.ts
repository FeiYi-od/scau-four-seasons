// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../../content/surface'
import {layCourse} from '../../content/stoneCourse'
import {lectureScale} from '../../content/lectureSteps'
import {courtTrim} from '../../content/teachingCourt'
import {deckTrim} from './poyangDeck'
import {yuquanTrim} from './yuquanDeck'
import type {Fragment} from '../pageGeometry'

/** Resolve the same guarded WSP corners in the game, the aerial bake and
 * the inspection capture. Streaming a neighbour never changes this result. */
export function assembleEntrance(s:SurfaceData,page:string,chunk:number,fragment:number,part:Fragment,
    p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
  const block=s.layers?.relief?.entries?.at(page,chunk)
  if(!block)return
  const {before,anchor,edits,extension}=block,[size,,,,scale,material]=part
  const moved=edits.some(row=>row[3].length===9)
  if(block.size!==size||block.fragment!==fragment||(moved?!lectureScale(page,chunk,fragment,scale):scale>.002)||
      material||before*9!==p.length||
      before*12!==ink.length||size+2*(parents?.length??0)!==before)throw Error('Stale entrance block '+page+'/'+chunk+' expected '+before+', got '+p.length/9)
  const check=(i:number,rgba:number[],expected:number[])=>{
    if(expected.some((v,j)=>v!==p[9*i+j])||rgba.some((v,j)=>v!==ink[12*i+j]))
      throw Error('Stale entrance corner '+page+'/'+chunk+'/'+i)
  }
  if(anchor)check(...anchor)
  const extra=extension.length,position=new Int16Array(p.length+extra*9)
  position.set(p)
  if(block.course)layCourse(block.course,scale,p,ink,position)
  for(const [i,rgba,old,values,recipe] of edits){
    check(i,rgba,old)
    if(values.length===9){position.set(values,i*9);continue}
    const swatch=(rgba[0]<<24|rgba[1]<<16|rgba[2]<<8|rgba[3])>>>0
    const ramp=block.ramp&&(swatch===0x72757505||swatch===0xaeaca300)
    for(let j=0;j<3;j++){
      const shift=(values[j]-old[3*j+1])*scale
      if(shift>.81||shift<(ramp?-1.06:-.81)){
        const source=recipe!==undefined&&s.layers?.relief?.entries?.spec.recipes?.[recipe]
        const allowed=source==='src/campus/landscape.py#deck'&&deckTrim(page,chunk,fragment,i,swatch,shift)||
          source==='src/campus/terrain743/decks.py#path_deck'&&yuquanTrim(page,chunk,fragment,i,swatch,j,shift)||
          source==='src/campus/terrain743/terrace743.py#bed_under'&&courtTrim(page,chunk,fragment,i,swatch,shift)||
          shift>0&&s.layers?.relief?.entries?.road(recipe)
        if(!allowed)
          throw Error('Entrance grade exceeds source '+page+'/'+chunk+'/'+i)
      }
      position[i*9+3*j+1]=values[j]
    }
  }
  if(!extra)return {position,ink,parents,extra}
  const colours=new Uint8Array(ink.length+extra*12)
  colours.set(ink)
  const ids=new Uint32Array((before+extra-size)/2)
  if(parents)ids.set(parents)
  if(block.parents)ids.set(block.parents,(before-size)/2)
  else ids.fill(anchor![0],(before-size)/2)
  for(let i=0;i<extra;i++){
    const row=extension[i]
    for(let j=0;j<9;j++)position[p.length+9*i+j]=row[j]
    for(let j=0;j<12;j++)colours[ink.length+12*i+j]=row[9+j%4]
  }
  return {position,ink:colours,parents:ids,extra}
}
