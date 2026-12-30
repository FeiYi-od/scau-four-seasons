// The roommate's contact sheet. Composition, weather, pyjamas and expressions
// change independently. The small detail on the rail has a fixed transform.
export function album(ui){
 const mat=document.createElement('div');mat.className='attendance'
 const photo=document.createElement('canvas');photo.width=880;photo.height=644
 const cap=document.createElement('div');mat.append(photo,cap);ui.el.append(mat)
 const g=photo.getContext('2d')!
 function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
 function oval(x,y,u,v,a,col){g.fillStyle=col;g.beginPath();g.ellipse(x,y,u,v,a,0,7);g.fill()}
 function line(points,w,col){
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
    g.lineWidth=w;g.strokeStyle=col;g.lineCap='round';g.stroke()
 }
 function head(x,y,size,j,n,tilt){
   g.save();g.translate(x,y);g.scale(size,size);g.rotate(tilt)
   const ink=['#262124','#302222','#1b1a1d','#292326','#302221'][j],skin=['#d5a783','#dfaa89','#e0af97','#bf876a','#d8a990'][j]
   const cloth=['#7c998f','#a28384','#8f8466','#dfcda2','#775567','#526277','#51655c'][(j+n)%7]
   oval(0,6,76,96,0,ink)
   if(!(j%2))oval(0,-80,39,32,-.3,ink)
   else oval(52,42,41,115,.1,ink)
   oval(0,204,123,121,0,cloth)
   rect(-19,49,38,58,skin)
   oval(0,98,28,13,0,skin);oval(-62,12,11,21,-.13,skin);oval(62,11,11,21,.13,skin)
   oval(0,5,61,78,0,j===2&&n===2?'#e9e3d3':skin)
   oval(-29,-63,52,31,-.32,ink);oval(41,-46,46,19,.86,ink)
   for(let s of [-1,1]){
     line([[s*14,-16],[s*25,-21],[s*41,-19]],4,ink)
     oval(25*s,2,12,5.7,0,'#ecd8b6')
     oval(25*s+1.8*Math.sin(j+n),1,5.5,6,0,'#352b2c')
     line([[s*14,2],[s*23,-4],[s*36,0]],3.2,ink)
     if(j===1||j===4){g.strokeStyle='#675048';g.lineWidth=3;g.strokeRect(25*s-19,-11,38,28)}
   }
   if(j===1||j===4)line([[-6,-4],[6,-4]],2,ink)
   line([[1,9],[-3,25],[4,26]],1.7,'#704c40')
   line([[-18,42],[1,45+4*Math.cos(j*n)],[18,42]],3.7,'#8b4d48')
   if(j===2&&n===2)for(let a of [-1,1])line([[a*43,24],[a*47,47]],1,'#b0ae9a')
   line([[-87,132],[-67,188]],2,'#473e315e')
   g.restore()
 }
 function render(n,zoom){
   const day=n+1;cap.textContent='华山十三栋　　9 月 '+day+' 日　　23 : '+(51+(n*11)%9)+'　／　六人'
   photo.setAttribute('aria-label','第'+day+'夜的查寝记录，'+(zoom?'床帘边两根手指。指甲旁停着同一只飞虫。':'五人换了位置，角落只看得见手。'))
   g.save()
   if(zoom){g.translate(440,287);g.scale(3.66,3.66);g.translate(-692,-137)}
   rect(-1000,-1000,3000,3000,'#344240')
   rect(0,0,879,644,'#646557')
   rect(201,48,307,278,n%3?'#344257':'#253038')
   for(let i=0;i<24;i++)rect(220+i%6*51,61+Math.floor(i/6)*49,26,15,(i+n*13)%3?'#465350':'#c0a971')
   for(let i=0;i<3;i++)rect(204+i*148,42,8,270,'#1c2924')
   if(n%3)for(let i=0;i<65;i++)line([[212+i*143%290,43+i*107%239],[208+i*143%290,61+i*107%239]],1,'#bbd8e16a')
   for(let k=0;k<7;k++)rect(513+54*k,0,54,322,k%2?'#464238':'#514c41')
   rect(583,0,119,322,'#201e1d')
   for(let k=0;k<4;k++){
     rect(505,80+81*k,372,12,'#887656')
     rect(505,81+81*k,372,3,'#c2b48e')
   }
   rect(518,0,14,355,'#a29475');rect(811,0,14,355,'#a29475')
   rect(0,320,880,16,'#181e1c');rect(0,317,880,4,'#a28d62')
   // Folded wrist, palm, two extended fingers. A single pinhead-sized moth.
   line([[602,243],[646,225],[663,199]],28,'#bc8967')
   oval(674,187,22,31,.44,'#dbab88')
   line([[666,177],[658,149],[655,127]],12,'#dbab88')
   line([[683,171],[694,150],[700,128]],12,'#e3b592')
   for(let k=0;k<3;k++)line([[671+k*8,175],[680+k*7,183]],6.8,'#bf886e')
   oval(700,129,4,5,.27,'#efe1c5')
   oval(700,127,1.4,3.76,.04,'#29211c');oval(697,127,2,3,-.54,'#6e5948');oval(703,127,2,3,.54,'#6e5948')
   line([[699,126],[697,121]],.85,'#251d1b');line([[701,126],[703,121]],.85,'#251d1b')
   head(162,263,.93,(n+1)%4,n,-.02*n)
   head(412,312,1.15,(n+2)%4,n,.11)
   head(665,354,1.09,(n+3)%4,n,-.13)
   head(812,527,1.21,n%4,n,-.24)
   head(253+42*Math.sin(n),571,1.68,4,n,.12)
   g.restore()
   const halo=g.createRadialGradient(437,326,50,437,326,549)
   halo.addColorStop(0,'#eddba40f');halo.addColorStop(1,'#03071191')
   rect(0,0,880,644,halo)
   for(let y=0;y<644;y+=4)rect(0,y,880,1,'#07131220')
 }
 return {render}
}
