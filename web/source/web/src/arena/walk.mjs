// SPDX-License-Identifier: MIT
// Walking and pathfinding use east, north, altitude (metres). There is one
// walk surface per room, plus open doorways, decks and sloping stair flights.
// No graph edges are allowed to skip between floors or across a wall.
const clamp=(v,m,M)=>Math.max(m,Math.min(M,v))
const length=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])
export const distance=length
export function isClear(id,x,y,layout) {
  const inside=(cx,cy,w,d)=>Math.abs(x-cx)<w/2+.32 && Math.abs(y-cy)<d/2+.32
  if(id==='main'){
    if(y>9.05&&Math.abs(x+3.5)>.63)return false
    if(layout==='teaching')return !Array.from({length:4},(_,i)=>inside(-16+13.74*i,0,10.38,.09)).some(Boolean)
    return layout==='volleyball'?!inside(0,0,.14,10.35):!inside(16.33,0,2.58,1.16)&&!inside(-16.33,0,2.58,1.16)
  }
  if(id==='hoops')return ![-32.9,-.77,.77,32.9].some(t=>inside(0,t,1.16,2.61))
  if(id==='pool'||id==='short'){
    const w=id==='pool'?50:25, d=id==='pool'?25:12.5
    if(inside(0,0,w+1.91,d+.19))return false
    return !inside((x<0?-1:1)*(w/2-4),y<0?-d/2:d/2,.78,1.16)
  }
  if(id==='bird')return !Array.from({length:7},(_,i)=>inside(0,(i-3)*8.11,.1,6.9)).some(Boolean)
  if(id==='net'||id==='upper')return !inside(0,0,.06,36.1)&&!inside(x<0?-10.86:10.86,0,12.84,.1)
  if(id==='table')return !inside(0,y<0?-4.59:4.59,12.38,.1)&&
    ![-9.19,0,9.19].some(t=>inside(x<0?-3.42:3.42,t,1.88,2.78))
  if(id==='lobby')return y<5.37&&!inside(0,-1.26,4.65,.55)&& !inside(0,-4.26,8.71,.77)&&!inside(0,-5.59,10.55,.56)&&
    !inside(x<0?-18.49:18.49,-3.35,4.8,5.57)&&!inside(x<0?-12.75:12.75,-5.62,4.2,.77)
  if(id==='class'&&layout==='billiards'){
    return ![-2,-1,0,1,2].some(i=>inside(-3.295,5.318*i,2.86,1.53)||inside(3.295,5.318*i,2.86,1.53))
  }
  if(id==='gym'){
    if(inside(0,-9.86,10.08,1.97)||inside(5.89,-5.24,.55,2.8))return false
    return ![-2.71,0,2.71].some(u=>[-1,0,1,2].some(v=>inside(u,1.91*v-4,1.24,.604)))
  }
  if(id==='cafe')return !inside(1.94,1,2.57,8.91)&&
    ![-2,-1,0,1,2].some(i=>inside(-2,i*3.07,.821,1.735))&&!inside(3,-5.81,.676,3.47)
  return true
}



const grid=.5
const hash=(x,y)=>(x+512)*4096+y+2048
const cell=(x,y)=>hash(Math.floor(x/8),Math.floor(y/8))
const rect=(x,y,a,b,c,d)=>x>=a&&x<=c&&y>=b&&y<=d

// Min-heap for sparse A* searches. Values are (estimated cost, cost, position).
function push(heap,item){
  let i=heap.length
  while(i){
    const j=(i-1)>>1
    if(heap[j][0]<=item[0])break
    heap[i]=heap[j];i=j
  }
  heap[i]=item
}
function pop(heap){
  const head=heap[0],tail=heap.pop()
  if(heap.length){
    let i=0
    while(i*2+1<heap.length){
      let j=i*2+1
      if(heap[j+1]&&heap[j+1][0]<heap[j][0])j++
      if(heap[j][0]>=tail[0])break
      heap[i]=heap[j];i=j
    }
    heap[i]=tail
  }
  return head
}
export class WalkMap {
  constructor(model,choice={}){
    this.model=model
    this.choice=choice
    this.buckets=new Map()
    const register=(bbox,data)=>{
      const [x,y,u,v]=bbox
      for(let i=Math.floor(x/8);i<=Math.floor(u/8);i++){
        for(let j=Math.floor(y/8);j<=Math.floor(v/8);j++){
          const k=hash(i,j)
          if(!this.buckets.has(k))this.buckets.set(k,[])
          this.buckets.get(k).push({x,y,u,v,...data})
        }
      }
    }
    for(const [id,r] of Object.entries(model.rooms)){
      const [a,b,h]=r.world
      const [xl,yl,xr,yr]=r.walk
      const swapped=r.origin[3]===90
      const local=(x,y)=>swapped?[y-b,a-x]:[x-a,y-b]
      const gates=r.doors.map(([x,y,q,w])=>{
        const dx=w/2-.255
        if(q===0)return [x-dx,yr-.31,x+dx,y+.42]
        if(q===1)return [x-.43,y-dx,xl+.31,y+dx]
        if(q===2)return [x-dx,y-.44,x+dx,yl+.31]
        return [xr-.31,y-dx,x+.43,y+dx]
      })
      if(id==='skate')gates.push([-1.91,1.92,1.91,3.01])
      if(id==='main')gates[0]=[-4.165,8.95,-2.835,16.28]
      const permits=(x,y)=>{
        const [u,v]=local(x,y)
        if(!rect(u,v,xl,yl,xr,yr)&&!gates.some(g=>rect(u,v,...g)))return false
        return isClear(id,u,v,choice[id]||r.sports[0])
      }
      const pad=id==='main'?8:4
      const bbox=swapped?[a-yr-pad,b+xl-pad,a-yl+pad,b+xr+pad]:[a+xl-pad,b+yl-pad,a+xr+pad,b+yr+pad]
      register(bbox,{room:id,name:r.name,level:r.level,h,local,permits})
    }
    for(const d of model.route.decks){
      for(const r of d.rects)register(r,{name:d.name,level:d.level,h:d.z,outdoor:d.outdoor})
    }
    for(const [index,st] of model.route.stairs.entries()){
      const [x,y,z]=st.a,[u,v,h]=st.b,w=st.width/2-.12
      const dx=x===u?w:0,dy=y===v?w:0
      const height=(a,b)=>z+(h-z)*(x===u?(b-y)/(v-y):(a-x)/(u-x))
      register([Math.min(x,u)-dx,Math.min(y,v)-dy,Math.max(x,u)+dx,Math.max(y,v)+dy],
        {name:st.name,level:st.level,stair:index,height,h:z})
    }
  }
  raw(x,y,z,limit=.255){
    let best=null,gap=limit
    const list=this.buckets.get(cell(x,y))
    if(!list)return null
    for(const q of list){
      if(!rect(x,y,q.x,q.y,q.u,q.v))continue
      const h=q.height?q.height(x,y):q.h,d=Math.abs(h-z)
      if(d>gap+1e-6||q.permits&&!q.permits(x,y))continue
      if(!best||d<gap-1e-6){best=q;gap=d}
    }
    return best
  }
  at(x,y,z,limit=.255){
    const q=this.raw(x,y,z,limit)
    if(!q)return null
    const h=q.height?q.height(x,y):q.h
    if(!q.room){
      const d=.221
      if(!this.raw(x-d,y,h)||!this.raw(x+d,y,h)||!this.raw(x,y-d,h)||!this.raw(x,y+d,h))return null
    }
    return {q,p:[x,y,h]}
  }
  // Sample the actual collision surface. A long frame and a guided walk
  // follow exactly the same checks, including the seams of every flight.
  // The step is finer than the 0.22 m edge margin: a coarser one can step
  // over the thin wedge an L-shaped deck leaves at an inner corner, and the
  // walker then stops on a path the planner called clear.
  trace(p,to){
    const n=Math.max(1,Math.ceil(Math.hypot(to[0]-p[0],to[1]-p[1])/.04))
    let z=p[2],s
    for(let i=1;i<=n;i++){
      s=this.at(p[0]+(to[0]-p[0])*i/n,p[1]+(to[1]-p[1])*i/n,z)
      if(!s)return null
      z=s.p[2]
    }
    return s
  }
  // A straight walk is offered only when a 0.1 m tube around it is clear. The
  // centre line alone can graze the corner of a wall, a deck or a court, and
  // one step then lands on the wrong side of that corner with no way forward.
  // The tube stops short of both ends, which are valid points themselves.
  canSee(p,to){
    const s=this.trace(p,to)
    if(!s||Math.abs(s.p[2]-to[2])>=.065)return false
    const dx=to[0]-p[0],dy=to[1]-p[1],len=Math.hypot(dx,dy)
    if(len<.3)return true
    const ux=dx/len,uy=dy/len,ox=-uy*.1,oy=ux*.1
    const ax=p[0]+ux*.12,ay=p[1]+uy*.12,bx=to[0]-ux*.12,by=to[1]-uy*.12
    return !!this.trace([ax+ox,ay+oy,p[2]],[bx+ox,by+oy,to[2]])&&
      !!this.trace([ax-ox,ay-oy,p[2]],[bx-ox,by-oy,to[2]])
  }
  step(p,dx,dy,slide=true){
    const target=[p[0]+dx,p[1]+dy]
    return this.trace(p,target)||(slide&&(this.trace(p,[target[0],p[1]])||this.trace(p,[p[0],target[1]])))||this.at(...p)
  }
  path(start,goal){
    if(!this.at(...start)||!this.at(...goal))return []
    if(this.canSee(start,goal))return [start,goal]
    const frontier=[],seen=new Map()
    const record=(x,y,p,g,prev)=>{
      const k=hash(x,y)*100+Math.round(p[2]*2)
      const old=seen.get(k)
      if(old&&old.g<=g+1e-6)return
      const node={x,y,p,g,prev,k}
      seen.set(k,node)
      push(frontier,[g+1.035*length(p,goal),node])
    }
    const x0=Math.round(start[0]/grid),y0=Math.round(start[1]/grid)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const x=x0+i,y=y0+j,s=this.trace(start,[x*grid,y*grid])
      if(s)record(x,y,s.p,length(start,s.p),null)
    }
    while(frontier.length){
      const [,n]=pop(frontier)
      if(n!==seen.get(n.k))continue
      if(length(n.p,goal)<.94&&this.canSee(n.p,goal)){
        const raw=[goal]
        for(let a=n;a;a=a.prev)raw.push(a.p)
        raw.push(start)
        raw.reverse()
        const line=[start]
        for(let k=0;k<raw.length-1;){
          let far=k+1
          for(let i=k+2;i<raw.length;i++){
            if(!this.canSee(raw[k],raw[i]))break
            far=i
          }
          k=far
          line.push(raw[k])
        }
        return line
      }
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        if(i===0&&j===0)continue
        const x=n.x+i,y=n.y+j
        const t=this.at(x*grid,y*grid,n.p[2],.413)
        if(!t)continue
        const p=t.p,g=n.g+length(n.p,p)
        const old=seen.get(hash(x,y)*100+Math.round(p[2]*2))
        if(old&&old.g<=g+1e-6)continue
        if(!this.canSee(n.p,p))continue
        record(x,y,p,g,n)
      }
    }
    return []
  }
}
