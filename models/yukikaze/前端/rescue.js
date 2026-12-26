// SPDX-License-Identifier: MIT
import * as T from 'three';

const {abs, cos, sin, hypot, sign} = Math;
const {lerp, smoothstep} = T.MathUtils;

// The same wave phases and heading transform as voyage.js. The falls stay
// attached at the waterline so a moving ship cannot leave its passenger behind.
function surface(state, x, z) {
  const c=cos(state.heading), s=sin(state.heading), t=state.time;
  const a=x*c+z*s+state.x, b=z*c-x*s+state.z;
  return state.heave+x*sin(state.trim)-z*sin(state.roll)
       + .117*sin(.133*a+.217*b+1.52*t)+.086*sin(-.36*a+.11*b+1.87*t)
       + .062*sin(.256*a+.628*b+2.52*t)+.042*sin(.656*a-.84*b+3.12*t)
       + .036*sin(.077*a+1.72*b+3.98*t);
}

export function makeRescue({model,deck,state,camera,play,hint}) {
  const p=deck.p, boats=[], rings=[], lookup=new Map();
  const get=name=>model.getObjectByName('Shell_'+name);
  const spot=new T.Vector3(), carry=new T.Vector3();
  let held=null, ride=null, watch=null, dirty=false;

  for (const side of ['P','S']) {
    for (const position of ['Fore','Waist']) {
      const id=position+'_'+side, hull=get('Tender_'+id);
      const head=get('DavitHead_'+id), falls=get('DavitFalls_'+id);
      const rail=get('DavitRail_'+id), winch=get('Davit_'+id);
      const pos=hull.position.clone(), dir=sign(pos.z);
      const boat={id,hull,head,falls,rail,winch,pos,dir,progress:0,goal:0,
        radius:hull.userData.lengthM*.31, out:dir*6.88,
        station:side==='P'?'左舷':'右舷'};
      boats.push(boat);
      for (const n of [hull,head,falls,rail,winch]) {
        n.matrixAutoUpdate=true;
        lookup.set(n,{boat,winch:n!==hull});
      }
    }
    for(const position of ['Forward','Dynamo','Stores','Aft']) {
      const id=position+'_'+side, node=get('LifeRing_'+id), rack=get('RingRack_'+id);
      const ring={id,node,rack,pos:rack.position.clone(),dir:sign(rack.position.z)};
      node.matrixAutoUpdate=true;
      rings.push(ring);
      for(const n of [node,rack])lookup.set(n,{ring});
    }
  }

  function near(r) {
    const dz=p.z-r.pos.z,dx=p.x-r.pos.x;
    // A person standing inside the cabin should not be able to reach through it.
    return dz*r.dir>0 && hypot(dx,dz)<(r.id.startsWith('Stores')?2.56:1.73);
  }
  function onDeck(b) {
    return sign(p.z)===b.dir && abs(p.x-b.pos.x)<b.radius+.94 &&
      abs(p.z)>2.57 && abs(p.z-b.pos.z)<1.68;
  }
  function ready() {
    return !p.seat && !deck.moving && !p.up && (!p.level||p.level==='deck') && abs(deck.eye().y-4.46)<.42;
  }
  function faces(x,z) {
    const dx=x-p.x,dz=z-p.z;
    return (-dx*cos(p.yaw)+dz*sin(p.yaw))/(hypot(dx,dz)||1);
  }
  function command(b,winch) {
    const underway=b.goal!==b.progress;
    const title=underway?(b.goal?'正在放艇':'正在收艇'):
      b.progress===0?'放下小艇':winch?'绞收小艇':'登上小艇';
    return {rescue:true,boat:b,winch,title};
  }
  function option() {
    if(ride)return {rescue:true,title:'返回母舰'};
    if(!ready())return null;
    for(const ring of rings) {
      if(near(ring)&&(!held||held===ring)&&faces(ring.pos.x,ring.pos.z)>.48)
        return {rescue:true,ring,title:held?'挂回救生圈':'取下救生圈'};
    }
    for(const b of boats) {
      if(!onDeck(b))continue;
      const dx=abs(p.x-b.pos.x);
      if(b.goal!==b.progress)return command(b,false);
      if(b.progress===0) {
        // Aim at any part of the gunwale, not just the geometric centre.
        const targetX=T.MathUtils.clamp(p.x,b.pos.x-b.radius,b.pos.x+b.radius);
        if(faces(targetX,b.pos.z)>.33 || (dx<b.radius+.27 && abs(p.z-b.pos.z)<.54))
          return command(b,false);
      } else {
        const beside=abs(p.z)>3.23;
        const winch=!beside||abs(dx-b.radius)<.57;
        return command(b,winch);
      }
    }
    return null;
  }

  function putBack() {
    if(!held)return;
    const n=held.node;
    model.add(n);dirty=true;
    n.position.copy(held.pos);
    n.rotation.set(0,0,0);
    n.visible=n.castShadow=true;
    held=null;
  }
  function ringAction(r) {
    if(!near(r))return;
    if(held===r) {
      putBack();play('sit');hint('已挂回救生圈');
    } else if(held) {
      hint('请先挂回手中的救生圈');
    } else {
      held=r;dirty=true;
      if(!camera.parent)model.parent.add(camera);
      camera.add(r.node);
      r.node.castShadow=false;
      play('sit');hint('已取下救生圈，回到挂架可挂回');
    }
  }

  function act(item) {
    if(ride) {
      if(ride.t===1) {ride.back=true;play('step')}
      return;
    }
    if(!item?.rescue || !ready())return;
    if(item.ring) {ringAction(item.ring);return}
    const b=item.boat;
    if(!b || !onDeck(b) || b.goal!==b.progress)return;
    if(b.progress===0 || item.winch) {
      b.goal=1-b.progress;
      if(b.goal) {
        const {x,z,yaw,pitch}=p;
        const out=b.dir*(Math.PI*.5-.246)-yaw;
        watch={boat:b,x,z,yaw,pitch,startYaw:yaw,startPitch:pitch,
          delta:Math.atan2(sin(out),cos(out))};
      } else watch=null;
      play('door');
      hint(b.goal?'吊架外伸，正在放艇':'正在绞收小艇');
      return;
    }
    if(abs(p.z)<3.23) {hint('请走到舷边登艇');return}
    ride={boat:b,from:deck.eye().clone(),back:false,t:0,yaw:p.yaw,pitch:p.pitch};
    play('step');
  }
  function hit(node) {
    if(ride || !ready())return false;
    while(node && node!==model && !lookup.has(node))node=node.parent;
    const data=lookup.get(node);
    if(!data)return false;
    if(data.ring) {
      if(!near(data.ring))return false;
      ringAction(data.ring);
    } else {
      if(!onDeck(data.boat))return false;
      act(command(data.boat,data.winch));
    }
    return true;
  }

  function pose(b) {
    const t=b.progress, lift=smoothstep(t,0,.17), reach=smoothstep(t,.17,.49);
    const lower=smoothstep(t,.49,1);
    const {hull,head,rail,falls,pos}=b;
    const z=lerp(pos.z,b.out,reach);
    const level=surface(state,pos.x,z), roll=.032*sin(2*state.time+pos.x);
    hull.position.set(pos.x,lerp(pos.y+lift*.793,level-.199,lower),z);
    hull.rotation.x=lower*(roll+state.roll*.63);
    hull.rotation.z=lower*.031*(surface(state,pos.x+1,z)-surface(state,pos.x-1,z));
    head.position.z=falls.position.z=z;
    rail.scale.z=1+abs(z-pos.z)/.33;
    falls.scale.y=(falls.position.y-hull.position.y-1.464)/.956;
  }
  function leave() {
    watch=null;
    if(ride) {
      p.yaw=ride.yaw;p.pitch=ride.pitch;ride=null;
    }
    putBack();
  }
  function reset() {
    leave();
    for(const b of boats){b.goal=b.progress=0;pose(b)}
  }
  function tick(dt,walking) {
    let changed=dirty;dirty=false;
    for(const b of boats) {
      if(!b.goal&&!b.progress)continue;
      if(b.goal!==b.progress) {
        const step=dt/(b.pos.y>4?5.28:4.48);
        b.progress=b.goal?Math.min(1,b.progress+step):Math.max(0,b.progress-step);
        if(b.progress===b.goal&&walking&&onDeck(b)){
          play('sit');
          hint(b.goal?'小艇已入水。到舷边登艇，点吊架收回':'小艇已固定');
        }
      }
      pose(b);
      changed=true;
    }
    if(watch) {
      const {boat:b,x,z,yaw,pitch,startYaw,startPitch,delta}=watch;
      // Release the automatic look immediately if the player turns or walks away.
      if(!walking||!ready()||hypot(p.x-x,p.z-z)>.052||abs(p.yaw-yaw)+abs(p.pitch-pitch)>.005) {
        watch=null;
      } else {
        const t=b.progress;
        p.yaw=watch.yaw=startYaw+delta*smoothstep(t,.14,.53);
        const rise=b.pos.y>4?.972:.441;
        p.pitch=watch.pitch=lerp(lerp(startPitch,rise,smoothstep(t,0,.32)),
          -1.115,smoothstep(t,.329,1));
        if(t===1)watch=null;
      }
    }
    if(held) {
      held.node.visible=walking&&!p.seat&&!deck.moving;
      const narrow=Math.min(1,camera.aspect);
      carry.set(.46*narrow,-.589+.012*sin(state.time*2.4),-.862);
      held.node.position.copy(carry);
      held.node.rotation.set(.25,-.43,.088*sin(state.time*1.74));
    }
    if(ride) {
      ride.t=T.MathUtils.clamp(ride.t+(ride.back?-1:1)*dt/1.42,0,1);
      const k=smoothstep(ride.t,.05,.9);
      if(ride.t<1) {
        p.yaw=lerp(ride.yaw,0,k);
        p.pitch=lerp(ride.pitch,-.27,k)-.44*sin(Math.PI*ride.t);
      } else if(!ride.sat) {
        ride.sat=true;p.yaw=0;p.pitch=-.27;play('sit');
      }
      if(!ride.t&&ride.back) {p.yaw=ride.yaw;p.pitch=ride.pitch;ride=null;play('step')}
    }
    return changed;
  }
  function eye() {
    if(!ride) {
      if(!ready())return null;
      for(const b of boats) {
        // Duck briefly under the keel as the low waist davit runs out.
        if(b.pos.y>4||b.progress<=0||b.progress>=.62||!onDeck(b)||p.seat||deck.moving)continue;
        const crouch=smoothstep(b.progress,0,.16)*(1-smoothstep(b.progress,.42,.61));
        spot.copy(deck.eye());spot.y-=crouch*.657;
        return spot;
      }
      return null;
    }
    const {boat:b,from,t}=ride;
    const seat=b.hull;
    spot.set(seat.userData.seatX,1.526,0).applyQuaternion(seat.quaternion).add(seat.position);
    // Clear the rail before descending to the suspended rowing bench.
    const y=lerp(from.y,spot.y,smoothstep(t,.36,1))+.149*sin(Math.PI*t);
    spot.lerpVectors(from,spot,smoothstep(t,0,.76));spot.y=y;
    return spot;
  }
  return {option,hit,act,reset,leave,tick,eye,boats,rings,
    get held(){return held},get seated(){return !!ride}};
}
