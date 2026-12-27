// SPDX-License-Identifier: GPL-3.0-only
import type {Atlas,SurfaceData} from '../../content/surface'
import {detailSpans} from '../detailSpans'
import {gradeFragment} from './gradeFragment'
import {vergeNormals} from './verge'
import inlays from './inlays.json'
import plan from './xiyuanCourt.json'

// The L2 pages weigh 660 kB compressed. Move just the original ground
// triangles to the L0 court instead of requesting two whole buildings.
// Source ranges retain the original pick and the donor retires in place.
export function xiyuanCourt(atlas:Pick<Atlas,'geometry'|'layers'|'pages'>,s:SurfaceData){
  if(!atlas.layers?.some(l=>l.path==='campus/sitefit.bin.gz'&&l.sha256===inlays.sitefit))return
  const batch=detailSpans(atlas.geometry.sha256,plan,'西园饭堂 · 场地边缘')
  if(!batch)return
  // Isolated streamed parcels can omit the entire court. Once one end is
  // present the transfer must be complete, or a missing host would erase
  // the donor faces on their own page.
  const hosts=plan.hosts.filter(({host})=>atlas.pages.some(page=>page[11]===host))
  if(hosts.length!==plan.hosts.length){
    if(!hosts.length&&!atlas.pages.some(page=>plan.pages.includes(page[11])))return
    throw Error('Missing Xiyuan court host')
  }
  const bands=plan.pages.map(key=>{
    const row=atlas.pages.find(page=>page[11]===key)
    if(!row)throw Error('Missing Xiyuan court donor')
    return row[0]
  })
  const fit:typeof batch.fit=(key,chunk,part,p,c,material)=>{
    const foot=batch.fit(key,chunk,part,p,c,material)
    if(!foot||!s.west&&!s.layers?.fit?.palette)return foot
    // The moved faces leave their donors before the terminal grade. Rebuild
    // each donor's 0.5 mm frame, not the 2 mm host, then encode its verge.
    const host=plan.hosts.find(row=>row.host===key&&row.chunk===chunk)!
    const g=foot.mesh.geometry,ids=g.index!.array
    const point=g.getAttribute('position').array,ink=g.getAttribute('ink').array
    let at=0
    for(const [id,,,count,,n,x,y,z,,scale] of host.spans){
      const band=bands[id],q=.0005*scale,origin=[x,y,z]
      const pos=new Int16Array(n*9),paint=new Uint8Array(n*12)
      for(let i=0;i<n*3;i++){
        const v=ids[at+i]
        for(let k=0;k<3;k++)pos[i*3+k]=Math.round((point[v*3+k]*part[4]+part[k+1]-origin[k])/q)
        paint.set(ink.subarray(v*4,v*4+4),i*4)
      }
      gradeFragment(s.west,[count,x,y,z,q,0],band,pos,paint)
      if(s.layers?.fit?.palette)vergeNormals(s,pos,paint,x,y,z,q)
      for(let i=0;i<n*3;i++){
        const v=ids[at+i]
        for(let k=0;k<3;k++)point[v*3+k]=(pos[i*3+k]*q+origin[k]-part[k+1])/part[4]
        ink.set(paint.subarray(i*4,i*4+4),v*4)
      }
      at+=n*3
    }
    g.computeBoundingBox();g.computeBoundingSphere()
    return foot
  }
  return {...batch,fit}
}
