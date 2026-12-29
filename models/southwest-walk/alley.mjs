// SPDX-License-Identifier: MIT
import {gateX as X,gateZ as Z,halfGap} from './gate.mjs'
import {lockers} from './lockers.mjs'
import {displays} from './displays.mjs'
import {fireLane} from './road.mjs'

function walls({T,sign,ground,block,box,rod,mesh,night}){
  // Staggered lime mortar and fine granular variation in the grey bricks.
  const brick=sign('院墙',768,512,(g,w,h)=>{
    let seed=13
    const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    g.fillStyle='#adaea1';g.fillRect(0,0,w,h)
    for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
      const x=96*i+(j%2)*48,y=j*32,v=96+Math.floor(19*rng())
      g.fillStyle='rgb('+v+','+(v+7)+','+(v+2)+')'
      g.fillRect(x+1,y+1,94,30)
      g.fillStyle='#0002';g.fillRect(x+1,y+30,94,1)
      g.fillStyle='#fff2';g.fillRect(x+1,y+1,94,1)
    }
    const im=g.getImageData(0,0,w,h)
    for(let i=0;i<im.data.length;i+=4){
      const d=(rng()-.5)*22
      for(let k=0;k<3;k++)im.data[i+k]+=d
    }
    g.putImageData(im,0,0)
  },false,0)
  brick.map.wrapS=brick.map.wrapT=T.RepeatWrapping
  const tile=[0x425552,0x495d58,0x50635c,0x40504d]
  function run(x,z,length,yaw){
    const u=Math.cos(yaw),v=-Math.sin(yaw)
    const at=(i,s=0)=>[x+u*i-v*s,z+v*i+u*s]
    for(let offset=0;offset<length;offset+=3.7){
      const width=Math.min(length-offset,3.7)
      const [cx,cz]=at(offset+width/2),y=ground(cx,cz)+.132
      const put=(h,w,b,d,m,depth=0)=>{
        const [a,c]=at(offset+width/2,depth)
        return box(a,y+h,c,w,b,d,m,yaw)
      }
      const wall=put(.99,width+.002,2.37,.31,brick)
      const uv=wall.geometry.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width/1.92,uv.getY(i)*2.37/1.28)
      put(.046,width,.216,.341,0x5c615a)
      put(1.988,width,.164,.35,0x838779)
      put(2.076,width,.041,.402,0xa9a993)
      block(cx,y+.99,cz,width,2.46,.32,yaw)
      for(const pos of offset+width>=length-.001?[offset,offset+width]:[offset]){
        const [a,c]=at(pos)
        box(a,y+.99,c,.362,2.3,.382,0x777f74,yaw)
        box(a,y+2.107,c,.415,.096,.431,0x949a88,yaw)
      }
      if(cx> -613.4 && cx< -607)continue
      // Barrel tiles over a continuous bedding layer, with raised ridges
      // and dark circular openings where the tiles meet the eaves.
      for(const side of [-1,1]){
        const bed=put(2.248,width,.054,.464,0x455450,side*.165)
        bed.rotateX(side*.663)
        const n=Math.ceil(width/.208)
        for(let j=0;j<n;j++){
          const t=offset+width*(j+.5)/n
          const p=(shift,h)=>{const [a,c]=at(t,shift*side);return [a,y+h,c]}
          const first=p(0,2.411),last=p(.369,2.116)
          rod(first,last,.064,tile[j%4],10)
          if(side===-1){
            rod(p(.34,2.139),last,.071,tile[(j+2)%4],12)
            rod(last,p(.371,2.114),.049,0x202c2a,10)
            rod(p(.18,2.267),p(.196,2.254),.069,tile[(j+1)%4],10)
          }
        }
      }
      const [a,c]=at(offset),[b,d]=at(offset+width)
      rod([a,y+2.447,c],[b,y+2.447,d],.099,0x455952,12)
    }
  }
  run(-632.60,Z,28.15,0)
  run(-598.65,Z,45.55,0)
  run(-632.6,Z,6.27,Math.PI/2)
  const y=ground(X,Z)-.007
  for(const side of [-1,1]){
    const x=X+side*(halfGap+.299)
    rod([x,y-.13,Z],[x,y+2.85,Z],.281,0x898f7d,20)
    for(const [h,r,c] of [[0,.316,0x565e56],[.14,.304,0x666f64],[2.74,.298,0x777f72],[2.86,.283,0x9da392]])
      rod([x,y+h,Z],[x,y+h+.092,Z],r,c,20)
    block(x,y+1.405,Z,.52,3,.52)
    for(const h of [.29,1.23,2.18])
      box(x-side*.234,y+h,Z,.194,.11,.122,0x434943)
    if(side<0){
      box(x,y+1.22,Z-.285,.176,.334,.093,0x242e30)
      box(x,y+1.281,Z-.334,.13,.082,.008,0x7dbabe)
      box(x,y+1.14,Z-.334,.071,.016,.009,0x57c688)
      const light=new T.MeshStandardMaterial({color:0xfffcd4,emissive:0xffe49b,emissiveIntensity:night?2:.28})
      rod([x,y+2.83,Z],[x,y+3.09,Z],.034,0x383e40)
      box(x,y+3.107,Z-.116,.268,.059,.362,0x333c3e)
      box(x,y+3.072,Z-.169,.231,.024,.247,light)
    }
  }
}

function furnishings({T,ground,box,rod,mesh,block,sign}){
  const granite=sign('花岗岩挡车球',1024,512,(g,w,h)=>{
    const image=g.createImageData(w,h)
    let seed=711
    const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=x*Math.PI*2/w,t=y/h
      const v=177+9*Math.sin(6*p+t*27)+5*Math.cos(13*p-t*65)+4*Math.sin(p*41+t*34)
        -48*Math.pow(t,4)+(r()-.5)*51+(r()<.045?-71:r()<.067?45:0)
      image.data.set([v+5,v,v-8,255],4*(w*y+x))
    }
    g.putImageData(image,0,0)
  },false,0)
  granite.roughness=.37;granite.metalness=.065
  granite.bumpMap=granite.map;granite.bumpScale=.0012
  const steel=new T.MeshStandardMaterial({color:0xc1cbca,roughness:.31,metalness:.35})
  for(const s of [-1,1]){
    // Free-standing angle iron racks either side of the arch.
    const x=X+s*4.49,z=Z-.582,y=ground(x,Z)+.13
    block(x,y+.833,z,1.81,1.687,.52)
    for(const dx of [-.9,0,.9])for(const dz of [-.26,.26]){
      box(x+dx,y+.888,z+dz,.031,1.78,.036,steel)
      for(let j=0;j<15;j++)box(x+dx,y+.108*j+.146,z+dz-.019,.011,.028,.003,0x576062)
    }
    for(const h of [.121,.579,1.037,1.56]){
      box(x,y+h,z,1.806,.026,.511,steel)
      for(const k of [-1,1])box(x,y+h-.021,z+.246*k,1.809,.045,.025,0x98a3a1)
    }
    for(let i=0;i<2;i++)
      rod([x+(i-1)*.90,y+.15,z+.263],[x+.90*i,y+1.574,z+.263],.012,steel)
    // A pair of stone spheres deliberately leaves a clear centre passage.
    const px=X+s*1.48,pz=Z-1.92,b=ground(px,pz)
    rod([px,b-.019,pz],[px,b+.064,pz],.29,0x8f897d,28)
    rod([px,b+.064,pz],[px,b+.113,pz],.246,0xaaa394,28)
    rod([px,b+.113,pz],[px,b+.159,pz],.185,0x978e7f,28)
    mesh(new T.SphereGeometry(.286,56,36),granite,px,b+.393,pz)
    block(px,b+.321,pz,.48,.643,.48)
  }
  const x=X-5.45,z=353.32,y=ground(x,z)+.008
  for(const d of [-.637,.637])box(x+d,y+.08,z,.087,.168,.388,0x543831)
  box(x,y+.372,z,1.51,.536,.411,0x874637)
  for(const d of [-.237,.237])for(const h of [.105,.59])
    box(x,y+h,z+d,1.589,.072,.062,0x64382f)
  for(const d of [-.756,.756])box(x+d,y+.38,z,.047,.579,.50,0x713527)
  for(let i=0;i<13;i++)box(x-.698+i*.116,y+.344,z-.208,.009,.407,.015,0x5e3429)
  box(x,y+.623,z,1.458,.018,.373,0x443528)
  block(x,y+.325,z,1.55,.65,.49)
  const leaf=new T.SphereGeometry(1,6,4)
  for(let i=0;i<5;i++){
    const u=x-.59+.293*i
    for(let j=0;j<4;j++){
      const a=i*3.87+1.57*j
      const tip=[u+.202*Math.sin(a),y+1.004+.17*Math.cos(a*2),z+.174*Math.cos(a)]
      rod([u,y+.59,z],tip,.012,0x483a28,6)
      for(let k=1;k<=9;k++){
        const f=k/10
        const p=mesh(leaf,[0x34582d,0x53733c,0x6a8d40][k%3],u*(1-f)+tip[0]*f+.042*Math.cos(k*3),y+.59+(tip[1]-y-.59)*f,z+(tip[2]-z)*f+.028*Math.sin(k))
        p.scale.set(.071,.026,.039);p.rotation.z=.78*Math.cos(k);p.rotation.y=a
      }
      for(let k=0;k<5;k++){
        const t=k*Math.PI*.4
        mesh(leaf,k%2?0xb52336:0xe44042,tip[0]+.031*Math.cos(t),tip[1]+.017*Math.sin(t),tip[2]+.029*Math.sin(t)).scale.set(.035,.032,.031)
      }
      mesh(leaf,0xffb539,...tip).scale.setScalar(.027)
    }
  }
}
export function alley(ctx){
  fireLane(ctx)
  walls(ctx)
  furnishings(ctx)
  lockers(ctx)
  displays(ctx)
}
