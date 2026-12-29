// SPDX-License-Identifier: MIT
// Draw glyphs at their native proportions. Set the baseline from actual ink,
// since the system CJK fonts have quite different ascent and descent.
export const brush='KaiTi,STKaiti,"Kaiti SC","Noto Serif SC",SimSun,serif'
const sans='"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif'
export function printRow(g,s,x,y,width,cap,options={}){
  const chars=Array.from(s.trim().replace(/ +/g,' '))
  if(!chars.length)return
  const {face=sans,weight=600,spacing=.075}=options
  g.save()
  g.textBaseline='alphabetic';g.textAlign='left'
  const font=size=>weight+' '+size+'px '+face
  g.font=font(100)
  const advances=chars.map(c=>c===' '?.42:g.measureText(c).width/100)
  const span=advances.reduce((a,b)=>a+b,0)+spacing*(chars.length-1)
  const size=Math.min(cap,width/span)
  g.font=font(size)
  const metrics=g.measureText(s)
  const baseline=y+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)*.5
  let u=x-size*span/2
  for(let i=0;i<chars.length;i++){
    if(options.outline)g.strokeText(chars[i],u,baseline)
    g.fillText(chars[i],u,baseline)
    u+=size*(advances[i]+spacing)
  }
  g.restore()
}

// Fine rolled finish, deterministic across lighting rebuilds.
export function grain(g,w,h,intensity=8){
  const im=g.getImageData(0,0,w,h),p=im.data
  let seed=3241
  for(let j=0;j<p.length;j+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const d=((seed>>>16)/65535-.5)*intensity
    p[j]+=d;p[j+1]+=d;p[j+2]+=d
  }
  g.putImageData(im,0,0)
}
export function lacquer(g,w,h,text){
  const wood=g.createLinearGradient(0,0,0,h)
  ;['#2f1710','#582d1d','#422014','#35190f'].forEach((c,i)=>wood.addColorStop(i/3,c))
  g.fillStyle=wood;g.fillRect(0,0,w,h)
  for(let j=0;j<h;j+=1.4){
    g.strokeStyle=j%7<3?'#e196590d':'#12080524'
    g.lineWidth=.6+j%1.2
    g.beginPath();g.moveTo(0,j)
    g.bezierCurveTo(w*.47,j+9*Math.sin(j/17),w*.53,j-12*Math.cos(j/13),w,j)
    g.stroke()
  }
  const gold=g.createLinearGradient(0,h*.1,0,h*.94)
  ;['#d29441','#ffdc83','#fff3ad','#e5a243','#ffe49c'].forEach((c,i)=>gold.addColorStop(i/4,c))
  const line=dy=>printRow(g,text.replaceAll(' ',''),w/2,h*.51+dy,w*.96,h*.84,
    {weight:700,face:brush,spacing:.267,outline:true})
  g.lineJoin='round';g.lineWidth=h*.012
  g.fillStyle=g.strokeStyle='#85531e'
  g.shadowOffsetY=h*.021;g.shadowBlur=h*.026;g.shadowColor='#150903'
  line(h*.014)
  g.shadowColor='transparent'
  g.strokeStyle='#bc853c';g.fillStyle=gold
  g.lineWidth=h*.003;line(0)
  grain(g,w,h,12)
}
export function enamel(g,w,h,light=false){
  const sky=g.createLinearGradient(.08*w,0,w,h)
  const colours=light?['#0c6ea0','#258bbd','#146da1','#126095']:['#104880','#1a609e','#0b437f','#0b3768']
  colours.forEach((c,i)=>sky.addColorStop(i/3,c))
  g.fillStyle=sky;g.fillRect(0,0,w,h)
  g.lineWidth=w*.006;g.strokeStyle='#ecf3f4cb'
  g.beginPath();g.roundRect(w*.016,w*.016,w*.968,h-w*.032,w*.027);g.stroke()
  g.shadowColor='#09284899';g.shadowOffsetY=h*.0018;g.shadowBlur=w*.003
  g.fillStyle='#fcfcf2'
}
export function fireSign(g,w,h,light=false){
  enamel(g,w,h,light)
  ;['消防通道','禁止停车','违停车辆','一律拖走'].forEach((s,i)=>
    printRow(g,s,w*.5,h*(.158+i*.228),w*.852,h*.167,{weight:700,spacing:.118}))
  grain(g,w,h,11)
}
