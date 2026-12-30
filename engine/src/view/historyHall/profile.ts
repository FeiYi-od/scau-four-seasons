// SPDX-License-Identifier: GPL-3.0-only
// Section through the six glazed covers in src/campus/landmarks/landmarks.py
// (SITES['geo'], five(), roof()). In metres, on the rigid OSM 614119155 datum.
import type {Vec} from '../../content/schema'

export const origin:Vec=[-913.69472,2.37,20.42507]
const azimuth=(90-85.849352)*Math.PI/180
export const east=Math.sin(azimuth),south=Math.cos(azimuth)
// Local centre, quarter turns, span, depth, eave, ridge and gable setback.
// The two necks run under the neighbouring hips, as in the Blender model.
export const covers=[
  [0,8.294,0,47.22,23.52,13.74,23.15,0],
  [-36.77,0,1,39.71,21.51,9.43,19.05,3.31],
  [36.77,0,1,39.71,21.51,9.43,19.05,3.31],
  [-25.125,8.38,0,18.9,15.12,9.43,13.74,0],
  [25.125,8.38,0,18.9,15.12,9.43,13.74,0],
  [0,-3.836,0,22.77,7.683,8.86,11.772,1.17]
] as const
export const firstSlope=136,westWall=firstSlope+4*covers.length
export const hallPane=westWall+1,hallInside=westWall+2,hallLight=westWall+3,hallTransom=westWall+4
// Six R26 transom paints, in facade26.transom order.
export const transomInk=[0x303331,0x25282d,0x38332f,0x3e403e,0x67574a,0x4e493d]
// Integral of the original five-point tube section, 0/12/78/12/0 mm.
// The rolls are filtered by pixel footprint in the normal field instead
// of letting mesh decimation join a trough to an unrelated crown.
export const meanRoll=.2*.012+.3*(.078+.012)
export type Course={side:number;corners:[Vec,Vec,Vec,Vec];gable?:Vec[];facing?:string}

export function courses(){
  const result:Course[]=[]
  const lattice=(n:number)=>Math.round(n*500)/500
  for(const [index,[x,y,turn,w,d,eaves,ridge,cut]] of covers.entries()){
    const A=w*.5,B=d*.5,hip=cut||B
    // Both sides of a hip share all stations, including the exact point
    // where a gable begins. The nine source rows bound the crown curve.
    const rows=Array.from({length:10},(_,j)=>B*j/9)
    if(cut)rows.push(cut)
    rows.sort((a,b)=>a-b)
    for(let face=0;face<4;face++){
      const end=face%2,side=index*4+face
      const width=end?B:A,depth=end?A:B
      const turnIndex=(turn+face)%4
      const c=[1,0,-1,0][turnIndex],s=[0,1,0,-1][turnIndex]
      const world=(u:number,v:number,h:number):Vec=>{
        const a=x+c*u-s*(v-depth),b=y+s*u+c*(v-depth)
        return [lattice(origin[0]+a*east+b*south),lattice(origin[1]+h),
          lattice(origin[2]+a*south-b*east)]
      }
      function level(t:number,fromEdge:number){
        const v=t/B
        const upsweep=(B>7?.68:.384)*Math.pow(Math.max(0,1-fromEdge/(.38*B)),2.1)
        return eaves+(ridge-eaves)*v*(.42+.58*v)+upsweep*Math.max(0,1-3.25*v)
      }
      const divisions=Math.max(4,Math.ceil(width/2.6))
      let prior:Vec[]=[]
      for(const t of rows){
        if(end&&t>hip+1e-8)break
        const half=width-Math.min(t,hip)
        const ring:Vec[]=[]
        for(let j=-divisions;j<=divisions;j++){
          const u=half*Math.sin(j*Math.PI/(2*divisions))
          ring.push(world(u,t,level(t,width-Math.abs(u))+meanRoll))
        }
        if(prior.length){
          if(half<1e-8){
            // Pair the final fan about the centre of each two-edge run.
            for(let j=0;j<prior.length-1;j+=2)
              result.push({side,corners:[prior[j+1],prior[j+2],ring[0],prior[j]]})
          }else for(let j=0;j<prior.length-1;j++)
            result.push({side,corners:[prior[j],prior[j+1],ring[j+1],ring[j]]})
        }
        prior=ring
      }
      if(end&&cut){
        // Three nested plaster panels. The backing follows the curved
        // rake, the two inlays keep their original straight edges and
        // 43/79 mm projections. Connect their margins with one bevel:
        // no hidden triangles compete with the terracotta at distance.
        const base=level(hip,B),height=base+.028
        const edge=rows.filter(t=>t>=hip)
        const stations=[...edge,...edge.slice(0,-1).reverse()]
        const rim=stations.map((t,j)=>world((j<edge.length?1:-1)*(B-t),hip,level(t,t)+meanRoll))
        let loop=[...prior,...rim.slice(1)]
        for(const [scale,offset,facing,next] of [[1,0,'d9b686',.89],[.89,.043,'e0d8c8',.73],[.73,.079,'994f34',0]] as const){
          const line=hip-offset,foot=(B-hip)*scale,tip=base+(ridge-base)*scale
          const gable=[world(-foot,line,height),world(foot,line,height),world(0,line,tip)]
          if(!next){
            const mid=world(0,line,(height+tip)*.5)
            for(let j=0;j<loop.length-1;j+=2)
              result.push({side,gable,facing,corners:[mid,loop[j],loop[j+1],loop[j+2]]})
            break
          }
          const v=hip-(next===.89?.043:.079)
          const width=(B-hip)*next,top=base+(ridge-base)*next
          const sill=prior.map((_,j)=>world(-width*Math.cos(j*Math.PI/(prior.length-1)),v,height))
          const crown=stations.map((t,j)=>world((j<edge.length?1:-1)*(B-t)*next,
            v,height+(top-height)*(t-hip)/(B-hip)))
          const inner=[...sill,...crown.slice(1)]
          for(let j=0;j<loop.length-1;j++)
            result.push({side,gable,facing,corners:[loop[j],loop[j+1],inner[j+1],inner[j]]})
          loop=inner
        }
      }
    }
  }
  return result
}
