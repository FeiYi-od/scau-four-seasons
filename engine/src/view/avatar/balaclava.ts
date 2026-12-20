// SPDX-License-Identifier: MIT
import {Tailor,type Point,type Seam} from './geometry'

const soot=0x0c1a23,graphite=0x1b303f,slate=0x344f61,deep=0x0c3c4b
const cyan=0x62d3ce,teal=0x1b7178,amber=0xe8a23c,copper=0xa05b21

// One curved, uninterrupted sport windscreen. The upper edge leaves the
// space over the brow clear for the open-face riding shell's sun peak.
// The lower roll around the gasket is visible before the shield surface.
function screen(m:Tailor,edge:number){
  const pad=edge===2?.006:edge===1?.003:0
  m.loft([
    [.042-pad,.058+pad,.002],[.045-pad,.079+pad,.004],
    [.053-pad,.094+pad,.005],[.069,.102+pad,.0055],
    [.081,.104+pad,.006],[.094,.103+pad,.0055],
    [.105+pad,.099+pad,.0045],[.111+pad,.084+pad,.003],[.113+pad,.057+pad,.002]
  ],(i,t)=>edge===2?(i<2?slate:soot):edge===1?(Math.sin(t)<-.62?teal:amber):
    [0x804d2c,0xd69139,0x966632,0x294551,0x0c293a,0x0e3747,0x246877,0x539598,0x8dc5b7][i],
  64,.87,(p,i)=>{
    // All three mouldings lie on offset copies of a *single* curved
    // surface, including at the temples. Scaling the curvature with
    // the gasket width would cut a sawtooth into the outer edge.
    const s=Math.abs(p.x)/.104
    p.z+=-.136+edge*.0065+.046*s*s+.048*s**5
    p.y+=(.028*(1-i/8)-.001)*s**3
  })
}
export const windscreen=(m:Tailor)=>screen(m,0)

const crown:Seam[]=[
  [-.055,.032,.043,-.033],[-.049,.046,.069,-.032],[-.042,.056,.08,-.026],
  [-.023,.066,.088,-.024],[-.005,.073,.102,-.014],[.017,.081,.113,-.008],
  [.045,.087,.116,-.006],[.067,.091,.115,-.003],[.098,.093,.114,-.001],
  [.119,.093,.114,0],[.144,.089,.111,.002],[.164,.081,.101,.003],
  [.185,.066,.084,.004],[.201,.045,.059,.004],[.21,.022,.031,.003],[.213,.004,.005,.001]
]

// Trace fusible film and hand-sewn binding on the actual panel profile.
// Angles are unwrapped so a run can cross the seam at the nape smoothly.
function binding(m:Tailor,path:number[][],gauge:number,dye:number){
  const points:Point[]=[]
  const plot=(t:number,v:number)=>{
    const row=Math.min(crown.length-2,Math.floor(v)),w=v-row
    function mix(k:number){return crown[row][k]!*(1-w)+crown[row+1][k]!*w}
    const r=.00046+gauge*.3
    points.push([(mix(1)+r)*Math.sin(t),mix(0),mix(3)-(mix(2)+r)*Math.cos(t)])
  }
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[c,d]=path[i]
    const steps=Math.ceil(Math.max(Math.abs(a-c)*11,Math.abs(b-d)*2))
    for(let j=0;j<steps;j++)plot(a+(c-a)*j/steps,b+(d-b)*j/steps)
  }
  plot(path[path.length-1][0],path[path.length-1][1])
  m.cord(points,gauge,dye,5)
}

export function hoodShell(m:Tailor){
  m.loft(crown,(i,t)=>{
    const a=Math.cos(t)
    if(i<3)return soot
    if(i<7&&a>.48)return i===4?deep:graphite
    if(i<7)return a<-.29?graphite:soot
    if(i<9)return soot
    return a<-.62?graphite:a<.19?deep:graphite
  },48)
  for(const s of [-1,1]){
    // Side rails sit below the strap; the thin cheek piping continues
    // into an air-permeable, reinforced lower face panel.
    m.cord([[s*.101,.083,-.057],[s*.099,.085,-.029],[s*.094,.085,.009],
      [s*.084,.083,.054],[s*.064,.086,.083],[s*.038,.085,.104],[0,.085,.114]],[.009,.012,.011,.011,.011,.010,.01],graphite,8)
    m.cord([[s*.105,.084,-.04],[s*.105,.087,.009],[s*.093,.084,.059],[s*.07,.086,.09],[s*.042,.085,.113],[0,.085,.124]],.0027,amber)
    m.block([s*.104,.086,-.028],[.012,.035,.047],soot,.005)
    m.block([s*.111,.085,-.034],[.005,.022,.017],teal,.002)
    m.block([s*.114,.085,-.036],[.003,.014,.005],cyan,.001)
    binding(m,[[.29*s,1.7],[.59*s,3.6],[1.32*s,6.9]],.0017,slate)
    binding(m,[[.34*s,1.6],[.66*s,3.7],[1.38*s,6.9]],.00091,amber)
    binding(m,[[1.19*s,6.3],[1.53*s,5.2],[1.93*s,4.9]],.0021,teal)
    for(let i=0;i<4;i++){
      const x=.011+i*.006
      m.cord([[s*x,.012+i*.001,-.1214+i*.0013],
        [s*(x+.002),-.002,-.1165+i*.0015],[s*(x+.001),-.012,-.112+i*.0018]],.00156,soot)
    }
  }
  // Off-centre cluster, aligned with the silk tension panel on the back.
  const pin=[2.52,10.54]
  for(const end of [[-.28,9.21],[.11,9.23],[1.44,9.14],[2.21,5.03],[3.91,4.8],
    [4.93,9.05],[5.82,9.5],[3.7,14.8]]){
    const [t,y]=end
    const cross=t<1.15||t>4.93
    binding(m,[pin,[(t+pin[0])/2,(y+pin[1])/2+(cross?3.0:.29)],end],
      t===.11||t===3.91?.0018:.001,t===.11||t===3.91?amber:teal)
  }
  binding(m,[[1.29,11.54],[1.64,11.21],[1.91,10.06],[2.27,9.73],[2.42,8.65],
    [2.87,8.45],[3.03,8.65],[3.48,9.9],[3.93,10.02]],.001,cyan)
  binding(m,[[.38,12.76],[1.07,12.02],[1.47,9.23]],.0011,teal)
  binding(m,[[3.31,7.36],[3.65,8.61],[4.48,9.57],[4.8,11.06]],.0011,teal)
  binding(m,[[-.46,9.05],[-.36,9.68],[-.091,10.02],[.21,9.78],[.44,9.13]],.0012,amber)
  binding(m,[[.45,9.18],[.48,9.65],[.65,10.11],[.93,9.42]],.00089,cyan)
  m.block([0,.084,.121],[.029,.022,.009],soot,.003)
  m.block([0,.084,.127],[.017,.007,.004],cyan)
  screen(m,2);screen(m,1)
}

// Swept around the neck joint. The lower rings are sewn to the chest
// while the upper fold tucks under the rotating jaw.
export function gaiter(m:Tailor){
  m.loft([[-.052,.114,.105,.016],[-.031,.122,.115,.016],[-.014,.111,.106,.012],
    [.003,.096,.1,.01],[.009,.094,.097,.008],[.016,.095,.098,.006],
    [.022,.091,.092,.003],[.039,.088,.087,.003],[.049,.086,.086],
    [.054,.083,.087],[.066,.084,.091,-.003],[.076,.074,.089,-.003],
    [.095,.072,.083,-.004],[.112,.066,.074,-.006]],
    i=>i===2||i===8?slate:i===4?teal:i===5?deep:i===7||i===11?soot:graphite,40,.99,
    (p,i,t)=>{
      const front=Math.max(0,Math.cos(t)),back=Math.max(0,-Math.cos(t))
      p.y-=.034*front**3*Math.max(0,1-i/11)+.0056*Math.sin(t*3+.49*i)+.003*Math.sin(t*5+.16*i)
      p.z-=.045*back*Math.max(0,1-i/6)
      p.y+=.002*back
      p.z-=.012*front*Math.max(0,1-i/8)
    })
  m.block([0,-.035,-.107],[.018,.032,.01],soot,.005)
  m.block([0,-.036,-.113],[.008,.019,.004],amber)
}
