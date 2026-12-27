// SPDX-License-Identifier: MIT
import {archiveSides} from './stoneCourse'
import type {ContactPage,SurfaceData} from './surface'

export const dingyingSide='surface.wall-ground.-16.3'
const stone='d7276bd282ea2425'

/** The original district removed the first five walls. Its only survivor
 * connects the ends of paving face 212, with the third vertex projected
 * onto the south end of the chord. It is 31 cm tall at an 8 mm kerb.
 * Retire it only with the complete signed stone closure, leaving the
 * original contact tape available to old saves and geometry inspection. */
export function retireDingyingSide(s:SurfaceData,out:Map<string,ContactPage>){
  const block=s.layers?.relief?.groundEdges?.rims?.get(stone,4)
  const rim=block?.[6].find(([i])=>i===212)
  if(!block||!rim)return
  const [at,source,stamp,children]=rim
  let h=source
  // Parent in the post-grade local frame, stone pigment, then children.
  for(const t of [1500,660,-4500,1600,349,200,1500,1822,-22000,181,173,153,0,...children])
    h=(h*31+t)>>>0
  if(block[0]!==stone||block[1]!==4||block[2]!==5844||block[3]!==283||block[5]!==1000||
     at!==source||children.length!==54||h!==1186854618||stamp!==h)
    throw Error('Stale Dingying kerb')
  const placed=s.layers?.cuts?.sites.find(r=>r.site==='center-dingying'&&r.asset==='dingying')
  const prefix=placed?.physical.find(r=>r.id===dingyingSide)
  const pages=s.pages.get(s.cell(-494.4,110.2))?.filter(r=>r.key===dingyingSide)
  const row=pages?.[0]
  if(!row||pages?.length!==1||row.kind!=='wall-ground'||row.support||row.layer||row.length!==6||
     prefix?.faces!==6||prefix.drop.length!==1||prefix.drop[0][0]!==0||prefix.drop[0][1]!==5||
     !placed?.retire?.includes('campus.plot.693341412.roof')||out.has(dingyingSide))
    throw Error('Invalid Dingying wall owner')
  const old=s.triangles(row)
  const expected=[-49440,-65,11020,-49440,-34,11020,-49450,82,8800]
  if(old.length!==9||expected.some((x,i)=>Math.round(old[i]*100)!==x))
    throw Error('Stale Dingying wall')
  archiveSides(s,new Map([[dingyingSide,row]]),out)
}
