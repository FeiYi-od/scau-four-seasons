// SPDX-License-Identifier: MIT
// Recover the 18 turned planter rims at Chashan Gate from the R69 placement,
// height and soil of each original Blender instance. Reconnect their existing flower and leaf spans below.
// Runs on fine immediately after gateStones, before the common R74 height pass.
function gatePlanters(cells,src){
  const starts=[507260,510374,511526,514600,515752,519384,520536,524500,527994,
    531915,535617,536769,540597,589158,592402,593554,597382,600626];
  const cut=starts.map(i=>[i-(i<531522?2313:2706),192]);
  const view=new DataView(src.buffer,src.byteOffset,src.byteLength);
  let at=0,first=0;
  const pots=[];
  for(const [index,count] of cut){
    while(at<cells.length&&first+cells[at][0]<=index*3)first+=cells[at++][0];
    const g=cells[at];
    if(!g||first+g[0]<(index+count)*3)return src;
    let lx=Infinity,ly=Infinity,lz=Infinity,hx=-Infinity,hy=-Infinity,hz=-Infinity;
    for(let o=index*42;o<(index+count)*42;o+=14){
      const soil=o>=(index+174)*42;
      // Only the original sandstone and potting soil. Never replace foliage.
      if(view.getUint32(o+6,true)!==(soil?0x00222935:0x00718083))return src;
      if(!soil){
        const z=g[4]+g[7]*view.getInt16(o+4,true);
        lz=Math.min(lz,z);hz=Math.max(hz,z);
      }else{
        const x=g[2]+g[5]*view.getInt16(o,true),y=g[3]+g[6]*view.getInt16(o+2,true);
        lx=Math.min(lx,x);hx=Math.max(hx,x);ly=Math.min(ly,y);hy=Math.max(hy,y);
      }
    }
    pots.push([(lx+hx)*.5,(ly+hy)*.5,lz,(hx-lx+hy-ly)/1.724,(hz-lz)/.421]);
  }
  // Preserve the triangle span of each original cluster. The new shoots use
  // these same records, so no extra vertex uploads or shader lane is needed.
  let group=0,base=0;
  const spans=[2922,960,2882,960,3440,960,3772,3302,3336,3510,960,3636,960,3052,960,3636,3052,3062];
  for(let i=0;i<cut.length;i++){
    const index=cut[i][0]+192;
    while(base+cells[group][0]<=index*3)base+=cells[group++][0];
    if((index+spans[i])*3<=base+cells[group][0])gateShoots(cells[group],view,index,pots[i],spans[i]);
  }
  src=compactCampusFaces(cells,src,cut);
  const sides=36,step=.0004,origin=[-134.44,-551.92,.35];
  // Radius, height over the foot, diffuse occlusion at the coves.
  const section=[[.290,-.003,.66],[.3,.019,.90],[.29,.052,.92],[.22,.071,.74],
    [.23,.125,.78],[.32,.205,.91],[.43,.266,.96],[.5,.346,.99],[.51,.396,1],
    [.502,.414,1.03],[.495,.421,1.08],[.445,.421,1.01],[.439,.414,.9],[.435,.355,.74]];
  const n=pots.length*sides*(6*(section.length-1)+3);
  const size=src.length+n*14;
  const out=size<=src.buffer.byteLength-src.byteOffset
      ?new Uint8Array(src.buffer,src.byteOffset,size):new Uint8Array(size);
  if(out.buffer!==src.buffer)out.set(src);
  const data=new DataView(out.buffer,out.byteOffset,size);
  let o=src.length;
  for(const [x,y,z,s,h] of pots){
    const tint=.98+.045*Math.sin(x*61.9+y*32.1);
    const rows=section.map(([r,d,occ],j)=>{
      const a=section[Math.max(j-1,0)],b=section[Math.min(j+1,section.length-1)];
      const u=(b[1]-a[1])*h,v=(a[0]-b[0])*s,inv=1/Math.hypot(u,v);
      return [r*s,z+d*h,u*inv,v*inv,occ*tint];
    });
    rows.push([.440*s,z+.361*h,0,1,1],[0,z+.361*h,0,1,1]);
    const soil=section.length;
    function point(i,j){
      const [r,l,nx,nz,occ]=rows[j];
      const a=2*Math.PI*(i%sides)/sides,c=Math.cos(a),b=Math.sin(a);
      data.setInt16(o,Math.round((x+c*r-origin[0])/step),true);
      data.setInt16(o+2,Math.round((y+b*r-origin[1])/step),true);
      data.setInt16(o+4,Math.round((l-origin[2])/step),true);
      const light=occ*(1+.022*Math.sin(6*a+x)+.014*Math.cos(9*a+y));
      out[o+6]=j>=soil?53:Math.round(147*light);
      out[o+7]=j>=soil?41:Math.round(141*light);
      out[o+8]=j>=soil?34:Math.round(125*light);
      out[o+9]=19;
      data.setInt8(o+10,Math.round(127*nx*c));data.setInt8(o+11,Math.round(127*nx*b));
      data.setInt8(o+12,Math.round(127*nz));out[o+13]=0;o+=14;
    }
    for(let i=0;i<sides;i++){
      for(let j=0;j<soil-1;j++){
        point(i,j);point(i+1,j);point(i+1,j+1);
        point(i,j);point(i+1,j+1);point(i,j+1);
      }
      point(i,soil);point(i+1,soil);point(i,soil+1);
    }
  }
  if(o!==size)throw Error('Planter vertex count');
  cells.push([n,0,...origin,step,step,step,...origin,12.3]);
  return out;
}

// SPDX-License-Identifier: MIT
// Optional gate-bed detail. Reconnect isolated leaf facets into rooted sprays.
// Preserve the original footprint, height envelope, flowering state and exact face budget.
function gateShoots(g,view,first,pot,budget){
  const [cx,cy,foot,scale,h]=pot;
  const ground=foot+.356*h;
  const colors=new Set([0x1d4531,0x2b987e,0x43ab92,0x4033c2,0x3820a0,0x796de5,0x181f52]);
  let p=first*42,end=p,top=ground,flowers=0;
  for(;end<p+budget*42;end+=42){
    if(!colors.has(view.getUint32(end+6,true)))break;
    if(view.getUint8(end+6)>150)flowers++;
    top=Math.max(top,g[4]+g[7]*view.getInt16(end+4,true));
  }
  const count=(end-p)/42;
  if(count!==budget||count%2||top-ground<.15||top-ground>.86)return;
  let seed=(first*31+57193)>>>0;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const tau=2*Math.PI,height=top-ground;
  function pt(x,y,z,nx,ny,nz,light){return [x,y,z,nx,ny,nz,light]}
  function write(v,rgb){
    for(let k=0;k<3;k++){
      view.setInt16(p+2*k,Math.round((v[k]-g[k+2])/g[k+5]),true);
      view.setUint8(p+6+k,Math.min(255,Math.round(rgb[k]*v[6])));
      view.setInt8(p+10+k,Math.round(v[3+k]*127));
    }
    p+=14;
  }
  function tri(a,b,c,col){
    write(a,col);write(b,col);write(c,col);
  }
  function frond(x,y,z,a,len,half,rise,bow,col){
    const c=Math.cos(a),s=Math.sin(a);
    function edge(t,w,l){
      const arch=4*t*(1-t),d=rise+bow*4*(1-2*t),u=-d/len;
      const side=w*.35,inv=1/Math.sqrt(1+u*u+side*side);
      return pt(x+t*len*c-half*w*s,y+t*len*s+half*w*c,z+rise*t+bow*arch-.005*Math.abs(w),
                (c*u-s*side)*inv,(s*u+c*side)*inv,inv,l);
    }
    const a0=edge(0,0,.58),a1=edge(.34,-.87,.85),a2=edge(.62,-.84,1.04);
    const b0=edge(1,0,1.13),b1=edge(.33,.91,.93),b2=edge(.61,.82,.99);
    tri(a0,a1,b1,col);tri(b1,a1,a2,col);tri(b1,a2,b2,col);tri(b2,a2,b0,col);
  }
  // Two crossed stems, five alternating leaves, optional corolla at the node.
  const stalks=Math.floor(count/(flowers?43:24)),rate=stalks>64?.86:1;
  let spare=count-stalks*24;
  for(let i=0;i<stalks;i++){
    const a=2.399963*i+random()*.36,r=Math.sqrt((i+.36)/stalks);
    const x=cx+Math.cos(a)*.355*r*scale,y=cy+Math.sin(a)*.355*r*scale;
    const dx=.056*r*Math.cos(a+.33)+.04*(random()-.5);
    const dy=.056*r*Math.sin(a+.33)+.04*(random()-.5);
    const dz=height*(.68+.22*random()-.41*r*r+.053*Math.sin(a*4));
    const stalk=[59,84,39];
    for(let side=0;side<2;side++){
      const h=a+Math.PI*.5*side,c=Math.cos(h),s=Math.sin(h);
      function node(t,w){return pt(x+t*dx+.0027*w*c,y+t*dy+.0027*w*s,ground+t*dz,-s,c,0,.71+.3*t)}
      const l=node(0,-1),b=node(0,1),u=node(1,.65),v=node(1,-.65);
      tri(l,b,u,stalk);tri(l,u,v,stalk);
    }
    for(let j=0;j<5;j++){
      const t=.147+j*.202+random()*.046,ang=a+j*2.4+random()*.52;
      const col=[50+30*t+random()*19,77+38*t+random()*32,27+22*t+random()*13];
      frond(x+dx*t,y+dy*t,ground+dz*t,ang,(.108+.066*random())*rate,
            (.037+random()*.018)*rate,.013+.071*random()-.049*r*r,.016+.02*random(),col);
    }
    const petals=flowers?Math.min(spare>>2,4+(random()>.31?1:0)):0;
    const tone=random(),col=tone>.8?[225,86,106]:tone>.54?[173,29,52]:[194,46,66];
    for(let j=0;j<petals;j++){
      const t=a+tau*j/petals;
      frond(x+dx,y+dy,ground+dz,t,.032+random()*.018,.019,.014+random()*.02,.009,col);
      spare-=4;
    }
  }
  // Fill remaining pairs with folded new leaves from each root, never degenerate faces.
  while(p<end){
    const a=tau*random(),c=Math.cos(a),s=Math.sin(a),z=ground+.004,r=.31*random();
    const x=cx+r*c,y=cy+r*s;
    const l=pt(x-.025*s,y+.025*c,z+.05,0,0,1,.86),h=pt(x+.025*s,y-.025*c,z+.05,0,0,1,.94);
    const b=pt(x,y,z-.009,0,0,1,.58),u=pt(x+.11*c,y+.11*s,z+.06,0,0,1,1.05);
    const col=[67,96,47];tri(b,h,l,col);tri(l,h,u,col);
  }
}
