// SPDX-License-Identifier: MIT
import type {Lot} from '../view/xiyuanWest'
import type {Point as P} from './xiyuanWest'

// f1340–44. The short fan palm is the existing whitewashed stem 15973.
// Each blade spreads from a single petiole, creases into alternating
// ridges, then splits at its rim. The outer blades hang below the crown.
function palm(m:Lot,[x,y,z]:P,size:number,count:number){
  const low=[0x243a30,0x384e40,0x426055,0x516d59]
  const high=[0x395845,0x557960,0x78947e,0x8aab91]
  for(let j=0;j<count;j++){
    const a=j*2.39996+.14*m.rand(),ca=Math.cos(a),sa=Math.sin(a)
    const pitch=-.47+2.08*j/count,c=Math.cos(pitch),s=Math.sin(pitch)
    const stalk=.76+.28*m.rand(),blade=1.27+.37*m.rand()
    const p=(r:number,w:number,h:number):P=>[x+size*(ca*r-sa*w),y+size*h,z+size*(sa*r+ca*w)]
    const joint=p(c*stalk,0,s*stalk+.1)
    m.pipe(p(0,0,-.11),joint,.026*size,0x7c8651,4)
    const point=(i:number,t:number):P=>{
      const b=(i/18-.5)*1.94,d=blade*t*Math.cos(b)
      const crease=(i%2?.032:-.026)*t
      const droop=(.28+(size>1?.74:.61)*(1-j/count))*(1+.12*Math.cos(i*4.12+j))*t**3
      return p(c*(stalk+d)+s*droop,blade*t*Math.sin(b),
        .1+s*(stalk+d)+.25*t-.16*t*t+crease-droop)
    }
    for(let i=0;i<18;i++){
      const ink=(j<count*.52?low:high)[j%2+(i%2)*2]
      const u=point(i,.53),v=point(i+1,.53),w=point(i+.18,.819),r=point(i+.83,.819)
      m.tri(joint,u,v,ink)
      m.quad(u,w,r,v,ink)
      const reach=.94+m.rand()*.17
      if(size>1){
        const split=point(i+.5,.863)
        m.tri(w,point(i+.25,reach),split,j<5&&i%3===0?0x77754d:ink)
        m.tri(split,point(i+.74,reach+.033*Math.cos(i+j)),r,ink)
      }else m.tri(w,point(i+.55,reach),r,ink)
      // f1342–43. The silvery ribs are most distinct on the outer palm.
      if(size>1&&i%2===0)m.tri(joint,point(i+.66,.809),point(i+.77,.809),0x9db099)
    }
  }
}

// A core of overlapping sprays below the high street-tree crowns.
// Keep the periphery broken up so the sky and gallery show between
// sprays on a moving approach, including from the opposite direction.
function spray(m:Lot,[x,y,z]:P,r:number,tone:number,open=false){
  const dark=[0x243d23,0x1d3921,0x334b26,0x395428]
  const light=[0x48652e,0x35572f,0x537436,0x5a7731]
  const centre:P=[x,y,z]
  for(let i=0;i<12;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a)
    const h=(i%3-1)*(open?.27:.36)
    const at=(t:number,w:number,b:number):P=>[x+r*(t*c-w*s),y+r*(h*t+b),z+r*(t*s+w*c)]
    const base=at(.63,.04,.04)
    const shade=dark[(tone+i%2)%4],sun=light[(tone+i%2)%4]
    const tip=at(.86+.27*m.rand(),0,-.14)
    for(const side of [-1,1]){
      const rim=at(.48,(open?.227:.451)*side,.029)
      m.tri(centre,rim,tip,shade)
      m.tri(base,rim,at(.31,.07,.45),sun)
      for(let k=0;k<5;k++){
        const u=.36+.54*m.rand(),w=.29*side*m.rand(),e=.34*m.rand()-.18
        const drop=.14*m.rand()
        const ink=k%2?shade:sun
        if(open){
          // Smaller folded leaves in the lower outline above the
          // exposed horizontal limbs, with gaps between the sprays.
          const root=at(u,w,e),bend=at(u+.07,w+.047*side,e+.032)
          m.tri(base,root,bend,shade)
          for(const sign of [-1,1]){
            const tip=at(u+.154,w+sign*.068,e-drop)
            const mid=at(u+.081,w+sign*.036,e+.01)
            m.quad(root,at(u+.069,w+sign*.006,e),tip,mid,ink)
            m.quad(root,mid,tip,at(u+.059,w+sign*.076,e-.023),shade)
          }
          continue
        }
        const end=at(u+.27,w+side*.141,e-drop)
        const root=at(u,w,e),mid=at(u+.164,w+.062*side,e+.056)
        m.quad(root,at(u+.09,w+.142*side,e),end,mid,ink)
        m.quad(root,mid,end,at(u+.178,w-.043*side,e),shade)
      }
    }
  }
}

// F1342–46. The split trunk and flared white roots belong to tree 370.
// The painted buttress flares east along the verge, not into the lane.
function banyanFork(m:Lot){
  const p=(x:number,y:number,z:number):P=>[-1144.75+x,y,-295.62+z]
  const collar=(i:number,j:number)=>{
    const a=i*Math.PI/24,c=Math.cos(a),s=Math.sin(a)
    const rib=.5+.5*Math.cos(8*a-.04),flare=[1,.87,.31,.057,.022,0][j]
    const r=.422+.039*rib+.022*Math.sin(a*5)+flare*(.041+.207*rib)
    const y=[-.895,-.56,-.237,.278,.698,1.23][j]+.042*Math.sin(4*a+.3)
    const taper=j===5?.44:1
    return p((.056+c*r+.846*flare*Math.max(c,0)**5)*taper,y,(-.052+s*r*(.97-.23*flare))*taper)
  }
  for(let i=0;i<48;i++){
    for(let j=0;j<5;j++){
      const ink=j>=3?(i%6<2?0x67513c:0x796043):
        j===0?0xb5afa2:i%6<2?0xe6e2d8:i%6===3?0xb4b0a2:0xd2d0c6
      m.quad(collar(i,j),collar(i+1,j),collar(i+1,j+1),collar(i,j+1),ink)
    }
  }
  // Seven views of the elbow and the far crook. Shared rings avoid
  // exposing the open ends of individual cylinders inside the bend.
  const path=[
    [.095,.17,-.165,.258],[.12,.816,-.228,.255],[.189,1.677,-.281,.244],
    [.236,2.258,-.341,.249],[.512,3.515,-.782,.239],[.647,3.778,-.881,.21],
    [.905,3.854,-1.107,.19],[1.875,3.913,-1.935,.166],[2.348,3.965,-2.255,.159],
    [2.53,4.073,-2.464,.127],[2.665,4.791,-2.644,.089],[2.732,5.481,-2.739,.065]
  ]
  const ring=(i:number,j:number)=>{
    const [x,y,z,r]=path[i]
    const a=path[Math.max(0,i-1)],b=path[Math.min(i+1,path.length-1)]
    const slope=Math.atan2(b[1]-a[1],.72*(b[0]-a[0])-.694*(b[2]-a[2]))
    const u=r*Math.cos(j*Math.PI/6),v=r*Math.sin(j*Math.PI/6)
    return p(x+.694*u-.72*v*Math.sin(slope),y+v*Math.cos(slope),z+.72*u+.694*v*Math.sin(slope))
  }
  for(let j=0;j<12;j++){
    for(let i=1;i<path.length;i++){
      const ink=i>5?(j%4?0x59432f:0x634e37):j%3===0?0x81674b:0x72563c
      m.quad(ring(i-1,j),ring(i-1,j+1),ring(i,j+1),ring(i,j),ink)
    }
    const k=path.length-1
    m.tri(ring(k,j),ring(k,j+1),p(path[k][0],path[k][1],path[k][2]),0x584432)
  }
}

export function innerCrowns(m:Lot,datum:number){
  palm(m,[-1153.84,2.24+datum,-295.09],1.13,36)
  palm(m,[-1134.1,5.97+datum,-293.4],.89,19)
  banyanFork(m)
  const surface=m.grade.surface
  // The principal branch of the forked banyan projects over the lane.
  // Use the planted stem coordinates without adding a second trunk mask.
  for(const [id,a,b,y,r,side] of [
    [8478,-1151.06,-294.34,4.26,2.28,1],[370,-1144.75,-295.62,3.29,2.57,-1],
    [4438,-1138.85,-296.13,4.32,2.48,-1],[422,-1115.94,-278.74,4.22,2.91,-1],
    [423,-1100.63,-278.92,3.09,2.34,-1],[8530,-1097.5,-275.61,3.36,2.28,-1],
    [421,-1092.2,-276.35,3.72,2.18,-1]
  ]){
    const x=surface.trees?.[6*id]??a,z=surface.trees?.[6*id+2]??b
    if(Math.abs(x-a)>4||Math.abs(z-b)>4)continue
    const open=id===370||id===4438
    const h=y+datum+(id===370?.937:id===4438?.593:0)
    const start:P=[x,h-2.3,z],elbow:P=[x+.15,h-.63,z+.83*side]
    m.pipe(start,elbow,.137,0x544434,7)
    for(let i=0;i<3;i++){
      const end:P=[x+(i-1)*r*.91,h+(i%2)*.6,z+(1.37+i%2*1.25)*side]
      m.pipe(elbow,end,.089,0x493b2f,6)
      spray(m,end,r*(.81+.2*m.rand()),i%2,open)
    }
  }
  // Behind the rail, leaves obscure the embankment but leave the stair
  // openings readable. Anchor the short stems to their own patch of turf.
  for(const [x,z,y,r] of [
    [-1151.65,-293.88,.54,1.21],[-1148.73,-293.19,.37,1.55],
    [-1146.93,-293.41,.71,1.47],[-1142.54,-293.85,.8,1.72],
    [-1139.59,-293.54,.21,1.04],[-1137.64,-293.31,.08,.963],
    [-1135.96,-292.93,-.116,.833],[-1134.19,-292.76,.003,.898],
    [-1132.67,-292.31,-.132,.794],[-1127.42,-292.44,.51,1.46],
    [-1125.16,-291.2,.6,1.55],[-1122.18,-290.46,.33,1.38],
    [-1119.14,-288.85,.55,1.51],[-1116.74,-287.67,.21,1.56],
    [-1114.38,-286.72,.47,1.31]
  ]){
    const ground=surface.height(x,z),top:P=[x,Math.max(y+datum,ground+.47),z]
    m.pipe([x,ground-.09,z],top,.042,0x5e5032,5)
    spray(m,top,r,2)
    if(x>=-1139.59&&x<=-1132.67){
      for(let i=0;i<23;i++){
        const d=.74*Math.sqrt(i/23),a=i*2.4
        const stem:P=[x+r*d*Math.cos(a),top[1]+r*(.175-.65*d*d),z+r*d*Math.sin(a)]
        m.plant(stem,.427+.284*m.rand(),3)
      }
    }
  }
}
