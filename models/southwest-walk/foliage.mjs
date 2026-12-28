// SPDX-License-Identifier: MIT
// A common nursery for the SW walk. All colours and sprigs are generated
// once per workshop. No photos, external textures or per-plant draw calls.
const tau=Math.PI*2
const sequence=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const nursery=new WeakMap()

function palette(ctx){
  if(nursery.has(ctx))return nursery.get(ctx)
  const {T,sign}=ctx
  const rand=sequence(5032), pick=arr=>arr[Math.floor(rand()*arr.length)]
  // Two washes and a raised midrib. The second half of the lamina is cooler
  // where it folds away from the light. A few side veins survive close-ups.
  function leaf(g,x,y,a,length,w,hue,sat,light){
    g.save()
    g.translate(x,y);g.rotate(a)
    const bend=w*(rand()-.5)*.76
    const tip=length, m=tip*.55, b=bend*.46
    const col=v=>'hsl('+hue+','+sat+'%,'+Math.max(6,light*v)+'%)'
    for(const side of [-1,1]){
      const v=side===1?1:.73
      const wash=g.createLinearGradient(0,0,tip,0)
      wash.addColorStop(0,col(.64*v));wash.addColorStop(.54,col(v));wash.addColorStop(1,col(v*1.24))
      g.fillStyle=wash
      g.beginPath();g.moveTo(0,0)
      g.bezierCurveTo(tip*.29,side*w*1.27,m,side*w*1.24+b,tip,bend)
      g.quadraticCurveTo(m,b,0,0);g.fill()
    }
    if(length>22){
      g.strokeStyle=col(1.36);g.lineWidth=.82;g.beginPath();g.moveTo(0,0)
      g.quadraticCurveTo(m,b,tip*.91,bend*.89);g.stroke()
      g.lineWidth=.52;g.globalAlpha=.62
      for(const s of [-1,1])for(let j=1;j<4;j++){
        const t=.14+j*.133
        g.beginPath();g.moveTo(tip*t,bend*t)
        g.quadraticCurveTo(tip*(t+.07),bend*t+s*w*.24,tip*(t+.146),bend*(t+.15)+s*w*(1-t)*1.03)
        g.stroke()
      }
    }
    g.restore()
  }
  function spray(g,k){
    const bloom=k>=6, yellow=k===2||k===4||k===7
    const mainHue=yellow?84:107
    for(let s=0;s<4;s++){
      const ex=194+(s-1.5)*78+(rand()-.5)*28
      const ey=51+Math.abs(s-1.5)*41+rand()*43
      const samples=[]
      for(let j=0;j<=7;j++){
        const t=j/7
        samples.push([192+(ex-192)*t+Math.sin(6*t+k)*10*t,368+(ey-368)*t])
      }
      g.strokeStyle='#5f7037';g.lineWidth=4.3;g.lineJoin='round'
      g.beginPath();for(const pt of samples)g.lineTo(...pt);g.stroke()
      const a=Math.atan2(ey-362,ex-192)
      for(let j=1;j<8;j++){
        const [x,y]=samples[j], size=(54+rand()*28)*(1-.22*(j/7)**2)
        for(const sign of [-1,1]){
          const angle=a+sign*(.73+rand()*.84)
          const l=Math.max(22,Math.min(size,x-9,374-x,y-9))
          leaf(g,x,y,angle,l,l*(.168+rand()*.112),mainHue+rand()*19-j*3,31+rand()*20,20+j*2.15+rand()*7)
        }
      }
      if(bloom&&s!==3){
        const [x,y]=samples[5]
        for(let b=0;b<3;b++){
          g.save();g.translate(x+rand()*50-25,y+rand()*58-32);g.rotate(rand()*tau)
          for(let i=0;i<5;i++){
            g.rotate(tau/5)
            const grad=g.createLinearGradient(0,0,0,-36)
            grad.addColorStop(0,k===6?'#743965':'#6d6093')
            grad.addColorStop(1,k===6?'#efb0e4':'#dfc2ff')
            g.fillStyle=grad;g.beginPath();g.moveTo(0,0)
            g.bezierCurveTo(-37,-22,-14,-42,0,-33)
            g.bezierCurveTo(16,-41,31,-24,0,0);g.fill()
          }
          g.fillStyle='#f9d4a3';g.beginPath();g.arc(0,0,4,0,tau);g.fill()
          g.restore()
        }
      }
    }
  }
  function tuft(g,k){
    const gold=k<12
    for(let i=0;i<30;i++){
      const ox=192+rand()*78-39, lean=rand()-.5
      const x=192+lean*356, y=34+Math.abs(lean)*(gold?166:433)+rand()*87
      const mx=ox+(x-ox)*.29, my=y+(.1-Math.abs(lean)*(gold?.3:1.25))*(378-y)
      const w=gold?3.5+rand()*3:6+rand()*6
      const colour=gold?pick(['#afa058','#8e963e','#9ba544','#c0b15e','#8e9b44','#83933f']):pick(['#698f40','#618039','#4a7c3c','#577533','#91ab58'])
      const wash=g.createLinearGradient(0,373,0,y)
      wash.addColorStop(0,gold?'#514325':'#1f371d');wash.addColorStop(.47,colour)
      wash.addColorStop(1,gold?'#c3bc6a':'#91ac53')
      g.beginPath();g.moveTo(ox-w,380)
      g.quadraticCurveTo(mx-w,my,x,y)
      g.quadraticCurveTo(mx+w,my,ox+w,380)
      g.fillStyle=wash;g.fill()
      g.strokeStyle='#f2e4bd77';g.lineWidth=1.3;g.beginPath()
      g.moveTo(ox,371);g.quadraticCurveTo(mx,my,x,y);g.stroke()
    }
    if(gold&&k!==10){
      const x=134+rand()*115,y=14+rand()*26
      g.strokeStyle='#dcc78e';g.lineWidth=2;g.beginPath();g.moveTo(188,374);g.lineTo(x,y);g.stroke()
      for(let j=0;j<28;j++){
        const n=j%2?1:-1,t=j/28
        g.strokeStyle=pick(['#d6bc7b','#b4995a','#e2d39c'])
        g.beginPath();g.moveTo(x+(188-x)*t*.18,y+64*t)
        g.lineTo(x+(188-x)*t*.18+n*(3+10*t)*rand(),y+64*t-12);g.stroke()
      }
    }
  }
  // 4 × 4 atlas, top two rows are evergreen / flowering sprays. Bottom
  // two rows are grasses. Transparent margins protect neighbouring mips.
  const sprigs=sign('southwalk-foliage',1536,1536,g=>{
    for(let k=0;k<16;k++){
      g.save();g.translate((k%4)*384,Math.floor(k/4)*384)
      g.beginPath();g.rect(4,4,376,376);g.clip()
      if(k<8)spray(g,k);else tuft(g,k)
      g.restore()
    }
  },false,.043)
  sprigs.alphaTest=.33
  const core=sign('southwalk-shrub-inner',512,512,g=>{
    g.fillStyle='#192e1a';g.fillRect(0,0,512,512)
    for(let i=0;i<1750;i++){
      const x=rand()*512,y=rand()*512,a=rand()*tau,l=15+rand()*23
      const h=85+rand()*40, s=23+rand()*20,v=11+rand()*12
      for(const dx of [0,x<45?512:-512])for(const dy of [0,y<45?512:-512]){
        if(x+dx>553||x+dx< -41||y+dy>553||y+dy< -41)continue
        leaf(g,x+dx,y+dy,a,l,l*.26,h,s,v)
      }
    }
  },false,.025)
  core.map.wrapS=core.map.wrapT=T.RepeatWrapping
  for(const m of [sprigs,core]){
    m.side=T.DoubleSide;m.vertexColors=true;m.roughness=.89
  }
  const mats={sprigs,core}
  nursery.set(ctx,mats)
  return mats
}

function batch(T,root,material,name){
  const xyz=[],uv=[],col=[],index=[]
  function vertex(p,u,v,l){
    xyz.push(...p);uv.push(u,v);col.push(l,l,l)
    return xyz.length/3-1
  }
  function quad(a,b,c,d){
    index.push(a,b,c,a,c,d)
  }
  function finish(){
    if(!index.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(col,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    g.computeVertexNormals()
    const node=new T.Mesh(g,material)
    node.name=name;root.add(node)
  }
  return {vertex,quad,finish}
}

// Row dimensions include the outer leaves. Heights are sampled at each
// station along the real grade. The underlayer and silhouette render with
// independent UVs so that gaps let the eye into the hedge, not through it.
export function foliage(ctx,seed=264){
  const {T,root}=ctx, materials=palette(ctx), rand=sequence(seed)
  const blades=batch(T,root,materials.sprigs,'西南门 · 折叶、花穗与新梢')
  const body=batch(T,root,materials.core,'西南门 · 灌丛阴叶')
  const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v))

  function shoot([x,y,z],a,k,width,length,rise,tone,grass=false){
    const c=Math.cos(a),s=Math.sin(a),u=(k%4)/4,v=1-Math.floor(k/4)/4
    const twist=(rand()-.5)*.47*width
    const base=grass?.37:.26
    function point(t,side){
      const w=side*width*.5, d=length*(grass?t*t:t)
      const h=rise*t+Math.sin(t*Math.PI)*width*(grass?.14:.062)+twist*t*side
      const l=tone*(base+(1.12-base)*t)
      return blades.vertex([x+c*d+s*w,y+h,z+s*d-c*w],u+(side+1)*.125,v+(t-1)*.25,l)
    }
    const a0=point(0,-1),b0=point(0,1),a1=point(.53,-1),b1=point(.53,1),a2=point(1,-1),b2=point(1,1)
    blades.quad(a0,b0,b1,a1);blades.quad(a1,b1,b2,a2)
  }

  // One bent sprig per small crown patch. On the sides aim predominantly
  // upward; on the crown fan neighbouring tips out across the top.
  function shell(a,b,c,d,light,normal,high){
    const tx=Math.atan2(normal[1],normal[0])
    const across=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const n=Math.max(1,Math.ceil(across/.135))
    for(let j=0;j<n;j++){
      const t=(j+.11+.78*rand())/n
      const pt=mix(mix(a,b,t),mix(c,d,t),rand())
      const up=high?.058+.095*rand():.088+.138*rand()
      const pos=[pt[0]-normal[0]*.034,pt[1]-(high?.043:.076),pt[2]-normal[1]*.034]
      const angle=high?rand()*tau:tx+(rand()-.5)*2.54
      // Shade the foot of the row heavily. A handful of lighter tips
      // project beyond the otherwise clipped profile.
      const k=rand()>.18?Math.floor(rand()*6):2
      shoot(pos,angle,k,.279+rand()*.126,high?.221+.103*rand():.065+rand()*.108,up,
        (1.06+.68*rand())*light)
    }
  }

  function hedge(length,coord,width,height){
    const n=Math.ceil(length/.116), count=9
    let previous
    for(let i=0;i<=n;i++){
      const t=i/n, x=t*length
      const edge=Math.min(1,Math.min(x,length-x)/.3)
      const [px,py,pz]=coord(x,0), [rx,,rz]=coord(x,1)
      const h=(height-.048)*(.90+.046*Math.sin(x*2)+.042*Math.cos(x*4.7)+rand()*.067+edge*.052)
      const half=(width*.5-.068)*(.79+edge*.19+rand()*.068)
      const ring=[],index=[]
      let v=0
      for(const [l,b] of [[-.77,-.10],[-.992,.32],[-1,.69],[-.86,.90],[-.45,.99],[0,1],[.45,.99],[.86,.90],[1,.69],[.992,.32],[.77,-.10]]){
        const u=l*half+(rand()-.5)*.046
        const p=[px+u*(rx-px),py+b*h+(rand()-.5)*.052,pz+u*(rz-pz)]
        if(ring.length){
          const a=ring[ring.length-1]
          v+=Math.hypot(p[0]-a[0],p[1]-a[1],p[2]-a[2])
        }
        ring.push(p)
        index.push(body.vertex(p,x/.83,v/.83,(.24+.88*b)*(.86+.25*rand())))
      }
      if(previous){
        for(let j=0;j<ring.length-1;j++){
          const sign=j<5?-1:1
          body.quad(previous.index[j],index[j],index[j+1],previous.index[j+1])
          const side=Math.min(j,count-j)
          shell(ring[j],ring[j+1],previous.ring[j],previous.ring[j+1],
            [.57,.94,1.06,1.2,1.34][side],[sign*(rx-px),sign*(rz-pz)],side>=3)
        }
      }
      if(!i||i===n){
        const forward=coord(i?length-.04:.04,0)
        const side=[(px-forward[0])/.04,(pz-forward[2])/.04]
        const stripes=Math.ceil(width/.14)
        let last
        for(let u=0;u<=stripes;u++){
          const f=u/stripes,bottom=mix(ring[0],ring[10],f)
          const roof=2+f*6,k=Math.min(7,Math.floor(roof)),top=mix(ring[k],ring[k+1],roof-k)
          const a=body.vertex(bottom,f*width/.83,0,.23),b=body.vertex(top,f*width/.83,height/.83,1)
          if(last){
            shell(last.bottom,last.top,bottom,top,.96,side,false)
            body.quad(last.a,a,b,last.b)
          }
          last={bottom,top,a,b}
        }
      }
      previous={ring,index}
    }
  }

  function bed(x,y,z,w,d,h){
    const alt=(a,b)=>[a,typeof y==='function'?y(a,b):y,b]
    if(w>d)hedge(w,(t,o)=>alt(x-w*.5+t,z+o),d,h)
    else hedge(d,(t,o)=>alt(x+o,z-d*.5+t),w,h)
  }

  function tuft(x,y,z,h,gold,flowers=false){
    const a=rand()*tau
    const n=gold?6:5
    for(let k=0;k<n;k++){
      const angle=a+k*2.4
      const f=k/(n-1)
      const size=h*(1.17-.30*f)*(.87+rand()*.29)
      const r=f*h*(gold?.098:.112)
      shoot([x+r*Math.cos(angle),y-.026,z+r*Math.sin(angle)],angle,
        (gold?8:12)+Math.floor(rand()*4),h*(.43+rand()*.22),
        h*((gold?.009:.065)+(gold?.29:.46)*f),size,.85+rand()*.43,true)
    }
    // A few young spreading blades veil the hard edge of each crown.
    if(gold){
      for(let i=0;i<3;i++){
        const d=a+tau*i/3
        shoot([x+.034*Math.cos(d),y-.015,z+.034*Math.sin(d)],d,
          12+Math.floor(rand()*4),.138,.125+.041*rand(),h*(.25+.32*rand()),.59+.32*rand(),true)
      }
    }
    if(flowers)shoot([x,y+.19*h,z],a,rand()<.5?6:7,.232,.211,h*.70,1.1)
  }

  function crown(x,y,z,rx,ry,rz,flower=false){
    // Silhouette formed by sprays rather than a solid polyhedral shell.
    const count=Math.ceil(rx*rz*186+ry*(rx+rz)*(flower?75:55))
    const scale=flower?.31:.57
    for(let i=0;i<count;i++){
      const a=i*2.39996+rand()*.14,h=rand()*2-1,r=Math.sqrt(1-h*h)
      const stretch=.55+.32*rand()
      const centre=[x+rx*r*Math.cos(a)*stretch,y+ry*h*stretch,z+rz*r*Math.sin(a)*stretch]
      const k=flower&&rand()<.74?6+Math.floor(rand()*2):Math.floor(rand()*6)
      const lift=h<-.4?-.19-rand()*.34:h*.62+.27+rand()*.17
      shoot(centre,a,k,scale*(.83+rand()*.34),scale*(.24+.5*r),scale*lift,
        (1.17+.31*h)*(.86+rand()*.51))
    }
  }

  function blossoms(x,y,z,r){crown(x,y-.178,z,r,.236,r,true)}
  function finish(){body.finish();blades.finish()}
  return {hedge,bed,tuft,crown,blossoms,finish}
}
