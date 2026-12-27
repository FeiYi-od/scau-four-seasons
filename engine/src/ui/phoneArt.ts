// SPDX-License-Identifier: MIT
// Original 48-unit artwork. Both the phone glass and the actor's display use
// these paths. No downloads, web fonts, image decoding or offscreen textures.
type Wash = {a:string,b:string,y:number,h:number}
type Ink = string | Wash
type Layer = {ink:Ink,d:string,width:number,angle:number,path?:Path2D}
const face='M15 0H33C43 0 48 5 48 15V33C48 43 43 48 33 48H15C5 48 0 43 0 33V15C0 5 5 0 15 0Z'
const wash=(a:string,b:string,y=0,h=48):Wash=>({a,b,y,h})
const circle=(x:number,y:number,r:number)=>'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+r*2+' 0a'+r+' '+r+' 0 1 0 -'+r*2+' 0Z'
const square=(x:number,y:number,s:number,r:number)=>'M'+(x+r)+' '+y+'h'+(s-2*r)+'q'+r+' 0 '+r+' '+r+'v'+(s-2*r)+
  'q0 '+r+' -'+r+' '+r+'h-'+(s-2*r)+'q-'+r+' 0 -'+r+' -'+r+'v-'+(s-2*r)+'q0 -'+r+' '+r+' -'+r+'Z'
const paper=wash('#fff','#d2eaf3',9,30)
const enamel=wash('#effefb','#8dc8db',10,29)
const honey=wash('#ffef90','#ff921d',12,24)
const shade='#07182e32'
const cache=new Map<string,Layer[]>()
function layers(id:string):Layer[]|undefined{
  const cached=cache.get(id)
  if(cached)return cached
  const items:Layer[]=[]
  const put=(ink:Ink,d:string,width=0,angle=0)=>items.push({ink,d,width,angle})
  const tile=(a:string,b:string)=>put(wash(a,b),face)
  switch(id){
    case 'garage':{
      // Purple bauhinia. Sweep the petals around a warm centre.
      tile('#9b67f1','#462293')
      for(let i=0;i<5;i++){
        const a=i*72
        put(shade,'M24 28C3 18 21 5 24 11C32 4 37 18 24 28Z',0,a)
        put(wash('#fff0fe','#ff79e1',6,18),'M24 24C19 20 13 12 20 7Q23 5 25 9C33 3 37 15 24 24Z',0,a)
        put('#a723a668','M24 24Q20 15 25 9Q23 15 26 21Z',0,a)
        put('#fff9e2','M24 24Q26 20 29 18',1.1,a)
        put('#fff7c3',circle(29,17.5,1.25),0,a)
      }
      put(honey,circle(24,24,3.4))
      break
    }
    case 'gear':{
      tile('#ffad39','#ea4433')
      put('#8e3b27','M17 19V15a7 7 0 1 1 14 0v4',3.6)
      put('#ffe9ac','M17 17V14a7 7 0 1 1 14 0v3',2.5)
      put(shade,'M10 17H38L41 37Q41 41 37 41H11Q7 41 7 37Z')
      put(wash('#fff9df','#ffd893',15,23),'M11 15H36L39 35Q40 39 35 39H12Q8 39 9 35Z')
      put('#fffaf1','M11 15H32L34 38H13Q8 38 9 34Z')
      put('#ee6332','M16 21C16 30 28 30 28 21',2.7)
      put('#fd893a',circle(16,21,1.9)+circle(28,21,1.9))
      put('#ffa442','M35 23L39 32L32 34L30 25Z')
      put('#fff3c0',circle(34,26,1))
      break
    }
    case 'closet':{
      tile('#ff9ea0','#e8386c')
      put(shade,'M6 17L18 12H30L42 17L39 28L35 26V39Q24 42 13 39V26L9 28Z')
      put(wash('#fff9f1','#ffd2de',11,27),'M5 16L17 10H31L43 16L39 26L34 24V37Q24 40 14 37V24L9 26Z')
      put('#d36587','M18 10Q24 6 30 10L24 18Z')
      put('#ef9cae','M15 11L17 9L24 16L31 9L33 11L31 20L24 17L17 20Z')
      put('#fff','M15 11L18 8L24 16L17 18ZM33 11L30 8L24 16L31 18Z')
      put('#ee6791','M24 17V24',1.3)
      put('#dd3566','M28 22H33V25Q31 28 28 25Z')
      put('#fff9f5','M7 20L13 23M41 20L35 23M16 36Q24 38 32 36',1.5)
      break
    }
    case 'missions':{
      tile('#4dddb2','#00836c')
      put('#0058467d','M14 11H34Q39 11 39 16V36Q39 41 34 41H14Q9 41 9 36V16Q9 11 14 11Z')
      put(wash('#ffffff','#dcffef',14,25),'M14 10H34Q38 10 38 15V34Q38 39 34 39H14Q10 39 10 34V15Q10 10 14 10Z')
      put('#87d6c5','M16 11H32V15Q32 17 30 17H18Q16 17 16 15Z')
      put(wash('#0c8879','#035859',6,10),'M16 13V10Q16 8 20 8Q24 2 28 8Q32 8 32 10V13Q32 15 30 15H18Q16 15 16 13Z')
      put('#abffe6',circle(24,9.2,1.4))
      put('#059373','M16 25L21 30L32 19',3.8)
      put('#9fdccb','M17 35H31',1.7)
      break
    }
    case 'activities':{
      tile('#44cfff','#1460d6')
      put('#d5f9ff','M5 27H17M8 21H21M7 33H20',2.3)
      put(shade,circle(27,26,14.5))
      put(wash('#ffef91','#fe7e23',9,28),circle(27,23,14.5))
      put('#a64427','M13 28C20 26 33 19 40 17M21 10L33 36M13 18Q27 18 26 37M28 9Q27 26 41 27',1.8)
      put('#fffab3','M15 16Q19 9 27 9',1.8)
      break
    }
    case 'saves':{
      tile('#94adff','#4841c8')
      const cloud='M15 33C3 33 3 17 15 17C19 4 36 7 36 20C45 20 46 33 35 33Z'
      put('#2f238566','M15 35C3 35 3 19 15 19C19 6 36 9 36 22C45 22 46 35 35 35Z')
      put(paper,cloud)
      put('#ffffff','M16 34L24 41L32 34M24 23V40',5.5)
      put('#5245c2','M17 33L24 40L31 33M24 22V39',3.8)
      break
    }
    case 'shuttle':{
      tile('#65e6ce','#078777')
      put('#113443','M12 33H18V39Q18 41 16 41H14Q12 41 12 39ZM30 33H36V39Q36 41 34 41H32Q30 41 30 39Z')
      put('#16485b','M7 18V23M41 18V23',3.6)
      put(wash('#fdffec','#a6f6dd',7,30),'M10 13Q10 7 17 7H31Q38 7 38 13V34Q38 38 34 38H14Q10 38 10 34Z')
      put('#147673','M19 10H29',2.5)
      put(wash('#326074','#10283f',13,14),'M13 16Q13 13 16 13H32Q35 13 35 16V24Q35 27 32 27H16Q13 27 13 24Z')
      put('#91e2ea50','M18 13H27L21 27H15Z')
      put('#30b9a9','M10 28H38V34H10Z')
      put('#fff8c0',circle(15,31,2)+circle(33,31,2))
      put('#1a7077','M21 35H27',1.9)
      break
    }
    case 'photo':{
      tile('#ced9e0','#566475')
      put(shade,'M7 18Q7 13 12 13H36Q41 13 41 18V34Q41 39 36 39H12Q7 39 7 34Z')
      put('#353d50','M10 15V11H16V15Z')
      put(wash('#ffffff','#d6dfe3',11,26),'M7 17Q7 12 12 12H18L20 9H29L31 12H36Q41 12 41 17V32Q41 37 36 37H12Q7 37 7 32Z')
      put('#2c394a','M7 20H41V33H7Z')
      put('#ff673c',circle(36,16,1.65))
      put('#253443',circle(24,25,12))
      put(enamel,circle(24,25,10.4))
      put('#0b263d',circle(24,25,8.3))
      put(wash('#4ec0d8','#423797',19,11),circle(24,25,5.8))
      put('#e2ffff',circle(21,22,2.2))
      put('#95dcff',circle(27,28,1))
      break
    }
    case 'album':{
      tile('#a7e5f7','#fff4bf')
      put('#fffceb','M4 19Q4 16 8 16Q11 9 15 16Q20 16 20 19Z')
      put(wash('#fff294','#ff962d',9,20),circle(30,19,10))
      put('#698f95','M0 31Q13 24 24 26Q34 23 48 20V48H0Z')
      put('#fffbe7','M0 24Q14 23 30 34L0 48ZM0 39Q18 35 30 27Q41 21 48 21V48H0Z')
      put(wash('#65c9ad','#207e75',25,21),'M0 26Q12 25 28 35L0 48ZM0 41Q18 37 30 29Q41 23 48 23V48H0Z')
      put('#125e59','M2 48Q32 41 48 29V48Z')
      break
    }
    case 'settings':{
      tile('#8199b6','#2f4258')
      for(let i=0;i<8;i++){
        const a=i*45
        put('#7993ad','M18 14L20 8H28L30 14Z',0,a)
        put('#eef9ff','M18 13L20 6H28L30 13Z',0,a)
      }
      put(wash('#fff','#a1bed2',9,31),circle(24,24,14.8))
      put('#55718d',circle(24,24,10.2))
      put('#99adc3',circle(24,24,8.8))
      put(wash('#2b435b','#7495b2',17,14),circle(24,24,7))
      put('#ffffff99','M15 16Q24 7 33 16',1.5)
      break
    }
    case 'help':{
      tile('#66b4ff','#454cbb')
      put('#22528d','M6 14Q14 9 24 14Q34 9 42 14V37Q35 34 24 39Q13 34 6 37Z')
      put(paper,'M6 12Q14 7 24 12Q34 7 42 12V34Q35 31 24 36Q13 31 6 34Z')
      put('#bfd8f3','M22 11L24 12L26 11V35L24 36L22 35Z')
      put('#2d57ad','M18 19C18 12 30 12 30 18Q30 21 26 22Q24 23 24 25',3.7)
      put('#2d57ad',circle(24,30,2.1))
      break
    }
    case 'phone':{
      tile('#80e896','#019673')
      put(paper,'M11 10L16 8Q18 7 20 12L22 17Q23 19 19 21C17 22 25 31 27 29L30 26Q31 25 34 27L40 30Q42 32 39 36L36 39C24 44 4 21 9 12Z')
      put('#ffffffbd','M28 8Q38 10 40 20M28 14Q33 15 34 20',2.3)
      break
    }
    case 'weather':{
      tile('#5392ff','#38d8ef')
      for(let i=0;i<8;i++)put('#fff5ae','M24 6V9',2.7,i*45)
      put(honey,circle(24,24,12))
      put('#4dbfe8','M13 40C4 40 3 28 12 28C15 16 30 18 31 29C44 26 45 40 36 40Z')
      put(paper,'M13 38C4 38 3 26 12 26C15 14 30 16 31 27C44 24 45 38 36 38Z')
      break
    }
    case 'wallpapers':{
      tile('#c080ec','#5a45a5')
      put('#ffe6b6',square(10,10,27,4),0,-17)
      put('#ffd6f4',square(11,11,27,4),0,8)
      put('#fff',square(11,13,27,4))
      put(wash('#6c93ef','#b7e5fe',15,23),square(13,15,23,2.7))
      put('#fff5a4',circle(29,22,3.9))
      put('#309899','M13 31L19 25L25 31L31 27L36 31V35Q36 38 33 38H16Q13 38 13 35Z')
      break
    }
    case 'mail':{
      tile('#68d5f7','#0151cb')
      put(shade,'M6 16Q6 12 10 12H38Q42 12 42 16V35Q42 39 38 39H10Q6 39 6 35Z')
      put(enamel,'M6 15Q6 11 10 11H38Q42 11 42 15V33Q42 37 38 37H10Q6 37 6 33Z')
      put('#e5f5ff','M7 35L22 21H26L41 35Q40 37 37 37H11Q8 37 7 35Z')
      put('#5597c7','M6 18L21 30Q24 32 27 30L42 18V14H6Z')
      put('#fff','M6 15Q6 11 10 11H38Q42 11 42 15L26 27Q24 29 22 27Z')
      break
    }
    case 'powers':{
      tile('#6c8aff','#272080')
      put(wash('#effaff','#87d6fc',6,34),'M7 12Q17 11 24 6Q31 11 41 12Q41 35 24 42Q7 35 7 12Z')
      put(wash('#343597','#5968ff',11,26),'M11 15Q18 14 24 10Q30 14 37 15Q37 31 24 38Q11 31 11 15Z')
      put(honey,'M28 12L15 26H23L20 36L34 21H26Z')
      break
    }
    case 'mods':{
      tile('#40dbbd','#006651')
      for(const [x,y] of [[8,8],[8,26],[26,26]]){
        put('#064e534d',square(x,y+2,14,4.25))
        put(wash('#ffffff','#cbfff2',y,15),square(x,y,14,4.25))
      }
      put('#0d715b','M27 17H39M33 11V23',5)
      put(wash('#fffbb5','#ffcb63',8,14),'M27 15H39M33 9V21',5)
      break
    }
    case 'library':{
      tile('#fec678','#d65b33')
      put('#a64823','M7 14H41V38Q33 36 24 40Q15 36 7 38Z')
      put('#ffd697','M6 12Q16 9 24 14Q32 9 42 12V36Q31 33 24 38Q17 33 6 36Z')
      put(wash('#ffffff','#fff1ce',10,27),'M8 10Q15 8 23 12V35Q17 31 8 32ZM40 10Q33 8 25 12V35Q31 31 40 32Z')
      put('#e88940','M30 10L35 9V22L32.5 20L30 22Z')
      put('#ebc598','M12 16Q16 16 19 17M12 21Q16 21 19 22M12 26Q16 26 19 27',1.4)
      break
    }
    case 'convoy':{
      tile('#afd95c','#28713c')
      put('#18382d','M10 14H35L32 36Q31 38 29 38H14Q12 38 12 36Z')
      put(wash('#efffbe','#9cce54',15,21),'M10 14H34L31 36H13Z')
      put('#78aa32','M10 15H34V19H11ZM15 21H18L19 32H16ZM22 21H25V32H22ZM29 21H32L30 32H27Z')
      put('#efffd8','M7 12Q7 10 9 10H16L18 7H26L28 10H35Q37 10 37 12V15H7Z')
      for(const x of [15,29]){
        put('#143532',circle(x,36,4.5))
        put('#ffe7a6',circle(x,36,2))
      }
      put('#74461487','M35 18H44L40 25H44L31 39L34 29H30Z')
      put(honey,'M34 16H43L39 23H43L30 37L33 27H29Z')
      break
    }
    case 'drop':{
      tile('#58c8f2','#135295')
      put('#d3f7ff4d','M-1 27Q3 24 7 30Q13 27 16 34H-1ZM34 37Q38 28 43 31Q45 26 49 27V37Z')
      put('#e4fbff','M7 21L22 36L16 21M41 21L26 36L32 21',1.55)
      put('#dd6021','M6 22C6 2 42 2 42 22Q37 18 32 22Q24 18 16 22Q11 18 6 22Z')
      put(wash('#fff9ec','#ffe1b6',7,15),'M6 21C6 1 42 1 42 21Q37 17 32 21Q24 17 16 21Q11 17 6 21Z')
      put(wash('#ffcb53','#ff6122',6,14),'M10 19Q13 7 24 6Q15 10 16 21Q14 19 10 19ZM19 20Q19 10 24 6Q29 10 29 20Q24 18 19 20ZM38 19Q35 7 24 6Q33 10 32 21Q34 19 38 19Z')
      put('#763928',square(18,31,12,2.6))
      put(honey,square(18,30,12,2.5))
      put('#fff1bd','M22 30H26V42H22Z')
      break
    }
    case 'sea':{
      tile('#52afd7','#063764')
      put('#e5fbff','M18 29V20H21V11H23V20H31V23H34V27H37V31Z')
      put('#ffe18a','M21 6H23V10H21ZM23 6H32L29 8L32 10H23Z')
      put('#d2eff8','M7 28V23H12V19H16V23H21V29ZM16 15H28V17H16Z')
      put('#0e4869','M9 25H17M23 22H29',1.7)
      put('#fff','M4 28H21L44 22L37 35L15 37Z')
      put(enamel,'M4 28L26 30L37 35L15 37Z')
      put('#42cbdc','M0 35Q6 31 12 35T24 35T36 35T48 35V48H0Z')
      put('#126699','M0 41Q6 37 12 41T24 41T36 41T48 41V48H0Z')
      put('#dffeff','M0 35Q6 31 12 35T24 35T36 35T48 35',1.6)
      break
    }
    case 'line':{
      tile('#677fe5','#1e2c76')
      put('#80d7ff','M2 39C21 46 38 32 38 11M10 48Q25 42 43 7',1.8)
      put('#7acfff','M7 24Q22 25 24 8L30 13L39 10L37 19L41 24Q26 26 22 42L16 33L6 35L10 30Z')
      put(paper,'M6 23Q21 24 24 6L29 12L40 8L35 18L40 23Q25 25 21 40L16 31L6 33L11 28Z')
      put('#2e52a6','M14 26L29 18L19 31Z')
      put('#c8fbff','M10 6L11 10L15 11L11 12L10 16L9 12L5 11L9 10Z')
      break
    }
    case 'bag':{
      tile('#ffa562','#bf452f')
      put('#703727','M18 14V10Q18 6 22 6H26Q30 6 30 10V14',3.5)
      put('#924126','M7 29Q7 25 12 25H36Q41 25 41 29V35Q41 38 38 38H10Q7 38 7 35Z')
      put(wash('#ffeb9a','#dd8038',10,31),'M11 23Q11 10 22 10H26Q37 10 37 23V36Q37 41 32 41H16Q11 41 11 36Z')
      put('#fff2b8','M14 21Q15 13 22 13H26Q33 13 34 21',1.6)
      put('#9d4c2c','M24 15L29 20L24 25L19 20ZM15 29Q15 27 18 27H30Q33 27 33 29V35Q33 37 30 37H18Q15 37 15 35Z')
      put('#fca54d','M15 30H33V35Q33 37 30 37H18Q15 37 15 35Z')
      put('#fff1a8','M29 30V33',2)
      break
    }
    default:return
  }
  // A restrained edge catches light in either the launcher or a light list.
  put(wash('#ffffff78','#001b372d'),face,1.8)
  cache.set(id,items)
  return items
}

let serial=0
export function appArt(id:string):string{
  const items=layers(id)
  if(!items)return ''
  const prefix='ws-art-'+(++serial)+'-'
  let defs='<clipPath id="'+prefix+'c"><path d="'+face+'"/></clipPath>',body=''
  items.forEach(({ink,d,width,angle},i)=>{
    let color:string
    if(typeof ink==='string')color=ink
    else{
      const key=prefix+i
      defs+='<linearGradient gradientUnits="userSpaceOnUse" id="'+key+'" x1="18" x2="30" y1="'+ink.y+'" y2="'+(ink.y+ink.h)+'">'+
        '<stop stop-color="'+ink.a+'"/><stop offset="1" stop-color="'+ink.b+'"/></linearGradient>'
      color='url(#'+key+')'
    }
    body+='<path d="'+d+'"'+(angle?' transform="rotate('+angle+' 24 24)"':'')+
      (width?' fill="none" stroke="'+color+'" stroke-width="'+width+'"':' fill="'+color+'"')+'/>'
  })
  return '<svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="none" xmlns="http://www.w3.org/2000/svg">'+
    '<defs>'+defs+'</defs><g clip-path="url(#'+prefix+'c)" stroke-linejoin="round" stroke-linecap="round">'+body+'</g></svg>'
}

export function paintArt(p:CanvasRenderingContext2D,id:string,x:number,y:number,size:number):boolean{
  const items=layers(id)
  if(!items)return false
  p.save()
  p.translate(x-size/2,y-size/2)
  p.scale(size/48,size/48)
  p.lineCap='round';p.lineJoin='round'
  p.clip(items[0].path??=new Path2D(face))
  for(const item of items){
    const {ink,width,angle}=item
    if(angle){p.save();p.translate(24,24);p.rotate(angle*Math.PI/180);p.translate(-24,-24)}
    let color:string|CanvasGradient
    if(typeof ink==='string')color=ink
    else{
      color=p.createLinearGradient(18,ink.y,30,ink.y+ink.h)
      color.addColorStop(0,ink.a);color.addColorStop(1,ink.b)
    }
    const path=item.path??=new Path2D(item.d)
    if(width){p.strokeStyle=color;p.lineWidth=width;p.stroke(path)}
    else{p.fillStyle=color;p.fill(path)}
    if(angle)p.restore()
  }
  p.restore()
  return true
}
