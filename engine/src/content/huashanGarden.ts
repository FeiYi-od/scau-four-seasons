// SPDX-License-Identifier: MIT
// The five tiled nosings are behind the parking rank. The garden landing
// serves the lowest residential gallery. The eastern drive remains above
// this court and is reached separately via the stairs in the two wings.
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
type Quad=(a:P,b:P,c:P,d:P,ink:number,kind:number,hit?:'step'|'wall')=>void
export const forecourt=-.75
export const lowerGallery=-.15
export const nose=-1033.29
export const run=.292
export const gardenEdge=nose+5*run
export const back=-1011.15
export const beds=[
  [-1028.969,-1017.637,-325.393,-322.362],
  [-1028.969,-1017.637,-319.442,-316.226]
] as const
export const treeBox=[-1031.038,-1030.064,-323.46,-319.49] as const

export function courtFootings(g:SurfaceData){
  const h=g.shape
  for(let x=-1026;x<=-1010;x+=2)for(let z=-330;z<=-312;z+=2){
    const i=(z-h.z)/h.step*g.cols+(x-h.x)/h.step
    if(g.wet[i>>3]&(1<<(i&7))||g.roads?.bridge(x,z))continue
    g.grid[i]=Math.min(g.grid[i],-32)
  }
  for(let i=0;i<g.trees.length;i+=6){
    const x=g.trees[i],z=g.trees[i+2]
    if(x>gardenEdge&&x<back&&z>-328.7&&z<-313.22)g.trees[i+1]=lowerGallery-.036
    if(Math.hypot(x+1030.569,z+321.92)<.04)g.trees[i+1]=lowerGallery+.114
  }
}

export function gardenCourt(put:Quad){
  const step=(a:P,b:P,c:P,d:P,col:number,k=104)=>put(a,b,c,d,col,k,'step')
  const wall=(a:P,b:P,c:P,d:P,col:number,k=106)=>put(a,b,c,d,col,k,'wall')
  const top=(x:number,X:number,z:number,Z:number,h:number,c:number,k=106)=>
    step([x,h,z],[x,h,Z],[X,h,Z],[X,h,z],c,k)
  const front=(x:number,z:number,Z:number,h:number,H:number,c:number,k=104)=>
    put([x,h,z],[x,h,Z],[x,H,Z],[x,H,z],c,k)
  const Z0=-328.62,Z1=-313.211,inner=-323.276,outer=-314.636
  const y=lowerGallery
  // Five white tiled risers. End tiles and individual seams turn with the
  // tread. Both the side passages and the wide middle run reach the court.
  for(let i=0;i<5;i++){
    const x=nose+i*run,X=x+run,H=forecourt+(i+1)*(y-forecourt)/5
    const h=i?H-(y-forecourt)/5:-1.25
    top(x,X,inner,outer,H,i%2?0xd5cab5:0xded5c8,104)
    front(x,inner,outer,h,H,0x89847c)
    const n=78
    for(let j=0;j<n;j++){
      const z=inner+(outer-inner)*j/n
      front(x-.0021,z+.007,z+(outer-inner)/n-.007,H-.122,H-.017,(j+3*i)%7?0xf1ead8:0xe2d8c9,105)
    }
    put([x-.012,H-.018,inner],[x-.012,H-.018,outer],[x-.012,H,outer],[x-.012,H,inner],0xb5aa95,104)
    put([x-.012,H,inner],[x-.012,H,outer],[x,H,outer],[x,H,inner],0xeee2cb,104)
    for(const z of [inner,outer])
      wall([x,-1.32,z],[X,-1.32,z],[X,H,z],[x,H,z],0xbeb5a9)
  }
  // Return steps along both wings meet the graded parking apron.
  for(const [z,Z,start] of [[Z0,inner,-.767],[outer,Z1,-.634]]){
    const n=z===Z0?5:4
    for(let j=0;j<n;j++){
      const x=gardenEdge-(n-j)*run,H=start+(y-start)*(j+1)/n
      top(x,x+run,z,Z,H,0xc7bdad)
      front(x,z,Z,j?H-(y-start)/n:-1.33,H,0xc8bdae)
    }
  }
  // Joint lines follow the full level court, including the former central flight.
  const widths=[Z0,-326.92,-325.99,-322.08,-319.75,-315.67,-315.25,Z1]
  for(let j=1;j<widths.length;j++)for(let i=0;i<12;i++){
    const x=gardenEdge+(back-gardenEdge)*i/12,X=gardenEdge+(back-gardenEdge)*(i+1)/12
    const z=widths[j-1],Z=widths[j]
    top(x,X,z,Z,y,j===4?0xbfb49c:(i+j)%3===1?0xcac3b7:0xc6bfb2)
    put([x,y+.002,z],[x,y+.002,Z],[x+.009,y+.002,Z],[x+.009,y+.002,z],0xa6a096,105)
  }
  // The warm, square-tiled ledge runs along the planting behind the steps.
  for(const [x,X,z,Z] of [treeBox,...beds]){
    const frontBed=x===treeBox[0]
    const cap=y+(frontBed?.282:.193),soil=y+(frontBed?.175:.066),b=frontBed?.164:.106
    const outline=[[x,z],[X,z],[X,Z],[x,Z]]
    const f=(u:number,v:number,h:number):P=>[u,h,v]
    const inner=(u:number,v:number,h:number):P=>[u+(u===x?b:-b),h,v+(v===z?b:-b)]
    for(let j=0;j<4;j++){
      const [u,v]=outline[j],[a,d]=outline[(j+1)%4]
      const p=f(u,v,cap),q=f(a,d,cap),s=inner(u,v,cap),t=inner(a,d,cap)
      wall(f(u,v,y-.042),f(a,d,y-.042),q,p,frontBed?0xbc9077:0xb1aa9b)
      step(p,q,t,s,frontBed?0xd8ac90:0xe3dfcf)
      put(s,t,inner(a,d,soil),inner(u,v,soil),0x7d755e,104)
    }
    top(x+b,X-b,z+b,Z-b,soil,0x7e8f53,4)
    if(frontBed){
      top(x-.119,x,z+.09,Z-.09,cap-.01,0xc59d81)
      front(x-.119,z+.09,Z-.09,cap-.109,cap-.01,0xb38b70,106)
    }
  }
  // Basement-facing wall of the existing raised eastern entrance. Its
  // two returns stop behind the stairwells. The retaining wall closes below
  // the upper floor and has no opening into the garden at that elevation.
  const a=back,zL=-328.872,zR=-313.227
  for(let i=0;i<7;i++){
    const z=zL+(zR-zL)*i/7,Z=zL+(zR-zL)*(i+1)/7
    wall([a,-.29,z],[a,-.29,Z],[a,5.814,Z],[a,5.814,z],0xb18270)
    top(a,-1009.96,z,Z,5.814,0xc9bca8)
    for(const h of [2.341,5.481]){
      front(a-.029,z,Z,h,h+.221,0xe3ddcf,106)
      front(a-.031,z,Z,h+.057,h+.126,0x86a19c,104)
    }
    front(a-.038,z,z+.114,y,5.793,0xe4e0d5,106)
  }
  // Close the upper perimeter above both the new beds and the retired flight.
  wall([a,5.814,-326.778],[a,5.814,-315.146],[a,6.84,-315.146],[a,6.84,-326.778],0xe6e1d9)
}

// The original straight flight crossed four physics tiles. Discard only
// its own treads. Keep the upper entry, wing stairs, exits and shared IDs.
export function replaceOldFlight(s:SurfaceData,edges:Map<ContactPage,Float32Array>){
  const checked=new Set<ContactPage>(),empty=new Set<ContactPage>()
  for(const tile of s.pages.values())for(const row of tile){
    if(checked.has(row)||!/^surface\.hsreal-(east-steps|east-rail)\.-3[23]\.-1[01]$/.test(row.key))continue
    checked.add(row)
    const p=edges.get(row)??s.triangles(row),kept:number[]=[]
    for(let j=0;j<p.length;j+=9){
      const x=(p[j]+p[j+3]+p[j+6])/3,z=(p[j+2]+p[j+5]+p[j+8])/3
      if(row.kind==='hsreal-east-steps'&&x>=-1026.01&&x<=-1011.99&&z>=-323.01&&z<=-317.99)continue
      // The low-detail three-car prop at the stair has been replaced by
      // individually grounded cars, each with its own full vehicle hull.
      if(row.kind==='hsreal-east-rail'&&x>=-1040.59&&x<=-1033.46&&z>=-327.58&&z<=-323.39&&
        Math.max(p[j+1],p[j+4],p[j+7])<.76)continue
      kept.push(...p.subarray(j,j+9))
    }
    if(kept.length===p.length)continue
    if(!kept.length){empty.add(row);edges.delete(row)}
    else edges.set(row,Float32Array.from(kept))
  }
  for(const [k,tile] of s.pages)if(tile.some(row=>empty.has(row)))s.pages.set(k,tile.filter(row=>!empty.has(row)))
}
