// SPDX-License-Identifier: MIT
// Pen and wash on the physical leaf. The upper tier and red columns
// follow the pavilion across this pier. Keep the lower right for the grip.
export function lakeSketch(p:CanvasRenderingContext2D){
  const ink='#24393f',roof='#286561',light='#669d89',brick='#b35639',cream='#fff7de'
  p.lineCap='round';p.lineJoin='round'
  const mark=(d:string,fill='',stroke=ink,width=3)=>{
    const path=new Path2D(d)
    if(fill){p.fillStyle=fill;p.fill(path)}
    if(stroke){p.lineWidth=width;p.strokeStyle=stroke;p.stroke(path)}
  }
  const wash=(d:string,c:string)=>mark(d,c,'')
  const pen=(d:string,w=3,c=ink)=>mark(d,'',c,w)
  p.fillStyle=cream;p.fillRect(0,0,512,768)
  // Broken distant bank, pale washes with flecks of unpainted paper.
  wash('M25 269 Q87 215 164 247 T305 254 T490 235 L485 350 L25 367Z','#d6e0c9')
  for(let i=0;i<27;i++){
    const x=30+i*17,y=275+14*Math.sin(i*.81)-26*Math.cos(i*1.72)
    p.fillStyle=i%3?'#99b49b':'#b6c5a0'
    p.beginPath();p.ellipse(x,y,14+i%5,22+i%4*5,-.26,0,Math.PI*2);p.fill()
    pen(`M${x-6} ${y-10}l7 18 9 -16m-9 16l-1 38`,1.5,'#66897a')
  }
  wash('M24 336 Q191 317 472 329 L492 439 L460 484 L475 522 L28 601 Z','#b7dace')
  wash('M20 361 L488 337 L310 366 L465 372 L62 425 L318 379 L37 402Z','#e3edda')
  pen('M21 341 Q232 325 478 328 M25 346 L171 338 M229 358 L477 346',3,'#557875')
  for(let i=0;i<36;i++){
    const x=26+(i*119)%375,y=353+(i*47)%160
    pen(`M${x} ${y}l${24+(i*29)%82} -4`,i%3?2:4,i%4?cream:'#689a93')
  }
  // Two swept eaves, tiled ridges and a small reflection.
  wash('M198 348 L316 377 L432 340 L384 387 L337 378 L310 432 L294 380Z','#78a8a0')
  pen('M223 359 L430 351 M259 380 L399 372 M289 395 L349 393',4,cream)
  mark('M183 319L299 313 431 315 459 332 311 345 166 339Z','#e1ba86')
  pen('M176 340L312 345 458 333 M313 345L313 332 M181 334L303 338',3)
  for(const x of [220,269,358,404]){
    pen(`M${x} 228l2 93`,12,ink)
    pen(`M${x-1} 228l2 91`,8,brick)
    pen(`M${x-3} 250l2 64`,1.8,'#ffa76b')
    pen(`M${x-7} 321h16`,6)
  }
  mark('M203 219L419 218 408 246 213 248Z',brick)
  pen('M221 254L405 252 M211 291L279 292 M350 290L422 287',4,roof)
  for(const x of [233,245,257,370,382,394])pen(`M${x} 292v22`,3,brick)
  mark('M253 176L312 156 370 173 366 208 258 208Z','#ad5e37')
  pen('M311 81L311 123',4);pen('M311 90L311 96',10,brick)
  mark('M215 164Q246 175 310 104Q371 166 406 154L390 175Q325 189 232 180Z',roof,ink,4)
  pen('M217 164Q252 178 312 150Q364 169 405 154 M311 107L312 152',2.5,light)
  mark('M155 205Q196 232 261 183L363 179Q437 224 470 193Q459 226 422 233Q310 248 195 235Q171 234 155 205Z',roof,ink,4)
  pen('M159 208Q205 225 257 212L312 193Q401 224 466 197 M312 198L311 240',3,light)
  for(let i=0;i<13;i++)pen(`M${220+15*i} ${219-Math.abs(i-6)*1.3}l${(i-6)*1.6} 14`,1.6,'#abc7a4')
  pen('M244 186Q298 191 375 180 M217 242L313 247 414 238',2)
  // A few foreground leaves, then the near edge and seat.
  pen('M22 82Q84 84 155 157 M43 86Q63 115 52 176 M81 109Q101 122 100 192',3,roof)
  for(const [x,y] of [[45,93],[58,135],[52,165],[96,133],[101,174],[121,129],[144,148],[70,96]]){
    wash(`M${x} ${y}q-32 14 -24 44q26 -16 24 -44q28 7 31 28q-22 -4 -31 -28`,y%2?light:roof)
  }
  pen('M182 86q9 0 15 8q4 -9 17 -11 M224 66q7 0 10 6q5 -7 13 -7',2.6)
  wash('M19 624L482 497 462 624 54 731Z','#eedab1')
  pen('M19 624L480 497 M32 644L341 562 M58 706L370 636',3,'#a9865e')
  wash('M45 709L184 668 392 650 261 702Z','#b5aa8b')
  pen('M71 575L68 694 M145 575L148 685 M77 640L144 637',8)
  mark('M51 568L171 561 177 578 51 584Z','#bb7749')
  // Qiao's bob, green tee, bent knees and paired canvas shoes.
  const skin='#f3be91',jeans='#304861'
  mark('M128 521Q194 512 257 531Q274 534 271 565L269 657 241 661 218 570 141 564Z','#476576',ink,5)
  mark('M241 648L268 645Q277 662 309 664L314 678 244 680Z',cream,ink,4)
  mark('M83 506Q68 542 90 562Q108 579 203 572L213 603 207 669 236 670Q261 551 238 540Q220 528 153 518Z',jeans,ink,5)
  pen('M88 547Q102 568 170 560L208 554 220 571 M221 631L217 658',3,'#789096')
  mark('M205 661L235 661Q241 678 279 683Q286 685 281 697L202 698Z','#86a798',ink,4)
  pen('M205 691L279 691 M239 674l-7 4 M249 678l-7 4 M280 669l-6 4',3,cream)
  mark('M119 404L148 415 146 440 166 453 144 484 99 438Z',skin)
  mark('M110 424Q82 433 78 480L73 525Q120 544 165 524L157 483 166 455Q125 449 110 424Z','#186963',ink,5)
  pen('M85 513L93 470 M88 520Q108 529 129 526 M110 433Q118 452 148 458',3,'#63a996')
  mark('M112 363Q139 328 182 357L191 383 186 397 189 406 179 407Q160 438 144 424L118 407Z',skin,ink,4)
  mark('M102 426Q86 409 91 371Q96 331 137 328Q188 324 196 379Q179 381 162 356Q165 392 132 418L142 431Q110 434 94 414Z','#252e38',ink,4)
  pen('M103 394Q92 352 132 342 M119 420Q137 409 141 394 M155 339Q181 346 185 366',3,'#7d6957')
  pen('M163 389l10 5 M158 382l13 4 M171 413l5 1',2.6)
  // The book breaks the waterline. Leave a warm page edge and gutter.
  mark('M160 469L204 479 246 447 269 454 246 513 213 527 174 517Z','#155067',ink,4)
  mark('M156 462Q181 450 207 479Q228 447 262 442L246 481 209 500 171 488Z',cream,ink,3)
  pen('M207 479L213 523 M179 503l27 9 M252 455L230 465',3,'#d68a3d')
  mark('M114 477L128 513Q133 530 150 524L198 512Q211 508 201 496L185 493 149 502 139 471Z',skin,ink,4)
  mark('M100 482Q92 445 117 444Q136 444 147 478L110 492Z','#287b6e',ink,4)
  mark('M250 499Q269 483 272 492L264 510 244 516Z',skin)
  pen('M179 495l12 6 M255 505l10 -8 M107 480l30 -12',2.2)
}
