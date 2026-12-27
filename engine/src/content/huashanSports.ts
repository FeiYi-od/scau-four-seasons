// SPDX-License-Identifier: MIT
// The running lanes, pool deck, courts and stands share one formation.
// The survey's sports meshes already include their own surface courses.
export const sportsLanding=-3.985
export const sportsRise=2.34
const sportsGround=sportsLanding
export const fenceX=(z:number)=>-1384+(46.64-.09386164*(z+289.8))/.99558525
const ease=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x)
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
// Follow the east fence, returning around the ends of the oval. Keep
// the shoulders outside the sports block off the street and hall 19.
function easternEdge(z:number){
  if(z< -360)return mix(-1356,-1338,ease((z+384)/24))
  if(z< -352)return mix(-1338,fenceX(-352),ease((z+360)/8))
  if(z<=-239.6)return fenceX(z)
  return mix(fenceX(-239.6),-1361,ease((z+239.6)/29.6))
}
// The road above the west stands runs on a separate bank. Return the
// flat hardstanding to the inside edge of that road, clear of its paint.
function westToe(z:number){
  if(z< -341)return -1487
  if(z< -273)return -1487+(z+341)*.076
  if(z< -211)return -1481.832-(z+273)*.506
  if(z< -180)return -1513.204+(z+211)*.115
  if(z< -143)return -1509.639+(z+180)*.246
  return -1500.537+(z+143)*1.25
}
export function sportsWeight(x:number,z:number){
  if(x<=-1520||x>=-1329||z<=-397||z>=-116)return 0
  const east=easternEdge(z)
  const threshold=ease((z+300)/4)*ease((-281-z)/4)
  const shoulder=3.8-3.28*threshold+2.2*(ease((-360-z)/8)+ease((z+239)/8))
  const west=ease((x-westToe(z))/6.2)
  // The last grid nodes beneath the pool deck are X=-1370 and Z=-134.
  // The next nodes carry the rising roads to the engineering steps.
  const eastBank=mix(ease(1+(east-x)/shoulder),ease((-1368-x)/2),ease((z+198)/13))
  const southBank=1-ease((x+1430)/6)*ease((z+134)/2)
  return west*ease((z+397)/14)*ease((-119-z)/9)*eastBank*southBank
}
// WSP turf follows the same two-metre interpolation footprint at the rim.
export const trackShoulder=(x:number,z:number,pad=0)=>
  x>=-1360-pad&&x<=-1344+pad&&z>=-232-pad&&z<=-208+pad
export function sportsGrade(x:number,z:number,old:number,approach:number){
  const k=sportsWeight(x,z)
  if(!k)return approach
  // The old oval was cut into a higher bank. Blending the excavated
  // outside edge into the raised track leaves a trench at the south turn.
  // Limit the fill to the exposed shoulder beyond the running surface.
  if(trackShoulder(x,z)&&approach<sportsGround&&
     Math.hypot(x+1384+39.8*.09386164,z+289.8-39.8*.99558525)>=45.04)approach=sportsGround
  // Keep the slight recess below paved paths and deck edges. A high
  // bank in the old terrain model otherwise cuts the rear court in two.
  return mix(approach,sportsGround+Math.min(0,Math.max(-.26,old+6.38)),k)
}
// Survey wall corners on the two blocks behind the stands inherited
// different ground heights. Retain the wall heights and make their
// foundations and eaves level. The building across the road is separate.
const rearCorners=[
  [-1478.1,-318.1,-5.71],[-1477.3,-293.7,-5.60],[-1450.5,-319,-6.36],[-1449.7,-294.6,-6.79],
  [-1483.1,-250.3,-6.93],[-1476.6,-275,-7.11],[-1458.1,-270.1,-7.02],[-1464.6,-245.5,-7.20]
]
export function sportsHallY(x:number,y:number,z:number){
  if(x< -1483.2||x> -1449.6||z< -319.1||z> -245.4)return
  for(const [u,v,base]of rearCorners){
    if(Math.abs(x-u)<.045&&Math.abs(z-v)<.045)
      return sportsLanding+(y<base+.04?-.19:y-base)
  }
}
export function sportsContacts(kind:string,p:Float32Array){
  const rigid=kind==='hsreal-barrier'||kind==='hsreal-east-rail'||kind==='hsreal-rim-921932536'||kind==='hsreal-roof-921932536'
  if(!rigid&&kind!=='wall-ground'&&kind!=='wall-walls')return
  for(let i=0;i<p.length;i+=3){
    const x=p[i],z=p[i+2],k=sportsWeight(x,z)
    if(k===0)continue
    if(!rigid&&(z> -128||x> -1350))continue
    const h=kind==='wall-ground'?sportsHallY(x,p[i+1],z):undefined
    p[i+1]=h??p[i+1]+sportsRise*(k>.93?1:k)
  }
}
