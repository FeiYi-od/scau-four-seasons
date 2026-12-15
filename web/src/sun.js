// SPDX-License-Identifier: MIT
// East / north / up. NOAA fractional-year approximation, UTC+8, five-minute control.
function solarPosition(phase,clock){
 const yearAngle=2*Math.PI/365*([80,177,307,12][phase]-1+(clock/60-12)/24);
 const c=Math.cos,s=Math.sin,g=yearAngle;
 const equation=229.18*(.000075+.001868*c(g)-.032077*s(g)-.014615*c(2*g)-.040849*s(2*g));
 const dec=.006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g);
 const ha=((clock+equation)/4+113.353-120-180)*rad,lat=23.16*rad;
 return unit([-c(dec)*s(ha),c(lat)*s(dec)-s(lat)*c(dec)*c(ha),s(lat)*s(dec)+c(lat)*c(dec)*c(ha)])
}
