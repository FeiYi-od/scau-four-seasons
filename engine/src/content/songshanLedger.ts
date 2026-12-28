// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import type {RetiredSide} from './retiredSides'
import ledger from './songshanLedger.json'

// R63 was baked twice. The small forecourt landed across a road and two
// treads moved under the entrance. The wall soup retained their old edges.
// Never remove whole WSP chunks or unverified contacts inside the lot.
export const songshanBase=(s:SurfaceData)=>s.layers?.roadbed?.file?.sha256===ledger.roadbed&&
  !!s.layers?.relief&&!!s.layers.elevation
export const signWord=(hash:number,v:number)=>Math.imul(hash^v,16777619)>>>0
export function songshanSides(s:SurfaceData):RetiredSide[]{
  if(!songshanBase(s))return []
  const pages=new Map<string,ContactPage>()
  for(const [x,z] of [[-361,111],[-365,86],[-392,99],[-359,48],[-342,28],[-345,63]])
    for(const row of s.pages.get(s.cell(x,z))??[])pages.set(row.key,row)
  return Object.entries(ledger.contact).map(([id,[count,stamp,spans]])=>{
    const row=pages.get(id)
    if(!row||!Array.isArray(spans))throw Error('Missing Songshan return '+id)
    const points=s.triangles(row,true)
    if(points.length/9!==count)throw Error('Changed Songshan contact '+id)
    const drop:[number,number][]=[]
    let check=2166136261
    for(let i=0;i<spans.length;i+=2){
      const start=spans[i],n=spans[i+1]
      drop.push([start,n])
      for(let j=start*9;j<(start+n)*9;j++)check=signWord(check,Math.round(points[j]*100))
    }
    if(check!==stamp)throw Error('Check Songshan walls '+id)
    return {row,drop}
  })
}
