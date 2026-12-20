// SPDX-License-Identifier: MIT
import {Tailor,type Point} from './geometry'

// The front of the wearer is -Z. These coordinates are local to the
// thorax, above the flexing waist and clear of both upper-arm pivots.
const chalk=0xeaf0f2,shade=0xacbdc9,shell=0xf4e6c6,copper=0xc89957
const clay=0xad3c2e,poppy=0xd2573e,navy=0x223748,canvas=0x374e59
const sky=0x8faacc,rib=0x6c85a9,ink=0x435a80

export function shirtCollar(m:Tailor,summer=false){
  // Folded stand, facing and two pointed leaves. The lower edges follow
  // the clavicles, with a deeper, wider opening on the camp collar.
  const outer=summer?poppy:chalk,under=summer?clay:shade
  m.loft([[.273,.095,.081,.008],[.283,.108,.09,.006],[.31,.101,.084,.009],
    [.323,.093,.076,.009],[.325,.091,.073,.009],[.319,.084,.067,.009],
    [.294,.068,.054,.01]],i=>i<1||i>4?under:outer,32,.96,(p,i,t)=>{
      const front=Math.max(0,Math.cos(t))
      p.y+=.019*Math.sin(t)**2-(summer?.047:.033)*front**5
      p.z+=(summer?.058:.028)*front**4-.006*front
    })
  for(const s of [-1,1]){
    const k=summer?.011:0
    m.loft([[.196-k,.001,.002,-.109-k,s*(.044+k)],
      [.203-k,.007,.005,-.107-k,s*(.044+k)],
      [.249,.036,.007,-.086-k,s*(.054+k)],
      [.288,.041,.008,-.063,s*.062],
      [.318,.018,.007,-.04,s*.077]],
    i=>i===0?under:outer,14,.45,p=>{
      const f=p.x*s-.055
      p.z+=.42*f
      p.y+=.081*f
    })
  }
  if(!summer){
    m.oval([0,.236,-.111],[.005,.005,.0025],0xfff6da)
    m.oval([0,.168,-.125],[.005,.005,.0025],0xf4f1df)
  }
}
export function oxfordCuff(m:Tailor){
  m.loft([[-.222,.03,.03],[-.22,.038,.039],[-.216,.039,.04],
    [-.194,.039,.041],[-.181,.035,.037],[-.17,.024,.027]],
    i=>i===1||i>3?shade:chalk,20)
  m.oval([0,-.2,.041],[.005,.005,.003],0xe3dbbe)
}

// A shallow, cross-grain canvas sling. The strap is part of the shirt
// shader over the moving abdomen and continues over the shoulder here.
export function sling(m:Tailor){
  const tilt=(x:number)=>.48*x
  const at=(x:number,y:number,z:number):Point=>[x-.032,.052+y+tilt(x),z]
  const warp=(p:{x:number;y:number;z:number})=>{
    p.y+=.052+tilt(p.x)
    p.z+=.26*p.x*p.x+.16*p.y
    p.x-=.032
  }
  m.loft([[-.068,.093,.012,-.175],[-.063,.113,.023,-.18],
    [-.046,.127,.028,-.18],[.034,.13,.03,-.18],[.054,.125,.027,-.18],
    [.064,.109,.021,-.18],[.067,.101,.013,-.18]],
    i=>i===0||i===4?navy:canvas,24,.58,warp)
  m.loft([[-.056,.087,.008,-.202],[-.043,.105,.015,-.204],
    [.012,.105,.014,-.205],[.018,.101,.01,-.206]],
    i=>i===0?navy:0x304550,20,.48,warp)
  const edge=(x:number,y:number,z:number)=>at(x,y,z+.26*x*x+.16*(.052+y+tilt(x)))
  const track=(y:number,z:number)=>[-.11,-.085,-.051,0,.051,.085,.11].map(x=>edge(x,y,z))
  m.cord(track(.042,-.207),.0035,navy,6)
  m.cord(track(.045,-.208),.0012,copper,5)
  m.cord(track(.011,-.218),.002,navy,5)
  m.block(edge(.067,-.018,-.221),[.047,.022,.003],shell,.002)
  m.block(edge(.071,-.018,-.224),[.025,.003,.002],clay)
  m.block(edge(-.066,.04,-.213),[.013,.009,.008],copper)
  m.cord([edge(-.066,.038,-.218),edge(-.073,.021,-.225),edge(-.079,.008,-.224)],.0038,0xe9b34d,6)
  m.loft([[.241,.017,.102,.035,.092],[.275,.018,.088,.039,.104],
    [.302,.018,.064,.044,.111],[.323,.018,.045,.047,.113],
    [.327,.016,.023,.045,.112]],
    (i,t)=>Math.abs(Math.sin(t))>.96?0xb2a689:navy,20,.53,p=>{
      p.y-=.5*(p.x-.111)
    })
}

export function fleeceHood(m:Tailor){
  // A folded hood has an inner well and a second seam around the lip.
  m.loft([[.033,.024,.009,.162],[.05,.062,.023,.18],[.082,.104,.034,.188],
    [.157,.145,.049,.186],[.223,.154,.055,.172],[.253,.14,.047,.164],
    [.264,.112,.036,.162],[.247,.099,.026,.16],[.219,.078,.02,.154]],
    i=>i>6?ink:i===5?rib:sky,32,.89,(p,i,t)=>{
      p.y+=.031*Math.sin(t)**2+.006*Math.sin(t+.43*i)
      p.x*=.92
      // Roll the base towards the back instead of ending in free air.
      p.z=.112+(p.z-.125)*.71-.026*Math.max(0,1-p.y/.154)
      p.z+=.007*Math.cos(3*t+.21*i)-.011*Math.exp(-130*Math.abs(p.x))
    })
  m.loft([[.201,.089,.09,.016],[.232,.139,.119,.036],[.263,.153,.133,.045],
    [.287,.147,.133,.046],[.308,.139,.129,.047],[.323,.128,.115,.044],
    [.329,.121,.11,.044],[.33,.117,.102,.04],[.31,.104,.091,.032],
    [.27,.075,.077,.028]],i=>i===0||i===5?rib:i>=7?ink:sky,36,.93,(p,i,t)=>{
      const back=Math.max(0,-Math.cos(t)),front=Math.max(0,Math.cos(t))
      p.y-=back**3*(.048+.055*Math.sin(i/10*Math.PI))+.049*front**3
      p.z+=.032*back-.027*front
      p.y+=.005*Math.sin(t*3+.64*i)-.016
      p.x*=.92
      p.z*=.905
      p.z-=.019*back
    })
  for(const s of [-1,1]){
    const eye:Point=[s*.048,.236,-.108]
    m.oval(eye,[.008,.008,.005],ink)
    const end:Point=[s*.036,.109-.021*s,-.137]
    m.cord([eye,[s*.047,.22,-.118],[s*.035,.176,-.132],[s*.038,.148,-.138],end],
      .0034,shell,7)
    m.cord([end,[end[0],end[1]-.017,end[2]]],.0045,0xb2936b,7)
  }
}
export function fleeceCuff(m:Tailor){
  m.loft([[-.224,.03,.03],[-.221,.039,.039],[-.216,.04,.04],
    [-.193,.041,.042],[-.18,.036,.038],[-.169,.024,.027]],
    i=>i===1||i===4?ink:rib,20)
}
