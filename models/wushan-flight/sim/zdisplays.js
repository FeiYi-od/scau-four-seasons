// SPDX-License-Identifier: MIT
import * as T from 'three'

// The MFD openings are 258 × 218 mm. Two pilots share a single primary
// display texture. Only the three unique pages have to be rasterised.
const W=645,H=545,C=W/2,scale=1.2,D=Math.PI/180
const ink='#061920',panel='#102c37',grid='#407081',aqua='#77e8ff'
const white='#eefcff',mint='#8ef8bf',gold='#ffd369'
const wrap=x=>(x%360+360)%360
const hdg=v=>String(wrap(Math.round(v))).padStart(3,'0')
const signed=n=>{const v=Math.round(n*10)/10;return (v>0?'+':'')+v.toFixed(1)}
const clamp=T.MathUtils.clamp

// The atlas also contains radios, standby instruments and the overhead panel.
// Extract only the four primary quads by their physical corners, preserving
// the original triangles. The independently wired Z20_Map stays untouched.
function wire(art,map){
 const geom=art.geometry,p=geom.attributes.position,idx=geom.index
 const positions=[],uv=[],keep=[],counts=[0,0,0]
 const centres=[-.652,-.326,0,.652],tiles=[0,1,2,0]
 for(let j=0;j<idx.count;j+=3){
    const ids=[idx.getX(j),idx.getX(j+1),idx.getX(j+2)]
    const slot=centres.findIndex(z=>ids.every(i=>Math.abs(p.getX(i)-3.4403)<.0002&&
       Math.abs(Math.abs(p.getY(i)-1.596)-.109)<.0002&&
       Math.abs(Math.abs(p.getZ(i)-z)-.129)<.0002))
    if(slot<0){keep.push(...ids);continue}
    const tile=tiles[slot];counts[tile]++
    for(const i of ids){
      positions.push(p.getX(i),p.getY(i),p.getZ(i))
      const u=p.getZ(i)>centres[slot]?.999:.001,v=p.getY(i)>1.596?.001:.999
      uv.push((tile+u)/3,v)
    }
 }
 if(counts.join()!=='4,2,2')throw Error('直-20 主仪表屏与模型不匹配')
 const glass=new T.BufferGeometry()
 glass.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 glass.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const screens=new T.Mesh(glass,new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false,fog:false}))
 screens.name='Z20_LiveDisplays'
 geom.setIndex(keep)
 art.add(screens)
}
function text(g,s,x,y,size,color=white,w=W){
 g.fillStyle=color
 g.font='bold '+size+'px "Microsoft YaHei", "PingFang SC", sans-serif'
 g.fillText(s,x,y,w)
}
function rect(g,x,y,w,h,color,edge=null){
 g.fillStyle=color;g.fillRect(x,y,w,h)
 if(edge){g.strokeStyle=edge;g.lineWidth=2;g.strokeRect(x,y,w,h)}
}
function line(g,x,y,a,b,color=white,width=2){
 g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke()
}
function triangle(g,x,y,w,h,color){
 g.beginPath();g.moveTo(x,y);g.lineTo(x-w,y+h);g.lineTo(x+w,y+h)
 g.closePath();g.fillStyle=color;g.fill()
}
function tape(g,x,value,step,left){
 const mid=248,dx=left?1:-1
 rect(g,x-51,56,102,385,panel,grid)
 g.save();g.beginPath();g.rect(x-50,57,100,383);g.clip()
 for(let i=-8;i<=8;i++){
   const n=Math.round(value/step)+i,y=mid+(value/step-n)*36
   line(g,x+48*dx,y,x+(n%2?39:33)*dx,y,aqua,2.7)
   if(!(n%2)&&Math.abs(y-mid)>44&&y>69&&y<428)text(g,n*step,x-7*dx,y,24,white,73)
 }
 g.restore()
 rect(g,x-54,mid-29,108,58,ink,mint)
 text(g,Math.round(value),x,mid,38,mint,101)
}
function horizon(g,m){
 g.save()
 g.beginPath();g.rect(123,55,W-246,388);g.clip()
 g.translate(C,248)
 g.save();g.rotate(-m.roll);g.translate(0,m.pitch/D*7.2)
 const sky=g.createLinearGradient(0,-245,0,0)
 sky.addColorStop(0,'#154b81');sky.addColorStop(1,'#5096c1')
 const dirt=g.createLinearGradient(0,0,0,250)
 dirt.addColorStop(0,'#a4774a');dirt.addColorStop(1,'#67432b')
 rect(g,-500,-600,1000,601,sky);rect(g,-500,0,1000,600,dirt)
 line(g,-420,0,420,0,white,4)
 g.restore()
 // Leave a clear annulus for the bank pointer and a clear zone at the
 // fixed wings. Prevent partial ladder numbers at the top of the glass.
 g.save();g.rotate(-m.roll)
 for(let a=-55;a<=55;a+=5){
   if(a===0)continue
   const y=(m.pitch/D-a)*7.2,major=!(a%10)
   if(Math.abs(y)>130)continue
   if(a<0)g.setLineDash([8,6])
   for(const s of [-1,1]){
     const end=(major?65:38)*s
     line(g,s*12,y,end,y,white,major?3:2)
     if(major){
       line(g,end,y,end,y+Math.sign(a)*8,white,3)
       const screenY=y*Math.cos(m.roll)-s*88*Math.sin(m.roll)
       if(Math.abs(y)<112&&Math.abs(screenY)>17)text(g,Math.abs(a),s*88,y,21)
     }
   }
   g.setLineDash([])
 }
 g.restore()
 // Fixed bank scale with a moving pointer. Positive game roll is right.
 g.save()
 for(const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
   g.save();g.rotate(a*D)
   line(g,0,-181,0,a%30?-171:-161,white,a%30?3:5)
   g.restore()
 }
 g.rotate(m.roll);triangle(g,0,-159,11,19,gold);g.restore()
 for(const s of [-1,1]){
   g.beginPath();g.moveTo(150*s,0);g.lineTo(72*s,0)
   g.lineTo(s*49,14);g.lineTo(s*19,0)
   g.strokeStyle=ink;g.lineWidth=12;g.stroke()
   g.strokeStyle=gold;g.lineWidth=6;g.stroke()
 }
 rect(g,-6,-6,12,12,gold,ink)
 g.restore()
}
function primary(g,m,course){
 rect(g,0,0,W,H,ink)
 text(g,'纵速',62,19,22,aqua);text(g,'km/h',62,42,18,white)
 text(g,'垂速  '+signed(m.vs)+' m/s',C,28,29,mint)
 text(g,'高度',W-62,19,22,aqua);text(g,'m',W-62,42,18)
 horizon(g,m)
 tape(g,62,m.speed*3.6,5,true);tape(g,W-62,m.y,10,false)
 rect(g,8,452,W-16,84,panel,grid)
 g.save();g.beginPath();g.rect(10,454,W-20,80);g.clip()
 for(let j=-11;j<=11;j++){
   const a=(Math.round(course/5)+j)*5,x=C+(a-course)*6.8
   line(g,x,456,x,a%10?466:476,white,3)
   if(!(a%10)&&Math.abs(x-C)>84&&x>34&&x<W-34){
     const cardinal=['北','东','南','西'][wrap(a)/90]
     text(g,cardinal||hdg(a),x,505,24,cardinal?gold:white)
   }
 }
 g.restore()
 rect(g,C-58,464,116,70,ink,mint);triangle(g,C,451,10,14,mint)
 text(g,hdg(course)+'°',C,500,36,mint)
}
function arc(g,r,from,to,color,width){
 g.strokeStyle=color;g.lineWidth=width
 g.beginPath();g.arc(0,0,r,from,to,from>to);g.stroke()
}
function gauge(g,x,v,vs){
 // The collective gauge displays the game's normalized command. No fictive
 // engine temperatures, pressures, fuel levels or performance limits.
 const start=135*D,range=270*D
 const norm=clamp(vs?.5+v/40:v/100,0,1)
 const end=start+norm*range
 g.save();g.translate(x,213)
 arc(g,110,start,start+range,'#214959',13)
 arc(g,110,vs?start+range*.5:start,end,vs?aqua:mint,12)
 for(let i=0;i<=20;i++){
    const a=start+i*range/20
    g.save();g.rotate(a);line(g,120,0,i%5?127:135,0,i%5?grid:white,i%5?2:3);g.restore()
    if(!(i%5))text(g,vs?i*2-20:i*5,Math.cos(a)*84,Math.sin(a)*84,17,white)
 }
 g.save();g.rotate(end);g.rotate(Math.PI/2);triangle(g,0,-120,9,22,gold);g.restore()
 text(g,vs?signed(v):Math.round(v),0,-2,44,vs?aqua:mint,131)
 text(g,vs?'m/s':'%',0,35,23)
 text(g,vs?'垂速':'总距',0,103,28)
 g.restore()
}
function status(g,m,course,stage){
 rect(g,0,0,W,H,ink)
 rect(g,8,8,W-16,51,panel,grid)
 const state=stage==='hold'?'悬停':stage&&stage!=='route'?'导航':m.grounded?'地面':m.mode==='approach'?'进近':m.mode==='tour'?'环校':m.speed<-.2?'后移':'空中'
 text(g,'飞行状态',91,34,28,mint)
 text(g,'航向  '+hdg(course)+'°',C,34,26,white)
 text(g,state,W-67,34,27,gold)
 gauge(g,161,m.throttle*100,false);gauge(g,484,m.vs,true)
 line(g,C,91,C,322,grid)
 const rows=[
   ['俯仰',signed(m.pitch/D)+'°','横滚',signed(m.roll/D)+'°'],
   ['纵速',Math.round(m.speed*3.6)+' km/h','高度',Math.round(m.y)+' m']
 ]
 for(let r=0;r<2;r++)for(let i=0;i<2;i++){
   const x=9+i*319,y=354+94*r
   rect(g,x,y,308,86,panel,grid)
   text(g,rows[r][2*i],x+52,y+43,25,aqua)
   text(g,rows[r][2*i+1],x+202,y+43,33,mint,185)
 }
}
function road(g,canvas){
 rect(g,0,0,W,H,ink)
 // Square navigation art retains its full area and scale on the wider glass.
 g.drawImage(canvas,50,0,H,H)
 for(const [s,x] of [['道路导航',25],['北向上',W-25]]){
   for(let i=0;i<s.length;i++)text(g,s[i],x,258+40*(i-(s.length-1)/2),27,x===25?mint:aqua)
 }
 line(g,W-25,110,W-25,167,aqua,4);triangle(g,W-25,90,10,25,aqua)
}
export function installZDisplays(unit,navCanvas){
 const source=unit.refs.Z20_InstrumentArt
 if(!source||!navCanvas)throw Error('缺少直-20 仪表或导航画布')
 const canvas=document.createElement('canvas')
 canvas.width=3*W*scale;canvas.height=H*scale
 const g=canvas.getContext('2d',{alpha:false})
 g.scale(scale,scale);g.textAlign='center';g.textBaseline='middle'
 g.lineJoin=g.lineCap='round'
 const map=new T.CanvasTexture(canvas)
 map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 wire(source,map)
 let last=-Infinity
 let prev,prevMode
 return (m,time,overview,stage)=>{
    if(time>=last&&time-last<1/24&&prev===overview&&prevMode===m.mode)return
    prev=overview;prevMode=m.mode
    last=time
    const course=wrap(90-m.yaw/D)
    primary(g,m,course)
    g.save();g.translate(W,0)
    if(overview){
       rect(g,0,0,W,H,ink);g.drawImage(overview,0,72,W,400)
       text(g,'华农全景',C,36,32,mint);text(g,'航向  '+hdg(course)+'°',C,508,31,gold)
    }else road(g,navCanvas)
    g.translate(W,0);status(g,m,course,stage);g.restore()
    map.needsUpdate=true
 }
}
