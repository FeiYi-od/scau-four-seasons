// SPDX-License-Identifier: MIT
import {foliage} from './foliage.mjs'
import {planSurface} from './campusPlan.mjs'
// 西南门 · 现有门柱、花坛、西岗亭、蒲葵和校门路面均沿用原场景。
// 局部坐标取自 src/campus/entrance.py；u 向东，v 沿粤汉路向北。
import {gateYaw,c,s,gate,width,outer,start,end,pavement} from './footway.mjs'
const sideYaw = gateYaw - Math.PI / 2
const bronze = 0x77513b, iron = 0x353337, stone = 0xe4d2bf
import {printRow,brush,fireSign,grain} from './lettering.mjs'

function paint(T, w, h, draw, options = {}) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const a = cv.getContext('2d')
  a.textAlign = 'center'
  a.textBaseline = 'middle'
  draw(a, w, h)
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  // 给檐下的反光牌补少量环境光，沿用原图的黑色字迹。
  const { fill = 0, ...surface } = options
  return new T.MeshStandardMaterial({
    map, ...surface, ...(fill ? {emissiveMap:map,emissive:0xffffff,emissiveIntensity:fill} : {})
  })
}

// 正面朝 +Z，正深度向外。竖向薄片单面，侧面由金属包边承接。
function facade({ T, root, box, rod, block }, [x,z], y, yaw) {
  const dx = Math.cos(yaw), dz = Math.sin(yaw)
  const at = (u, h, p) => [x + dx*u + dz*p, y + h, z - dz*u + dx*p]
  return {
    at,
    slab: (u,h,p,w,b,d,tint) => box(...at(u,h,p),w,b,d,tint,yaw),
    solid: (u,h,p,w,b,d) => block(...at(u,h,p),w,b,d,yaw),
    pipe: (a,b,r,color,n) => rod(at(...a),at(...b),r,color,n),
    face(u,h,p,w,b,mat) {
      const plane = new T.Mesh(new T.PlaneGeometry(w,b), mat)
      plane.rotation.y = yaw
      plane.position.set(...at(u,h,p))
      root.add(plane)
    }
  }
}

function brass(a,width,height) {
  a.scale(2,2)
  const w=width/2,h=height/2
  const g = a.createLinearGradient(0,0,w,h*.3)
  ;['#a7874a','#f4cd6f','#ffeb9e','#d0b06b','#e8cf83','#b29351'].forEach((col,i) => g.addColorStop(i/5, col))
  a.fillStyle = g
  a.fillRect(0,0,w,h)
  a.strokeStyle='#58340e88';a.lineWidth=2;a.strokeRect(5,5,w-10,h-10)
  for(let j=0;j<h;j++){
    a.fillStyle=j%7<3?'#fffddd16':'#5733060c'
    a.fillRect(0,j,w,.6)
  }
  a.translate(w/2,h*.591)
  a.fillStyle = a.strokeStyle = '#261e17'
  a.font = 'bold 86px ' + brush
  Array.from('华南农业大学保卫处').forEach((ch,i) => {
    a.save()
    a.rotate((i-4)*.301)
    a.fillText(ch,0,-327)
    a.restore()
  })
  a.lineWidth = 4
  for (const r of [84,76]) {
    a.beginPath()
    a.arc(0,0,r,0,Math.PI*2)
    a.stroke()
  }
  for (const side of [-1,1]) {
    a.beginPath()
    a.moveTo(0,-50)
    a.lineTo(side*43,-32)
    a.quadraticCurveTo(side*43,27,0,49)
    a.stroke()
  }
  printRow(a,'校卫队',0,144,355,71,{face:brush,spacing:.42,weight:700})
  a.font = 'bold 38px Georgia,serif'
  a.fillText('School Guard',0,211)
  grain(a,width,height,11)
}

// 227–230s，横批和反光遮住的联字待正面照片核校。
function scroll(T,text,vertical) {
  const unit=432,n=text.length
  return paint(T,vertical?unit:unit*n,vertical?unit*n:unit,(a,w,h)=>{
    const silk=a.createLinearGradient(0,0,vertical?w:w*.105,h)
    ;['#85101c','#bd1620','#a00d19','#bf1c24','#8e0c18'].forEach((c,i)=>silk.addColorStop(i/4,c))
    a.fillStyle=silk;a.fillRect(0,0,w,h)
    a.lineWidth=3;a.strokeStyle='#ecad5990'
    for(const r of [9,17])a.strokeRect(r,r,w-2*r,h-2*r)
    for(let i=0;i<n;i++){
      a.save()
      a.translate(vertical?unit/2:unit*(i+.5),vertical?unit*(i+.5):unit/2)
      // Gilt peony roundels printed behind the calligraphy on the red paper.
      const foil=a.createRadialGradient(-67,-48,8,0,0,178)
      ;['#ffe099dc','#da893498','#f6c76da8','#dd8c3c92'].forEach((col,k)=>foil.addColorStop(k/3,col))
      a.strokeStyle=foil;a.fillStyle=foil
      for(let j=0;j<16;j++){
        a.rotate(Math.PI/8)
        a.beginPath();a.moveTo(0,-81)
        a.bezierCurveTo(-69,-152,-2,-198,18,-152)
        a.bezierCurveTo(45,-177,47,-106,0,-81)
        a.fill()
        a.strokeStyle='#9b201c9d';a.lineWidth=4
        a.beginPath();a.moveTo(0,-82);a.quadraticCurveTo(-27,-127,2,-151);a.stroke()
      }
      a.strokeStyle=foil;a.lineWidth=6
      for(const r of [86,95,177]){a.beginPath();a.arc(0,0,r,0,Math.PI*2);a.stroke()}
      a.fillStyle='#1f1310';a.strokeStyle='#ffc879a8';a.lineWidth=7
      a.shadowBlur=5;a.shadowOffsetY=3;a.shadowColor='#350200bb'
      printRow(a,text[i],0,0,331,313,{face:brush,weight:700,outline:true})
      a.restore()
    }
    grain(a,w,h,16)
  },{fill:.12,roughness:.54})
}

function guard(ctx) {
  const { T, night } = ctx
  // 东侧校卫队独立于西侧值班室，南墙避开两页校徽石。
  const { slab,solid,pipe,face } = facade(ctx,gate(8.11,4.8),-5.69,sideYaw)
  slab(0,1.46,-1.79,5.04,3.32,3.5,0xbba692)
  solid(0,1.46,-1.77,5.04,3.32,3.54)
  for (let j=0;j<8;j++)
    for (let i=-3;i<=3;i++)
      slab(i*.72,j*.40+.17,-.021,.717,.397,.042,[stone,0xe0cfbb,0xe5d5c3,0xe3d3c2][(i+j+3)%4])
  slab(0,.035,-.005,5.07,.16,.035,0x736763)
  slab(0,3.14,-1.64,5.4,.2,4.08,0xe8e0d4)
  slab(0,3.26,-1.64,5.46,.081,4.14,0x898582)
  slab(0,3.08,.39,5.42,.083,.05,0x9d8b7f)
  slab(0,.009,.218,2.46,.056,.47,0x8a8582)
  slab(0,1.375,.036,1.91,2.72,.074,0x37271f)
  slab(0,1.362,.076,1.825,2.626,.018,bronze)
  const door = paint(T,512,1024,(a,w,h)=>{
    const grad = a.createLinearGradient(0,0,w*.24,h)
    ;['#594a38','#c1ac80','#998863','#706e68','#61554b','#554637'].forEach((col,i)=>grad.addColorStop(i/5,col))
    a.fillStyle = grad
    a.fillRect(0,0,w,h)
    for (let i=0;i<w;i+=8) {
      a.fillStyle = '#ffebc238'
      a.fillRect(i,0,2,h)
      a.fillStyle = '#241c1a35'
      a.fillRect(i+2,0,3,h)
    }
  },{metalness:.22,roughness:.43,fill:.079})
  for (const sign of [-1,1]) {
    slab(sign*.435,1.117,.093,.863,2.06,.024,0x483524)
    face(sign*.435,1.166,.106,.8,1.865,door)
    slab(sign*.435,.15,.112,.84,.165,.03,0x60412e)
    for (const k of [-1,0,1]) slab(sign*.435+k*.217,1.166,.117,.016,1.87,.021,0xb39669)
    for (const h of [.99,1.29]) pipe([sign*.087,h,.10],[sign*.087,h,.198],.014,iron)
    pipe([sign*.087,.985,.198],[sign*.087,1.295,.198],.018,iron,12)
    for (const h of [.44,1.98]) slab(sign*.87,h,.12,.026,.126,.038,0xba935a)
    slab(sign*1.198,1.34,.031,.322,2.114,.065,0x522d23)
    face(sign*1.198,1.34,.066,.287,2.068,scroll(T,sign===-1 ? '警卫持戈秩序安' : '校园迎春生气暖',true))
    slab(sign*.738,2.373,.103,.275,.353,.038,0x3a302b)
    for (let i=-2;i<=2;i++) slab(sign*.738+.054*i,2.373,.136,.017,.34,.027,0xb28d5c)
    for (let i=-1;i<=1;i++) slab(sign*.738,2.373+.103*i,.154,.275,.015,.017,0xad8d65)
  }
  slab(0,2.376,.116,1.162,.37,.077,0x442c1e)
  face(0,2.376,.156,1.125,.32,scroll(T,'执勤守卫',false))
  slab(-1.895,1.918,.029,.809,.54,.057,0x8e713c)
  face(-1.895,1.918,.061,.799,.53,paint(T,2048,1344,brass,{roughness:.32,metalness:.23,fill:.24}))
  slab(0,3.023,.202,.82,.042,.12,0x55504c)
  slab(0,2.99,.202,.77,.035,.09,night ? new T.MeshBasicMaterial({color:0xffedbb}) : 0xf6ead3)

  const north = facade(ctx,gate(9.88,7.33),-5.69,gateYaw+Math.PI)
  north.slab(-1.38,2.33,.089,.446,.508,.201,0xc7c6ba)
  north.slab(-1.38,2.33,.194,.403,.471,.024,0xe3dfd1)
  north.pipe([-1.246,2.329,.212],[-1.246,2.421,.212],.014,iron)
  north.pipe([1.58,-.04,.1],[1.58,3.08,.1],.048,0xddd9cc,10)
}

function westBooth(ctx) {
  // 217s，保留原亭体和玻璃；东侧补装百叶门和三扇格窗，北面加檐下监控。
  const east = facade(ctx,gate(-6.34,4.34),-5.58,gateYaw+Math.PI/2)
  const slab = (x, ...args) => east.slab(-x, ...args)
  const pipe = ([a,b,d],[e,f,g],...rest) => east.pipe([-a,b,d],[-e,f,g],...rest)
  slab(.16,1.41,0,5.03,2.9,.042,0xe5d9c9)
  slab(.16,.082,.023,5.05,.169,.057,0x8a817a)
  slab(1.38,1.127,.045,.969,2.254,.086,0x615950)
  slab(1.38,1.137,.091,.86,2.156,.024,0xb5b0a3)
  for (const offset of [.248,1.49])
    for (let j=0;j<9;j++) slab(1.38,offset+j*.053,.107,.727,.038,.035,0x908e87)
  pipe([1.065,1.02,.152],[1.065,1.18,.152],.021,iron)
  slab(1.065,1.095,.117,.057,.199,.066,iron)
  slab(-.927,1.58,.04,1.88,1.59,.06,0x483b32)
  for (let i=0;i<3;i++) {
    const x = -.927+.611*(i-1)
    slab(x,1.8,.079,.568,1.051,.026,0x899a9b)
    slab(x,1.034,.079,.568,.39,.026,0x566b71)
    for (let j=0;j<3;j++) pipe([x+(j-1)*.155,.798,.118],[x+(j-1)*.155,1.248,.118],.009,iron)
  }
  slab(-.927,.762,.117,2,.065,.24,0xbdb7ac)
  slab(-.927,1.238,.103,1.88,.045,.055,iron)
  pipe([-2.25,-.06,.108],[-2.25,2.896,.108],.045,0xd5d4cc)
  for (let j=0;j<4;j++) slab(-2.25,.29+j*.754,.077,.156,.045,.164,0x94908a)
  pipe([-1.954,2.72,.03],[-1.954,2.72,.383],.024,iron)
  pipe([-1.954,2.72,.383],[-2.18,2.599,.519],.083,0xe2ded0)
  pipe([-2.18,2.599,.519],[-2.20,2.588,.531],.062,iron)
  const back = facade(ctx,gate(-10.27,4.43),-5.65,sideYaw)
  back.slab(-1.33,1.444,.118,.97,.66,.29,0xe4dece)
  back.slab(-1.33,1.444,.266,.876,.544,.024,0x646666)
  for(let j=0;j<13;j++) back.slab(-1.33,1.2+j*.041,.282,.88,.023,.024,0xc7c4ba)
  back.pipe([-.708,.09,.062],[-.708,1.56,.062],.039,0xcaba9f)
  back.pipe([-.708,1.56,.062],[-.965,1.56,.159],.039,0xcaba9f)
}

function walk(ctx) {
  const { T, root, rod, box } = ctx
  const brick = paint(T,1024,1024,(a,w,h)=>{
    a.fillStyle = '#736457'
    a.fillRect(0,0,w,h)
    const colors = ['#a97763','#a86652','#b9765d','#a26354','#b27c69','#b5755b']
    for (let i=0; i<16; i++) for (let j=0; j<16; j++) {
      const x = i*64, z = j*64, lattice = i%8===0 || j%8===0
      a.fillStyle = lattice ? (i*j%3 ? '#b5afa2' : '#c0b9ad') : colors[(i*i+3*j+i*j+7*j*j)%6]
      a.fillRect(x+1,z+1,62,62)
      a.strokeStyle = '#ffffff28'
      a.lineWidth = 1
      a.strokeRect(x+2,z+2,59,59)
    }
    const im = a.getImageData(0,0,w,h)
    for (let i=0;i<w*h;i++) {
      const noise = (Math.imul(i,2654435761)>>>27)-16
      for (let k=0;k<3;k++) im.data[4*i+k]+=noise
    }
    a.putImageData(im,0,0)
  },{roughness:.87})
  const pavers = paint(T,512,512,(a,w,h)=>{
    a.fillStyle="#807c76"
    a.fillRect(0,0,w,h)
    for(let i=0;i<4;i++) for(let j=0;j<8;j++) {
      a.fillStyle=["#b0ada8","#b4b0ac","#b3b0ac"][(i*j+2*i+j)%3]
      a.fillRect(128*i+1,64*j+1,126,62)
    }
  })
  const tactile = paint(T,256,256,(a,w,h)=>{
    a.fillStyle='#9a753d'
    a.fillRect(0,0,w,h)
    a.fillStyle='#dbb863'
    a.fillRect(2,2,252,252)
    for (let i=0;i<4;i++) {
      a.fillStyle='#ae8b43'
      a.fillRect(22+64*i,14,25,233)
      a.fillStyle='#f3cd75'
      a.fillRect(19+64*i,9,24,233)
    }
  },{roughness:.88})
  // 原有门页和花钵收窄了人行道，留出门柱和根部的空间。
  function ribbon(lo,hi,material,repeat,lift,from=start,to=end) {
    const xyz=[], uv=[], idx=[]
    const n=Math.ceil((to-from)/.25)
    for (let i=0;i<=n;i++) {
      const z=from+(to-from)*i/n
      for (const d of [lo(z),hi(z)]) {
        const [x,y] = pavement(z,d)
        xyz.push(x,y+lift,z)
        uv.push((d-4.8)/repeat,z/repeat)
      }
      const j=2*i
      if (i) idx.push(j-2,j,j-1, j-1,j,j+1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx)
    g.computeVertexNormals()
    root.add(new T.Mesh(g,material))
  }
  ribbon(width,outer,brick,2.56,0,start,477.6)
  ribbon(width,outer,pavers,2.32,0,477.6,end)
  ribbon(()=>5.244,()=>5.594,tactile,.35,.008)
  for(let z=start+.25;z<end;z+=.5) {
    const [x,y]=pavement(z,5.419)
    const yaw=z<427 ? .0493 : z<469 ? .166 : gateYaw
    if(z<445 || z>448) for(let j=-1.5;j<2;j++)
      box(x+j*.087,y+.01,z-j*.087*Math.sin(yaw),.031,.012,.464,0xeec774,yaw)
    if(z<485) for(const d of [width(z)-.051,outer(z)+.052]) {
      const [xx,yy]=pavement(z,d)
      box(xx,yy-.128,z,.112,.265,.498,0xb6afa1,yaw)
    }
  }
  // 保留主仓蒲葵，按景观脚本的固定随机种子定位其涂白部分。
  for (const [u,v] of [[-6.592,9.28],[6.606,9.28],[-6.596,13.52],[6.561,13.52],[-6.661,17.76],[6.671,17.76]]) {
    const [x,z]=gate(u,v), y=u>0 ? pavement(z,u)[1] : -5.599-(v-9.28)*.004
    rod([x,y-.21,z],[x,y+.91,z],.242,0xdddcc8,16)
    rod([x,y+.91,z],[x,y+.936,z],.243,0xe6e4d3,16)
    rod([x,y-.056,z],[x,y+.029,z],.559,0x584b39,24)
    for (let k=0;k<16;k++) {
      const a=k*Math.PI/8
      box(x+.555*Math.sin(a),y+.032,z+.555*Math.cos(a),.216,.079,.093,0x9e9384,a)
    }
  }
  for (const [x,z] of [[-688.2,418],[-687.4,423.4],[-686.6,428],[-685.6,432.9],[-685.1,437.7],
    [-683.9,442.8],[-683.1,447.4],[-682.6,452.5],[-681.7,457.2],[-680.6,462.5],[-679.8,467.4]]) {
    const y=pavement(z,6.56)[1], a=z<427 ? .0493 : .166
    const f=facade(ctx,[x,z],y,a)
    f.slab(0,.013,0,1.01,.048,1.01,0x504435)
    for(const side of [-1,1]) {
      f.slab(0,.038,side*.524,1.13,.063,.079,0xa59b8f)
      f.slab(side*.524,.038,0,.079,.063,.963,0xa59b8f)
    }
  }
}

// Steel frame with a recessed printed sheet, rubber seal and granite base.
function signs(ctx) {
  const {T}=ctx
  const board=facade(ctx,[-686.53,409.31],-5.62,-1.5215)
  const trim=new T.MeshStandardMaterial({color:0x463c34,roughness:.42,metalness:.49})
  const lip=new T.MeshStandardMaterial({color:0x807466,roughness:.37,metalness:.42})
  const granite=paint(T,1536,204,(g,w,h)=>{
    let seed=6507
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const im=g.createImageData(w,h)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=(j*w+i)*4
      const v=135+9*Math.sin(.009*i+.011*j+1.7*Math.sin(.04*j+.04*i))+4*Math.sin(.14*i+.12*j)
        -27*Math.exp(-j/16)-20*Math.pow(j/h,3)+(rnd()-.5)*51+(rnd()<.047?-43:0)
      im.data.set([v+9,v+1,v-8,255],k)
    }
    g.putImageData(im,0,0)
    g.fillStyle='#47403887'
    for(let i=1;i<5;i++)g.fillRect(w*i/5,0,2.4,h)
  },{roughness:.88})
  board.solid(0,1,0,3.56,2,.21)
  board.slab(0,.208,0,3.68,.524,.46,0x968878)
  board.face(0,.22,.231,3.675,.468,granite)
  board.slab(0,.46,0,3.736,.068,.505,0x716357)
  board.slab(0,.482,0,3.743,.029,.511,0x9e907f)
  board.slab(0,1.393,0,3.597,1.84,.122,trim)
  board.slab(0,1.393,.061,3.521,1.766,.011,0x202423)
  board.face(0,1.393,.067,3.49,1.745,planSurface(T,ctx.high))
  for (const s of [-1,1]) {
    board.slab(s*1.779,1.393,.071,.041,1.834,.041,trim)
    board.slab(0,1.393+s*.898,.071,3.548,.04,.041,trim)
    board.slab(s*1.756,1.393,.08,.003,1.759,.008,lip)
    board.slab(0,1.393+s*.879,.081,3.518,.004,.01,lip)
    for(const k of [-1,0,1]){
      board.pipe([s*1.779,1.393+k*.863,.088],[s*1.779,1.393+k*.863,.097],.0078,lip,12)
      board.slab(s*1.779,1.393+k*.863,.097,.01,.002,.001,0x252727)
    }
  }

  const fire=facade(ctx,[-686.89,403.68],-5.62,-2.09)
  fire.solid(0,.92,0,.86,1.953,.088)
  for(const side of [-1,1]) fire.pipe([side*.287,-.12,-.046],[side*.287,1.885,-.046],.029,iron)
  fire.slab(0,1.378,0,.899,1.158,.054,0x4b6068)
  fire.face(0,1.378,.03,.895,1.154,paint(T,1260,1620,(g,w,h)=>fireSign(g,w,h,true)))
}

// 219–221s，门房旁支路。道闸仅横跨棚前支路，保留粤汉路通行。
function shelter(ctx) {
  const {T,root,label}=ctx
  const arm=facade(ctx,gate(8.45,11.54),-5.75,sideYaw)
  const white=0xe8e5dc
  arm.slab(1.98,.556,0,.352,1.177,.394,0xbcbeb8)
  arm.slab(1.98,1.063,0,.364,.229,.405,0x4e5257)
  arm.solid(1.98,.566,0,.373,1.21,.41)
  arm.slab(.055,.986,.223,3.912,.117,.066,white)
  arm.solid(.055,.986,.223,3.912,.113,.074)
  for(let i=-4;i<=4;i++) arm.slab(i*.432,.986,.225,.208,.082,.076,0xc32e2f)
  arm.pipe([1.976,.986,.218],[1.976,.986,.296],.079,iron,12)
  arm.pipe([-1.86,-.122,.215],[-1.86,.942,.215],.037,iron)
  const stand=facade(ctx,gate(13.91,11.535),-5.82,sideYaw)
  const navy=0x1c354d,steel=0xb5b6ad
  for(const i of [-1,1]) {
    stand.slab(0,2.21,i*2.047,4.82,.25,.027,navy)
    stand.slab(2.4*i,2.21,0,.027,.25,4.104,navy)
    for(const j of [-1,1]) {
      stand.slab(i*2.36,1.116,j*2.013,.054,2.418,.054,steel)
      stand.slab(i*2.36,.034,j*2.013,.161,.083,.161,iron)
      stand.solid(i*2.36,1.12,j*2.013,.081,2.42,.081)
      stand.pipe([i*2.36,2.324,j*2.013],[i*.6,3.14,0],.022,steel)
      stand.pipe([i*2.36,1.79,j*2.013],[i*2.36,2.237,j*1.458],.016,steel)
      stand.pipe([i*2.36,1.79,j*2.013],[i*1.81,2.237,j*2.013],.016,steel)
    }
    stand.pipe([i*2.357,2.21,-2.023],[i*2.357,2.21,2.023],.024,steel)
    stand.pipe([-2.36,2.21,i*2.023],[2.36,2.21,i*2.023],.024,steel)
  }
  label('华 南 农 业 大 学 保 卫 处',...stand.at(0,2.212,2.064),2.223,.189,sideYaw,{fg:'#e7e8e0'})
  const roof=new T.BufferGeometry()
  const at=stand.at
  const corners=[at(-2.42,2.33,-2.07),at(-2.42,2.33,2.07),at(2.42,2.33,2.07),at(2.42,2.33,-2.07)]
  const a=at(-.6,3.15,0),b=at(.6,3.15,0)
  const [p,q,r,t]=corners
  roof.setAttribute('position',new T.Float32BufferAttribute([p,q,a,q,r,b,q,b,a,r,t,b,t,p,a,t,a,b].flat(),3))
  roof.computeVertexNormals()
  root.add(new T.Mesh(roof,new T.MeshStandardMaterial({color:0x203e57,side:T.DoubleSide,roughness:.87})))
}

function lane(ctx) {
  const {T,root,rod}=ctx
  const xyz=[]
  function mark(u,v) {
    const [x,z]=gate(u,v)
    const y=-5.685-u*.0022-Math.max(0,v)*.00555
    xyz.push(x,y,z)
  }
  for(const sign of [-1,1]) {
    const cabinet=facade(ctx,gate(sign*6.48,-6.261),sign>0 ? -5.63 : -5.57,gateYaw+Math.PI)
    cabinet.slab(0,1.033,0,.757,2.076,.575,0xdcd9ce)
    cabinet.slab(0,1.077,.289,.715,1.931,.026,0xede9de)
    cabinet.slab(0,2.117,0,.806,.094,.612,0xcdcabe)
    cabinet.solid(0,1.065,0,.748,2.131,.601)
    cabinet.slab(-.262,1.053,.317,.027,.147,.044,iron)
    for(let i=0;i<7;i++) cabinet.slab(0,.246+i*.035,.318,.446,.015,.029,0xb4b5af)
    const point=(x,z)=>mark(sign*(2.04+x),sign*z-1.94)
    point(-.449,.464); point(0,1.678); point(.449,.464)
    point(-.123,-1.666); point(-.123,.478); point(.123,.478)
    point(.123,.478); point(.123,-1.666); point(-.123,-1.666)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.computeVertexNormals()
  root.add(new T.Mesh(g,new T.MeshStandardMaterial({color:0xf7f3e3,side:T.DoubleSide})))
  const center=facade(ctx,gate(0,0),-5.686,gateYaw)
  for(let i=-6;i<16;i++) center.slab(0,-Math.max(0,i)*.00555,-i,.107,.009,1.001,0xd09c3c)
  const [x,z]=gate(3.24,7.83)
  rod([x,-5.769,z],[x,-5.744,z],.379,iron,24)
  rod([x,-5.744,z],[x,-5.741,z],.33,0x6d665c,24)
  const cap=facade(ctx,[x,z],-5.738,gateYaw)
  for(let i=-4;i<5;i++) cap.slab(0,0,i*.063,2*Math.sqrt(.098-i*i*.003969),.007,.017,0x443f39)
}

function flowers(ctx) {
  const plants=foliage(ctx,233)
  // 原有白色花钵上的紫粉花簇。保持旧盆体和原有杜鹃。
  for(const u of [7.31,15.56,-7.31,-15.56]){
    const [x,z]=gate(u,-3.91)
    const y=(u>0 ? -5.65 : -5.57)+.951
    plants.blossoms(x,y,z,.49)
  }
  // 校卫队北端两簇矮绿篱和图牌背后的地被，不占用步行线。
  for(const [x,z,w,d,base] of [
    [-685.32,404.9,1.66,4.1],[-685.34,410.87,1.77,6.21],
    [...gate(8.94,8.65),1.45,1.72,-5.74], [...gate(8.93,14.57),1.45,1.71,-5.74], [...gate(10.34,8.65),1.45,1.65,-5.75]
  ]) {
    plants.bed(x,base??ctx.ground,z,w,d,.55)
  }
  plants.finish()
}

export function entrance(ctx) {
  guard(ctx)
  westBooth(ctx)
  shelter(ctx)
  walk(ctx)
  lane(ctx)
  signs(ctx)
  flowers(ctx)
}
