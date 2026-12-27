// SPDX-License-Identifier: MIT
// A small, original lake panorama. The folded dial tower and low oval
// lecture halls follow the silhouettes in src/campus/clocktower.py.
export function campusPaper(canvas:HTMLCanvasElement,hour:number,weather:string):void{
  const p=canvas.getContext('2d')!,tau=Math.PI*2
  const h=((hour%24)+24)%24,night=h<5.7||h>=19.2,dusk=h>=16.6&&h<19.2
  const rain=weather==='rain',mist=weather==='mist',grey=rain||mist||weather==='overcast'
  const [zenith,sky,glow,sun,haze,ridge,shade,bank,water,deep]=night
    ?['#08112d','#1a2a54','#606999','#ffe9be','#6e789c','#494e79','#2d365d','#142344','#233457','#081326']
    :grey?['#1b354d','#496579','#adbfc2','#fdf9da','#abc4c5','#678998','#365f72','#153f4b','#356479','#092333']
    :dusk?['#251d49','#62456b','#ff9583','#ffe3a5','#fdb89d','#ac6b7a','#624263','#31264f','#543862','#131734']
    :h<9.5?['#0a2842','#176483','#f8be86','#fff5bf','#fee5ac','#84a4a6','#397786','#164856','#1c6671','#092234']
    :['#0b2846','#166290','#89d7e0','#fff7dc','#ccf2e3','#71a5b6','#2a778b','#124858','#146070','#062432']
  // Fix the offsets of clouds, leaves and glints when the clock changes.
  let seed=83471
  const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
  type Ink=string|CanvasGradient
  function gradient(y:number,end:number,...colors:string[]){
    const g=p.createLinearGradient(0,y,0,end)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function rect(x:number,y:number,w:number,t:number,color:Ink){
    p.fillStyle=color;p.fillRect(x,y,w,t)
  }
  function spot(x:number,y:number,rx:number,ry:number,color:Ink,tilt=0){
    p.fillStyle=color;p.beginPath();p.ellipse(x,y,rx,ry,tilt,0,tau);p.fill()
  }
  function shape(d:string,color:Ink){
    p.fillStyle=color;p.fill(new Path2D(d))
  }
  function ray(x:number,y:number,u:number,v:number,size:number,color:Ink){
    p.beginPath();p.moveTo(x,y);p.lineTo(u,v);p.strokeStyle=color;p.lineWidth=size;p.stroke()
  }
  p.save()
  p.setTransform(canvas.width/360,0,0,canvas.height/740,0,0)
  rect(0,0,360,740,deep)
  const ox=64,oy=239
  const light=p.createLinearGradient(0,0,0,283)
  light.addColorStop(0,zenith);light.addColorStop(.58,sky)
  light.addColorStop(.79,grey?'#75929e':night?'#3c4977':dusk?'#b26379':h<9.5?'#74a9ad':'#579dc2')
  light.addColorStop(.912,glow);light.addColorStop(1,haze)
  rect(0,0,360,290,light)
  const halo=p.createRadialGradient(ox,oy,5,ox,oy,108)
  halo.addColorStop(0,sun+'c5');halo.addColorStop(.34,glow+'67');halo.addColorStop(1,glow+'00')
  if(!grey){
    rect(0,0,360,284,halo)
    spot(ox,oy,night?12:18,night?12:18,sun)
    if(night)spot(ox-5,oy-4,10,10,'#505d8e')
  }
  for(let i=0;i<104;i++){
    const x=random()*360,y=random()*200,r=.15+random()*.72
    if(night&&!grey)spot(x,y,r,r,'#fff8d998')
  }
  for(let i=0;i<38;i++){
    const x=random()*460-50,y=random()*91+170,w=10+random()*62
    spot(x,y,w,(.45+random()*2.5)*(grey?2:1),i%4===0?shade+'2a':sun+(night?'0f':'2a'),-.075)
  }
  // A darker pocket behind the digital clock and weather readout.
  const mask=p.createRadialGradient(181,172,0,181,172,125)
  mask.addColorStop(0,'#08233bb0');mask.addColorStop(.56,'#08233b59');mask.addColorStop(1,'#08233b00')
  rect(0,0,360,300,mask)
  shape('M-4 201Q19 211 38 231T73 248C100 244 109 221 128 228S149 229 163 234L192 247C214 246 226 224 241 225Q265 206 296 220C317 230 346 190 364 193V300H-4Z',gradient(201,271,ridge,haze))
  shape('M-4 222Q30 230 48 247C61 255 88 239 108 245S131 252 163 245Q175 242 201 250C212 250 242 226 258 229S280 229 308 222Q331 217 364 226V302H-4Z',gradient(216,286,shade,ridge,haze))
  for(let i=0;i<61;i++){
    const x=random()*360,w=5+random()*19,y=255+random()*17
    rect(x,y,w,284-y,ridge)
    if(i%4===0)rect(x+w*.2,y-2,w*.4,3,ridge)
    rect(x,y,w,1,glow+'87')
  }
  for(const [x,y,s] of [[99,219,7],[118,213,4],[88,211,3.5]]){
    if(rain)break
    p.save();p.translate(x,y);p.scale(s,s)
    shape('M-1 -.4Q-.18 -.33 0 .02Q.18 -.33 1 -.5Q.44 -.47 0 .35Q-.28 -.17 -1 -.4Z',bank)
    p.restore()
  }
  const veil=p.createRadialGradient(180,212,4,180,212,90)
  veil.addColorStop(0,'#05244170');veil.addColorStop(1,'#05244100')
  rect(86,119,190,182,veil)
  // Clock hands track the same campus time as the launcher.
  p.save();p.translate(305,181)
  ray(0,-18,0,0,1,bank)
  shape('M-9 0L10 0L14 94L-15 94Z',night?ridge:haze)
  shape('M-9 0L-.5 53L0 94L-15 94Z',ridge)
  shape('M10 0L14 94L0 94L-.5 53Z',shade)
  shape('M-9 0H10L0 52Z',night?shade:sun)
  spot(0,10,7.1,7.1,bank);spot(0,10,6.05,6.05,sun)
  for(const [angle,length] of [[h/12,3.25],[h%1,5.35]]){
    ray(0,10,length*Math.sin(tau*angle),10-length*Math.cos(tau*angle),1.05,deep)
  }
  p.restore()
  for(const [x,y,w] of [[208,254,32],[326,248,44],[259,246,40]]){
    rect(x-w+5,y,w*2-10,284-y,shade)
    for(let i=5;i<w*2-6;i+=4){
      const on=random()>.8
      rect(x-w+i,y,1.35,17,night&&on?sun:ridge)
    }
    spot(x,y+1,w,4.2,bank)
    spot(x,y-1,w,3.5,night?ridge:haze)
    rect(x-w+7,y+13,w*2-14,1.4,ridge)
  }
  if(mist||rain)rect(0,180,360,102,gradient(180,282,haze+'00',haze+(mist?'80':'45')))
  // The far shore, a low crossing and its reflection share one silhouette.
  for(let i=0;i<92;i++){
    const x=i*4,y=272+random()*6-Math.abs(x-180)*.052
    const l=5+random()*6
    spot(x,y,l,random()*9+5,bank)
    if(i%3===1)spot(x-l*.33,y-4,l*.52,5,shade)
    if(i%4===2)spot(x+3,y-2,l*.72,4,deep+'b8')
  }
  rect(0,274,360,12,bank)
  rect(0,279,360,461,gradient(279,560,shade,water,deep))
  p.save()
  p.beginPath();p.rect(0,279,360,151);p.clip()
  p.translate(0,558);p.scale(1,-1);p.globalAlpha=.48
  p.drawImage(canvas,0,0,360,740)
  p.restore()
  const gleam=p.createRadialGradient(ox,296,5,ox,296,124)
  gleam.addColorStop(0,glow+'84');gleam.addColorStop(1,glow+'00')
  rect(0,279,360,147,gleam)
  for(let i=0;i<290;i++){
    const x=random()*360,y=281+random()**2*178
    const glint=Math.abs(x-ox)<8+(y-281)*.38
    spot(x,y,.8+random()*(glint?13:22),.15+random()*.65,glint?sun+'85':(i%3?bank+'62':haze+'4c'))
  }
  for(let x=108;x<=286;x+=21){
    const y=290+((x-194)/34)**2
    rect(x,y,3,307-y,bank)
    rect(x,308,4,1,shade)
  }
  shape('M91 300Q196 272 314 299L314 304Q198 281 91 305Z',bank)
  shape('M91 298Q196 270 314 297V298Q196 272 91 300Z',haze)
  shape('M-1 286C62 313 70 373 205 391Q68 370 -10 413Z',bank)
  // The reflected tower dissolves into the deep water behind the launcher.
  rect(0,316,360,424,gradient(316,472,deep+'00',deep+'56',deep+'84'))
  for(let i=0;i<40;i++){
    const x=(i%2?52:295)+Math.sin(i*163)*35,y=332+Math.cos(i*322)*52
    spot(x,y,3+i%17,.6,i%4?haze+'3c':bank)
  }
  shape('M360 268Q345 345 253 364L363 350Z',deep)
  // Framing foliage and the five petals of a bauhinia.
  shape('M-4 10Q4 86 53 115Q10 96 0 68M-1 58Q37 47 99 88Q53 47 0 48Z',deep)
  shape('M-6 207Q12 183 28 161L-6 188M-4 287Q16 259 32 230L-6 255M360 213Q349 232 343 245L360 228M360 139L345 161L364 152',deep)
  shape('M-6 275Q30 299 48 342L-6 317M359 274Q352 295 327 353L360 330',bank)
  const leaf=night?'#24355a':dusk?'#353556':'#19564f'
  for(const [x,y,n] of [[16,49,21],[28,97,32],[67,74,28],[-14,184,27],[-8,236,32],[360,77,30],[364,156,23],[364,245,29],[16,313,52],[349,324,45]]){
    for(let j=0;j<23;j++){
      const a=random()*tau,l=n*random(),u=x+Math.cos(a)*l,v=y+Math.sin(a)*l*.68
      spot(u,v,5+random()*9,4+random()*4,[deep,leaf,bank,deep][j%4],a)
      if(j%4===0){
        for(let k=0;k<4;k++)spot(u+k*2,v+4-k,5,2,shade,k-.8)
      }
    }
    for(let j=0;j<7;j++){
      const a=random()*tau,u=x+Math.cos(a)*n*.85,v=y+Math.sin(a)*n*.72,r=1.2+random()*3.1
      for(let k=0;k<5;k++){
        const t=k*tau/5+a
        spot(u+Math.cos(t)*r,v+Math.sin(t)*r,r*1.13,r*.78,night?'#936788':k%2?'#f4a2ac':'#df638c',t)
      }
      spot(u,v,r*.42,r*.42,sun)
    }
  }
  rect(0,0,360,740,gradient(0,102,'#061728a6','#08182932','#09182200'))
  rect(0,282,360,464,gradient(282,513,'#03152400','#0318279c','#05152281'))
  if(rain)for(let i=0;i<200;i++){
    const x=random()*365,y=random()*425
    ray(x,y,x-3,y+9,.65,'#b6e3f744')
  }
  p.restore()
}
