// SPDX-License-Identifier: MIT
/* The four trunk meshes retain the topology of the source scans.
   Local coordinates for shoots come from samples of each corresponding crown. */
function growTrees(buffer){
 const trees=[],data=new DataView(buffer);let offset=0;
 const u32=()=>{let f=data.getUint32(offset,true);offset+=4;return f};
 const point=()=>{let p=[0,2,4].map(o=>data.getInt16(offset+o,true)*.0001);offset+=6;return p};
 const add=(p,q,f=1)=>p.map((x,i)=>x+q[i]*f),mul=(p,q)=>p.map((x,i)=>x*q[i]);
 for(let species=0;species<4;species++){
  let count=u32(),total=u32(),a=[],r=randStream(784+species),anchors=[];
  for(let i=0;i<count;i++){
   const p=point(),q=point(),t=point();
   let n=unit(mul(cross(subtract(q,p),subtract(t,p)),[1,1,.46]));
   for(let v of [p,q,t])a.push(...v,-1,-1,-1,1,...n);
   if(t[2]>.29)anchors.push(t)
  }
  let nearest=Array.from({length:total},point);
  for(let i=0;i<104;i++){
    let p=nearest[i],t=anchors[0],min=9;
    for(let h of anchors){
      let k=(p[0]-h[0])**2+(p[1]-h[1])**2+3*(p[2]-h[2])**2;
      if(k<min){t=h;min=k}
    }
    let d=unit(subtract(p,t)),U=unit(cross(d,[0,.87,.31])),V=cross(d,U);
    for(let j=0;j<3;j++)for(let [k,e]of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]]){
     let ang=(j+k)*2.094395,n=U.map((v,m)=>v*Math.cos(ang)+V[m]*Math.sin(ang));
     a.push(...add(e?p:t,n,e?.0016:.0088),-1,-1,-1,1,...n)
    }
  }
  for(let [i,c]of nearest.entries()){
    let extent=.052+.077*r(),az=i*2.4+.75*r(),el=Math.asin(2*r()-1.0);
    let u=[Math.cos(az),Math.sin(az),0],v=[-Math.sin(az)*Math.sin(el),Math.cos(az)*Math.sin(el),Math.cos(el)*.51];
    let color=r(),scale=.89+r()*.42;
    let outer=unit([c[0],c[1],(c[2]-.64)*3.75+.16]);
    for(let [x,y]of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      let p=add(add(c,u,x*extent),v,y*extent*scale);
      let n=unit(add(outer,mul(subtract(p,c),[2,2,4.3])));
      a.push(...p,(x+1)*.5,(y+1)*.5,2,color,...n)
    }
  }
  trees.push(new Float32Array(a))
 }
 return trees
}
