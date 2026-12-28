// SPDX-License-Identifier: GPL-3.0-only
// Scratch-drawn livery. No frame pixels, vehicle identifiers or payment codes.
const {createCanvas,Path2D,GlobalFonts}=require('@napi-rs/canvas')
const fs=require('node:fs'),path=require('node:path')
if(fs.existsSync('C:/Windows/Fonts/msyhbd.ttc'))GlobalFonts.registerFromPath('C:/Windows/Fonts/msyhbd.ttc','YaHei')
function paint(name,w,h,fn){
  const density=['WhaleLogo','WhaleBreach','DeckMark','BellTab','TurnTab'].includes(name)?4:2
  const c=createCanvas(density*w,density*h),g=c.getContext('2d')
  g.scale(density,density)
  function shape(color,d){g.fillStyle=color;g.fill(new Path2D(d))}
  function label(txt,x,y,size,color){
    g.font='bold '+size+'px YaHei, "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';g.fillStyle=color
    g.textAlign='center';g.textBaseline='middle';g.fillText(txt,x,y)
  }
  fn(g,shape,label)
  fs.writeFileSync(path.join(__dirname,name+'.png'),c.toBuffer('image/png'))
}
const ink='#0c519d',white='#faffff'
paint('WhaleLogo',1024,248,(g,s,l)=>{
 s('#1551a3','M492 188 C418 117 499 36 572 31 Q690 15 844 19 Q902 20 925 49 C954 45 966 19 994 23 Q998 55 976 66 Q1004 70 1018 96 Q980 109 949 85 Q967 211 827 216 Q665 240 554 209Z')
 l('哈啰',231,121,188,ink);l('蓝鲸号',710,121,140,white)
 s('#2481ba','M520 54 Q598 22 742 29 Q608 29 520 54')
})
paint('WhaleBreach',960,622,(g,s,l)=>{
 s('#8ddcf1','M41 235 Q163 115 370 118 Q522 119 594 271 C617 318 622 377 589 421 L524 518 Q336 532 137 431 Q50 388 23 325 Q12 272 41 235Z')
 s('#f7ffff','M24 296 Q93 251 267 287 Q457 338 611 326 Q614 388 564 448 L524 518 Q365 520 145 436 Q34 392 24 296Z')
 s('#c1f4ff','M667 425 Q802 481 853 395 Q824 357 787 354 Q867 338 880 367 Q905 340 947 338 Q932 379 882 394 Q837 585 591 558Z')
 s('#2477c5','M245 202 Q281 51 444 29 Q443 103 487 138 Q513 206 442 257 Q324 277 245 202')
 s('#208cc0','M120 261 C110 244 142 242 141 259 Q134 270 120 261Z')
 for(const [x,y,r] of [[67,170,19],[126,97,10],[172,125,8],[525,126,14],[572,153,7],[658,306,16],[684,265,8],[894,443,9]]){g.beginPath();g.arc(x,y,r,0,7);g.fillStyle='#e7ffff';g.fill()}
})
paint('DeckMark',300,750,(g,s,l)=>{
 g.fillStyle='#d6e6eb';g.beginPath();g.roundRect(14,15,272,720,133);g.fill()
 for(let j=0;j<8;j++){let y=105+j*67;s('#a1c5d0','M63 '+y+' l87 -34 l87 34 v14 l-87 -34 l-87 34Z')}
 s('#078dc4','M68 633 q86 46 164 -26 Q224 666 137 676 Q97 675 68 633')
})
paint('Tag',240,448,(g,s,l)=>{
 g.fillStyle='#efdb9c';g.beginPath();g.roundRect(12,12,216,424,75);g.fill()
 s('#152a42','M120 32 L199 165 H41Z');l('!',120,119,75,white)
 l('骑行前',120,220,52,'#303b45');l('请戴好',120,296,52,'#303b45');l('头盔',120,372,52,'#303b45')
})
const {registration,printQR}=require('./markings.cjs')
const rows=fs.readFileSync(path.join(__dirname,'code.txt'),'utf8').trim().split(/\s+/)
const id=process.env.FIXED_PLATE||'HL'+String(Math.floor(Math.random()*1e6)).padStart(6,'0')
paint('Plate',1260,570,g=>registration(g,id,rows))
paint('QR',392,392,g=>printQR(g,rows,0,0,8))
paint('Console',792,1192,(g,s,l)=>{
 g.fillStyle='#0c1927';g.beginPath();g.roundRect(18,8,756,1176,[285,285,95,95]);g.fill()
 g.strokeStyle='#294052';g.lineWidth=13;g.stroke()
 g.fillStyle='#122c49';g.beginPath();g.roundRect(65,556,662,560,40);g.fill()
 g.fillStyle='#69d6e8';g.beginPath();g.roundRect(86,586,620,500,25);g.fill()
 printQR(g,rows,151,596,10)
})
paint('NameTab',224,700,(g,s,l)=>{
 g.fillStyle='#104d9d';g.beginPath();g.roundRect(1,1,220,695,106);g.fill()
 for(let i=0;i<3;i++)l('蓝鲸号'[i],110,159+192*i,157,white)
})
paint('BellTab',420,115,(g,s,l)=>{l('转动响铃',247,54,65,'#07324d');s('#07324d','M26 71Q50 8 114 40Q64 31 44 74L65 78L20 98L13 52Z')})
paint('TurnTab',420,115,(g,s,l)=>{l('转动加速',172,54,65,'#07324d');s('#07324d','M394 71Q370 8 306 40Q356 31 376 74L355 78L400 98L407 52Z')})
