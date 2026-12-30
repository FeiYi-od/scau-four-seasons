import {gateBox,linePoints,stages} from './breakthrough.js';

// Show one campaign direction. Dotted paths are reserved for actual orders.
const [west,north,east,south]=gateBox(0);
const axis=[[(west+east)/2,(north+south)/2],...stages.map(ids=>{
 const first=linePoints[ids[0]],last=linePoints[ids.at(-1)];
 return [(first[0]+last[0])/2,(first[1]+last[1])/2]
})];

export function advanceMap(c,pt,phase,px=1,alpha=1){
 if(alpha<=0)return;
 c.save();
 c.globalAlpha*=alpha;
 const points=axis.map(([x,z])=>pt(x,z));
 c.lineJoin='round';c.lineCap='round';
 for(let i=0;i<stages.length;i++){
  const [x,y]=points[i],[X,Y]=points[i+1],dx=X-x,dy=Y-y;
  const col=i===phase?'#ffdc8a':i<phase?'#79d7fb':'#c7d9dd';
  c.save();c.globalAlpha*=i<=phase?.96:.69;
  c.translate(x+dx*.5,y+dy*.5);c.rotate(Math.atan2(dy,dx));
  const r=px*(i===phase?6.2:4.6);
  for(let j=-1;j<=1;j++){
   const u=r*j*1.5;
   c.beginPath();c.moveTo(u-r*.45,-r);c.lineTo(u+r*.45,0);c.lineTo(u-r*.45,r);
   c.strokeStyle='#071927c4';c.lineWidth=4.7*px;c.stroke();
   c.strokeStyle=col;c.lineWidth=2.25*px;c.stroke()
  }
  c.restore()
 }
 c.restore()
}
