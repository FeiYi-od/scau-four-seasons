// SPDX-License-Identifier: MIT
import * as T from 'three'

// One sheet for every size and instance. Coordinates are ink bounds, with
// spare paper between jobs so the small mip levels don't pick up a border.
export const print={
  face:[5,5,490,378],gusset:[505,5,300,378],ticket:[818,5,195,340],
  seal:[6,394,460,109],paper:[486,396,270,104],blank:[842,403,112,65]
} as const
export type Panel=keyof typeof print
let atlas:T.CanvasTexture|undefined
export function takeawayPrint(){
  if(atlas||typeof document==='undefined')return atlas
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const p=c.getContext('2d')!
  const jade='#165740',pine='#154e45',rice='#e9b54f',cream='#fff2cf',kraft='#f1d9a9',red='#b9422a'
  let seed=413
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
  const rect=(x:number,y:number,w:number,h:number,ink:string)=>{
    p.fillStyle=ink;p.fillRect(x,y,w,h)
  }
  const type=(text:string,x:number,y:number,size:number,color:string,weight=700)=>{
    p.fillStyle=color;p.font=weight+' '+size+'px "PingFang SC","Microsoft Yahei",sans-serif'
    p.textAlign='center';p.textBaseline='middle';p.fillText(text,x,y)
  }
  const line=(color:string,width:number,data:string)=>{
    p.strokeStyle=color;p.lineWidth=width;p.lineCap='round';p.stroke(new Path2D(data))
  }
  const shape=(color:string,data:string)=>{p.fillStyle=color;p.fill(new Path2D(data))}
  const dot=(x:number,y:number,r:number,color:string)=>{
    p.fillStyle=color;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill()
  }
  const tile=(k:Panel,draw:(w:number,h:number)=>void)=>{
    const [x,y,w,h]=print[k]
    p.save();p.translate(x,y);p.beginPath();p.rect(0,0,w,h);p.clip()
    draw(w,h);p.restore()
  }
  // Curved stalk and paired grains. Use the same mark on the bag, the
  // narrow bridge over the meal and the folded side panels.
  const panicle=(x:number,y:number,s:number,a:number,ink:string)=>{
    p.save();p.translate(x,y);p.scale(s,Math.abs(s));p.rotate(a)
    line(ink,3.4,'M0 0 Q-47 -41 -9 -125')
    shape(ink,'M-13 -20 Q-48 -28 -57 -63 Q-20 -43 -13 -20')
    shape(ink,'M-19 -40 Q-8 -71 10 -76 Q3 -53 -19 -40')
    for(let j=0;j<6;j++)for(const sign of [-1,1]){
      const u=j/5
      p.save();p.translate(-23+14*u*u+sign*8,-62-j*11);p.rotate(sign*.72+u*.29)
      shape(ink,'M0 3 Q-9 -5 0 -18 Q9 -5 0 3');p.restore()
    }
    p.restore()
  }
  rect(0,0,c.width,c.height,kraft)
  for(const name of ['face','gusset'] as const)tile(name,(w,h)=>{
    // Spot colours on both outward faces and a wraparound terrace motif.
    const shade=p.createLinearGradient(0,0,w,0)
    for(const [t,a] of [[0,.19],[.035,.01],[.47,0],[.93,.01],[1,.18]])shade.addColorStop(t,'rgba(93,47,15,'+a+')')
    p.fillStyle=shade;p.fillRect(0,0,w,h)
    rect(0,2,w,4,'#f9e6c0');rect(0,20,w,2,'#ba9965');rect(0,22,w,2,'#ffefc4')
    if(name==='face'){
      dot(244,128,60,cream);dot(244,128,49,rice)
      panicle(183,186,.9,-.19,jade);panicle(305,186,-.9,-.19,jade)
      shape(cream,'M180 151 Q203 139 222 144 Q244 126 263 139 Q289 136 309 151 Z')
      shape(jade,'M175 152 L313 152 Q306 191 244 191 Q182 191 175 152')
      rect(218,193,52,6,jade)
      line(cream,4,'M204 161 Q221 173 245 169')
      type('五 山 饭 堂',244,237,44,pine,850)
      shape('#c4bf79','M0 251 Q95 257 205 318 Q367 241 490 276 V378 H0')
      shape('#679266','M0 302 Q122 320 232 299 Q377 259 490 318 V378 H0')
      shape(jade,'M0 276 Q131 287 276 343 Q379 373 490 302 V378 H0')
      line('#ebc57e',3,'M-3 294 Q127 304 260 351 M-3 313 Q99 316 243 366 M495 318 Q450 355 378 368')
    }else{
      panicle(138,234,1.08,-.19,jade);panicle(171,241,-.81,-.26,'#bd8637')
      shape('#679266','M0 276 Q105 299 300 251 V378 H0')
      shape(jade,'M0 302 Q147 331 300 276 V378 H0')
      line('#ebc57e',3,'M-2 318 Q141 349 305 294 M-2 340 Q150 370 304 311')
      line('#55391759',2,'M150 0 V293 L298 373 M150 293 L0 373')
      line('#fff4d378',2,'M153 0 V290 L300 370 M149 290 L0 370')
    }
    rect(0,h-11,w,3,'#10342758');rect(0,h-8,w,2,'#fff3c865')
  })
  tile('ticket',(w,h)=>{
    rect(0,0,w,h,'#fffaea')
    rect(12,20,w-24,39,jade)
    type('五 山 饭 堂',w/2,40,23,cream)
    type('A  16',w/2,101,53,'#212a24',850)
    p.setLineDash([7,5]);line('#695a4c',2,'M12 140 H183 M12 226 H183');p.setLineDash([])
    type('打 包 小 票',w/2,165,22,pine)
    type('同 学 餐    × 1',w/2,201,20,'#393930',500)
    for(let x=21;x<w-23;){
      const bar=1+Math.floor(noise()*5)
      rect(x,249,bar,44,'#2e342d');x+=bar+(noise()>.36?3:6)
    }
    rect(0,h-13,w,1,'#e4d5b9')
    for(let x=8;x<w;x+=9)dot(x,h-11,1.2,'#a89779')
  })
  tile('seal',(w,h)=>{
    rect(0,0,w,h,jade)
    rect(0,7,w,2,rice);rect(0,h-9,w,2,rice)
    p.translate(w,0);p.rotate(Math.PI/2)
    for(const y of [62,416])dot(h/2,y,12,rice)
    panicle(51,185,.54,.02,rice)
    type('五山',h/2,222,33,cream)
    type('饭堂',h/2,263,33,cream)
    line(rice,2,'M31 298 H78')
    type('封签',h/2,332,25,rice)
    rect(24,97,h-48,4,red)
  })
  // Fine recycled fibres, painted once and filtered at viewing distance.
  for(let i=0;i<15000;i++){
    const x=noise()*1024,y=noise()*512
    rect(x,y,.7+noise()*4,.6+noise()*1.5,noise()>.5?'#fffee31c':'#77452119')
  }
  rect(821,379,196,128,'#fff')
  atlas=new T.CanvasTexture(c)
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4
  return atlas
}
