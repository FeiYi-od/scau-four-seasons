// SPDX-License-Identifier: MIT
// These four paths have unpainted concrete in both directions of travel.
// Work on the authored road/paint vertices, leaving the necks of adjacent
// asphalt streets, the bridge and brick pavement materials alone.
import {onRoad} from '../content/huashanAvenue'
import type {SurfaceData} from '../content/surface'
type Color={getX(index:number):number;setXYZ(i:number,x:number,y:number,z:number):unknown}
const cache=new WeakMap<SurfaceData,ReturnType<typeof makeConcrete>>()
export function concrete(s:SurfaceData){
  const pavement=cache.get(s)??makeConcrete(s)
  cache.set(s,pavement)
  return pavement
}
function makeConcrete(s:SurfaceData){
  const north=onRoad(s,'613986274.0'),south=onRoad(s,'613986272.0'),sport=onRoad(s,'865860594.0')
  return (x:number,z:number,c:Color,k:number)=>{
    if(x< -1333||x> -1054||z< -399.5||z> -262)return false
    const red=Math.round(c.getX(k)*255)
    if(red!==32&&red!==172&&red!==177&&red!==217&&red!==7&&red!==27)return false
    const hot=red===172||red===177||red===217
    const main=north.project(x,z)
    if(!(main.s<=149.6&&main.d<=2.74||south.project(x,z).d<2.81||
       x< -1318&&sport.project(x,z).d<2.68))return false
    const variation=.012*Math.cos(.31*x+.12*z)+.006*Math.cos(.5*z-.41*x)
    const tone=(hot?.423:red===7||red===27?.322:.421)+variation
    c.setXYZ(k,tone,tone*.954,tone*.855)
    return true
  }
}
