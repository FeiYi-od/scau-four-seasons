// SPDX-License-Identifier: MIT
// Rebuilt from the 193–205 s pan. The paper layout is a likeness; numbers
// are generated in matched pairs from verified names, not transcribed OCR.
// OSM © contributors, ODbL. See README for the complete data provenance.
const sans='"Microsoft YaHei","Noto Sans SC",sans-serif'
const face='"Noto Serif SC","STSong","SimSun",serif'
const world=(x,north)=>[1214+x*.476,479-north*.329]
const screen=([x,,z])=>world(x,-z)
const columns=[36,22,18,11,11,11,11,11,11,11,11]
const limit=columns.reduce((a,b)=>a+b,0)
const shorten=s=>s.replace('原国立中山大学乙组膳堂（香园、华农酸奶文化馆）','乙组膳堂')
  .replace('小五山学生宿舍','小五山宿舍').replace('华山区学生宿舍','华山宿舍')
  .replace('泰山区学生宿舍','泰山宿舍').replace('燕山区研究生宿舍','燕山研究生宿舍')
  .replace('启林北学生宿舍','启林北宿舍').replace('启林南学生宿舍','启林南宿舍')
  .replace(/（.{6,}）/,'').replace(/ · /g,'')
export function indexPlan(plots,locations){
  const known=plots.filter(p=>p.name&&!/待核|配套|住宅|教学科研楼|所在楼|未命名|临时|通用/.test(p.name))
  const main=locations.filter(p=>['西南门','华农牌坊','紫荆桥西','六一运动场东看台','华农酸奶文化馆','南区游泳馆北侧'].includes(p.name))
  const named=[...main,...known.filter(p=>!/学生宿舍|研究生宿舍/.test(p.name)),
    ...known.filter(p=>/学生宿舍|研究生宿舍/.test(p.name))]
  const dots=[],seen=new Set()
  for(const p of named){
    const title=shorten(p.name)
    if(seen.has(title))continue
    const [x,y]=screen(p.p)
    if(x<481||x>1972||y<170||y>732)continue
    // Keep a printed index number legible even in tight dorm clusters.
    let best
    for(let j=0;j<88;j++){
      const r=2.83*Math.sqrt(j),angle=j*2.399963
      const a=x+Math.sin(angle)*r,b=y+Math.cos(angle)*r
      if(!dots.some(m=>Math.hypot(a-m.a,b-m.b)<14.2)){
        best={x,y,a,b,title};break
      }
    }
    if(!best)continue
    dots.push(best);seen.add(title)
    if(dots.length===limit)break
  }
  return dots.sort((p,q)=>Math.floor(p.x/175)-Math.floor(q.x/175)||p.y-q.y)
}

export function drawPlan(g,size,signature,{geo,streams,plots,lakes,rows}){
  g.save()
  g.scale(size/2048,size/2048)
  g.fillStyle='#f6f7f2';g.fillRect(0,0,2048,1024)
  g.textAlign='center';g.textBaseline='middle'
  g.lineJoin='round';g.lineCap='round'
  let seed=17891
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const paper='#f6f7f2',ink='#182735'
  function dot(x,y,r,c){
    g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
  }
  function line(path,color,w){
    g.lineWidth=w;g.strokeStyle=color;g.stroke(path)
  }
  function pathOf(coords,close=false,projection=world){
    const path=new Path2D()
    coords.forEach(([x,y],i)=>{
      const p=projection(x,y)
      if(i)path.lineTo(...p)
      else path.moveTo(...p)
    })
    if(close)path.closePath()
    return path
  }
  function polygon(p){
    const path=pathOf(p.xy,true)
    for(const hole of p.holes??[])path.addPath(pathOf(hole,true))
    return path
  }
  const fill=(p,c)=>{g.fillStyle=c;g.fill(p,'evenodd')}
  const txt=(s,x,y,h,c,weight=500,f=sans,max=180)=>{
    g.font=weight+' '+h+'px '+f;g.fillStyle=c;g.fillText(s,x,y,max)
  }

  // Corner identity from the host's own vector signature.
  if(signature?.naturalWidth)g.drawImage(signature,83,40,354,94)
  else txt('华南农业大学',246,82,46,'#135641',700,face,363)
  g.textAlign='left'
  txt('校园总平面图',473,80,43,'#142535',500,sans,341)
  txt('Campus Master Plan',475,115,19.6,'#21353d',600,'Arial,sans-serif',302)
  g.textAlign='center'

  g.save()
  g.beginPath();g.rect(447,130,1566,608);g.clip()
  const boundary=new Path2D()
  for(const p of geo.boundary)boundary.addPath(polygon(p))
  line(boundary,'#86987d',2.1)
  fill(boundary,'#b6cc95')
  g.save();g.clip(boundary,'evenodd')
  const land={orchard:'#8cb26d',garden:'#90b97b',grass:'#b4d481',park:'#a8cb8a',
    farmland:'#bfd4a2',forest:'#689e63',wood:'#75a664',farmyard:'#bad78b'}
  for(const q of geo.land)fill(polygon(q),land[q.tags.landuse||q.tags.natural||q.tags.leisure]||'#aec780')
  // Watercolour-like canopy variation below the road and building layers.
  for(let j=0;j<300;j++){
    const cx=460+rand()*1500,cy=151+rand()*565
    const shade=rand()>.45?'#426d3427':'#edf58634'
    for(let k=0;k<15;k++)dot(cx+(rand()-.5)*42,cy+(rand()-.5)*32,2.1+rand()*6.2,shade)
  }
  for(let i=0;i<7400;i++){
    const x=480+rand()*1490,y=136+rand()*602,r=.45+rand()*1.9
    dot(x+.6,y+.6,r,'#40503037')
    dot(x,y,r,i%3?'#5a894c5e':'#e7f7a268')
  }
  for(const p of geo.plazas)fill(polygon(p),'#e7d2b6')
  g.restore()
  for(const p of streams){
    const q=pathOf(p.xy);line(q,'#8fb596',5.1);line(q,'#8cc5cf',3.25)
  }
  for(const p of geo.water){
    const q=polygon(p);line(q,'#749e90',2.8);fill(q,'#85c2d2');line(q,'#c9e1cb',.75)
  }
  for(const p of geo.sport){
    const {leisure:k,sport}=p.tags
    if(!['track','pitch','swimming_pool'].includes(k))continue
    const q=polygon(p)
    fill(q,k==='track'?'#ce7c6a':k==='swimming_pool'?'#6fbfd8':sport==='soccer'?'#71af75':'#da9380')
    line(q,'#fff5da',.54)
    if(k==='track'){line(q,'#c46e5f',3);line(q,'#e6af92',.55)}
  }
  const trunk=geo.context_roads.filter(r=>['广州环城高速','华南快速','五山路'].includes(r.name))
  for(const pass of [0,1,2])for(const r of trunk){
    const q=pathOf(r.xy)
    const w=r.name==='五山路'?5.9:9.4
    line(q,['#a2a6a0','#dcdbd1','#faf9e8'][pass],[w+1.7,w,.5][pass])
  }
  const roads=geo.roads.map(r=>({
    path:pathOf(r.xy),ped:['footway','steps','path'].includes(r.tags.highway),
    w:Math.max(1.0,Math.min(9.3,(r.width_m||4)*.64))
  }))
  g.save();g.clip(boundary)
  for(const pass of [0,1])for(const r of roads){
    line(r.path,pass===0?'#8b9c7d':r.ped?'#eee6c7':'#fbf7e9',r.w+(pass?0:.82))
  }
  g.restore()
  for(const p of geo.roads)if(p.tags.bridge)line(pathOf(p.xy),'#fdf7e6',3.45)
  // Roof footprints come from the same assembly as the scene.
  for(const p of plots){
    if(!p.shape?.length)continue
    const q=new Path2D()
    for(const loops of p.shape)for(const ring of loops)
      q.addPath(pathOf(ring,true,(x,z)=>world(x,-z)))
    g.save();g.translate(1.35,2.05);line(q,'#5c554743',1.5);fill(q,'#665c48aa');g.restore()
    line(q,'#faead2',1.1)
    const colour=/饭堂|食堂|图书馆|礼堂/.test(p.name)?'#cc7059':/宿舍/.test(p.name)?'#d4a081':'#e3c0a5'
    fill(q,colour);line(q,'#a8775c',.48)
    g.save();g.clip(q,'evenodd')
    const [u,v]=screen(p.p)
    g.fillStyle='#ffffff40';g.fillRect(u-32,v-26,64,25)
    g.restore()
  }
  // Keep labels off numbered keys. Try both sides of a lake's centre line.
  const free=(x,y,w,r=0)=>!rows.some(({a,b})=>{
    const dx=a-x,dy=b-y
    return Math.abs(dx*Math.cos(r)+dy*Math.sin(r))<w/2+7&&Math.abs(dy*Math.cos(r)-dx*Math.sin(r))<12
  })
  for(const r of lakes)if(!['水道','池塘'].includes(r.name)){
    const [x,y]=screen(r.p)
    const dy=[0,12,-12,21,-21].find(d=>free(x,y+d,r.name.length*9.2))
    if(dy!==undefined)txt(r.name,x,y+dy,9.2,'#184f70',600)
  }
  g.restore()
  // Let main roads subside into the paper at the edges of the inset.
  for(const y of [130,738]){
    const reach=y===130?46:-11
    const fade=g.createLinearGradient(0,y,0,y+reach)
    fade.addColorStop(0,paper);fade.addColorStop(1,paper+'00')
    g.fillStyle=fade;g.fillRect(447,y,1566,reach)
  }
  const roadName=(s,x,y,r=0,size=12)=>{
    const d=[0,-14,14,-26,26].find(k=>free(x+k*Math.cos(r),y+k*Math.sin(r),s.length*size,r))
    if(d===undefined)return
    g.save();g.translate(x,y);g.rotate(r);g.translate(d,0)
    g.font='500 '+size+'px '+sans;g.lineWidth=2.8;g.strokeStyle='#f7f6eeac'
    g.strokeText(s,0,0);g.fillStyle='#586267';g.fillText(s,0,0);g.restore()
  }
  roadName('华 南 理 工 大 学',677,559,0,15)
  roadName('五 山 花 园',1069,714,0,12)
  for(const name of ['广州环城高速','华南快速','五山路','粤汉路','华农长江路','华农珠江路','华农紫薇路','华农泰山一路','紫荆路','华农洪泽路']){
    const best=(name==='五山路'||name.includes('速')?trunk:geo.roads)
      .filter(p=>p.name===name).sort((p,q)=>q.length_m-p.length_m)[0]
    if(!best)continue
    const j=Math.floor(best.xy.length/2),a=world(...best.xy[j-1]),b=world(...best.xy[j])
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2
    if(x<493||x>1960||y<147||y>733)continue
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
    roadName(name.replace('华农',''),x,y,Math.abs(angle)>1.57?angle-Math.sign(angle)*Math.PI:angle,9.8)
  }
  // Fine, four-point printed compass. The original is at upper right.
  g.save();g.translate(1889,131)
  for(const r of [19,21]){g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.lineWidth=.82;g.strokeStyle=ink;g.stroke()}
  for(const n of ['北','东','南','西']){
    g.beginPath();g.moveTo(0,0);g.lineTo(0,-55);g.lineWidth=1.8;g.stroke()
    g.beginPath();g.moveTo(-4.8,-46);g.lineTo(0,-61);g.lineTo(4.8,-46);g.lineTo(0,-48);g.fillStyle=ink;g.fill()
    g.save();g.translate(0,-76);g.rotate(-'北东南西'.indexOf(n)*Math.PI/2)
    txt(n,0,0,16.5,ink,600,face);g.restore();g.rotate(Math.PI/2)
  }
  dot(0,0,3,ink);g.restore()
  let cursor=0
  columns.forEach((count,col)=>{
    const left=85+col*176.2,top=976-(count-1)*21.76
    for(let i=0;i<count&&cursor<rows.length;i++){
      const {x,y,a,b,title}=rows[cursor++]
      if(Math.hypot(a-x,b-y)>6.8){
        g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.lineWidth=.71;g.strokeStyle='#24251e';g.stroke()
        dot(x,y,1.06,'#24251e')
      }
      const colour=title==='西南门'?'#b52620':'#202733'
      const cy=top+21.76*i
      dot(a,b,7.04,'#fffce8');dot(a,b,6.35,colour);dot(left,cy,7.2,colour)
      const num=String(cursor),font='Arial,sans-serif'
      txt(num,a,b+.44,8.6,'#ffffff',700,font,10.65)
      txt(num,left,cy+.37,9.25,'#ffffff',700,font,12.1)
      g.textAlign='left'
      txt(title,left+13,cy,12.1,ink,500,sans,146)
      g.textAlign='center'
      if(title==='西南门'){
        g.save();g.beginPath();g.moveTo(a-6,b);g.lineTo(a-46,b+10)
        g.strokeStyle='#b52620';g.lineWidth=1.4;g.stroke()
        txt('西南门',a-66,b+10,13.5,'#ae201b',700);g.restore()
      }
    }
  })
  g.textAlign='right'
  txt('© OpenStreetMap contributors  ·  ODbL 1.0     /     East Asian Buildings  ·  Overture Maps     /     五山校区示意图',1987,1005,9,'#52665a',400,sans,780)
  g.restore()
}


export const planPath=sha256=>'campus/southwest-plan.json.'+sha256.slice(0,12)+'.gz'
export function planWidth(view,clear){
  const supported=view.renderer.capabilities.maxTextureSize
  const limit=view.compact||view.fast||view.software?2048:clear?8192:4096
  return Math.min(limit,supported)
}

// The physical board is immediate. Paint its full sheet only once, when
// the local resource has been verified. Reuse it through lighting changes.
export function boardMaterial(T,size,files,read){
  const canvas=document.createElement('canvas')
  canvas.width=size;canvas.height=size/2
  const g=canvas.getContext('2d')
  g.save();g.scale(size/512,size/512)
  g.fillStyle='#f6f7f2';g.fillRect(0,0,512,256)
  g.font='bold 46px sans-serif';g.textAlign='center';g.fillStyle='#135641'
  g.fillText('校园总平面图',256,144)
  g.restore()
  const map=new T.CanvasTexture(canvas)
  map.name='西南门 · 校园总平面图'
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const material=new T.MeshStandardMaterial({map,emissive:0xffffff,emissiveMap:map,
    emissiveIntensity:.18,color:0xe1e1df,roughness:.71,metalness:0})
  const path=Object.keys(files).find(p=>p.startsWith('campus/southwest-plan.')&&p===planPath(files[p].sha256))
  const ready=path?read(path).then(bytes=>{
    const data=JSON.parse(new TextDecoder().decode(bytes))
    const logo=document.getElementById('campus-signature')
    const redraw=()=>{drawPlan(g,size,logo,data);map.needsUpdate=true}
    redraw()
    if(logo&&!logo.naturalWidth)logo.addEventListener('load',redraw,{once:true})
  }).catch(error=>console.warn('西南门导览牌暂未载入',error)):Promise.resolve()
  return {material,ready}
}
