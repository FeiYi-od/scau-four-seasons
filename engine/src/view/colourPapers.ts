// SPDX-License-Identifier: MIT
// Each composition leaves a quiet area for the clock at the upper left.
// Use one path set for the full wallpaper, the picker and the handheld LCD.
export const posters=[
  {id:'daybreak',title:'晴空',text:'#103563'},
  {id:'delta',title:'江屿',text:'#073e40'},
  {id:'petals',title:'木棉',text:'#722039'},
  {id:'eclipse',title:'月食',text:'#f5f0ff'},
  {id:'courtyard',title:'廊下',text:'#1a393b'},
  {id:'afterhours',title:'蓝调',text:'#effaff'}
] as const

export function paintPoster(canvas:HTMLCanvasElement,id:string){
  const c=canvas.getContext('2d')!
  c.save()
  c.scale(canvas.width/360,canvas.height/740)
  type Ink=string|CanvasGradient
  function path(fill:Ink,outline:string){
    c.fillStyle=fill;c.fill(new Path2D(outline))
  }
  function sky(fill:Ink){
    c.fillStyle=fill;c.fillRect(0,0,360,740)
  }
  function disk(fill:Ink,x:number,y:number,r:number){
    c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
  }
  function fade(x:number,y:number,u:number,v:number,...colors:string[]){
    const g=c.createLinearGradient(x,y,u,v)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  switch(id){
    case 'daybreak':
      sky(fade(90,0,90,302,'#c1e6fc','#f1f8ec'))
      disk(fade(320,76,322,226,'#ffce4f','#ff962e'),311,168,91)
      path('#67c3e8','M-20 330 Q60 200 188 211 T390 109 V780 H-20Z')
      path(fade(45,350,395,212,'#354bdc','#126ae3'),'M-5 242 C143 252 148 371 381 188 V774 H-5Z')
      path(fade(132,314,315,666,'#213bb2','#142579'),'M-9 428 C95 445 215 298 374 325 V780 H-9Z')
      path(fade(32,499,107,706,'#122374','#091b50'),'M-7 444 Q145 452 245 632 T395 718 V780 H-7Z')
      path('#1478d5','M351 780H-2V647Q128 631 190 673T351 693V780')
      break
    case 'delta':
      sky(fade(0,0,314,278,'#cff2dd','#f4f3cc'))
      path('#90d3af','M390 25C230 78 276 203 58 266L-7 280V774H390Z')
      path('#39ae95','M-6 364Q127 268 235 250T390 102V770H-6Z')
      path('#ffd971','M386 183C321 212 361 302 196 314L-6 338V766H386Z')
      path(fade(35,218,180,470,'#118578','#03575f'),'M-10 246C147 236 203 350 380 302V769H-10Z')
      path(fade(144,405,199,701,'#043e4f','#052c3a'),'M-3 502C173 521 209 366 365 407V775H-3Z')
      path('#0d6e69','M-5 464C143 575 117 655 350 744H-5Z')
      break
    case 'petals':
      sky(fade(150,30,311,214,'#fce4dc','#ffb99e'))
      path('#ff7458','M409 43Q226 52 232 234Q64 168-39 287V788H401Z')
      path('#ffb438','M-9 488C-34 291 121 225 225 267Q276 144 375 151V749H-9Z')
      path(fade(244,212,230,574,'#c53149','#7f1a4b'),'M405 212Q282 186 213 323Q126 266-20 288V766H405Z')
      path('#671847','M-18 439Q146 388 254 507Q303 429 377 427V768H-18Z')
      path('#4a173e','M-12 509Q133 508 204 647Q221 560 407 549V762H-12Z')
      disk('#c9384b',246,834,191)
      break
    case 'eclipse':
      sky(fade(48,13,280,612,'#15132d','#403579','#181e50'))
      disk(fade(260,78,344,266,'#fff0b9','#f08d93'),322,180,106)
      disk(fade(241,23,316,256,'#241e48','#3d3574'),364,151,110)
      path(fade(94,264,168,646,'#6762af','#231d5e'),'M-7 217Q242 236 373 499V791H-7Z')
      path(fade(324,204,120,706,'#363786','#101336'),'M370 245Q190 314 129 490T-5 696V784H370Z')
      path('#101434','M-9 428Q142 468 289 752H-9Z')
      path('#454696','M44 762Q130 603 380 614V759Z')
      break
    case 'courtyard':
      sky('#f3eed9')
      path('#ebb449','M243 0H367V306H243Z')
      path('#e75f31','M243 291V201A119 119 0 0 1 362 82V313H243Z')
      path('#af3d27','M-4 248H243V753H-4Z')
      path('#205b61','M0 384A138 138 0 0 1 138 246H370V752H0Z')
      path('#13394a','M99 749V418A171 171 0 0 1 270 247H372V749Z')
      path('#112639','M201 749V483A161 161 0 0 1 362 322V749Z')
      path('#b94027','M0 753V584L363 752Z')
      break
    case 'afterhours':
      sky(fade(0,0,351,476,'#0a1436','#232e70','#0a1436'))
      path(fade(168,182,357,236,'#2a54ee','#6dd9f7','#2384e6'),'M-8 422C266 354 197 65 376 25V268L-8 547Z')
      path(fade(272,131,356,291,'#2eaafb','#2249b4','#0b1b5e'),'M367 126C292 116 260 298-8 293V768H368Z')
      path(fade(98,389,138,558,'#496aec','#2e3998','#0d1851'),'M-6 258C150 247 171 528 372 399V751H-6Z')
      path(fade(165,501,251,726,'#101443','#1e3488','#4a57e5'),'M-4 410C180 624 217 442 395 539V786H-4Z')
  }
  c.restore()
}
