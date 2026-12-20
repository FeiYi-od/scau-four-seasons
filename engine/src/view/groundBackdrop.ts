// SPDX-License-Identifier: MIT
import type {Fragment} from './pageGeometry'

// This is a content hash of a verified source packet, not a tile number.
// Another export (or a map without the survey) must pass through unchanged.
const pageKey='f647a6b352435262'
export function backdropReserve(page:string){return page===pageKey?8:0}

/** The diagonal of the survey backdrop crosses a river. Its 6.55 km span
 * must still reach the horizon. Fold a shallow triangular recess into that
 * edge, under the actual relief, keeping its complete XZ footprint, winding
 * and source address. No new seam, shader branch or per-frame operation.
 * See scripts/inspection/ground-backdrop.ts for the full-archive check. */
export function groundBackdrop(page:string,chunk:number,part:Fragment,p:Int16Array,ink:Uint8Array|Float32Array){
  if(page!==pageKey||chunk!==4)return
  const [faces,x,y,z,step,material]=part
  if(faces!==1||x!==0||y!==-21||z!==0||step!==.128||material!==0||
    !(ink instanceof Uint8Array)||ink.length!==12||ink[3]!==9||
    p.length!==9||!p.every((v,i)=>v===[-25594,-28,25594,25594,25,-25594,-25594,3,-25594][i]))return

  // Choose the outer triangle at integer Y contours on the source plane.
  // In this block, one X/Z/Y unit is 128 mm. The largest error at these
  // three points is 0.046 mm. Shared vertices use identical packed values.
  const edge=(level:number)=>Math.round(p[0]+(p[3]-p[0])*(level-p[1])/(p[4]-p[1]))
  const left=edge(2),right=edge(10)
  const far=Math.round(p[2]-((7-p[1])*(p[3]-p[0])-(p[4]-p[7])*(left-p[0]))/(p[7]-p[1]))
  const a=p.subarray(0,3),b=p.subarray(3,6),c=p.subarray(6,9)
  const u=[left,2,-left],v=[right,10,-right],w=[left,7,far]

  // Underlay below all affected ground and water, including outside the
  // contact grid. 480 <= X <= -Z <= 1280 metres, Y = -23.944 metres.
  const lo=480/step,hi=1280/step
  const i=[lo,-23,-lo],j=[hi,-23,-hi],k=[lo,-23,-hi]
  const position=new Int16Array(9*9),paint=new Uint8Array(9*12)
  let n=0
  function put(a:ArrayLike<number>,b:ArrayLike<number>,c:ArrayLike<number>){
    position.set(a,n*9);position.set(b,n*9+3);position.set(c,n*9+6)
    paint.set(ink,n*12)
    n++
  }
  put(a,u,c);put(u,w,c);put(w,v,c);put(v,b,c)
  put(u,i,w);put(i,k,w);put(w,k,v);put(k,j,v)
  put(i,j,k)
  // The first triangle occupies source slot 0. Each added pair maps back
  // to that same slot via the standard drape / pick split representation.
  return {position,ink:paint,parents:new Uint32Array(4),added:n-1}
}
