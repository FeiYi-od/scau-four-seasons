// SPDX-License-Identifier: MIT
// Shared landscape on the physical lock screen and the interactive home.
// One seeded drawing per resolution. No fetch, video or screen capture.
let paper:HTMLCanvasElement|undefined
export function deviceArt(){
  if(paper)return paper
  const c=paper=document.createElement('canvas')
  const w=c.width=684,h=c.height=1390
  const p=c.getContext('2d')!
  let seed=2365
  const next=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  const sky=p.createLinearGradient(0,0,0,h)
  for(const [level,tint] of [[0,'#16394e'],[.24,'#6f9caa'],[.39,'#ffd4a6'],[.51,'#edb784'],[.84,'#0e4951'],[1,'#062b34']] as const)sky.addColorStop(level,tint)
  p.fillStyle=sky;p.fillRect(0,0,w,h)
  const x=.694*w,y=h*.337
  const glow=p.createRadialGradient(x,y,18,x,y,297)
  glow.addColorStop(0,'#fff9da');glow.addColorStop(.2,'#ffe1a577');glow.addColorStop(1,'#ffcc9100')
  p.fillStyle=glow;p.fillRect(0,0,w,h)
  p.fillStyle='#ffffe7';p.beginPath();p.arc(x,y,43,0,Math.PI*2);p.fill()
  for(let i=0;i<79;i++){
    const a=next()*w,b=340+next()*213
    p.fillStyle='rgba(255,241,218,'+(.016+next()*.078)+')'
    p.beginPath();p.ellipse(a,b,35+78*next(),next()*3.2,0,0,Math.PI*2);p.fill()
  }
  const hills=['#cfada0','#b78978','#807577','#52626b','#28505b','#133d49','#092d36']
  for(let i=0;i<hills.length;i++){
    const base=515+i*57
    const ridge=p.createLinearGradient(0,base-37,0,base+210)
    ridge.addColorStop(0,hills[i]);ridge.addColorStop(1,i<3?'#ffce9e':'#83a9a5')
    p.beginPath();p.moveTo(-3,h);let last=0
    for(let x=-3;x<w+3;x++){
      last=last*.875+(next()-.5)*(i*.44+1.7)
      const y=base+42*Math.sin(x/119+i*2.26)-22*Math.sin(x/45+i*.86)+8*Math.cos(x/22)+last
      p.lineTo(x,y)
      if(i>=3&&next()<.56){
        const t=(1+next()*2.6)*(i-1.5)
        p.lineTo(x-.5,y-t*.49);p.lineTo(x+.6,y-t);p.lineTo(x+1,y)
      }
    }
    p.lineTo(w+1,h);p.closePath();p.fillStyle=ridge;p.fill()
  }
  const lake=p.createLinearGradient(0,845,0,h)
  lake.addColorStop(0,'#628d8d');lake.addColorStop(.19,'#2c6167');lake.addColorStop(1,'#082735')
  p.fillStyle=lake;p.fillRect(0,882,w,h-882)
  for(let i=0;i<5000;i++){
    const x=next()*w,y=next()*(h-882)
    p.fillStyle='rgba(246,227,189,'+next()*(1-y/(h-882))*(Math.abs(x-.68*w)<73?.36:.103)+')'
    p.fillRect(x,882+y,4+next()*43,1.5)
  }
  // Silhouettes of pines on the near bank.
  for(const side of [1,-1])for(let i=0;i<123;i++){
    const cx=next()*w*.44,px=side===1?cx:w-cx
    const base=945+84*(1-cx/(w*.44)),height=12+(.17+next()*.83)*212*(1-cx/(w*.44))
    p.fillStyle=side===1?'#112f36':'#153840'
    p.beginPath();p.moveTo(px,base-height)
    for(const d of [-1,1]){
      for(let j=1;j<=24;j++){
        const t=d===1?1-j/24:j/24
        p.lineTo(px+d*(t*height*.16)*(.44+.68*next()),base-height+height*t)
      }
      if(d===-1){p.lineTo(px-6,base+10);p.lineTo(px+6,base+10)}
    }
    p.closePath();p.fill()
  }
  for(let i=0;i<9;i++){
    const px=76+i*24,py=441-Math.sin(.37*i)*58-next()*35,r=3+7*next()
    p.strokeStyle='#2e373bd9';p.lineWidth=1.65;p.beginPath()
    p.moveTo(px-r,py-3);p.quadraticCurveTo(px-r*.45,py-3,px,py+1)
    p.quadraticCurveTo(px+r*.55,py-4,px+r,py-4);p.stroke()
  }
  return c
}
export function drawWallpaper(screen:HTMLCanvasElement,photo?:HTMLImageElement){
  const p=screen.getContext('2d')!,a=photo??deviceArt()
  const k=Math.max(screen.width/a.width,screen.height/a.height)
  p.drawImage(a,(screen.width-a.width*k)/2,(screen.height-a.height*k)/2,a.width*k,a.height*k)
}
