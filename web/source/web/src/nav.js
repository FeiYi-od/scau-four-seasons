// SPDX-License-Identifier: MIT
// Local metres, north = +Y. The fine occupancy grid uses half-metre cells.
// The separate terrain grid uses bilinear interpolation for continuous motion.
function groundModel(bytes){
 const [width,rows,step,scale,x0,y0]=new Uint16Array(bytes,0,6);
 const nx=Math.ceil(width/step),ny=Math.ceil(rows/step);
 const z=new Int16Array(bytes.slice(12,12+2*nx*ny));
 const mask=new Uint8Array(bytes,12+2*nx*ny);
 if(mask.length*8!==width*rows)throw Error('Incomplete ground survey');
 // The legacy half-metre survey mistook sloped centre-stripe ends on
 // 启林联系通道 for pillars. Match the old marks before undoing their
 // one-cell cross dilation. Keep the tunnel retaining walls in the mask.
 if(width===6272&&rows===3840&&x0===1568&&y0===800){
   const paint=[[463,195],[476,200.5],[488,208.5],[499.5,216.5],
     [604.5,248.5],[618.5,248],[618.5,248.5],[633,248],
     [647,248],[661.5,247.5],[661.5,248]];
   const cells=paint.flatMap(([x,y])=>{
     const i=2*((x+x0)+(y+y0)*width);
     return [i,i-1,i+1,i-width,i+width];
   });
   if(cells.every(k=>mask[k>>3]&(1<<(k&7))))
     for(const k of cells)mask[k>>3]&=~(1<<(k&7));
 }
 for(let r=0;r<ny;r++)for(let j=1,k=r*nx+1;j<nx;j++,k++)z[k]+=z[k-1];
 function height(x,y){
   let u=Math.max(0,Math.min(nx-1,(x+x0)*2/step));
   let v=Math.max(0,Math.min(ny-1,(y+y0)*2/step));
   let i=Math.min(nx-2,Math.floor(u)),j=Math.min(ny-2,Math.floor(v)),k=i+nx*j;
   u-=i;v-=j;
   return ((1-v)*((1-u)*z[k]+u*z[k+1])+v*((1-u)*z[k+nx]+u*z[k+nx+1]))/scale;
 }
 function walkable(x,y){
   const i=Math.round((x+x0)*2),j=Math.round((y+y0)*2),k=i+j*width;
   return i>=step&&i<width-step&&j>=step&&j<rows-step&&!(mask[k>>3]&(1<<(k&7)));
 }
 const spots=[
   [-497, -273, 6, -12],
   [-535, -280, 8, -9],
   [-684.0, -516.0, 0.0, -4],
   [-684.78, -472.61, -13.0, -3],
   [-953.45, -22.43, 89.0, -5],
   [-682, -159, 5, -6],
   [-489.78, -50.62, -7.0, -6],
   [-1161.14, 404.94, 217.0, -2],
   [-483, -330, -4, -6],
   [-598.47, 306.75, 37.0, -4],
   [-467, 213, 2, 22],
   [-460, 213, 0, 14],
   [43.11, -478.58, 123.0, -7],
   [107.43, -477.07, -165.0, -7],
   [-52, -570, 49, -9],
   [489, -479, 88, 3],
   [618.38, -579.62, 64.0, -13],
   [-133.84, -572.99, -1.0, -8],
   [649, 342, 47, -11],
   [916, 424, 119, -7],
   [1320, 456, -27, -24],
   [1225, 608, -7, -7],
   [894, 774, -8, 4],
   [-248, 547, -7, 4],
   [-167, -302, -54, -9],
   [-1210.54, 48.38, -25.4, -6],
   [-1213.5, 55, -33, -19],
   [-214.47, -587.18, 164.0, -7],
   [140.82, 257.48, 8.0, -1],
   [-805, -236, -16, 1],
   [-816, -224, -17, -7],
   [-819, -206, 103, 8]
 ];
 function releaseRack(record){
   // Only cells exclusively added for this vehicle. Never clear landscape.
   for(const k of record.clearBits)mask[k>>3]&=~(1<<(k&7));
 }
 return {height,walkable,spots,releaseRack};
}
