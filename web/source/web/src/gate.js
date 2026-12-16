// SPDX-License-Identifier: MIT
// Rebuild the faceted gate stones around the six original reflective collars.
// These positions are in pre-grade world space. elevate() runs exactly once.
function gateStones(cells,src){
 if(src.length!==810343*42)throw Error('Unexpected gate mesh');
 src=compactCampusFaces(cells,src,[[504563,1920],[506867,393],[531522,393]]);
 const rings=[[-137.561,-556.478,.262],[-136.402,-556.416,.270],[-135.204,-556.465,.267],
   [-133.674,-556.495,.264],[-132.478,-556.431,.267],[-131.352,-556.414,.264]];
 const origin=[-134.45,-556.45,.36];
 const stride=.00012,sides=48,steps=22;
 const n=rings.length*sides*steps*6;
 const out=new Uint8Array(src.length+n*14+589680);out.set(src);
 const d=new DataView(out.buffer);
 let p=src.length;
 for(const [x,y,r] of rings){
  function corner(i,j,c){
   const h=-.916+1.916*j/steps;
   const z=.126+r*(.916+h);
   const a=Math.PI*2*i/sides+h*.29,rr=Math.sqrt(Math.max(0,1-h*h));
   const nx=rr*Math.cos(a),ny=rr*Math.sin(a);
   const xyz=[x+nx*r,y+ny*r,z],normal=[nx,ny,h];
   for(let k=0;k<3;k++){
    d.setInt16(p+2*k,Math.round((xyz[k]-origin[k])/stride),true);
    out[p+6+k]=Math.round(c[k]*Math.min(1,.74+(h+.916)*.47));
    d.setInt8(p+10+k,Math.round(127*normal[k]));
   }
   out[p+9]=19;p+=14;
  }
  for(let j=0;j<steps;j++)for(let i=0;i<sides;i++){
   const c=j>=8&&j<13?(i%4<2?[238,197,51]:[40,42,43]):[157,152,145];
   corner(i,j,c);corner(i+1,j,c);corner(i+1,j+1,c);
   corner(i,j,c);corner(i+1,j+1,c);corner(i,j+1,c);
  }
 }
 cells.push([n,0,...origin,stride,stride,stride,...origin,4]);
 return out.subarray(0,p)
}
