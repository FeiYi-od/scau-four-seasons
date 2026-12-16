#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Run from root: python3 -u gpu-tests/motion-regression.py

Uses regression.py's loopback-only fixture on the already-built static page.
The flat lane temporarily substitutes only collision and floor lookups. All
kinematics, display data, time subdivisions and wheel uniforms are from the
build. The campus run restores real collision tests and elevations.
"""
import gzip
import json
import math
import struct
import threading
import functools
import traceback
from http.server import ThreadingHTTPServer
import regression as env

# A motion fixture lives in the closure of the built renderer on this one page.
# Keep the original public site and static files untouched.
MOTION = r"""
window.__motionQA=()=>{
 const specs=finds.units.map(unit=>({...unit,type:models.get(unit.model)}));
 const saved={rideClear,clearOfParked,rideSurface,integrateRide,cycle,view};
 flowState(false);releaseMotion();cancel();
 const land=renderer.land;
 function lane(){
   let best=null;
   for(const [label,station,[x,y,yaw]] of rideStops){
      const dx=Math.sin(yaw*rad),dy=Math.cos(yaw*rad);
      for(const s of [1,-1]){
        let len=0;
        for(let k=0;k<560;k++){
          const u=x+s*dx*k*.25,v=y+s*dy*k*.25;
          if(!rideClear(u,v,land)||!clearOfParked(u,v,.65))break;
          len=k*.25;
        }
        if(!best||len>best.len)best={x,y,yaw:yaw+(s<0?180:0),len,label};
      }
   }
   return best;
 }
 const segment=lane();
 const results=[];
 const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
 const stopRaf=()=>{
   cancelAnimationFrame(rideFrame);cancelAnimationFrame(frame);
   rideFrame=frame=0;
 };
 // Observe each actual substep (important at 30 Hz when a front wheel can
 // cover over half a turn per frame). Never infer rotation from the odometer.
 let trace;
 integrateRide=function(c,dt){
   const before=[c.x,c.y,c.total,c.phase,c.frontPhase,c.speed];
   const floor=trace?rideSurface(c.x,c.y,land):0;
   saved.integrateRide(c,dt);
   if(!trace)return;
   const d=Math.hypot(c.x-before[0],c.y-before[1]);
   trace.m3+=Math.hypot(d,rideSurface(c.x,c.y,land)-floor);
   trace.m+=d;trace.odo+=c.total-before[2];trace.seconds+=dt;trace.substeps++;
   trace.back+=wrap(c.phase-before[3]);trace.front+=wrap(c.frontPhase-before[4]);
   trace.increasing+=+(trace.braking&&c.speed>before[5]+1e-7);
   trace.negative+=+(trace.braking&&c.speed<-.0001);
   trace.blocked+=+!!c.block;
 };
 function fresh(braking=false){
   trace={m:0,m3:0,odo:0,seconds:0,back:0,front:0,substeps:0,increasing:0,negative:0,blocked:0,braking};
   return trace;
 }
 function frameAt(hz){
   rideTick=0;rideStep(1000/hz);stopRaf();
 }
 function hud(){
   cycle.repaint=-Infinity;rideHUD();
   return {text:$('rate').textContent,unit:$('rateUnit').textContent,mileage:$('mileage').textContent};
 }
 const prepare=(spec,unlocked)=>{
   const {x,y,yaw,label}=segment;
   cycle={...saved.cycle,x,y,yaw,label,model:spec.model,key:spec.key,unlocked,
     phase:0,frontPhase:0,speed:0,total:0,trail:[[x,y]],startZ:rideSurface(x,y,land),
     pitch:undefined,lift:undefined,steer:0,spin:0,lean:0,block:false,pose:1,dip:0,
     drag:0,headPitch:0,look:0,lamp:false,wheelBrake:0};
   setVehicle(cycle.model);setBikeView(cycle,1);
   return cycle;
 };
 function run(spec,hz,unlocked,campus){
   if(!campus){
     rideClear=()=>true;clearOfParked=()=>true;rideSurface=()=>0;
   }else{
     rideClear=saved.rideClear;clearOfParked=saved.clearOfParked;rideSurface=saved.rideSurface;
   }
   keys.clear();keys.add('w');trace=null;
   const c=prepare(spec,unlocked);
   const expected=spec.type.pedal?20:unlocked?spec.type.top:25;
   const top=speedLimit(c)*3.6;
   const stats={key:c.key,model:c.model,hz,unlocked,campus,expected,top,
      axles:c.axles,start:[c.x,c.y],frontR:spec.type.frontR,rearR:spec.type.rearR};
   let warm=0;
   // Begin the on-campus timing window at the already measured cruise speed.
   // A short campus lane then tests the running gear without a synthetic run-up.
   if(campus)c.speed=results.find(r=>!r.campus&&r.hz===hz&&r.key===spec.key&&r.unlocked===unlocked).cruise.v1;
   else while(warm<hz*30&&c.speed*3.6<expected-1e-5&&!c.block){
     frameAt(hz);warm++;
   }
   stats.runup={seconds:warm/hz,metres:c.total};
   const start=[c.x,c.y],cruise=stats.cruise=fresh();
   cruise.v0=c.speed;cruise.z0=rideSurface(c.x,c.y,land);
   for(let i=0;i<hz*2;i++)frameAt(hz);
   cruise.v1=c.speed;cruise.z1=rideSurface(c.x,c.y,land);
   cruise.chord=Math.hypot(c.x-start[0],c.y-start[1]);cruise.hud=hud();
   cruise.x=c.x;cruise.y=c.y;
   cruise.rearAngle=c.phase;cruise.frontAngle=c.frontPhase;
   trace=null;
   if(hz===60&&!campus&&unlocked===spec.fast){
     // A real renderer draw captures the uniforms submitted to this vehicle.
     window.__motionWatch=c.model;
     renderer.draw(view,season,false,rig,minutes,cycle);
     stats.gpu=window.__motionUniforms;window.__motionUniforms=null;
     window.__motionWatch=null;
   }
   keys.clear();keys.add(' ');
   const brake=stats.brake=fresh(true);
   brake.v0=c.speed;
   for(let i=0;i<8*hz&&c.speed>.0001;i++)frameAt(hz);
   brake.v1=c.speed;brake.hud=hud();
   trace=null;
   if(!campus){
     keys.clear();keys.add('s');
     for(let i=0;i<2*hz;i++)frameAt(hz);
     const reverse=stats.reverse=fresh();
     for(let i=0;i<hz;i++)frameAt(hz);
     reverse.v1=c.speed;reverse.hud=hud();
     trace=null;
   }
   keys.clear();results.push(stats);
 }
 try{
   for(const spec of specs){
     for(const unlocked of (spec.fast?[false,true]:[false])){
       for(const hz of [30,60,120])run(spec,hz,unlocked,false);
       run(spec,60,unlocked,true);
     }
   }
 }finally{
   stopRaf();keys.clear();
   rideClear=saved.rideClear;rideSurface=saved.rideSurface;
   clearOfParked=saved.clearOfParked;integrateRide=saved.integrateRide;
   cycle=saved.cycle;view=saved.view;setVehicle(cycle.model);
   setBikeView(cycle,1);request();
 }
 return {segment,specs,results};
};
"""
# Inspect the actual main-pass program after all per-instance uniforms have
# been uploaded, not the navigation state that was meant to drive it.
CAPTURE = r"""
         if(pass===0&&riding&&m.id===window.__motionWatch){
            const program=gl.getParameter(gl.CURRENT_PROGRAM),values={};
            for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
               const name=gl.getActiveUniform(program,i).name;
               const v=gl.getUniform(program,gl.getUniformLocation(program,name));
               values[name]=ArrayBuffer.isView(v)?Array.from(v):v;
            }
            window.__motionUniforms=values;
         }
"""
# Reuse the exact bike transform from the page. A pair of virtual test points
# per wheel gives a moving radius vector and a hub that must remain fixed.
PROBE = r"""
window.__probeRim=(fixtures)=>{
 const gl=document.createElement('canvas').getContext('webgl2');
 const program=gl.createProgram();
 function add(kind,src){
   const shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);
 }
 add(gl.VERTEX_SHADER,'#version 300 es\nprecision highp float;\n'+bikeVS+
 '\nlayout(location=0) in vec4 point;out vec3 pos;void main(){pos=point.xyz;vec3 n=vec3(1,0,0);locateBike(pos,n,point.w);gl_Position=vec4(pos,1.);gl_PointSize=1.;}');
 add(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;out vec4 color;void main(){color=vec4(1.);}');
 gl.transformFeedbackVaryings(program,['pos'],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const output=gl.createBuffer(),input=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,input);gl.enableVertexAttribArray(0);
 gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
 gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,output);
 gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,48,gl.DYNAMIC_READ);
 gl.enable(gl.RASTERIZER_DISCARD);
 const out=[];
 for(const test of fixtures){
   const {params,points,key}=test;
   for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
     const {name,type}=gl.getActiveUniform(program,i);
     if(!(name in params))throw Error('Missing live draw uniform '+name);
     const loc=gl.getUniformLocation(program,name),v=params[name];
     if(type===gl.FLOAT)gl.uniform1f(loc,v);
     else if(type===gl.FLOAT_VEC2)gl.uniform2fv(loc,v);
     else if(type===gl.FLOAT_VEC3)gl.uniform3fv(loc,v);
     else if(type===gl.FLOAT_VEC4)gl.uniform4fv(loc,v);
     else throw Error('Unsupported '+name);
   }
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STREAM_DRAW);
   gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,4);gl.endTransformFeedback();
   const pos=new Float32Array(12);
   gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,pos);
   const error=gl.getError();if(error)throw Error('Wheel readback error '+error);
   out.push({key,pos:Array.from(pos)});
 }
 gl.getExtension('WEBGL_lose_context')?.loseContext();
 return out;
};
"""

def geometry(specs):
    manifest=json.loads((env.root/'manifest.json').read_text())
    entry=manifest['files']['fleet']
    raw=(env.root/entry['pack']).read_bytes()
    assert env.hashlib.sha256(raw).hexdigest()==entry['sha256']
    buf=gzip.decompress(raw)
    blocks=len(specs)+sum(bool(s['plate']) for s in REPORT['specs'])
    counts=struct.unpack_from('<'+'I'*blocks,buf)
    offset=4*blocks
    measured={}
    for model,n in zip(specs,counts):
        # Stored in 14 component lanes, 0.05 mm per quantised unit.
        def coord(i,a):
            val=buf[offset+2*a*n+i]+256*buf[offset+(2*a+1)*n+i]
            return (val if val<32768 else val-65536)*.00005
        parts={}
        for name,kind in [('front',29),('rear',21)]:
            indices=[i for i in range(n) if buf[offset+9*n+i]==kind]
            if not indices: raise RuntimeError((model['id'],kind,'missing wheel'))
            ys=[coord(i,1) for i in indices]
            zs=[coord(i,2) for i in indices]
            center_y=(max(ys)+min(ys))*.5
            center_z=(max(zs)+min(zs))*.5
            # Outer envelope, robust to a polygonal tread missing 90-degree samples.
            radius=max(math.hypot(y-center_y,z-center_z) for y,z in zip(ys,zs))
            parts[name]=dict(y=center_y,z=center_z,R=radius,diameter=2*radius,
                             vertices=len(indices),kind=kind,ground=min(zs)+1.52763)
            check(abs(radius-model[name+'R'])<.0025,model['id']+' '+name+' outer radius',
                  [radius,model[name+'R']])
            check(abs(parts[name]['ground'])<.004,model['id']+' '+name+' ground height',parts[name])
        base=parts['front']['y']-parts['rear']['y']
        check(abs(base-model['wheelbase'])<.0025,model['id']+' measured wheelbase',[base,model['wheelbase']])
        measured[model['id']]={'base':base,**parts}
        offset+=14*n
    return measured

REPORT=env.report
check=env.note
def validate_physics():
    grouped={}
    byKey={r['key']:r for r in REPORT['specs']}
    electric=[s for s in byKey.values() if not s['type'].get('pedal')]
    check(len(byKey)==14 and len(electric)==13 and sum(s['fast'] for s in electric)==8,
          'fleet classes',list(byKey))
    for r in REPORT['results']:
        c,b=r['cruise'],r['brake']
        typ=byKey[r['key']]['type']
        mesh=REPORT['geometry'][r['model']]
        label=f"{r['key']} {r['hz']}Hz {'road' if r['campus'] else 'flat'} cap {r['expected']}"
        check(abs(r['axles']-typ['wheelbase'])<.001,label+' axles',[r['axles'],typ['wheelbase']])
        check(abs(r['top']-r['expected'])<.01,label+' configured terminal speed',r['top'])
        check(abs(c['seconds']-2)<1e-6,label+' simulation duration',c['seconds'])
        check(c['blocked']==0 and b['blocked']==0,label+' route clear',[c['blocked'],b['blocked']])
        check(abs(c['m']-c['chord'])<.001,label+' straight displacement',[c['m'],c['chord']])
        c['measuredKmh']=3.6*c['m']/c['seconds']
        c['surfaceKmh']=3.6*c['m3']/c['seconds']
        c['surfaceErrorPercent']=100*(c['m3']-c['m'])/max(.001,c['m'])
        check(abs(c['measuredKmh']-r['expected'])<.025,label+' measured km/h',c['measuredKmh'])
        check(abs(c['v1']*3.6-c['measuredKmh'])<.025,label+' m/s vs km/h',[c['v1'],c['measuredKmh']])
        check(abs(float(c['hud']['text'])-c['measuredKmh'])<=.51,label+' HUD speed',c['hud'])
        check(b['v1']<=.001 and b['v1']>=0 and not b['negative'] and not b['increasing'] and
              int(b['hud']['text'])==0 and b['m']>0,label+' stop',b)
        check(abs(2*b['m']/max(.0001,b['v0'])-b['seconds'])<.05,label+' braking time/distance',b)
        c['wheelRPM']={};c['geometricKmh']={}
        for which in ('front','rear'):
            angle='back' if which=='rear' else 'front'
            radius=typ[which+'R']
            c['wheelRPM'][which]=c[angle]*60/(2*math.pi*c['seconds'])
            c['geometricKmh'][which]=3.6*c[angle]*mesh[which]['R']/c['seconds']
            check(abs(c['geometricKmh'][which]-c['measuredKmh'])<.006*r['expected'],
                  label+' geometric tyre speed '+which,c['geometricKmh'][which])
            for mode in ['cruise','brake']+([] if r['campus'] else ['reverse']):
                phase=r[mode]
                travelled=phase[angle]*radius*(-1 if mode=='reverse' else 1)
                check(abs(travelled-phase['m'])<.001,
                      label+' '+mode+' '+which+' roll metres',[travelled,phase['m']])
                check(abs(phase['m']-phase['odo'])<.001,label+' odometer '+mode,[phase['m'],phase['odo']])
        if not r['campus']:
            grouped.setdefault((r['key'],r['unlocked']),[]).append(r)
            check(r['reverse']['v1']<0 and r['reverse']['m']>.4,label+' reverse',r['reverse'])
    road=[row for row in REPORT['results'] if row['campus']]
    check(len(road)==22 and len(grouped)==22,'22 speed settings on road and straight',[len(road),len(grouped)])
    if road:print('Largest 3D vs planimetric spread on campus %.4f%%'%max(v['cruise']['surfaceErrorPercent'] for v in road))
    for label,group in grouped.items():
        check(sorted(v['hz'] for v in group)==[30,60,120],str(label)+' frequency coverage')
        for prop,limit in [('measuredKmh',.02),('m',.04)]:
            vals=[v['cruise' if prop=='measuredKmh' else 'brake'][prop] for v in group]
            check(max(vals)-min(vals)<=limit,str(label)+' frequency variance '+prop,vals)
        item=next(v for v in group if v['hz']==60)
        print(f"{item['key']:9} {item['expected']:2} km/h -> {item['cruise']['measuredKmh']:6.3f}  "
              f"F/R RPM {item['cruise']['wheelRPM']['front']:7.2f}/{item['cruise']['wheelRPM']['rear']:7.2f}  "
              f"brake {item['brake']['seconds']:5.2f}s {item['brake']['m']:6.2f}m")

def check_gpu(page):
    cases={r['key']:r for r in REPORT['results'] if r.get('gpu')}
    check(len(cases)==14,'live main-pass uniforms captured',list(cases))
    fixtures=[]
    for key,r in cases.items():
        model=REPORT['geometry'][r['model']]
        points=[]
        p=r['gpu']
        for which in ('front','rear'):
            w=model[which]
            for dz in (0,w['R']):points.extend([0,w['y'],w['z']+dz,w['kind']])
        fixtures.append(dict(key=key,params=p,points=points))
        check(abs(p.get('frontRoll',1e6)-r['cruise']['frontAngle'])<.0001,key+' live frontRoll')
        check(abs(p.get('bikeAngles',[0,1e6])[1]-r['cruise']['rearAngle'])<.0001,key+' live bikeAngles')
        check(abs(p.get('speedKmh',-1)-r['expected'])<.025,key+' live speedKmh',p.get('speedKmh'))
        target=[model['base'],r['frontR'],r['rearR']]
        check('axleSpec' in p and math.dist(p['axleSpec'],target)<.003,key+' live axleSpec',[p.get('axleSpec'),target])
    if not cases:return
    vertices=page.evaluate('fixtures=>window.__probeRim(fixtures)',fixtures)
    sampled=REPORT['feedback']={}
    def dot(a,b):return sum(x*y for x,y in zip(a,b))
    for q in vertices:
        key=q['key'];r=cases[key];p=r['gpu'];P=q['pos']
        sampled[key]={}
        for k,which in enumerate(('front','rear')):
            w=REPORT['geometry'][r['model']][which]
            pts=P[6*k:6*k+6]
            center=pts[:3];radius=[pts[3+i]-v for i,v in enumerate(center)]
            target=[o+w['y']*p['bikeFront'][i]+w['z']*p['bikeUp'][i] for i,o in enumerate(p['bikeOrigin'])]
            angle=math.atan2(dot(radius,p['bikeFront']),dot(radius,p['bikeUp']))
            delta=angle-r['cruise'][which+'Angle']
            error=abs(math.atan2(math.sin(delta),math.cos(delta)))
            diag=dict(angle=angle,angleError=error,hubShift=math.dist(center,target),
                      radiusError=abs(math.sqrt(dot(radius,radius))-w['R']))
            sampled[key][which]=diag
            check(error<.003 and diag['hubShift']<.003 and diag['radiusError']<.001,
                  key+' vertex transform '+which,diag)
    print('GLSL wheel pairs checked',len(sampled))

def run():
    page=env.instrumented
    digest=env.script_sha(page)
    needle='         for(const c of m.cells){'
    if page.count(needle)!=1:raise ValueError('Vehicle draw loop not found uniquely')
    page=page.replace(needle,CAPTURE+needle)
    page=page.replace(env.hook,env.hook+MOTION+PROBE)
    env.instrumented=page.replace(digest,env.script_sha(page),1)
    # Reuse the same Chromium selection and static HTTP handler as regression.py.
    def test(p):
        spec=p.evaluate("()=>Array.from(__wushanQA().models.values()).filter(x=>!['blue','yellow'].includes(x.id))")
        if any(not all(v.get(k) for k in ('frontR','rearR','wheelbase')) for v in spec):
            raise ValueError('This build has not yet supplied frontR, rearR and wheelbase')
        result=p.evaluate('()=>window.__motionQA()')
        REPORT.update(result)
        print('Road test segment',result['segment'])
        REPORT['geometry']=geometry(spec)
        for name,m in REPORT['geometry'].items():
            print(name,'measured base %.4f m F/R diameter %.4f/%.4f m'%
                  (m['base'],m['front']['diameter'],m['rear']['diameter']))
        validate_physics()
        check_gpu(p)
    env.desktop=test
    env.args.only='desktop'
    env.args.no_images=True
    with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(env.LocalFiles,directory=str(env.root))) as server:
        env.origin='http://127.0.0.1:'+str(server.server_port)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:env.main()
        finally:
            server.shutdown()
            check(env.original==env.index.read_bytes(),'build changed while testing')
            (env.out/'report.json').write_text(json.dumps(REPORT,indent=2,ensure_ascii=False))
    print('Failures',len(REPORT['failures']),'Motion report',env.out/'report.json')
    raise SystemExit(1 if REPORT['failures'] else 0)

if __name__=='__main__':run()
