// SPDX-License-Identifier: MIT
// 临路一面朝 -Z。两类柜子的分格、灯条与操作面板按录像 88–91 s、111–112 s 绘制。
// 录像中不能辨认的厂牌与条码不作复制，屏幕采用无个人信息的示意界面。
const front = 354.28
const base = (ground,x) => ground(x,355.35)+.132

function room({T,box,rod,block,ground,night,sign,mesh}) {
  const y=base(ground,-610), z=355.05
  const brick=sign('southwest-room-brick',1536,912,(g,W,H)=>{
    g.fillStyle='#9c9c8e'
    g.fillRect(0,0,W,H)
    for(let r=0;r<H/16;r++){
      for(let k=-1;k<24;k++){
        const x=k*64+(r%2)*32
        const n=Math.round(Math.cos(14.35*r+47.23*k)*5+Math.sin(6.58*k+r)*4)
        g.fillStyle='rgb('+(87+n)+','+(90+n)+','+(83+n)+')'
        g.fillRect(x,r*16,62,14.4)
        g.fillStyle='rgba(30,27,19,.16)'
        g.fillRect(x,r*16,62,1.7)
      }
    }
    const shade=g.createLinearGradient(0,0,0,H)
    shade.addColorStop(0,'rgba(24,24,17,.5)')
    shade.addColorStop(.10,'rgba(24,24,17,0)')
    shade.addColorStop(.74,'rgba(54,43,28,0)')
    shade.addColorStop(1,'rgba(54,43,28,.38)')
    g.fillStyle=shade
    g.fillRect(0,0,W,H)
  },false,.014)

  // 靠树一侧后退，保留原来的树干及树池位置 (-611.2,357.2)。
  for(const [x,w,d] of [[-611.6,3.6,1.37],[-608.4,2.8,2.95]]){
    box(x,y+1.66,z+d/2,w,4.06,d,0x666b63)
    block(x,y+1.66,z+d/2,w,4.06,d)
    box(x,y+3.68,z+d/2,w+.033,.13,d+.14,0x474943)
    box(x,y+3.79,z+d/2,w+.048,.105,d+.20,0x999b8b)
    box(x,y+3.852,z+d/2,w+.06,.034,d+.21,0x65726d)
  }
  mesh(new T.PlaneGeometry(6.4,3.8),brick,-610.2,y+1.76,z-.004,Math.PI)
  box(-610.2,y+3.633,z-.071,6.47,.099,.16,0x79786b)
  box(-610.2,y+3.555,z-.042,6.42,.048,.11,0x45483f)
  box(-610.2,y+.043,z-.016,6.41,.084,.043,0x535145)

  // 三扇旧钢窗。蓝色顶光、磨砂下窗和横向防护筋分层。
  const cx=-607.95, low=y+1.25, width=1.58, h=1.89
  const frame=0x393632
  const glass=sign('southwest-room-glass',512,608,(g,W,H)=>{
    const c=g.createLinearGradient(0,0,0,H)
    c.addColorStop(0,night?'#95daff':'#abc9d8')
    c.addColorStop(.09,night?'#4681aa':'#789cb2')
    c.addColorStop(.35,night?'#2b4559':'#506877')
    c.addColorStop(.36,night?'#383b45':'#778389')
    c.addColorStop(1,night?'#77716e':'#a5a6a0')
    g.fillStyle=c;g.fillRect(0,0,W,H)
    for(let i=0;i<W;i++){
      g.fillStyle='rgba(230,249,255,'+(0.047+0.031*Math.cos(i*.17)+.013*Math.sin(i*.084))+')'
      g.fillRect(i,0,1,H)
    }
    for(let i=0;i<3;i++){
      const shade=g.createLinearGradient(i*W/3,0,(i+1)*W/3,0)
      shade.addColorStop(0,'rgba(10,14,24,.4)')
      shade.addColorStop(.14,'rgba(10,14,24,0)')
      shade.addColorStop(.83,'rgba(10,14,24,0)')
      shade.addColorStop(1,'rgba(10,14,24,.25)')
      g.fillStyle=shade;g.fillRect(i*W/3,0,W/3,H)
    }
  },false,night?.52:.045)
  mesh(new T.PlaneGeometry(width,h),glass,cx,low+h/2,z-.033,Math.PI)
  for(let i=0;i<=3;i++){
    box(cx+width*(i/3-.5),low+h/2,z-.047,.034,h+.034,.084,frame)
    box(cx,low+h*i/3,z-.047,width,.034,.082,frame)
  }
  for(let i=1;i<=3;i++)
    rod([cx-width/2,low+h*(2/3+i/12),z-.102],[cx+width/2,low+h*(2/3+i/12),z-.102],.008,frame,6)
  box(cx,low-.034,z-.074,width+.094,.059,.17,0x73736b)
  const pipe=0x96978b
  const feed=[[-611.21,y+3.61,354.93],[-611.21,y+3.23,354.91],[-611.12,y+3,354.89],
    [-610.70,y+2.5,354.9],[-610.55,y+1.98,354.87],[-610.55,y+1.53,354.87]]
  feed.slice(1).forEach((p,i)=>rod(feed[i],p,.014,pipe))
  box(-610.55,y+1.52,354.93,.14,.19,.18,0x838783)
  box(-610.55,y+1.52,354.821,.156,.2,.038,0xa8aea7)
}

function teal({T,box,rod,block,ground,night,sign,mesh}) {
  const z=front, shell=0xd7d8d0, inset=0x293c3a
  const status=new T.MeshStandardMaterial({color:0x58dfa5,emissive:0x15ff98,emissiveIntensity:night?2.8:.39})
  const lcd=sign('southwest-small-screen',256,144,(g,W,H)=>{
    g.fillStyle='#d3fbff';g.fillRect(0,0,W,H)
    g.fillStyle='#60c8ce';g.fillRect(0,0,W,24)
    g.fillStyle='#278fa6';g.fillRect(19,45,53,53);g.fillRect(86,48,149,6);g.fillRect(86,68,107,6)
    g.fillStyle='#92d9da';g.fillRect(86,90,147,5);g.fillRect(18,116,216,9)
  },false,night?1.64:.32)
  const graphic=sign('southwest-teal-mark',416,320,(g,W,H)=>{
    g.fillStyle='#328782';g.fillRect(0,0,W,H)
    g.fillStyle='#c3ded5';g.beginPath()
    g.moveTo(130,0);g.lineTo(208,81);g.lineTo(286,0);g.fill()
    g.fillStyle='#33817a';g.beginPath()
    g.arc(208,29,15,0,Math.PI*2);g.fill()
    g.strokeStyle='#a8cbc0';g.lineWidth=6;g.strokeRect(175,140,66,45)
    g.beginPath();g.moveTo(175,140);g.lineTo(208,157);g.lineTo(241,140);g.stroke()
    g.fillStyle='#d2e8df';g.font='bold 40px sans-serif';g.textAlign='center'
    g.fillText('智 能 柜',208,253)
    g.fillRect(116,276,184,4)
  },false,.024)
  const info=sign('southwest-teal-instructions',512,384,(g,W,H)=>{
    g.fillStyle='#e0e9e2';g.fillRect(0,0,W,H)
    g.fillStyle='#2e5755';g.fillRect(26,26,460,49);g.fillRect(26,302,460,46)
    g.fillStyle='#d6eeec';g.font='bold 33px sans-serif';g.textAlign='center'
    g.fillText('使用说明',256,62)
    g.fillStyle='#517576';g.font='27px sans-serif'
    g.fillText('请按屏幕提示操作',256,131)
    g.fillText('使用完毕请关好柜门',256,267)
    for(let i=0;i<3;i++){
      g.beginPath();g.arc(118+138*i,191,31,0,Math.PI*2);g.fill()
      g.fillStyle='#efeee6';g.fillText(String(i+1),118+138*i,201);g.fillStyle='#517576'
    }
  },false,.013)

  for(let i=0;i<5;i++){
    const x=-608.23-i*.517, y=base(ground,x)
    box(x,y+.90,z+.342,.486,1.614,.604,shell)
    block(x,y+.875,z+.321,.49,1.75,.65)
    for(const dx of [-.192,.192]) for(const dz of [.108,.56]){
      box(x+dx,y+.058,z+dz,.049,.116,.049,0x7b827f)
      box(x+dx,y+.014,z+dz,.055,.028,.054,0x303534)
    }
    box(x,y+.90,z+.042,.473,1.6,.03,inset)
    box(x,y+1.697,z+.327,.493,.042,.652,0xc3c7c1)
    box(x,y+1.59,z+.02,.489,.183,.069,0xa3a9a4)
    box(x,y+1.594,z-.023,.399,.137,.021,0x151c21)
    mesh(new T.PlaneGeometry(.147,.081),lcd,x+.079,y+1.594,z-.037,Math.PI)
    box(x-.121,y+1.594,z-.035,.074,.083,.012,0x323447)
    rod([x+.215,y+1.594,z-.013],[x+.215,y+1.594,z-.034],.018,status,10)
    for(let j=0;j<4;j++){
      const cy=y+1.322-j*.345
      box(x,cy,z+.012,.469,.337,.045,0x328782)
      if(j===0 && i%2){
        mesh(new T.PlaneGeometry(.414,.304),info,x,cy,z-.012,Math.PI)
      } else if(j===0 || j===2) {
        mesh(new T.PlaneGeometry(.401,.306),graphic,x,cy,z-.012,Math.PI)
      } else {
        box(x,cy+.142,z-.014,.109,.021,.009,0xb7d4c7)
        box(x,cy+.123,z-.014,.072,.017,.009,0xb7d4c7)
        box(x,cy+.107,z-.014,.036,.015,.009,0xb7d4c7)
      }
      box(x-.198,cy+.119,z-.014,.032,.009,.01,0x185e5e)
    }
    for(let j=0;j<7;j++)
      box(x+.245,y+1.28-j*.018,z+.35,.009,.006,.212,0x435657)
  }
}

function lime({T,box,rod,block,ground,night,sign,mesh}) {
  const cx=-624.86, z=front+.013, y=base(ground,cx)
  const frame=0x505756, border=0x28312b
  const lamp=new T.MeshStandardMaterial({color:0xfffef3,emissive:0xfff6dc,emissiveIntensity:night?2.15:.12})
  const blue=new T.MeshStandardMaterial({color:0x7cb1f5,emissive:0x345fff,emissiveIntensity:night?1.6:.26})
  const top=sign('southwest-lime-panel',416,132,(g,W,H)=>{
    g.fillStyle='#0daa47';g.fillRect(0,0,W,H)
    g.strokeStyle='#e1ffbd';g.lineWidth=8;g.strokeRect(32,38,70,54)
    g.beginPath();g.moveTo(32,38);g.lineTo(67,58);g.lineTo(102,38);g.stroke()
    g.fillStyle='#f3ffe8';g.font='bold 50px sans-serif';g.fillText('智能快递柜',126,86)
  },false,night?1.1:.12)
  const ui=sign('southwest-parcel-panel',360,624,(g,W,H)=>{
    g.fillStyle='#f9f9eb';g.fillRect(0,0,W,H)
    g.fillStyle='#88b82d';g.fillRect(0,0,W,67)
    g.textAlign='center';g.fillStyle='#fff';g.font='bold 34px sans-serif';g.fillText('快递服务',180,46)
    g.fillStyle='#537322';g.font='bold 30px sans-serif';g.fillText('请选择服务',180,151)
    for(const [i,text] of ['取件','寄件'].entries()){
      g.fillStyle=i===0?'#6aac32':'#f2ae31';g.fillRect(39,200+145*i,282,114)
      g.fillStyle='#fff';g.font='bold 44px sans-serif';g.fillText(text,180,272+145*i)
    }
    g.fillStyle='#6f8268';g.font='23px sans-serif';g.fillText('请留意柜门开启',180,549)
  },false,night?1.12:.13)
  const plates=[0xabcb45,0xadc943,0xb2ca4c,0xb4cf4e]
  const rows=[.246,.216,.146,.104,.104,.104,.104,.104,.104,.173,.211,.269]
  const height=rows.reduce((sum,v)=>sum+v,0), w=.765
  const head=height+.156
  box(cx,y+.072,z+.335,3.676,.14,.629,0xb4b7ad)
  box(cx,y+.025,z+.323,3.606,.047,.58,0x31352e)
  box(cx,y+head+.029,z+.323,3.711,.071,.728,frame)
  block(cx,y+head/2,z+.318,3.68,head+.088,.713)
  for(const side of [-1,1]){
    const x=cx+side*1.053
    box(x,y+.148+height/2,z+.335,1.545,height+.024,.636,frame)
    box(x,y+head-.023,z+.013,1.545,.091,.142,0x838878)
    box(x,y+head-.037,z-.067,1.526,.053,.027,lamp)
    for(let i=0;i<2;i++){
      const px=cx+side*(.673+i*w)
      let bottom=.144
      rows.forEach((h,j)=>{
        const py=y+bottom+h*.5
        box(px,py,z+.007,w-.011,h-.009,.045,plates[(i+j+2)%4])
        box(px,py+h*.5-.017,z-.018,.109,.013,.009,0x6c8631)
        box(px,py+h*.5-.024,z-.022,.078,.007,.009,border)
        box(px+side*.332,py,z-.018,.041,.016,.008,0xbecf7a)
        bottom+=h
      })
    }
  }
  // 中间的竖屏、读码器、指示条及检修门。
  box(cx,y+head*.5,z+.322,.557,head,.658,0x555d55)
  box(cx,y+head-.081,z-.018,.536,.184,.055,0x363e36)
  mesh(new T.PlaneGeometry(.5,.159),top,cx,y+head-.081,z-.048,Math.PI)
  box(cx,y+head-.594,z-.036,.459,.778,.067,0x212522)
  mesh(new T.PlaneGeometry(.388,.673),ui,cx,y+head-.594,z-.074,Math.PI)
  box(cx,y+head-1.087,z-.043,.311,.131,.114,border)
  box(cx,y+head-1.099,z-.106,.208,.065,.021,0x11161b)
  box(cx,y+head-1.061,z-.111,.102,.011,.017,blue)
  box(cx,y+.529,z-.013,.51,.754,.046,0x727b6e)
  for(let i=0;i<8;i++)box(cx,y+.246+.021*i,z-.04,.277,.008,.01,border)
  rod([cx-.199,y+.76,z-.032],[cx-.199,y+.76,z-.054],.018,0xb3aca0,10)
  // 电源明线与柜顶的白色短臂摄像机。
  const wire=[[-621.27,2.57,355.02],[-621.61,2.33,354.99],[-622.12,2.08,354.95],
    [-622.44,1.98,354.93],[-622.78,1.94,354.9],[-623.12,1.93,354.83]]
  wire.slice(1).forEach((p,i)=>{
    const [x1,h1,z1]=wire[i]
    rod([x1,y+h1,z1],[p[0],y+p[1],p[2]],.012,0xb5b5a7)
  })
  const x=cx-1.758
  rod([x,y+head,z+.16],[x,y+head+.188,z+.16],.025,0xc5c3ae)
  rod([x,y+head+.188,z+.16],[x,y+head+.188,z-.155],.025,0xc5c3ae)
  const pivot=new T.Vector3(x,y+head+.143,z-.155)
  const axis=new T.Vector3(.51,-.45,-.76).normalize()
  function cameraBody(lo,hi,r,mat){
    const p=pivot.clone().addScaledVector(axis,lo), q=pivot.clone().addScaledVector(axis,hi)
    rod(p.toArray(),q.toArray(),r,mat,12)
  }
  cameraBody(-.075,.091,.062,0xefeddb)
  cameraBody(.092,.103,.048,0x202327)
  cameraBody(.103,.114,.024,0x435566)
}

export function lockers(ctx) {
  room(ctx)
  teal(ctx)
  lime(ctx)
}
