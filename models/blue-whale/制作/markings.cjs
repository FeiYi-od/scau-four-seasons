// SPDX-License-Identifier: GPL-3.0-only
// All panels use the same 41x41 module matrix supplied by the owner.
function registration(context,code,rows){
 const g=context
 g.fillStyle='#fff5c8';g.fillRect(0,0,1260,570)
 g.fillStyle='#227186';g.fillRect(0,0,1260,154)
 g.textAlign='left';g.textBaseline='middle';g.font='bold 84px YaHei,"Microsoft YaHei",sans-serif'
 g.fillStyle='#def3f0';g.fillText('哈 啰 出 行',132,80)
 g.beginPath();g.arc(73,76,42,0,7);g.strokeStyle='#ddfaff';g.lineWidth=8;g.stroke()
 g.font='bold 59px Arial';g.fillText('H',51,82)
 g.fillStyle='#1d5262'
 g.font='italic 800 213px "Segoe UI",Arial,sans-serif'
 g.fillText(code,75,327,1110)
 g.strokeStyle='#8f805e';g.lineWidth=3;g.beginPath();g.moveTo(300,471);g.lineTo(1140,471);g.stroke()
 g.save();g.translate(202,370);g.rotate(-.14);g.globalAlpha=.73;g.strokeStyle='#ac292d';g.fillStyle='#ac292d';g.lineWidth=10
 g.beginPath();g.arc(0,0,166,0,7);g.stroke()
 for(let j=0;j<10;j++){
   let t=Math.PI*j/5-Math.PI/2,r=j%2?23:55;let x=Math.cos(t)*r,y=Math.sin(t)*r
   if(!j){g.beginPath();g.moveTo(x,y)}else g.lineTo(x,y)
 }
 g.closePath();g.fill();g.font='bold 41px YaHei,"Microsoft YaHei",sans-serif';g.textAlign='center'
 g.fillText('五 山 试 骑',0,96)
 g.restore()
 printQR(g,rows,1046,6,4)
}
function printQR(g,rows,x,y,n){
 g.fillStyle='#fff';g.fillRect(x,y,49*n,49*n);g.fillStyle='#061323'
 for(let j=0;j<41;j++)for(let i=0;i<41;i++)if(rows[j][i]==='1')g.fillRect(x+(i+4)*n,y+(j+4)*n,n,n)
}
module.exports={registration,printQR}
