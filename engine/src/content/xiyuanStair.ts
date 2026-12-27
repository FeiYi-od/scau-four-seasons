// SPDX-License-Identifier: MIT
// Work in the V11 fan's own ground plane. The inner cheek follows the
// curved dining hall. The outer cheek faces the planted slope along the
// branch road. Move each riser as one piece, including its coping.
const x0=-1128.203,z0=-417.793
const length=Math.hypot(15.951,8.507),ux=15.951/length,uz=8.507/length
const sat=(x:number)=>Math.max(0,Math.min(1,x))
export function stairFrame(x:number,z:number):[number,number]{
  const dx=x-x0,dz=z-z0
  return [ux*dx+uz*dz,uz*dx-ux*dz]
}
export function stairWorld(s:number,d:number):[number,number]{
  return [x0+ux*s+uz*d,z0+uz*s-ux*d]
}
// inward depth, wall edge, garden edge, trim, translation toward the bow.
// The wall, caps, landings and stair collision all use the same map.
const sections=[
  [0,0,length,6.55,4.21],[3.89,1.755,15.78,5.41,4.1],[5.342,2.326,15.004,5.24,3.79],
  [8.63,3.473,13.48,4.50,3.21],[10.056,3.879,12.82,4.04,2.96],[13.44,4.588,11.84,3.36,2.1],
  [16.98,4.87,11.66,0,0]
]
export function stairMove(x:number,y:number,z:number):[number,number]{
  if(x< -1134||x> -1105||z< -434||z> -408.32||y< -3.45||y>4.16)return [x,z]
  const [s,d]=stairFrame(x,z)
  // The upper floor has one long edge facing 36 shorter segments across
  // WSP fragments. Interpolate its transformed endpoints on both sides.
  if(y>2.10&&y<2.16){
    const f=(d-13.438)/7.9945
    if(f>.001&&f<.999&&Math.abs(s-(11.8387-1.5300*f))<.004){
      const gap=(sections[5][3]+sections[5][4])*(1-f)+.002
      return [x-ux*gap,z-uz*gap]
    }
  }
  if(d< -1.86||d>=16.98)return [x,z]
  for(let i=1;i<sections.length;i++){
    const [a,l,r,g,t]=sections[i-1],[b,m,n,h,u]=sections[i]
    if(d>b)continue
    const f=(d-a)/(b-a),left=l+f*(m-l),right=r+f*(n-r)
    if(s<=left-4.32||s>=right+4.66)return [x,z]
    const band=sat((right+4.66-s)/4.13)*sat((d+1.86)/1.36)*sat((-408.32-z)/.18)*sat((s-left+4.32)/3.99)
    const cut=(t+f*(u-t)+(g+f*(h-g))*sat((s-left)/(right-left)))*band
    // The short inner return is tangent to the second-storey bow.
    const arc=Math.max(0,.305*(s-3.227)+.245*(20.074-d))
    const weight=sat((d-11.5)/1.2)*sat((5.7-s)/1.0)*sat((16.98-d)/.42)*sat((s-left+4.32)/1.45)
    // The nosing angles differ between flights. A uniform squeeze would
    // leave the bottom flight pointing across the wide-angle photograph.
    const slide=cut+(arc-cut)*weight
    const inset=band*(.89+2.01*sat((right-s)/(right-left)))*sat(1-d/12.96)
    return [x-ux*slide+uz*inset,z-uz*slide-ux*inset]
  }
  return [x,z]
}

type StairCorner=[number,number,number]

// The original low arcade stops at d=0 while the bottom riser now turns
// towards the hall. Fill only the exposed wedge under its garden half.
// The forecourt and first riser overlap this piece by a few centimetres.
export function stairApron(
  visit:(a:StairCorner,b:StairCorner,c:StairCorner,d:StairCorner)=>void,
  height=-2.876
){
  const toe=(x:number,z:number)=>stairFrame(...stairMove(x,-2.744,z))
  const [l,a]=toe(-1128.202,-417.792),[r,b]=toe(-1112.252,-409.286)
  const [outer]=toe(-1112.096,-409.238)
  if(r<=l+.01||Math.max(a,b)<.02)return
  const left=Math.max(l,-.045),right=Math.max(r,outer)+.045
  const end=(s:number)=>a+(b-a)*(s-l)/(r-l)+.077
  const p=(s:number,d:number):StairCorner=>{
    const [x,z]=stairWorld(s,d)
    return [x,height,z]
  }
  visit(p(left,-.045),p(right,-.045),p(right,end(right)),p(left,end(left)))
  visit(p(9.05,-.045),p(16.8,-.045),p(16.8,1.4),p(9.05,.91))
}

// The near corner of the planter is offset from the stair, and turns
// a second time to follow the paved path, not the line of the nosing.
// In each pair the first point follows the kerb. The second extends a
// little under the planted bank, whose edge is oblique to the paving.
const fillet:[StairCorner,StairCorner][]=[
  [[-1121.31,-2.684,-415.09],[-1121.12,-2.836,-415.26]],
  [[-1121.39,-2.684,-414.36],[-1121.08,-2.819,-414.79]],
  [[-1121.49,-2.685,-413.79],[-1120.93,-2.82,-414.73]],
  [[-1121.42,-2.686,-413.61],[-1120.72,-2.82,-414.59]],
  [[-1120.4,-2.694,-413.512],[-1120.21,-2.813,-414.55]],
  [[-1119.32,-2.71,-413.398],[-1119.15,-2.797,-414.24]],
  [[-1118.28,-2.725,-413.28],[-1118.16,-2.781,-413.95]],
  [[-1117.63,-2.731,-413.13],[-1117.49,-2.77,-413.46]],
  [[-1117.29,-2.734,-412.78],[-1116.88,-2.766,-413.21]],
  [[-1117.25,-2.77,-412.24],[-1116.66,-2.795,-412.96]]
]
export function stairGarden(visit:(a:StairCorner,b:StairCorner,c:StairCorner,d:StairCorner)=>void){
  for(let i=1;i<fillet.length;i++){
    const [a,b]=fillet[i-1],[d,c]=fillet[i]
    visit(d,c,b,a)
  }
}
