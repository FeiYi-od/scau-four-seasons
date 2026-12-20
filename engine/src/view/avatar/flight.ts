// SPDX-License-Identifier: MIT
import {Tailor,type Point} from './geometry'

const hull=0xf3f0df,foam=0x99ded4,teal=0x078580,lagoon=0x09bdad,coal=0x102435,shadow=0x091824,slate=0x345362
const tang=0xff671c,sun=0xffad3f,metal=0xb7c9bf

/** The shell sits outside the measured hair volume. Lower the back rim and
 * leave a curved cut over both ears, with routed channels for the strap. */
export function shell(m:Tailor){
  m.loft([
    [.076,.108,.135,-.007],[.079,.113,.139,-.007],[.087,.115,.141,-.007],
    [.089,.115,.141,-.007],[.102,.115,.141,-.007],[.104,.115,.141,-.007],
    [.14,.111,.137,-.008],[.177,.102,.125,-.011],[.209,.078,.1,-.012],
    [.227,.051,.07,-.016],[.234,.027,.04,-.015],[.236,.007,.016,-.018]
  ],(i,t,p)=>i<3?coal:i<5?tang:(Math.abs(p.x)<.031&&Math.cos(t)<.64?teal:hull),40,.95,(p,i,t)=>{
    const front=Math.max(0,Math.cos(t)),back=Math.max(0,-Math.cos(t))
    const w=[1,1,1,1,1,1,.73,.44,.18][i]??0
    p.y+=w*(.053*front-.074*back-.023*Math.pow(Math.abs(Math.sin(t)),5))
    p.z-=w*front*.012
  })
  for(const s of [-1,1]){
    // Split padded earpieces and two strap runs secured under the jaw.
    m.cord([[s*.099,.034,.039],[s*.062,-.016,.003],[s*.047,-.037,-.025],
      [s*.027,-.049,-.05],[0,-.048,-.069]],[.008,.008,.009,.008,.008],coal,7)
    m.cord([[s*.092,.072,-.053],[s*.075,.021,-.036],[s*.048,-.038,-.023]],.0064,slate)
    m.oval([s*.096,.051,.016],[.018,.047,.042],coal,16,8)
    m.oval([s*.109,.055,.012],[.009,.036,.032],teal,16,8)
    m.cord([[s*.109,.056,.01],[s*.118,.056,.01],[s*.12,.056,.01]],[.019,.02,.018],hull,16)
    m.cord([[s*.12,.056,.01],[s*.122,.056,.01]],.01,tang,12)
    m.cord([[s*.106,.089,-.064],[s*.116,.092,-.019],[s*.112,.076,.053],[s*.085,.059,.101]],[.01,.012,.013,.009],coal,7)
    // Recessed longitudinal vents and a small reflective strip near the nape.
    for(const width of [.037,.062]){
      const f=width>.05?.018:0
      m.cord([[width*s,.195-f,-.105+f],[width*s,.216-f*.65,-.073],
        [width*s,.228-f*.69,-.019],[width*s,.217-f*.75,.037],[width*s,.189-f,.074-f*.3]],
        [.002,.005,.006,.005,.001],coal,7)
    }
    m.cord([[s*.024,.065,.132],[s*.057,.068,.115],[s*.083,.085,.095]],.0046,foam)
  }
  m.block([0,.044,.132],[.064,.027,.012],coal,.005)
  m.block([0,.044,.14],[.042,.009,.007],tang)
  // Elastomer bridge under the lens, following its double curvature.
  lens(m,true)
}

export function lens(m:Tailor,frame=false){
  const border=frame?.0055:0
  m.loft([
    [.037-border,.079+border,.003],[.041-border,.096+border,.005],[.052,.108+border,.007],
    [.076,.112+border,.008],[.106,.11+border,.008],[.121+border,.101+border,.007],
    [.127+border,.081+border,.004]
  ],(i,t,p)=>frame?coal:i===0?0x14354d:i===1?0x147274:i<3?0x328787:i===3?0x123d52:i===4?0x184869:0x6cc9cc,
  48,.89,(p,i)=>{
    const side=Math.abs(p.x/.112)
    p.z+=(frame?-.144:-.152)+.036*side**2+.052*side**4
    p.y+=((i===0?.021:i===1?.018:i===2?.012:i===3?.004:0)*Math.exp(-((p.x/.024)**2))+.013*side*side)
  })
}

function webbing(m:Tailor,s:number){
  for(const [y,z] of [[.167,.152],[.205,.152]])m.block([s*.105,y,z],[.035,.011,.008],tang)
  m.block([s*.084,.091,-.126],[.056,.043,.025],shadow,.005)
  m.block([s*.084,.095,-.141],[.043,.024,.008],metal,.004)
  m.block([s*.084,.095,-.147],[.036,.011,.006],teal)
  m.block([s*.099,.2,-.107],[.041,.014,.01],tang)
  m.block([s*.099,.187,-.113],[.041,.006,.01],sun)
}

function loop(m:Tailor,p:Point,r:number,gauge:number,c:number,a=0,sweep=2*Math.PI){
  const dots:Point[]=[]
  for(let i=0;i<=32;i++){
    const t=a+sweep*i/32
    dots.push([p[0]+r*Math.sin(t),p[1]+r*Math.cos(t),p[2]])
  }
  m.cord(dots,gauge,c,6)
}

export function winch(m:Tailor){
  for(const s of [-1,1])webbing(m,s)
  m.cord([[-.085,.119,-.128],[0,.119,-.134],[.085,.119,-.128]],.008,coal,6)
  m.block([0,.119,-.135],[.048,.035,.026],coal,.006)
  m.block([0,.119,-.151],[.027,.021,.01],tang)
  // A captive spool rides across the scapulae, clear of the spine hinge.
  m.loft([[-.011,.041,.023,.158],[.014,.097,.031,.161],[.102,.126,.04,.165],[.162,.121,.038,.167],
    [.223,.085,.031,.162],[.242,.044,.021,.16]],coal,18,.53)
  const y=.115
  m.cord([[0,y,.173],[0,y,.202],[0,y,.209],[0,y,.216]],[.106,.119,.117,.112],i=>i<2?teal:slate,32)
  m.cord([[0,y,.21],[0,y,.245]],.102,tang,36)
  for(let i=0;i<4;i++)loop(m,[0,y,.215+i*.008],.101,.0046,i%2?sun:tang)
  m.cord([[0,y,.238],[0,y,.243],[0,y,.253],[0,y,.257]],[.101,.107,.105,.1],i=>i>=2?coal:shadow,32)
  loop(m,[0,y,.258],.092,.006,hull)
  for(let k=0;k<3;k++){
    const start=k*Math.PI*2/3+.19
    loop(m,[0,y,.26],.069,.011,k?teal:tang,start,1.67)
    const x=Math.sin(start),z=Math.cos(start)
    m.cord([[x*.037,y+z*.037,.264],[x*.052,y+z*.052,.264],[x*.074,y+z*.074,.26]],[.012,.009,.007],hull,6)
  }
  m.cord([[0,y,.251],[0,y,.269],[0,y,.271]],[.046,.041,.036],i=>i===2?lagoon:teal,24)
  m.cord([[0,y,.266],[0,y,.275]],.022,coal,16)
  m.cord([[0,y,.272],[0,y,.277]],.013,metal,6)
  m.cord([[.076,.033,.222],[.114,.043,.209],[.126,.116,.19],[.114,.224,.178],[.099,.281,.135]],
    [.004,.005,.005,.005,.003],tang,8)
}

export function webBelt(m:Tailor){
  m.loft([[.016,.177,.143,.003],[.021,.19,.156,.003],[.029,.19,.156,.003],[.066,.19,.156,.003],
    [.074,.188,.154,.003],[.081,.177,.144,.003]],i=>i<2?shadow:i<4?coal:slate,28,.79)
  m.block([0,.046,-.153],[.079,.048,.02],shadow,.007)
  m.block([-.011,.046,-.165],[.029,.034,.01],tang)
  m.block([.016,.046,-.165],[.012,.035,.01],metal)
  for(const s of [-1,1]){
    m.block([s*.117,.046,-.133],[.036,.062,.014],slate)
    m.cord([[s*.125,.047,-.142],[s*.144,.038,-.136],[s*.156,-.008,-.134],
      [s*.151,-.021,-.138],[s*.135,-.023,-.14],[s*.121,.024,-.142],[s*.125,.047,-.142]],.0046,s>0?tang:metal)
    m.cord([[s*.139,.044,-.14],[s*.15,.017,-.14]],.0065,coal)
  }
}

export function guard(m:Tailor){
  m.loft([[-.1,.036,.021,-.063],[-.056,.059,.028,-.065],[.005,.064,.03,-.069],
    [.057,.057,.032,-.061],[.067,.043,.018,-.067]],coal,14,.64)
  m.loft([[-.079,.024,.008,-.081],[-.045,.043,.015,-.084],[.007,.054,.019,-.088],
    [.043,.047,.012,-.086],[.05,.039,.007,-.084]],i=>i<3?slate:teal,14,.65)
  m.block([0,.019,-.103],[.046,.009,.004],sun)
}

export function launcher(m:Tailor){
  m.loft([[-.22,.041,.042],[-.214,.05,.05],[-.192,.052,.052],[-.184,.052,.053],
    [-.129,.055,.057],[-.116,.059,.06],[-.099,.06,.06],[-.094,.049,.05]],
    i=>i===1||i===6?tang:i<4?coal:slate,20)
  m.loft([[-.214,.019,.025,-.006,.052],[-.207,.024,.033,-.006,.054],
    [-.155,.027,.037,-.006,.054],[-.114,.026,.034,-.006,.055],[-.087,.019,.022,-.007,.053],
    [-.083,.013,.014,-.006,.052]],i=>i===1?coal:i===2?teal:hull,14,.59)
  m.block([.077,-.158,-.006],[.018,.092,.035],coal,.006)
  m.block([.087,-.169,-.006],[.006,.051,.009],lagoon)
  m.block([.087,-.122,-.006],[.006,.012,.017],tang)
  for(const s of [-1,1])m.cord([[.065,-.201,-.006+s*.022],[.073,-.155,-.006+s*.026],[.065,-.104,-.006+s*.021]],.0026,slate)
  // Outlet centre = sleeveR [0.059,-0.230,-0.006], local direction -Y.
  m.cord([[.059,-.2,-.006],[.059,-.218,-.006],[.059,-.224,-.006],[.059,-.229,-.006]],
    [.013,.014,.017,.016],i=>i<2?coal:tang,16)
  m.cord([[.059,-.228,-.006],[.059,-.23,-.006]],.01,shadow,16)
}
