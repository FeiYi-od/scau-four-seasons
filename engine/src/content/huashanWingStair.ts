// SPDX-License-Identifier: MIT
// Two opposed flights above a single threshold. Both the visible mesh
// and the game's contact pages use these exact points.
import type {Point as P} from './xiyuanWest'
type Hit='step'|'wall'
type Quad=(a:P,b:P,c:P,d:P,ink:number,kind:number,hit?:Hit)=>void
export const wingThreshold=-.15
export const wingWells=[
  {n:10,z:-316.555,sign:1},
  {n:11,z:-325.463,sign:-1}
] as const
const cx=-1014.856,turn=-1014.591,end=-1012.364,rear=-1011.19,r=1.235
// The source's two right-angled returns are solid, 26 m tall boxes.
// Refit only the two western and two inner faces to the original north
// or south wall. Keep all other walls and their per-window contacts.
export function wellFace(p:Float32Array,j:number){
  const x=Math.min(p[j],p[j+3],p[j+6]),X=Math.max(p[j],p[j+3],p[j+6])
  if(x< -1016.016||X> -1011.42)return false
  const z=Math.min(p[j+2],p[j+5],p[j+8]),Z=Math.max(p[j+2],p[j+5],p[j+8])
  const eleven=z>=-328.89&&Z<=-324.805&&
    (X< -1015.61&&x>=-1016||z>=-325.12&&Z<=-324.805)
  const ten=z>=-316.48&&Z<=-313.221&&
    (X< -1015.58&&x>=-1015.886||z>=-316.48&&Z<=-316.14)
  if(!eleven&&!ten)return false
  const a=eleven?-1015.8:-1015.7,sign=eleven?1:-1
  const wall=eleven?-328.8:-313.3,corner=eleven?-325:-316.3
  for(let i=j;i<j+9;i+=3){
    // Unfold the return into its parent wall, preserving the original
    // long-wall endpoint, window contacts and face heights.
    const dx=p[i]-a,dz=p[i+2]-wall
    p[i]=a+(eleven?1.746:2.675)+sign*dz+dx
    p[i+2]=wall+Math.min(.043,Math.abs(p[i+2]-corner))*.01*sign
  }
  return true
}
export function wingStairs(put:Quad,level=wingThreshold){
  const white=0xe1dfd3,tile=0xb78d7d,steel=0x888b85
  const nose=[
    [-.47,0,-.405,.095,0xcac9bd],[-.405,.095,-.295,.095,white],
    [-.295,.095,-.199,.095,0x8ea9a3],[-.199,.095,.003,.095,white],
    [.003,.095,.041,.095,0xf3f0e7],[.041,.095,.041,0,0xdedcd3],[.041,0,0,0,white]]
  for(const {sign,z:axis,n} of wingWells){
    // Positive local Z always faces the external gallery.
    const p=(x:number,h:number,z:number):P=>[x,h,axis+z*sign]
    const point=(i:number,h:number,d=0):P=>{
      const a=(i/20-.5)*Math.PI
      return p(cx-(r+d)*Math.cos(a),h,(r+d)*Math.sin(a))
    }
    const face=(x:number,X:number,z:number,y:number,Y:number,c:number,hit?:Hit,k=106)=>
      put(p(x,y,z),p(X,y,z),p(X,Y,z),p(x,Y,z),c,k,hit)
    const endFace=(x:number,z:number,Z:number,y:number,Y:number,c:number,hit?:Hit,k=106)=>
      put(p(x,y,z),p(x,y,Z),p(x,Y,Z),p(x,Y,z),c,k,hit)
    const deck=(x:number,X:number,z:number,Z:number,h:number,c:number,d=.137)=>{
      put(p(x,h,z),p(X,h,z),p(X,h,Z),p(x,h,Z),c,104,'step')
      put(p(x,h-d,z),p(X,h-d,z),p(X,h-d,Z),p(x,h-d,Z),0x928c7f,107)
      for(const t of [z,Z])face(x,X,t,h-d,h,0xbab4a7)
      for(const u of [x,X])endFace(u,z,Z,h-d,h,0xb3afa2)
    }
    // The original 11 west eave is at 2.135. The internal landing
    // connects to the 2.670 slab, without moving the external eave.
    if(n===11){
      deck(-1014.79,-1010.17,1.225,2.768,2.67,0xbab4a8)
      face(-1014.79,end,1.235,2.67,3.57,tile,'wall')
      endFace(-1014.79,1.235,2.768,2.67,3.578,tile,'wall')
      endFace(-1010.17,1.235,2.768,2.67,3.578,tile,'wall')
    }
    // An open, recessed doorway. Both jambs and the head remain out of
    // the 1.22 m-wide route from the gallery into the first flight.
    const opening=(h:number)=>{
      const t=r+.015
      face(end-.142,end+.048,t,h,h+2.34,white,'wall')
      face(rear-.064,rear+.068,t,h,h+2.34,white,'wall')
      face(end-.142,rear+.068,t,h+2.18,h+2.34,white,'wall')
      face(end+.048,rear-.064,t,h+2.13,h+2.18,0x55564f)
      for(const x of [end+.053,rear-.07]){
        endFace(x,t-.11,t+.096,h,h+2.135,0x786b5b)
        face(x-.022,x+.022,t+.094,h,h+2.165,0x555953)
      }
      // An open leaf against the back wall with a glazed top light.
      endFace(rear-.046,.086,1.169,h+.028,h+2.105,0x766e62)
      endFace(rear-.052,.182,1.083,h+.858,h+1.976,0x495451)
      endFace(rear-.056,.61,.647,h+.856,h+1.981,0xa8a599)
      endFace(rear-.062,.188,.243,h+.713,h+1.025,white)
    }
    deck(end,rear,-r,r,level,0xbbb7ab)
    deck(end-.19,rear+.046,r,n===10?2.946:2.811,level,0xbbbaaf)
    for(let i=0;i<20;i++){
      const j=i+1
      put(point(i,level-.228),point(j,level-.228),point(j,.635),point(i,.635),tile,106,'wall')
      put(point(i,level-.012,.013),point(j,level-.012,.013),point(j,level+.129,.013),point(i,level+.129,.013),0x83776a,104)
    }
    for(const t of [r,-r]){
      face(cx,end,t,level-.228,.635,tile,'wall')
      for(const x of [cx,end]){
        face(x-.108,x+.108,t*1.007,level-.087,21.579,white,'wall')
        for(const u of [x-.108,x+.108])endFace(u,t-.085,t+.085,level-.082,21.564,0xccc8bb)
      }
    }
    endFace(rear,-r,r,level-.165,21.573,0x756c61,'wall')
    // Include every occupied storey. Lower rise uses the actual door threshold,
    // while every shared floor and balcony retains the source datum.
    for(let j=0;j<7;j++){
      const h=j===0?level:2.67+3.15*(j-1)
      const mid=1.095+3.15*j,next=2.67+3.15*j
      opening(h)
      deck(end,rear,-r,r,next,0xbcb7aa)
      // The gallery and the wells are on slightly different bearings.
      // The short transition runs to the original slab edge at each
      // jamb. Keep the exposed copper nosing just below the floor.
      if(n===10||j>0){
        const lip=(x:number,y:number):P=>{
          const s=n===10?x+1033.05+.00422*2.015:x+1048.09-.00473*(11.397+1.859)
          const length=n===10?47.186:49.215
          // East contacts interpolate the entire balcony strip, including
          // the final 56 mm wall fillet, between the two outside corners.
          const begin=j+1<=4&&n===10?.846:Math.max(0,j-3)*4.85
          const drift=(u:number)=>n===10?.078*Math.min(1,u/19.989)
            +.033*Math.max(0,Math.min(1,(u-19.989)/15.227))
            +.044*Math.max(0,(u-35.216)/11.97):
            .166*Math.min(1,u/33.966)+.178*Math.max(0,(u-33.966)/15.249)
          const finish=length-.056
          const z=(n===10?-315.216:-326.735)-drift(begin)
            -(s-begin)*(drift(finish)-drift(begin))/(finish-begin)
          return [x,y,z+sign*.009]
        }
        const a=p(end,next,r),b=p(rear,next,r),c=lip(rear,next-.001),d=lip(end,next-.001)
        put(a,b,c,d,0xc3bdae,104,'step')
        put(p(end,next-.137,r),p(rear,next-.137,r),lip(rear,next-.138),lip(end,next-.138),0x807d72,104)
        for(const x of [end,rear])
          put(p(x,next-.137,r),lip(x,next-.138),lip(x,next-.001),p(x,next,r),0xa89e8d,106)
      }
      deck(cx,turn,-r,r,mid,0xbdb8ad,.174)
      for(let i=0;i<20;i++){
        const b=i+1
        const a=point(i,mid),v=point(b,mid)
        put([cx,mid,a[2]],a,v,[cx,mid,v[2]],0xb5afa1,104,'step')
        put(p(cx,mid-.469,0),point(i,mid-.469),point(b,mid-.469),p(cx,mid-.469,0),0x807969,107)
        for(const [dy,d,dy2,D,c] of nose)
          put(point(i,mid+dy,d),point(b,mid+dy,d),point(b,mid+dy2,D),point(i,mid+dy2,D),c,106)
        put(point(i,mid),point(b,mid),point(b,mid+.899),point(i,mid+.899),tile,106,'wall')
        put(point(i,mid+.869,.031),point(b,mid+.869,.031),point(b,mid+.983,.031),point(i,mid+.983,.031),white,106)
        put(point(i,mid+.983,.031),point(b,mid+.983,.031),point(b,mid+.983,-.113),point(i,mid+.983,-.113),white,106)
      }
      // From the door, climb to the west-facing half landing, turn,
      // then climb back towards the gallery. A vertical riser and a
      // tread always share the same leading edge.
      for(const first of [true,false]){
        const low=first?h:mid,high=first?mid:next,dh=high-low
        const count=Math.max(7,Math.ceil(dh/.176))
        const x=first?end:turn,X=first?turn:end,t=first?1:-1
        const a=first?.044:-r+.053,b=first?r-.053:-.044
        for(let k=0;k<count;k++){
          const u=x+(X-x)*k/count,v=x+(X-x)*(k+1)/count,y=low+dh*(k+1)/count
          const m=Math.min(u,v),M=Math.max(u,v)
          deck(m,M,a,b,y,(k+j)%3===0?0xb2afa4:0xbfbaad,dh/count+.052)
          endFace(u,a,b,y-.042,y,0xd6d2c7)
          endFace(u,a,b,y-.057,y-.042,0x787569)
        }
        // Sloping underside of a poured concrete stair. Keep the tread
        // nosings above, conceal their block bottoms when seen from below.
        put(p(x,low-.169,a),p(x,low-.169,b),p(X,high-.169,b),p(X,high-.169,a),0xb7b3a5,107)
        for(const side of [.053,1.21]){
          const z=side*t
          const ramp=(A:number,B:number,c:number,hit?:Hit)=>
            put(p(x,low+A,z),p(X,high+A,z),p(X,high+B,z),p(x,low+B,z),c,105,hit)
          ramp(-.17,.946,side<1?0xc9c3b7:0xbaa293,'wall')
          ramp(.946,1.021,steel)
          put(p(x,low+1.021,z-.033),p(X,high+1.021,z-.033),
            p(X,high+1.021,z+.033),p(x,low+1.021,z+.033),0xd2cfc5,105)
        }
      }
      for(const t of [r,-r]){
        face(cx,turn,t,mid-.049,mid+.92,tile,'wall')
        face(cx,turn,t,mid+.92,mid+.99,white)
      }
      face(end,rear,-r,h,h+.911,tile,'wall')
      face(end,rear,-r,h+.911,h+.981,white)
    }
  }
}
