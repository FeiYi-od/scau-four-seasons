// Metres in the new costume rig's Y-up, +Z-facing A stance.
// The left side is sculpted by section. Mirror geometry and skinned names
// together so that the same grasp can be used on either side.
export function makeArms(T, emit) {
  const { Vector3: V } = T
  const { cos, sin, exp, PI, pow, abs, min, max, sqrt, atan2 } = Math
  const tau = 2 * PI
  const silver = [.72,.74,.76], red = [.8,.002,.002], violet = [.094,.012,.807]
  const mix = (a,b,t) => a+(b-a)*t
  const tint = (color,g) => [color[0]*g,color[1]*g,color[2]*g]
  const clamp = t => min(1,max(0,t))
  function ease(x,lo=0,hi=1) {
    const u = clamp((x-lo)/(hi-lo))
    return u*u*(3-2*u)
  }
  const gauss = (x,o,width) => exp(-(((x-o)/width)**2))
  const spin = (a,b) => atan2(sin(a-b),cos(a-b))
  const lob = (angle,center,width) => gauss(spin(angle,center),0,width)
  const fromMm = a => new V(...a).multiplyScalar(.001)
  function sample(keys,x,k) {
    // Non-uniform cubic Hermite with zero slopes on each local extremum.
    let hi=1
    while(hi<keys.length-1 && keys[hi][0]<x) hi++
    const a=keys[hi-1],b=keys[hi],p=keys[max(0,hi-2)],q=keys[min(keys.length-1,hi+1)]
    const d=b[0]-a[0],u=clamp((x-a[0])/d)
    const m0=(b[k]-p[k])/(b[0]-p[0]),m1=(q[k]-a[k])/(q[0]-a[0])
    const s0=(a[k]-p[k])*(b[k]-a[k])>0||a===p?m0:0
    const s1=(q[k]-b[k])*(b[k]-a[k])>0||b===q?m1:0
    return mix(a[k],b[k],ease(u)) + u*(1-u)*d*(s0*(1-u)-s1*u)
  }
  function basis(dir) {
    const n=new V(-dir.y,dir.x,0).normalize()
    return [n,new V().crossVectors(dir,n).normalize()]
  }
  const shoulder=fromMm([210.3,1392.8,-53])
  const elbow=fromMm([381.6,1193,-65.8])
  const wrist=fromMm([574.7,1017.7,-61.8])
  const axis0=elbow.clone().sub(shoulder).normalize(),axis1=wrist.clone().sub(elbow).normalize()
  const bend=elbow.distanceTo(shoulder),end=bend+wrist.distanceTo(elbow)
  const armBase=s=>shoulder.clone().addScaledVector(axis0,min(bend,s)).addScaledVector(axis1,max(0,s-bend))
  function armAxes(s) {
    return basis(axis0.clone().lerp(axis1,ease(s,bend-.081,bend+.08)).normalize())
  }
  // Longitudinal station and radii of the outer/inner and fore/aft half
  // profiles. The cuff is turned back over the glove so no open edge shows.
  const profile=[
    [-85,2,2,2,2],[-81,20,22,24,23],[-68,40,41,49,47],
    [-48,54,58,65,63],[-21,64,68,74,72],[5,68,69,76,75],
    [34,68,64,74,74],[62,64,58,70,72],[87,56,51,65,66],
    [122,50,50,59,62],[157,48,51,59,61],[185,46,49,56,57],
    [212,44,45,51,54],[237,43,41,47,49],[260,43,41,45,48],
    [277,44,42,46,48],[310,46,44,51,52],[335,47,45,53,52],
    [366,45,43,50,49],[401,41,39,45,44],[446,36,34,39,39],
    [479,32,31,36,35],[498,31,30,35,35],[510,31,30,37,36],
    [516,31,31,38,37],[519,30,30,37,36],[521,27,26,34,33],
    [523,21,20,25,25]
  ]
  const palm=[
    [-30,19,20,25,25],[-22,23,23,27,27],[-8,25,26,30,30],
    [8,24,26,33,33],[23,21,27,37,36],[40,18,25,40,38],
    [60,17,21,43,41],[74,16,18,43,41],[85,14,14,42,38],
    [93,10,8,37,34],[99,4,3,31,28],[102,1,1,14,13]
  ]
  const fingers=[
    ['Index','Carpal01',10.7,[636.6,959.3,-32.5],[659.2,933.9,-24.9],[673.7,918,-19.4],[685.7,903.2,-15.9]],
    ['Mid','Carpal02',11.1,[640.5,959.6,-53.9],[663.7,929.1,-50.7],[680.2,911.7,-49.2],[693,896.1,-47]],
    ['Ring','Carpal03',10.6,[638.5,957.6,-72.8],[661,931.6,-82.5],[677.1,915.2,-88.4],[689.4,900.7,-94.6]],
    ['Pinky','Carpal04',9.35,[628.4,964.5,-92.9],[646.1,945.3,-106.8],[656.5,933,-116],[664.8,920.8,-123.9]],
    ['Thumb','ForearmTwist',13.6,[583.3,997.3,-31.6],[597.9,976.2,-4.3],[610.8,956.5,11.1],[621.8,939,25.1]]
  ]
  function cluster(a,b,u){
    return u<=1e-6?{[a]:1}:u>=.999999?{[b]:1}:{[a]:1-u,[b]:u}
  }
  function armWeights(s,theta) {
    const under=lob(theta,PI,.95)
    if(s<.075){
      const support=(.51+.43*under)*(1-ease(s,-.053,.063))
      return cluster('Shoulder','Collar',support)
    }
    if(s<bend+.071) return cluster('Shoulder','Forearm',ease(s,bend-.055,bend+.055))
    return cluster('Forearm','ForearmTwist',ease(s,bend+.071,end-.014))
  }
  // Signed paint fields in near-physical units. Each panel boundary is
  // solved on the triangle edge so it stays crisp in close views and bends.
  function panel(s,theta) {
    const medial=-cos(theta),front=sin(theta)
    const cap=.059-.064*medial-.016*max(0,front)+.006*medial**2
    const stripe=.030+.062*max(0,front)-.017*medial-.020*gauss(medial,.48,.20)
    const t=clamp((s-.077)/.163)
    const underEdge=.343+.32*t-.155*sin(PI*t)-.056*front
    // Carry the armpit piping down the inside of the biceps. A continuous
    // taper underneath the violet avoids a square cut when the arm raises.
    const piping=min(.05*(underEdge-medial),.05*(medial-underEdge+.204*(1-ease(s,.068,.149))),s-.041,.149-s,.058*front)
    const redLine=max(piping,min(s-cap-.019,stripe-s,.065*(medial-.155),s-.025+.006*medial))
    const biceps=min(.047*(medial-underEdge),s-stripe,.246-s)
    const rim=1.63-.18*gauss(s,.283,.063)+.31*ease(s,.21,.37)+.50*ease(s,.365,.48)
    const elbow=min(s-.244-.026*front+.046*medial,.473-s-.096*(1-medial),
                    .049*(abs(spin(theta,0))-rim))
    // Narrow red return on the underside of the silver forearm panel.
    // Stop short of the wrist, tapering into both ends of the curved insert.
    const trim=.0027*ease(s,.345,.389)*(1-ease(s,.432,.472))
    const hem=min(trim-abs(elbow),s-.345,.470-s,.045*(medial-.47))
    return [max(cap-s,biceps,elbow),max(redLine,hem),0]
  }
  {
    const suffix='_L'
    const xyz=[],rgb=[],triangles=[],weights=[],fields=[]
    function point(p,col,w,field) {
      fields.push(field)
      xyz.push(p.x,p.y,p.z)
      rgb.push(...col)
      const group={}
      for(const k in w)if(w[k]>0)group[k+suffix]=w[k]
      weights.push(group)
      return weights.length-1
    }
    function face(i,j,k){
      triangles.push(i,j,k)
    }
    // Parametric rings share the seam vertex, including its normal and weights.
    function sweep(stations,sides,section,base=null) {
      let previous
      for(let j=0;j<stations.length;j++) {
        const start=weights.length, avg=new V()
        const samplePoint=section(stations[j])
        let last
        for(let i=0;i<sides;i++){
          last=samplePoint(i*tau/sides)
          avg.add(last[0])
          point(...last)
        }
        if(j)for(let i=0;i<sides;i++){
          const a=start+i,b=start+(i+1)%sides
          face(previous+i,previous+(i+1)%sides,a);face(previous+(i+1)%sides,b,a)
        }
        previous=start
        if(base&&j===0){
          for(let k=0;k<sides;k++){
            const n=(k+1)%sides
            face(base[k],base[n],start+k);face(base[n],start+n,start+k)
          }
        }else if(j===0||j===stations.length-1){
          const index=point(avg.multiplyScalar(1/sides),last[1],last[2],last[3])
          for(let i=0;i<sides;i++){
            const a=start+i,b=start+(i+1)%sides
            if(j===0)face(index,b,a);else face(index,a,b)
          }
        }
      }
    }
    const stations=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n))
    const sleeveXs=[...stations(-85,-54,10),...stations(-51,201,84),...stations(202.5,283,54),
      ...stations(286,481,65),...stations(482,523,41)]
    sweep(sleeveXs,84,(mm)=>{
      const s=mm*.001
      const [outer,front]=armAxes(s),c=armBase(s)
      const radii=[1,2,3,4].map(k=>sample(profile,mm,k)*.001)
      c.addScaledVector(front,.012*gauss(mm,140,75)+.015*gauss(mm,23,91)+.006*gauss(mm,358,79))
      c.addScaledVector(outer,-.006*gauss(mm,-7,103)-.002*gauss(mm,195,57))
      c.y-=.005*gauss(mm,-45,69)
      c.x-=.004*gauss(mm,31,94)
      return a=>{
        const x=cos(a),z=sin(a)
        const inner=lob(a,PI,.83),elbowPad=lob(a,4.72,.73)
        // The radius and ulna carry the flexor mass into two flatter planes
        // at the wrist. Keep the tendon ridges off the inner elbow crease.
        const radial=-.0046*gauss(mm,-12,78)*max(0,x)
          +.0057*gauss(mm,148,54)*lob(a,1.62,.68)
          +.0036*gauss(mm,161,63)*lob(a,5.13,.62)
          -.0027*gauss(mm,94,31)*lob(a,.76,.59)
          +.0032*gauss(mm,262,22)*elbowPad
          -.0022*gauss(mm,249,22)*lob(a,1.57,.75)
          +.0029*gauss(mm,334,86)*lob(a,.79-.004*(mm-310),.67)
          -.0018*gauss(mm,372,82)*lob(a,2.12-.004*(mm-310),.37)
          +.0014*gauss(mm,451,55)*lob(a,-.62,.35)
        // Compressed cloth rises on the upstream side of the fold then
        // drops into a shorter trough. No full bands around the limb.
        const fold=(at,w)=>gauss(at,0,w)-.68*gauss(at,w*1.26,w*.73)
        const foldA=mm-249-10*x+5*x*z+2*cos(3*a)
        const foldB=mm-267+9*x-7*z*z
        // The cloth pulls diagonally away from the armhole. A flatter
        // second pleat branches off towards the inside of the biceps.
        const draw=mm-69+22*x-13*z+9*x*z
        const gather=.00148*fold(draw,8.4)*lob(a,2.12,.62)
          +.00087*fold(draw-15-13*x,6.8)*lob(a,1.85,.42)
        // Tension fans out from the front of the sleeve head. Offset the
        // shorter folds from the main ridge so they merge near the crest
        // without ever forming a ring around the biceps. Leave the rigid
        // shoulder contact zone under the metal trim undisturbed.
        const scye=mm-99-24*x+7*z+13*x*z
        const reach=c.x+outer.x*x*radii[x>=0?0:1]
        const room=ease(mm,86,100)*ease(reach,.274,.287)
        const crown=room*(.00192*fold(scye,8.4)*lob(a,.995,.64)
          +.00109*fold(scye-19+12*x-3*z,7.2)*lob(a,.87,.475))
          +.00094*fold(mm-5-17*x+6*z,7.3)*lob(a,1.34,.33)
            *ease(reach,.198,.211)*(1-ease(mm,8,17))*ease(z,.87,.985)
        // Give the compressed forearm a short oblique return. Stop it
        // either side of the flexor mass to avoid a ring around the elbow.
        const crook=.00112*fold(foldB-9+14*x,4.7)*lob(a,1.32,.49)
          +.00073*fold(foldA-8+16*z,5.4)*lob(a,2.48,.42)
        const wristArc=mm-494-6*z-2*sin(a*3+.55)
        const crease=crown+gather+crook+.0032*fold(foldA,5.3)*lob(a,1.79,.85)
          +.00146*fold(foldA+14-7*x,5.5)*lob(a,1.06,.81)
          +.00171*fold(foldB,4.8)*lob(a,1.62,1)
          +.00122*fold(mm-89+12*z-3*x,5.8)*lob(a,2.67,.7)
          +.00131*fold(wristArc,3.8)*lob(a,1.28,1.05)
          +.00095*fold(wristArc-9+5*x,3.5)*lob(a,.69,.77)
          +.00092*fold(wristArc+8-9*z,4.3)*lob(a,3.74,1.1)
        const ridge=.00094*gauss(mm,516,2.4)-.00056*gauss(mm,512,1.55)
        // A low bonded join twists from the underside of the upper arm
        // towards the wrist. Both edges taper into the existing cuff.
        const join=spin(a,PI+.14-.31*ease(mm,153,455))
        const welt=(.00041*gauss(join,0,.091)-.00018*gauss(join,.116,.083))
          *ease(mm,62,117)*(1-ease(mm,465,511))
        const depth=radial+crease+ridge+welt
        const p=c.clone().addScaledVector(axis1,.0016*(.45*z-x)*ease(mm,481,519)).addScaledVector(outer,x*(radii[x>=0?0:1]+depth))
                         .addScaledVector(front,z*(radii[z>=0?2:3]+depth))
        const shade=(1-.28*inner*gauss(mm,70,60)-.22*gauss(mm,-48,32)-.09*gauss(mm,512,1.7)-.14*ease(mm,518,523))*(1+min(0,crease)*53)
        const f=panel(s,a),m=f.indexOf(max(...f))
        return [p,tint([silver,red,violet][m],shade),armWeights(s,a),{f,m,shade}]
      }
    })
    // Flatten the palm to a glove shape, raising the metacarpals on the back.
    const [normal,lateral]=basis(axis1)
    const joints=['Index1','Mid1','Ring1','Pinky1']
    const palmAt=mm=>{
      const r=[1,2,3,4].map(k=>sample(palm,mm,k)*.001)
      const c=wrist.clone().addScaledVector(axis1,.001*mm)
      c.addScaledVector(lateral,.001*max(0,mm)*.017)
      return a=>{
        const x=cos(a),z=sin(a)
        const X=Math.sign(x)*pow(abs(x),.78),Z=Math.sign(z)*pow(abs(z),.85)
        // Four extensor ridges fan out from the carpus to the knuckles.
        const reach=ease(mm,5,81), back=max(0,x)
        let tendons=0
        for(const offset of [-.76,-.28,.21,.72]){
          const line=offset*(.48+.52*reach)+.036*sin(.056*mm+offset)
          tendons+=gauss(Z,line,.119)*.00144-gauss(Z,line+.121,.068)*.00025
        }
        tendons*=gauss(mm,53,36)*back
        const cuff=mm+3.8*z-2.15*x
        const seam=-.00066*gauss(cuff,7,2.2)
        const fold=.00102*gauss(cuff,8,13)*sin(.41*cuff+1.2*x-.74*z)*(.37+.63*(.5-.5*z))
        // Arc across the four metacarpal heads. The little-finger side
        // terminates higher and the dorsum has four low knuckle pads.
        const knuckles=.54+.46*cos(3.92*PI*(Z-.24))
        const joint=ease(mm,58,93)
        const thenar=gauss(mm,36,31)*lob(a,2.24,.68)
        const heel=gauss(mm,29,31)*lob(a,3.82,.48)
        const span=.0051*gauss(mm+4*Z*Z,78,13)*knuckles*max(0,x)
        const wrinkle=.00037*gauss(mm,74,14)*sin(.63*mm+2*cos(8*Z)-Z*4)*max(0,x)
        const p=c.clone().addScaledVector(normal,X*(r[x>=0?0:1]+seam+fold+wrinkle)+tendons
            +span-.022*thenar-.005*heel)
          .addScaledVector(lateral,Z*(r[z>=0?2:3]+fold+seam)+.009*thenar-.003*heel)
          .addScaledVector(axis1,joint*(.001*knuckles-.0009-.006*max(0,-Z)**2))
        const pos=clamp((.76-Z)/1.53)*3
        const j=Math.min(2,Math.floor(pos))
        const u=ease(mm,0,71)
        const w={ForearmTwist:1-u,['Carpal0'+(j+1)]:u*(1-(pos-j)),['Carpal0'+(j+2)]:u*(pos-j)}
        const knuckle=ease(mm,68,109)*(.43+.24*max(0,X))
        for(const bone in w)w[bone]*=1-knuckle
        w[joints[j]]=knuckle*(1-pos+j)
        w[joints[j+1]]=knuckle*(pos-j)
        // Leather settles into three unequal palm creases, broken up near
        // the thumb mound. Keep these features on the glove, not the bones.
        const hollow=lob(a,PI,.88)
        const palmFold=hollow*(gauss(mm+z*6-5*z*z+1.2*sin(5*z),67,1.93)*gauss(z,-.21,.84)
           +.64*gauss(mm-7*z+3*z*z-1.6*sin(4*z),52,1.87)*gauss(z,.23,.75)
           +.81*gauss(Z-.00055*(mm-31)**2,.06,.055)*gauss(mm,36,26))
        const wristFold=gauss(mm+2.85*Z,14,1.65)*lob(a,1.04,1.02)+.86*gauss(mm-4.3*Z+2*x,18,1.65)*lob(a,3.19,1.05)
        p.addScaledVector(normal,.00106*palmFold+.00225*hollow*gauss(mm,46,18)-X*.00062*wristFold)
        const shade=(.84+.16*ease(mm,-7,7)-.14*palmFold-.10*wristFold)*(1-.072*gauss(cuff,7,2.2))*(1-.10*joint*(1-knuckles)-.13*thenar)
        return [p,tint(silver,shade),w]
      }
    }
    const digits=[]
    let thumbRay
    for(const [name,base,r0,...anchors] of fingers){
      const thumb=name==='Thumb'
      const pts=anchors.map(fromMm)
      // In the closed glove the four digital rays remain almost parallel.
      // Keep the wrist-side web spacing, then taper just the fingertips.
      if(thumb) {
        pts[1].addScaledVector(axis1,.004).addScaledVector(normal,.0022)
        pts[2].addScaledVector(axis1,.002).addScaledVector(normal,.0025)
      }else {
        const clusterZ={Index:-.0312,Mid:-.0527,Ring:-.0731,Pinky:-.0916}[name]
        for(let j=0;j<pts.length;j++){
          pts[j].z=clusterZ+(pts[0].z-clusterZ)*(j===0?.36:.04)
          if(name==='Pinky')pts[j].addScaledVector(axis1,.003)
        }
      }
      const direction=pts[1].clone().sub(pts[0]).normalize()
      const pre=pts[0].clone().addScaledVector(direction,thumb?-.014:-.018)
      if(thumb)pre.addScaledVector(normal,.007)
      const curve=new T.CatmullRomCurve3([pre,...pts],false,'centripetal')
      // The glove wraps a bone and pad, with a flatter upper surface and
      // less material between adjacent fingers. Use dense stations at bends.
      const stationsT=[...stations(-1,-.3,9),...stations(-.27,2.61,132),...stations(2.63,3,19)]
      const width={Index:.954,Mid:.957,Ring:.939,Pinky:.944,Thumb:.95}[name]
      const drift={Index:.012,Mid:-.024,Ring:.043,Pinky:-.041,Thumb:.029}[name]
      const fingerAt=t=>{
        const u=(t+1)/4
        const c=curve.getPoint(u),dir=curve.getTangent(u)
        const [n,f]=basis(dir)
        const cap=sqrt(max(.0005,1-clamp((t-2.54)/.46)**2))
        const pad=gauss(t,2.48,.309)
        const hinge=gauss(t,.96,.188)+gauss(t,1.99,.165)*.71
        const r=.001*r0*cap*width*(1.035-.121*ease(t,.14,2.55)
           + (thumb?.35*gauss(t,.29,.61)-.041*ease(t,1.12,2.88):.018)
           +.087*gauss(t,.05,.256)+.077*hinge+.026*pad
           -.41*ease(t,-.36,-1))
        const group=t<.48?cluster(base,name+'1',ease(t,-.28,.526)):
            t<1.49?cluster(name+'1',name+'2',ease(t,.64,1.37)):
                   cluster(name+'2',name+'3',ease(t,1.62,2.39))
        return a=>{
          const x=cos(a),z=sin(a)
          const inner=max(0,-x),dorsal=max(0,x)
          const arc=t+.068*z+.052*z*z+drift+.019*sin(4*z+t*6)
          // An offset stitched welt travels around the flattened fingertip.
          const mid=x+.148-.10*gauss(t,2.58,.22)+.042*sin(6.4*t+drift*12)
          const welt=gauss(mid,0,.090)*cap, foldEdge=gauss(mid,-.127,.075)*cap
          const seamHeight=.00032*welt-.00017*foldEdge
          const folds=gauss(arc,.933,.046)+.61*gauss(arc,1.034,.042)
             +.75*gauss(arc,1.942,.053)+.43*gauss(arc,2.048,.042)
          const palm=gauss(arc,.96,.047)+.78*gauss(arc,1.934,.04)+.68*gauss(arc,.178,.068)
          const compression=.00029*sin(arc*46+z*2.8)*hinge*gauss(z,-.07,.8)
          const backPad=.0011*hinge+.00081*gauss(t,.149,.176)-.00051*folds+compression
             +.00048*gauss(arc,.63,.24)*cos(4.7*z+drift*17)
             -.00055*gauss(arc,1.48,.19)*gauss(z,.28,.52)
          const fingertip=.00103*pad+.00064*gauss(t,1.41,.21)-.00110*palm
          const rounded=mix(x>0?.818:.92,1,ease(t,2.6,2.99))
          const depth=r*(1.026+.019*inner-.049*dorsal*pad)+
                      cap*(dorsal*backPad+inner*fingertip)
          const p=c.clone().addScaledVector(n,Math.sign(x)*pow(abs(x),rounded)*depth-.00069*pad)
            .addScaledVector(f,Math.sign(z)*pow(abs(z),rounded)*(r*(.932+.024*pad+.013*hinge)+seamHeight))
          const shadow=.315*gauss(abs(z),1,.178)*cap
          const shade=1-shadow-.18*foldEdge-.235*dorsal*folds-.29*palm*inner
             -.085*gauss(t,-.4,.31)+.031*welt-.032*inner
          return [p,tint(silver,shade),group]
        }
      }
      if(thumb)thumbRay={stationsT,fingerAt}
      else digits.push({fingerAt,stationsT})
    }
    // A glove is continuous from cuff through the metacarpals and webs.
    // Weld the two facing arcs between adjacent digits. The unused arcs
    // together give one 144-vertex perimeter to loft back into the palm.
    const fork=.412
    function blendSample(a,b,u){
      const w={}
      for(const k in a[2])w[k]=(1-u)*a[2][k]
      for(const k in b[2])w[k]=(w[k]||0)+u*b[2][k]
      return [a[0].clone().lerp(b[0],u),a[1].map((x,j)=>mix(x,b[1][j],u)),w]
    }
    const roots=digits.map(({fingerAt})=>{
      const contact=fingerAt(fork)
      return Array.from({length:48},(_,j)=>contact(j*tau/48))
    })
    for(let i=0;i<3;i++)for(let k=-4;k<=4;k++){
      const link=blendSample(roots[i][36+k],roots[i+1][12-k],.5)
      const dip=1-(k/4)**2
      link[0].addScaledVector(axis1,-.0027*dip)
      link[1]=tint(silver,.76-.19*dip)
      roots[i][36+k]=roots[i+1][12-k]=link
    }
    const ids=new Map()
    const shared=item=>{
      if(!ids.has(item))ids.set(item,point(...item))
      return ids.get(item)
    }
    const rim=[]
    for(let k=0;k<4;k++)for(let j=k?16:12;j<(k===3?36:32);j++)rim.push(roots[k][j])
    for(let k=3;k>=0;k--)for(let j=k===3?36:40;j<(k?56:60);j++)rim.push(roots[k][j%48])
    let last=[]
    const palmIndex=weights.length
    const rows=[...stations(-30,61,85),...stations(62,100,39)]
    // The aperture spans rows 43–77 and columns -6…12 across the seam.
    // Both directions are wound from the palm side toward the thumb.
    const palmRows=[]
    for(const [i,mm] of rows.entries()){
      const row=[],fan=palmAt(mm)
      for(let j=0;j<rim.length;j++){
        if(i>43&&i<77&&(j<12||j>138)){row.push(null);continue}
        const angle=PI/2+tau*j/rim.length
        const outer=fan(angle),digit=rim[j]
        if(mm===100){row.push(shared(digit));continue}
        // Extend the base of each phalanx back one section. Its tangent
        // must stay forward at the join, even at the shorter little finger.
        const u=ease(mm,58,100)
        const target=blendSample(outer,digit,u)
        target[0].addScaledVector(axis1,(mm-100)*.00091*u)
        row.push(point(...target))
      }
      if(last.length){
        for(let j=0;j<row.length;j++){
          const k=(j+1)%row.length
          if(i>43&&i<=77&&(j<12||j>=138))continue
          face(last[j],last[k],row[j]);face(last[k],row[k],row[j])
        }
      }else{
        const cap=point(wrist.clone().addScaledVector(axis1,-.03),silver,{ForearmTwist:1})
        for(let j=0;j<row.length;j++)face(cap,row[(j+1)%row.length],row[j])
      }
      last=row
      palmRows.push(row)
    }
    // Turn the radial side of the palm into the thumb web. Because the
    // cutout and the first thumb ring have the same number of vertices,
    // the web follows both opposition and lateral thumb extension.
    const frame=[]
    const rimIndex=(i,j)=>frame.push(palmRows[i][(j+144)%144])
    for(let i=60;i>43;i--)rimIndex(i,-6)
    for(let j=-6;j<12;j++)rimIndex(43,j)
    for(let i=43;i<77;i++)rimIndex(i,12)
    for(let j=12;j>-6;j--)rimIndex(77,j)
    for(let i=77;i>60;i--)rimIndex(i,-6)
    const thumbIndex=weights.length
    const tt=.975, thumbLoop=thumbRay.fingerAt(tt)
    const base=frame.map(id=>{
      const w={}
      for(const k in weights[id])w[k.slice(0,-2)]=weights[id][k]
      return [new V().fromArray(xyz,3*id),rgb.slice(3*id,3*id+3),w]
    })
    const contact=base.map((p,j)=>thumbLoop(tau*j/base.length))
    let border=frame
    for(let t=1;t<=15;t++){
      const u=t/15
      const row=base.map((p,j)=>{
        const link=blendSample(p,contact[j],u)
        const a=j*tau/base.length, bulge=sin(PI*u)
        link[0].addScaledVector(normal,-.002*bulge)
          .addScaledVector(lateral,.0015*bulge)
          .addScaledVector(axis1,-.002*bulge*sin(a))
        return point(...link)
      })
      for(let j=0;j<row.length;j++){
        const k=(j+1)%row.length
        face(border[j],border[k],row[j]);face(border[k],row[k],row[j])
      }
      border=row
    }
    sweep(thumbRay.stationsT.filter(t=>t>tt+.009),border.length,thumbRay.fingerAt,border)
    // Fair the skin and the joint weights through the saddle, so the
    // skin remains continuous even when the thumb folds across the fist.
    const adj=new Map()
    for(let i=0;i<triangles.length;i+=3)for(let k=0;k<3;k++){
      const j=triangles[i+k]
      if(j<palmIndex)continue
      if(!adj.has(j))adj.set(j,new Set())
      adj.get(j).add(triangles[i+(k+1)%3]);adj.get(j).add(triangles[i+(k+2)%3])
    }
    let active=new Set(frame)
    for(let j=thumbIndex;j<thumbIndex+15*frame.length;j++)active.add(j)
    for(let i=0;i<6;i++){
      const next=new Set(active)
      for(const j of active)for(const k of adj.get(j))next.add(k)
      active=next
    }
    const temp=xyz.slice()
    for(let i=0;i<26;i++){
      const smoothSkin=new Map()
      for(const j of active){
        const n=adj.get(j),f=.65/n.size
        const w={}
        const copy=(k,q)=>{for(const name in weights[k])w[name]=(w[name]||0)+q*weights[k][name]}
        copy(j,.35)
        for(let axis=0;axis<3;axis++){
          let val=xyz[3*j+axis]*.35
          for(const k of n)val+=f*xyz[3*k+axis]
          temp[3*j+axis]=val
        }
        for(const k of n)copy(k,f)
        smoothSkin.set(j,w)
      }
      for(const [j,w] of smoothSkin){
        weights[j]=w
        for(let axis=0;axis<3;axis++)xyz[3*j+axis]=temp[3*j+axis]
      }
    }
    digits.forEach(({stationsT,fingerAt},i)=>sweep(stationsT.filter(t=>t>fork+.015),48,fingerAt,roots[i].map(shared)))
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('ink',new T.Float32BufferAttribute(rgb,3))
    g.setIndex(triangles)
    g.computeVertexNormals()
    // Each coincident edge on unlike inks has matching surface normals
    // and skin weights. Only the pigment is discontinuous across it.
    const normals=Array.from(g.attributes.normal.array),pieces=[],cache=new Map()
    const inks=[silver,red,violet]
    function sampleV(id){
      return {id,p:xyz.slice(id*3,id*3+3),n:normals.slice(id*3,id*3+3),w:weights[id],
          f:fields[id]?.f??[1,-1,0],shade:fields[id]?.shade??1}
    }
    function crossing(a,b,m,k) {
      const fa=a.f[m]-a.f[k],fb=b.f[m]-b.f[k]
      const t=clamp(fa/(fa-fb))
      if(t<1e-7)return a
      if(t>1-1e-7)return b
      const lerp=(u,v)=>u.map((x,i)=>mix(x,v[i],t))
      const w={}
      for(const key in a.w)w[key]=(1-t)*a.w[key]
      for(const key in b.w)w[key]=(w[key]||0)+t*b.w[key]
      const n=new V(...lerp(a.n,b.n)).normalize().toArray()
      return {p:lerp(a.p,b.p),n,w,f:lerp(a.f,b.f),shade:mix(a.shade,b.shade,t)}
    }
    function vertex(v,m){
      if(v.id!=null)return v.id
      const id=m+':'+v.p.map(p=>Math.round(p*1e9)).join(',')
      if(cache.has(id))return cache.get(id)
      const index=weights.length
      xyz.push(...v.p);normals.push(...v.n);weights.push(v.w);rgb.push(...tint(inks[m],v.shade))
      cache.set(id,index)
      return index
    }
    for(let i=0;i<triangles.length;i+=3){
      const tri=triangles.slice(i,i+3),col=fields[tri[0]]?.m
      if(col==null||tri.every(j=>fields[j].m===col)){
        pieces.push(...tri);continue
      }
      const vertices=tri.map(sampleV)
      for(let m=0;m<3;m++){
        let poly=vertices
        for(let k=0;k<3;k++)if(k!==m){
          const clipped=[]
          for(let j=0;j<poly.length;j++){
            const a=poly[j],b=poly[(j+1)%poly.length]
            const ia=a.f[m]>=a.f[k],ib=b.f[m]>=b.f[k]
            if(ia)clipped.push(a)
            if(ia!==ib)clipped.push(crossing(a,b,m,k))
          }
          poly=clipped
        }
        const idx=poly.map(v=>vertex(v,m))
        for(let j=1;j+1<idx.length;j++)if(idx[0]!==idx[j]&&idx[j]!==idx[j+1]&&idx[0]!==idx[j+1])pieces.push(idx[0],idx[j],idx[j+1])
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('ink',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    g.setIndex(pieces)
    g.name='SleeveAndGlove_L'
    // Match the two halves exactly, down to the split dye seam vertices.
    const other=g.clone().scale(-1,1,1)
    other.name='SleeveAndGlove_R'
    const idx=other.index.array
    for(let i=0;i<idx.length;i+=3){
      const b=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=b
    }
    const otherWeights=weights.map(w=>{
      const pair={}
      for(const k in w)pair[k.slice(0,-2)+'_R']=w[k]
      return pair
    })
    emit(g,weights,'Body')
    emit(other,otherWeights,'Body')
  }
}
