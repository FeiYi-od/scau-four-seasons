// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {innerRidePoint as lane} from '../src/content/hs2Inner'
import type {Vec} from '../src/content/schema'
import {RoadPlanner} from '../src/systems/roadPlanner'

const {surface:s}=compileAtlas('content/campus/atlas.json')
const g=s.roads!,planner=new RoadPlanner(s)
const line=(id:string)=>g.meta.roads.find(w=>w[0]===id)![4]
const road=line('614119191.0')
const walk={walkClearance:true,radius:1.5,startRadius:1.5}
const ride={riding:true,radius:1.5,startRadius:1.5}

test('Huashan inner lane / keep both ends and tie the seven walks to the new axis',()=>{
  assert.deepEqual(road[0],[-1339.84,-230])
  assert.deepEqual(road.slice(-3),[[-1078.39,-279.73],[-1074.99,-287.56],[-1064.83,-291.52]])
  const joins=new Set(road.map(p=>p.join()))
  for(const id of ['hs.walk.d05.3','865860589.0','hs.walk.d02.1','hs.path.d02-03',
    '865860590.0','hs.walk.d07.5','hs.walk.d03.2']){
    const path=line(id)
    assert(joins.has(path[0].join())||joins.has(path.at(-1)!.join()),id)
  }
  for(const [x,z] of road)if(x>=-1206&&x<=-1085)assert(Math.abs(z-lane(x)[2])<.01)
  assert(Math.abs(lane(-1174)[2]+300.56)<.1)
  // The third hall and both shelters share a bench. Only the doorways descend.
  assert(Math.abs(lane(-1198)[1]-lane(-1151)[1])<.03)
  assert(Math.abs(lane(-1094)[1]-lane(-1151)[1])<.11)
})

test('Huashan inner lane / continuous brick support across both wheel tracks',()=>{
  const previous=new Map<number,number>()
  for(let x=-1205.5;x<=-1094;x+=.25){
    const [,y,z]=lane(x)
    for(const t of [-.45,0,.45]){
      const h=s.roadHeight(x,z+t),levels=s.levels(x,z+t)
      const label=[x,z+t].join()
      assert(Math.abs(h-y)<.02,label)
      assert(levels.some(q=>/^surface\.hs2-inner-walk\d+-deck/.test(q.id)&&Math.abs(q.y-h)<.007),label)
      assert(!levels.some(q=>q.y>h+.08&&q.y<h+1.76),label)
      assert(Math.abs(h-(previous.get(t)??h))<.023,label)
      previous.set(t,h)
    }
    if(Number.isInteger(x)){
      const k=g.cell(x,z)
      assert(planner.allowed(k,walk)&&planner.allowed(k,ride),'closed on '+x)
    }
  }
})

// Sample each smoothed chord. The previous grid gave a successful route
// via the old lawn, over eleven metres away from the actual bricks.
test('Huashan inner lane / walking and riding hold the turn past the shelter in both directions',()=>{
  for(const [a,b] of [[-1205.6,-1094],[-1174,-1108.24]])for(const [start,end] of [[a,b],[b,a]]){
    for(const opt of [walk,ride]){
      const route=planner.route(lane(start),lane(end),opt)
      assert(route&&route.distance<Math.abs(b-a)*1.12)
      for(let j=1;j<route.points.length;j++){
        const [x,,z]=route.points[j-1],[u,,v]=route.points[j]
        const n=Math.ceil(Math.hypot(u-x,v-z)/.2)
        for(let i=0;i<=n;i++){
          const a=x+(u-x)*i/n,b=z+(v-z)*i/n,d=Math.abs(b-lane(a)[2])
          assert(d<1.6,'left lane at '+[a,b])
          if(a>=-1139&&a<=-1136)assert(d<.23,'cut scooter bay at '+[a,b])
        }
      }
    }
  }
})

test('Huashan 1–2 / the two ranks at the diagonal stairs stay clear of both routes',()=>{
  // F1291–1308. A valid path on the old lattice could still run
  // through a parked scooter between successive routing cells.
  const one:Vec=[-1297.24,-.887,-239.83],two:Vec=[-1258.10,-.869,-264.93]
  const walls=new Set<Float32Array>()
  for(const [x,z] of [[-1290,-244],[-1278,-252]]){
    for(const row of s.pages.get(s.cell(x,z))??[]){
      if(row.support||!/^hs2-inner-walk[12]-wall/.test(row.kind))continue
      walls.add(s.triangles(row))
    }
  }
  const edges:number[][]=[]
  for(const p of walls)for(let i=0;i<p.length;i+=9){
    if(Math.max(p[i+1],p[i+4],p[i+7])< -.8||Math.min(p[i+1],p[i+4],p[i+7])>.86)continue
    for(let k=i;k<i+9;k+=3){
      const next=k===i+6?i:k+3,dx=p[next]-p[k],dz=p[next+2]-p[k+2]
      if(dx||dz)edges.push([p[k],p[k+2],dx,dz])
    }
  }
  assert(edges.length>0)
  for(const [a,b] of [[one,two],[two,one]])for(const opt of [walk,ride]){
    const trip=planner.route(a,b,opt)
    assert(trip&&trip.distance<52)
    for(let j=1;j<trip.points.length;j++){
      const x:number=trip.points[j-1][0],z:number=trip.points[j-1][2]
      const [u,,v]=trip.points[j]
      const n=Math.ceil(Math.hypot(u-x,v-z)/.1)
      for(let h=0;h<=n;h++){
        const px:number=x+(u-x)*h/n,pz:number=z+(v-z)*h/n
        for(const [x0,z0,dx,dz] of edges){
          const ox=px-x0,oz=pz-z0
          const t=Math.max(0,Math.min(1,(ox*dx+oz*dz)/(dx*dx+dz*dz)))
          if((ox-t*dx)**2+(oz-t*dz)**2<.48**2)assert.fail('parked vehicle at '+[px,pz])
        }
      }
    }
  }
})

test('Huashan inner lane / through crossings serve the doors and step landings',()=>{
  for(const [x,u,v] of [[-1231.7,-1228.65,-269.8],[-1211.22,-1208.84,-276.65],[-1205.6,-1208,-297.4],[-1170,-1170,-311],
    [-1130.24,-1130.9,-278.39],[-1110.38,-1109.69,-277.14],[-1107.5,-1105.3,-292.8]]){
    const a=lane(x),b:Vec=[u,s.roadHeight(u,v),v]
    for(const [start,end] of [[a,b],[b,a]]){
      const path=planner.route(start,end,walk)
      assert(path&&path.distance<Math.hypot(x-u,a[2]-v)+2.5,'detour at '+x)
    }
  }
  for(const [x,z] of [[-1131,-285],[-1110,-282]]){
    const k=g.cell(x,z)
    assert(planner.allowed(k,walk)&&!planner.allowed(k,ride),'stair '+[x,z])
  }
})

test('Huashan inner lane / no buried landing or dropped tread behind the white shelter',()=>{
  // Sample the actual line of each staircase. The upper end used to fall
  // outside the road query, and the terrain cut began at the first riser.
  for(const [x,z,u,v,from] of [[-1130.24,-296,-1130.9,-278.39,-294.25],[-1110.38,-288.48,-1109.69,-277.14,-285.5]]){
    for(let b=from;b<v;b+=.125){
      const a=x+(u-x)*(b-z)/(v-z),label=[a,b].join()
      const deck=s.levels(a,b).find(q=>/^surface\.hs2-inner-link[56]-deck/.test(q.id))
      assert(deck,label)
      assert(s.height(a,b)<deck.y,label)
      assert(Math.abs(s.roadHeight(a,b)-deck.y)<.02,label)
    }
  }
})

test('Huashan 7 / the west link follows the court, stair and upper landing both ways',()=>{
  const spur=line('hs.link.d07.2')
  assert(line('852603770.0').some(([x,z])=>x===spur[0][0]&&z===spur[0][1]))
  const foot:Vec=[-1080.8246,1.4487,-247.7464],door:Vec=[-1093.1,2.67,-259.64]
  for(const [a,b] of [[foot,door],[door,foot]]){
    const path=planner.route(a,b,walk)
    assert(path&&path.distance>24&&path.distance<30,'missing west return')
    for(const [x,z,h] of [[-1080,-254,.74],[-1089,-256.65,.637],[-1095,-257,2.67]]){
      assert(path.points.some(([u,y,v])=>Math.hypot(u-x,v-z)<.6&&Math.abs(y-h)<.12))
    }
    for(const [x,y,z] of path.points){
      assert(Math.abs(s.roadHeight(x,z)-y)<.012)
      assert(s.levels(x,z).some(p=>!p.id.startsWith('surface.ground.')&&Math.abs(p.y-y)<.012))
    }
  }
  assert(!planner.allowed(g.cell(-1092,-257),ride))
  assert(!planner.allowed(g.cell(-1092,-255),walk))
})
