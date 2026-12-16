// SPDX-License-Identifier: MIT
// Use the same XY vertices as the 3D scene where the original guide map
// stops at the gate. Rasterise only two small insets, once per world.
const sitePlans=[];
function planDistricts(groups,packed){
  const data=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
  sitePlans.length=0;
  for(const [cx,cy,r] of [[-166,-650,164],[-278,631,115]]){
    const img=document.createElement('canvas'),size=img.width=img.height=r*4;
    const ctx=img.getContext('2d');
    if(!ctx)continue;
    const colors=['#40594c','#698269','#8d9a7a','#6d8075','#f7ecd6','#b78568','#809867'];
    const paths=colors.map(()=>new Path2D());
    let end=0;
    for(const g of groups){
      const start=end;end+=14*g[0];
      if(Math.abs(cx-g[8])>r+g[11]||Math.abs(cy-g[9])>r+g[11])continue;
      for(let p=start;p<end;p+=42){
        const color=data.getUint32(p+6,false)>>>8,k=data.getUint8(p+9);
        let layer=k===4||k===9?0:k===2?3:color===0x797b77?4:color===0xb5ad99?2:
          color===0xaeaa99?1:color===0xbb5842||color===0xaf4937||color===0xc6634b?5:
          color===0x689747||color===0x6e9d4b||color===0x73a54d?6:-1;
        if(layer<0)continue;
        const x=g[2]+g[5]*data.getInt16(p,true),y=g[3]+g[6]*data.getInt16(p+2,true);
        if(Math.abs(x-cx)>r+48||Math.abs(y-cy)>r+48)continue;
        const a=g[2]+g[5]*data.getInt16(p+14,true),b=g[3]+g[6]*data.getInt16(p+16,true);
        const u=g[2]+g[5]*data.getInt16(p+28,true),v=g[3]+g[6]*data.getInt16(p+30,true);
        const cross=(a-x)*(v-y)-(b-y)*(u-x);
        if(Math.abs(cross)<.02)continue;
        const path=paths[layer];
        path.moveTo(x,y);path.lineTo(cross>0?a:u,cross>0?b:v);path.lineTo(cross>0?u:a,cross>0?v:b);path.closePath();
      }
    }
    ctx.translate(size/2,size/2);ctx.scale(2,-2);ctx.translate(-cx,-cy);
    for(let j=0;j<paths.length;j++){
      ctx.fillStyle=colors[j];ctx.fill(paths[j]);
    }
    if(cy>0){
      ctx.fillStyle='#82958b';
      ctx.fillRect(-237,584.66,5.55,84);ctx.fillRect(-247.15,701.2,12.6,10.2);
      ctx.strokeStyle='#f8f6dd9c';ctx.lineWidth=.8;ctx.strokeRect(-318.4,575.9,67.4,101.5);
      ctx.beginPath();ctx.moveTo(-318.4,626.65);ctx.lineTo(-251,626.65);ctx.stroke();
    }
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalCompositeOperation='destination-in';
    const mask=ctx.createRadialGradient(size/2,size/2,1.6*r,size/2,size/2,2*r);
    mask.addColorStop(0,'white');mask.addColorStop(1,'transparent');
    ctx.fillStyle=mask;ctx.fillRect(0,0,size,size);
    sitePlans.push({img,cx,cy,r});
  }
}
