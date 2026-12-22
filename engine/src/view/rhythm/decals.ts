// SPDX-License-Identifier: MIT
import {arc,contour,dot,halo,ink,paper,plate,ramp,sparkle,tau} from './ink'

// Sealed light-box, with the ripple motif repeated on the access doors.
export function lightbox(){
  const c=paper(2048,364)
  c.fillStyle=ramp(c,0,0,2048,0,'#30ead3','#095c92','#131f50','#352074','#f85863','#ffbd6f')
  c.fillRect(0,0,2048,364)
  for(let j=0;j<9;j++){
    c.strokeStyle=j%3===0?'#ffe557':'#a2fff59e';c.lineWidth=j%3===0?7:2
    c.beginPath()
    for(let i=0;i<=2048;i+=3)c.lineTo(i,145+12*j+Math.sin(i/97+j*.21)*84)
    c.stroke()
  }
  for(let k=0;k<48;k++){
    const x=(k*71)%2048
    sparkle(c,x,35+(k*137)%305,k%3?5:13,'#fefded')
  }
  halo(c,1470,88,208,'#ff8267',.42);halo(c,576,263,200,'#70fffc',.35)
  c.save();c.translate(1024,188);c.transform(1,-.041,-.14,1,0,0)
  plate(c,0,0,1048,297,138,'#0a2140')
  plate(c,0,0,1036,285,136,'#d8fff9')
  plate(c,0,0,1024,274,134,ramp(c,-450,0,410,0,'#114578','#08183f','#332d65'))
  for(let i=0;i<3;i++)arc(c,-353,0,43+25*i,Math.PI*.35,Math.PI*1.83,16,i===2?'#ffcc6c':i===1?'#f6ffff':'#43f9d2')
  dot(c,-335,-14,23,'#ff8973')
  ink(c,107,-18,'星 湖 回 响',133,'#118ca7',900)
  ink(c,109,-28,'星 湖 回 响',133,'#fffce8',900)
  ink(c,109,76,'R I P P L E    /    S T E R E O',40,'#76ffe7',900)
  c.restore()
  for(const sign of [-1,1]){
    const x=1024+sign*805
    for(let j=-8;j<=8;j++){
      const h=30+164*Math.pow(Math.sin(.27*j+1.36),2)*(.65+.35*Math.cos(6*j))
      plate(c,x+j*17,182,10,h,6,'#f9ffffcc')
    }
  }
  return c.canvas
}
export function door(){
  const c=paper(1024,546)
  c.fillStyle=ramp(c,0,0,0,546,'#091326','#103a51','#076577');c.fillRect(0,0,1024,546)
  for(const j of [0,1,2,3,4,5]){
    c.fillStyle=['#ffa475','#f6706c','#1784a2','#63f9e9','#0ca8bb','#0a2846'][j]
    c.beginPath();c.moveTo(0,546)
    for(let i=0;i<=1024;i+=4)c.lineTo(i,332+j*27+64*Math.sin(i/137+j*.32))
    c.lineTo(1024,546);c.fill()
  }
  for(let i=0;i<56;i++)sparkle(c,13+(i*61)%1000,153+Math.sin(i*1.37)*120,i%3===0?6:3,'#99e5e6')
  for(const x of [110,914]){
    for(const r of [102,88,74])arc(c,x,136,r,0,tau,2,r===88?'#effbea':'#60f8e5')
    for(let k=-4;k<=4;k++)plate(c,x+13*k,136,8,90-15*Math.abs(k),5,'#77f2d8')
  }
  ink(c,512,158,'RIPPLE',136,'#fafbeb',900,'center','italic')
  ink(c,512,241,'X I N G H U    •    0 1',37,'#67f9eb',800)
  return c.canvas
}
export function badge(side:number){
  const c=paper(512,128),x=side?'#ffae7f':'#60fbeb'
  c.fillStyle='#0a1731';c.fillRect(0,0,512,128)
  dot(c,59,64,32,x);dot(c,59,64,23,'#0e2343');dot(c,59,64,11,'#f1fcff')
  ink(c,146,63,side?'02':'01',64,x,900,'center','italic')
  ink(c,245,53,'S Y N C',36,'white',850,'left')
  ink(c,247,91,'TOUCH  /  KEY',20,'#b4d2e8',600,'left')
  for(let i=0;i<4;i++)arc(c,419,66,14+i*12,-1.08,1.08,6,x)
  return c.canvas
}
export function speaker(){
  const c=paper(256)
  const g=c.createRadialGradient(128,128,0,128,128,128)
  ;['#415979','#172839','#0a1528','#51627a','#151e34','#203248','#0a182a'].forEach((v,i)=>g.addColorStop(i/6,v))
  dot(c,128,128,128,g)
  for(let j=0;j<32;j++)for(let i=0;i<31;i++){
    const x=9*i+4*(j%2),y=8*j
    dot(c,x,y+1.4,3.1,'#bfdada44');dot(c,x,y,3.1,'#010917')
  }
  return c.canvas
}
export function hardware(){
  const c=paper(256,256)
  c.fillStyle=ramp(c,0,0,0,256,'#0a2034','#112e40','#21374e')
  c.fillRect(0,0,256,256)
  for(let i=0;i<9;i++){
    plate(c,128,22+i*14,184,9,4,'#334b5b')
    plate(c,128,20+i*14,184,7,3,'#060d1b')
  }
  plate(c,128,196,207,80,12,'#cdcfd3')
  ink(c,126,181,'RPL – 01   /   TS 18',19,'#102338')
  for(let i=0;i<40;i++)plate(c,47+i*4.15,210,1+i%3,26,0,'#182c38')
  return c.canvas
}
export function lacquer(){
  const c=paper(256)
  c.fillStyle=ramp(c,0,0,0,256,'#cadffa','#fffef5','#e9f2fa','#c5d5ea','#a6b3cc','#596989')
  c.fillRect(0,0,256,256)
  c.save();c.globalAlpha=.68
  for(let i=-1;i<=1;i+=2){
    c.save();c.translate(128,128);c.scale(i,1)
    contour(c,[103,-64,75,-88,38,-94],19,'#ffffff')
    contour(c,[101,43,115,26,119,4],8,'#fef6e4')
    contour(c,[77,57,85,40,86,31],5,'#c7e1ff')
    contour(c,[126,-14,119,-59],10,'#7da8c8')
    c.restore()
  }
  c.restore()
  halo(c,120,52,54,'#dfffff',.21);halo(c,58,130,26,'#7ef4fc',.16)
  return c.canvas
}
export function glowTexture(kind:'pool'|'shade'|'halo'){
  const c=paper(256)
  if(kind==='halo'){
    const g=c.createRadialGradient(128,128,0,128,128,128)
    for(const [i,v] of ['#58e7ff00','#58e7ff00','#58e7ff28','#e2ffffbf','#64fbff00'].entries())
      g.addColorStop([0,.55,.72,.795,1][i],v)
    dot(c,128,128,128,g)
  }else{
    c.shadowColor='#000';c.shadowBlur=19
    if(kind==='shade')plate(c,128,128,222,184,24,'#040912')
    else{
      c.scale(1,.7)
      halo(c,63,195,98,'#0dfff3');halo(c,193,195,98,'#ff9660')
    }
  }
  return c.canvas
}

/** Printed wing panel, aligned to the narrow strip between the LED rail
 * and the cabinet's front moulding. Two handed colours share one graphic. */
export function wing(){
  const c=paper(368,1832)
  c.fillStyle=ramp(c,0,0,368,1832,'#eef5fa','#eaf9ff','#c4eeed','#13789a','#092d51')
  c.fillRect(0,0,368,1832)
  for(let j=0;j<10;j++){
    arc(c,142,377,144+j*18,0,tau,3,j===2?'#ffa768':'#259ca745')
  }
  for(let i=0;i<34;i++)sparkle(c,(i*117)%368,185+i*43,4+i%7,'#f7ffff')
  dot(c,142,377,130,'#102854')
  for(let i=0;i<8;i++)arc(c,142,377,100,i*tau/8+.059,(i+1)*tau/8-.059,18,i<4?'#ff9066':'#5dfbea')
  for(let j=-3;j<=3;j++)plate(c,142+j*17,377,10,124-27*Math.abs(j),5,j?'#fffffa':'#ffdb73')
  c.save();c.translate(184,904);c.rotate(-Math.PI/2)
  ink(c,0,-19,'RIPPLE',176,'#0b3961',900,'center','italic')
  ink(c,0,94,'星  湖  回  响    /    S T E R E O',37,'#03516d')
  c.restore()
  for(let j=0;j<9;j++){
    const fill=['#ffb95d','#fc705f','#e54258','#fffbdf','#0dc4cc','#125488','#0c3253','#6df7e5','#162040'][j]
    c.fillStyle=fill;c.beginPath();c.moveTo(0,1832)
    for(let i=0;i<=368;i+=2)c.lineTo(i,1196+j*48+160*Math.sin(i/104+.44+j*.08))
    c.lineTo(368,1832);c.fill()
  }
  for(let j=-3;j<=3;j++)plate(c,184,1709+j*18,208,10,5,'#050f22')
  ink(c,184,84,'X I N G H U   /   0 1',27,'#136c86')
  return c.canvas
}
