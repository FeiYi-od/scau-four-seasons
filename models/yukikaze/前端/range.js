// SPDX-License-Identifier: MIT
// Authored game animation keys, not a ballistic solver. Horizontal distance
// at sea level in metres. Main range anchors: NavWeaps WNJAP_5-50_3ns,
// 25 mm anchors: WNJAP_25mm-60_mg. Low angles and flight times are estimates.
// [elevation, distance, seconds of animation]
const main=[[0,870,1.12],[1,2360,3.21],[3,5240,8.62],[5,7235,12.8],
 [10,10190,21.7],[20,14068,34.5],[30,16672,46.8],[40,18269,58.4],[45,18380,63.8]];
const light=[[0,580,.96],[3,1720,3.3],[10,3180,8.45],[20,4760,13.8],
 [30,5780,18.9],[45,6800,25.5],[50,7500,28],[54,7310,29]];

// Monotone cubic interpolation avoids overshoot near the maximum and visible
// jumps when a sight crosses an authored angle.
function slope(rows,i,k){
 if(!i||i===rows.length-1)return 0;
 const a=rows[i-1],b=rows[i],c=rows[i+1];
 const u=(b[k]-a[k])/(b[0]-a[0]),v=(c[k]-b[k])/(c[0]-b[0]);
 return u*v>0?2*u*v/(u+v):0;
}
export function shotProfile(heavy,angle){
 const rows=heavy?main:light;
 const i=Math.max(1,rows.findIndex(r=>r[0]>=Math.min(angle,rows.at(-1)[0])));
 const a=rows[i-1],b=rows[i],h=b[0]-a[0];
 const u=Math.min(1,Math.max(0,(angle-a[0])/h));
 function at(k){
   const left=i===1?b[k]-a[k]:h*slope(rows,i-1,k);
   const right=h*slope(rows,i,k);
   return a[k]+(b[k]-a[k])*u*u*(3-2*u)+u*(1-u)*((1-u)*left-u*right);
 }
 return {range:at(1),duration:at(2)};
}
export const distanceLabel=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(2)+' km';
