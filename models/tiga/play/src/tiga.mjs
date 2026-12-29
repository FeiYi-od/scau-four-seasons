// Parametric Multi Type. Source photographs provided by the user.
// Source https://blendswap.com/blend/26877 (CC BY-NC 4.0). Adapted scale,
// reference measurements only. Rebuilt surfaces, rig, skin and motion.
import {walkStride,runStride} from './forms.mjs'
export function makeTiga(T,model){
 const V=T.Vector3,Q=T.Quaternion,pi=Math.PI,{sin,cos}=Math
 const clamp=x=>Math.min(1,Math.max(0,x))
 const root=new T.Group()
 root.name='Tiga Multi Type · 53m'
 root.userData.credit='SCAU study · reference by Extrazhang · https://blendswap.com/blend/26877 · CC BY-NC 4.0'
 const nodes={},bones={},rest={},feet=[],meshes=[]
 model.updateMatrixWorld(true)
 model.traverse(n=>{
   nodes[n.name]=n
   if(n.isMesh){
     n.castShadow=n.receiveShadow=true
     if(n.isSkinnedMesh){n.frustumCulled=false;meshes.push(n)}
   }
   if(n.isBone){
     bones[n.name]=n
     const world=n.getWorldQuaternion(new Q())
     rest[n.name]={pos:n.position.clone(),local:n.quaternion.clone(),world,inv:world.clone().invert(),p:n.getWorldPosition(new V())}
   }
 })
 if(Object.keys(bones).length!==111||meshes.length!==3||!nodes.TigaEyes||!nodes.TigaEnergy)
   throw Error('复合型骨骼或随动件缺失')
 const bounds=new T.Box3().setFromObject(model,true)
 let height=bounds.max.y-bounds.min.y,scale=53/height
 if(!Number.isFinite(height)||Math.abs(height-1.819)>.01)throw Error('复合型高度异常')
 const floor=bounds.min.y
 const hip=bones.hip,hipBase=hip.position.clone()
 const rootInv=hip.parent.getWorldQuaternion(new Q()).invert()
 const hipScale=hip.parent.getWorldScale(new V()).x
 const ex=new V(1,0,0),ey=new V(0,1,0),ez=new V(0,0,1)
 const dq=new Q(),tmp=new Q(),qParent=new Q(),offset=new V()
 // Express rotations in the unscaled +Z-forward rest frame, then convert
 // into each bone's individual local basis. No per-joint scaling.
 function bend(name,ax,ay=0,az=0){
   const r=rest[name]
   dq.setFromAxisAngle(ey,ay).multiply(tmp.setFromAxisAngle(ex,ax)).multiply(tmp.setFromAxisAngle(ez,az))
   bones[name].quaternion.copy(r.local).multiply(r.inv).multiply(dq).multiply(r.world).normalize()
 }
 function setWorldDelta(name,delta,parent){
   const r=rest[name],q=bones[name].quaternion
   q.copy(r.local).multiply(r.inv)
   if(parent)q.multiply(qParent.copy(parent).invert())
   q.multiply(delta).multiply(r.world).normalize()
 }
 // Periodic foot targets. u advances one unit per half cycle. The support
 // segment is exactly linear in metres, the airborne return is Hermite C1.
 function curve(u,keys){
   let j=0
   while(j<keys.length-2&&u>keys[j+1][0])j++
   const [start,a,da=0]=keys[j],[end,b,db=0]=keys[j+1]
   const dt=end-start,t=(u-start)/dt
   return a+(b-a)*t*t*(3-2*t)+dt*t*(1-t)*(da*(1-t)-db*t)
 }
 // Stance travels opposite the root at exactly the ground speed.
 // Roll from heel to toe, clear the ground, then reach for the next step.
 const w=walkStride/2,r=runStride/2
 const walkZ=[[0,.55*w,-w],[1.1,-.55*w,-w],[1.24,-.615*w],[1.59,.07*w,2.52*w],[1.92,.59*w],[2,.55*w,-w]]
 const walkToe=[[0,-.115],[.13,0],[.88,0],[1.1,.256,1.3],[1.28,.41],[1.62,.025,-.95],[1.925,-.155],[2,-.115]]
 const walkY=[[0,.053],[.13,0],[.88,0],[1.10,1.189,5.98],[1.34,2.46],[1.65,1.42,-4.2],[1.946,.084,-.94],[2,.053]]
 const runZ=[[0,4.25,-r],[.54,4.25-.54*r,-r],[.86,-13],[1.25,-4.2,44],[1.74,9.54],[2,4.25,-r]]
 const runY=[[0,0],[.35,0],[.45,.55,10.5],[.50,1.157,14.1],[.54,1.75,18],[.92,11.4,18],[1.17,13.4],[1.51,8.85,-17],[1.84,1.45,-16],[2,0]]
 const runToe=[[0,0],[.35,0],[.54,.37,3.25],[.95,1.32],[1.41,.71,-2.5],[1.85,-.094],[2,0]]
 const leg=[]
 for(const [i,tag] of ['_L','_R'].entries()){
   const side=i===0?1:-1
   const thigh='Thigh'+tag,shin='Shin'+tag,foot='Foot'+tag
   const p=rest[thigh].p,k=rest[shin].p,ankle=rest[foot].p
   const sole=new T.Object3D()
   sole.name='Ground'+tag
   sole.position.copy(bones[foot].worldToLocal(new V(ankle.x,floor,ankle.z+.064)))
   bones[foot].add(sole);feet.push(sole)
   const a=k.distanceTo(p),b=ankle.distanceTo(k)
   const upper=k.clone().sub(p).normalize(),lower=ankle.clone().sub(k).normalize()
   const base=p.clone(),aim=new V(),line=new V(),pole=new V(),knee=new V(),v=new V()
   const top=new Q(),bottom=new Q(),soleQ=new Q()
   leg.push((phase,travel,squat,power,beamTime,m)=>{
     const u=(((phase+i*pi-pi/2)/pi)%2+2)%2
     const {run,jump,leap,fly,cruise,bank,hover,attack,punch,kick,hit,wind}=m
     const walk=travel*(1-run),sprint=travel*run
     const stride=(curve(u,walkZ)*walk+curve(u,runZ)*sprint)/scale
     const rise=(curve(u,walkY)*walk+curve(u,runY)*sprint)/scale
     aim.copy(ankle)
     aim.z+=stride
     aim.y+=rise
     aim.x+=side*(.046*(1-travel)*(1-jump)+.013*squat+.004*travel)
     let toe=curve(u,walkToe)*walk+curve(u,runToe)*sprint
     let turnout=side*(.111*(1-travel)+.056*walk+.016*sprint)*(1-jump)
     if(jump>0){
       // The free leg leads with the knee. The other ankle remains behind
       // the hips until the crest, then both boots prepare for contact.
       const {power,drive,float,land,coil,reverse}=leap
       const lead=i===Number(reverse)
       const load=jump*(1-coil), compact=jump*coil
       const fold=drive*(1-land)
       const lift=lead?(.181+.156*power+.052*float):(.060+.059*power+.114*float)
       const reach=lead?(.11+.104*power-.064*float):(-.145-.162*power+.118*float)
       aim.y+=load*(.032*(1-land)+fold*lift)+compact*.289
       aim.z+=load*(fold*reach+(lead?.068:-.049)*land)+compact*.021
       aim.x+=side*(load*(.019+.021*land+.024*float)+compact*.041)
       toe+=load*((.19+fold*(lead?.061:.49))*(1-land)-.033*land)+compact*.28
       turnout+=side*(load*(.05+.047*land)+compact*.091)
     }
     if(fly>0){
       // Rotate at the hip, stream the legs aft as speed builds.
       aim.x+=fly*(ankle.x+side*(.044-.079*cruise+.008*bank)-aim.x)
       aim.y+=fly*(ankle.y+(.177+.029*side+.014*hover)*(1-cruise)+.005*cruise-aim.y)
       aim.z+=fly*(ankle.z-.062+side*(.121-.107*cruise)-aim.z)
       toe+=fly*(.55+.53*cruise-.21*side*(1-cruise)-toe)
       turnout+=fly*(side*.045-turnout)
     }
     if(attack>0){
       aim.z+=side*(.077*punch+.056*kick)
       aim.x+=side*(.029*punch-.016*kick)
       turnout+=side*(i?-.12:.29)*attack
       if(i&&kick>0){
         // Lift the knee before the striking foot unfolds, then bring the
         // heel back beneath the knee before setting it down again.
         aim.z+=.205*wind+.667*hit
         aim.y+=.439*wind+.514*hit
         toe+=.312*wind-1.61*hit
       }
     }
     // The back foot braces first. Transfer weight onto the forward foot
     // before extending both arms. On release retrace the two steps.
     if(beamTime>0 && beamTime<3.36){
       const p=i ? smooth(.035,.31,beamTime)*(1-smooth(3.1,3.36,beamTime))
                 : smooth(.30,.59,beamTime)*(1-smooth(2.825,3.09,beamTime))
       aim.z+=side*.079*p*(1-fly)
       aim.x+=side*.043*p*(1-fly)
       aim.y+=.028*sin(pi*p)**2*(1-fly)
     }
     base.copy(p).add(offset)
     line.subVectors(aim,base)
     const d=Math.min(a+b-1e-6,Math.max(Math.abs(a-b)+1e-6,line.length()))
     line.normalize()
     const along=(a*a-b*b+d*d)/(2*d)
     pole.set(side*(.11+.24*squat+.10*jump*leap.coil)*(1-(i?hit*kick:0)),i?kick*1.52*wind:0,1).projectOnPlane(line).normalize()
     knee.copy(base).addScaledVector(line,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
     top.setFromUnitVectors(upper,v.subVectors(knee,base).normalize())
     bottom.setFromUnitVectors(lower,v.subVectors(aim,knee).normalize())
     soleQ.setFromAxisAngle(ey,turnout).multiply(tmp.setFromAxisAngle(ex,toe))
     setWorldDelta(thigh,top)
     setWorldDelta(shin,bottom,top)
     setWorldDelta(foot,soleQ,bottom)
   })
 }
 // Keep the creator's hierarchy and bind transforms unchanged.
 root.add(model)
 model.rotation.y=Math.PI
 model.scale.setScalar(scale)
 model.position.y=-floor*scale
 const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
 // Independent two-bone arms. Hand targets are relative to the shoulder.
 // Wrist depth is staggered so the two gloves can cross without intersecting.
 const beamStops=[.30,.57,.85,1.08,1.32]
 const arms=['_L','_R'].map((tag,i)=>{
   const side=i?-1:1,shoulder='Shoulder'+tag,elbow='Forearm'+tag
   const u=rest[elbow].p.clone().sub(rest[shoulder].p)
   const v=rest['Carpal01'+tag].p.clone().sub(rest[elbow].p)
   const l=u.length(),r=v.length()
   u.normalize();v.normalize()
   const A=new Q(),B=new Q(),pole=new V(),k=new V(),axis=new V(),wrist=new V(),goal=new V()
   // Captured as directions, never positions: each upper arm and forearm
   // keeps its own bind length. Camera-facing +Z in the local shoulder frame.
   const beamKeys=[
     i ? [[-.042,.035,.253],[.26,.017,.032],.35] : [[.042,-.035,.249],[-.26,.019,.033],.75],
     [[side*.173,-.077,.187],[side*.096,.044,.241],-.56],
     [[side*.256,-.022,.051],[side*.25,.018,.048],-.34],
     [[side*.102,.20,.132],[-side*.152,.238,.032],-.43],
     i ? [[.03,.128,.247],[-.002,.26,-.015],-.25] : [[-.045,.042,.249],[-.26,.021,-.018],1.08]
   ].map(([arm,forearm,roll])=>{
     const top=new Q().setFromUnitVectors(u,new V(...arm).normalize())
     const low=new Q().setFromUnitVectors(v.clone().applyQuaternion(top),new V(...forearm).normalize()).multiply(top)
     return {top,low,roll}
   })
   // Per-side target directions preserve bind lengths. The palm normal
   // controls forearm roll independently from extension across the wrist.
   const key=(time,upper,lower,normal,wrist=0)=>{
     const top=new Q().setFromUnitVectors(u,new V(...upper).normalize())
     const ray=new V(...lower).normalize()
     const low=new Q().setFromUnitVectors(v.clone().applyQuaternion(top),ray).multiply(top)
     const from=new V(-side*.672,-.741,0).applyQuaternion(low).projectOnPlane(ray).normalize()
     const to=new V(...normal).projectOnPlane(ray).normalize()
     const roll=side*Math.atan2(ray.dot(new V().crossVectors(from,to)),from.dot(to))
     return {time,top,low,roll,wrist}
   }
   const ahead=[0,0,1],down=[0,-1,0],inward=[-side,0,0]
   const walkBack=key(0,[side*.056,-.224,-.145],[side*.012,-.249,-.054],inward)
   const walkFront=key(1,[side*.037,-.251,.101],[-side*.037,-.169,.196],inward)
   const sprintBack=key(0,[side*.054,-.142,-.222],[side*.034,-.239,.103],inward)
   const sprintPass=key(.5,[side*.062,-.253,-.067],[-side*.032,-.034,.257],inward)
   const sprintFront=key(1,[side*.015,-.10,.235],[-side*.093,.225,.065],inward)
   const backswing=key(0,[side*.082,-.142,-.205],[side*.063,-.238,-.04],inward)
   const vault=key(0,[side*.083,.146,.209],[-side*.036,.234,.088],inward)
   const trail=key(1,[side*.128,-.085,-.214],[side*.092,-.208,.096],inward)
   const floatFront=key(0,[side*.144,-.087,.205],[-side*.049,.158,.186],inward)
   const floatBack=key(1,[side*.201,-.105,-.148],[side*.121,-.18,.108],inward)
   const coil=key(0,[side*.071,-.223,.094],[-side*.121,.14,.185],inward)
   const brace=key(0,[side*.21,-.145,.025],[side*.073,-.115,.215],[-side*.55,-.95,0])
   const absorb=key(1,[side*.143,-.187,-.103],[side*.021,-.078,.241],inward)
   const hoverKey=key(0,[side*.171,-.203,-.048],[side*.067,-.197,.153],inward)
   const accelerate=key(.5,[side*.132,.027,.24],[-side*.04,.17,.198],inward)
   const soar=key(1,[side*.029,.266,.017],[-side*.102,.244,.026],ahead)
   const draw=i?key(0,[side*.079,-.186,-.174],[-side*.017,.129,.221],inward)
               :key(0,[side*.046,-.134,.201],[-side*.118,.184,.126],inward)
   const strike=i?key(1,[-.022,.046,.265],[-.032,.053,.257],down)
                 :key(1,[side*.091,-.211,.078],[-side*.137,.15,.165],inward)
   const kickGuard=i?key(0,[side*.083,-.204,.144],[-side*.092,.218,.12],inward)
                    :key(0,[side*.194,-.115,.136],[-side*.123,.198,.131],inward)
   const kickBalance=i?key(1,[side*.151,-.18,-.163],[side*.074,-.221,.119],inward)
                      :key(1,[side*.132,-.165,.155],[-side*.163,.169,.141],inward)
   const push=t=>key(t,[side*.018,-.144,.227],[-side*.07,.166,.212],ahead,.896)
   const meet=t=>key(t,[side*.05,-.146,.216],[-side*.146,.117,.18],[-side,.34,0],.23)
   const guard=t=>key(t,[side*.151,-.194,.132],[-side*.175,.114,.065],down,.10)
   const flick=t=>key(t,[-.024,-.069,.251],[.051,.051,.252],down,.035)
   const skills={
     power:[
       key(.15,[side*.198,-.174,.017],[side*.204,-.129,.115],[0,1,0]),
       meet(.45),meet(.50),i?push(.60):guard(.60)
     ],
     sky:[
       key(.22,[side*.099,.213,.118],[-side*.148,.233,.054],ahead),
       i?key(.45,[-.193,-.164,.049],[-.121,-.067,.216],[-.09,.94,0]):guard(.45),
       i?key(.50,[-.176,-.137,.143],[-.041,.084,.241],inward):guard(.50),
       i?flick(.60):key(.60,[.20,-.162,-.043],[.163,-.209,-.044],inward)
     ],
     slash:[
       i?key(.30,[-.038,.022,.253],[.26,.016,.035],down):guard(.30),
       i?key(.49,[-.079,.001,.243],[.211,.012,.141],down):guard(.49),
       i?flick(.60):guard(.60)
     ],
     cutter:[
       i?key(.21,[.019,.016,.249],[.154,.174,.075],inward):guard(.21),
       i?key(.36,[-.092,.055,.247],[-.137,.151,.159],inward):guard(.36),
       i?flick(.49):key(.49,[.16,-.214,.03],[.077,-.184,.131],down)
     ],
     freeze:[meet(.19),meet(.33),push(.46),push(.79)],
     dart:[
       guard(.18),i?push(.34):guard(.34),i?guard(.50):push(.50),
       i?push(.66):guard(.66),i?push(.72):guard(.72)
     ],
     cyclone:[
       key(.18,[side*.11,-.157,.181],[-side*.185,.114,.141],inward),
       key(.34,[side*.17,.064,.157],[-side*.02,.125,.235],ahead),
       push(.49),push(.68)
     ],
     burst:[
       i?key(.18,[-.12,-.134,-.17],[.015,.137,.208],inward):guard(.18),
       i?key(.39,[-.079,-.19,-.13],[.048,.11,.218],inward):guard(.39),
       i?key(.53,[-.032,.05,.261],[.021,.036,.247],down):guard(.53),
       i?key(.69,[-.034,.012,.259],[.021,.063,.238],down):guard(.69)
     ],
     shield:[
       key(.16,[side*.111,-.173,.169],[-side*.117,.197,.085],ahead,.39),
       key(.32,[side*.021,-.128,.227],[-side*.044,.163,.214],ahead,.822)
     ],
     flash:[
       i?key(.35,[.006,-.121,.235],[.246,.136,.122],[-1,0,0]):key(.35,[.012,-.14,.217],[-.24,.126,.002],[1,0,0]),
       i?key(.50,[.006,-.121,.235],[.246,.136,.122],[-1,0,0]):key(.50,[.012,-.14,.217],[-.24,.126,.002],[1,0,0]),
       key(.60,[side*.237,-.06,.09],[side*.235,.058,.104],ahead)
     ]
   }
   const targetA=new Q(),targetB=new Q()
   let roll
   // Spherical interpolation of shoulder and forearm directions respects
   // bind lengths; unwrap pronation across the +/-pi half-turn.
   function mixArm(from,to,t,strength){
     if(strength<=0)return
     targetA.slerpQuaternions(from.top,to.top,t)
     targetB.slerpQuaternions(from.low,to.low,t)
     A.slerp(targetA,strength)
     B.slerp(targetB,strength)
     const delta=to.roll-from.roll
     const target=from.roll+Math.atan2(sin(delta),cos(delta))*t
     roll+=Math.atan2(sin(target-roll),cos(target-roll))*strength
   }
   return (swing,pace,travel,breath,a,soft,t,clock,beamTime,charged,skillKind,skillPhase,weight,extension,shiftTarget,m)=>{
     const reach=(.23+.073*pace)*swing
     const front=.262-.125*travel-reach+.054*travel+.008*breath
     wrist.set(side*(.183-.02*travel+.035*soft),
       -.342-.135*travel+.52*reach*reach+.071*soft+.042*pace*travel+.095*Math.max(0,-swing)*travel,front)
     wrist.lerp(goal.set(i?-.153:.11,i?.499:.149,i?.068:.128),t)
     const load=smooth(0,.25,clock),sweep=smooth(.21,.595,clock)
     const open=smooth(.742,1.046,clock),settle=smooth(1.02,1.48,clock)
     const blend=load*(1-settle)
     const cross=sweep*(1-open)
     if(blend>0){
       const pose=goal.set(.146,-.25,.303)
       pose.lerp(axis.set(-.238,.269,i?.345:.239),sweep)
       if(shiftTarget==='sky')pose.lerp(axis.set(.468,.098,.19),open)
       else if(shiftTarget==='power')pose.lerp(axis.set(.317,-.318,.163),open)
       else pose.lerp(axis.set(.406,-.168,.196),open)
       pose.z+=.064*Math.sin(pi*open)+.047*Math.sin(pi*sweep)*(1-open)
       pose.x*=side
       wrist.lerp(pose,blend)
     }
     // Soft IK reach keeps elbows from snapping straight on the last
     // centimetres of the raised fist and on the forward running stride.
     const reachLimit=l+r-.0008,softStart=reachLimit-.014
     const span=Math.max(Math.abs(l-r)+1e-5,wrist.length())
     const d=span<softStart?span:reachLimit-.014*Math.exp((softStart-span)/.014)
     axis.copy(wrist).normalize()
     const along=(l*l-r*r+d*d)/(2*d)
     pole.set(side*(.089+.639*cross+2.19*t+.31*travel),-.44-.12*t,-1+.62*cross+.9*t)
       .projectOnPlane(axis).normalize()
     k.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)))
     A.setFromUnitVectors(u,k.clone().normalize())
     B.setFromUnitVectors(goal.copy(v).applyQuaternion(A),axis.multiplyScalar(d).sub(k).normalize()).multiply(A)
     let firingRoll=0
     if(charged>0){
       // An intermediate reach keeps both hands in front while uncrossing,
       // avoiding an ambiguous 180-degree forearm swing through the head.
       const n=beamTime<.57 ? 0 : beamTime<.85 ? 1 : beamTime<1.08 ? 2 : 3
       const fraction=smooth(beamStops[n],beamStops[n+1],beamTime)
       const from=beamKeys[n],to=beamKeys[n+1]
       targetA.slerpQuaternions(from.top,to.top,fraction)
       targetB.slerpQuaternions(from.low,to.low,fraction)
       A.slerp(targetA,charged)
       B.slerp(targetB,charged)
       firingRoll=from.roll+(to.roll-from.roll)*fraction
     }
     if(weight>0){
       const keys=skills[skillKind]
       let m=0
       while(m<keys.length-2 && skillPhase>keys[m+1].time)m++
       const from=keys[m],to=keys[m+1],f=smooth(from.time,to.time,skillPhase)
       targetA.slerpQuaternions(from.top,to.top,f)
       targetB.slerpQuaternions(from.low,to.low,f)
       A.slerp(targetA,weight)
       B.slerp(targetB,weight)
       firingRoll=from.roll+(to.roll-from.roll)*f
       extension.setFromAxisAngle(ez,side*(from.wrist+(to.wrist-from.wrist)*f)*weight)
     }else extension.identity()
     const normalRoll=-.433+(i?2.05:-.41)*t+.14*travel+.87*cross-.192*Math.max(travel,t,cross)
     roll=normalRoll+(firingRoll-normalRoll)*Math.max(charged,weight)
     const free=1-Math.max(t,blend,weight,charged)
     const {run,phase,jump,leap,fly,cruise,bank,landing,punch,kick,hit}=m
     // The hand opposite the advancing leg leads. Keep a bent elbow as
     // the hand passes the hip instead of swinging a single rigid arm.
     const drive=-side*sin(phase+.51)
     mixArm(walkBack,walkFront,.5-.5*side*sin(phase-.08),free*travel)
     if(drive<0)mixArm(sprintBack,sprintPass,drive+1,free*run*travel)
     else mixArm(sprintPass,sprintFront,drive,free*run*travel)
     mixArm(backswing,sprintPass,leap.release,free*leap.prepare)
     if(jump>0){
       // Drive the opposite arm, not both arms overhead. The hands sweep
       // out at the apex, come together for a boost and lead the landing.
       const frontArm=i!==Number(leap.reverse)
       const stroke=frontArm?sprintFront:sprintBack
       const flyingArm=free*jump*(1-leap.recover)
       mixArm(sprintPass,stroke,leap.swing,flyingArm*leap.release)
       mixArm(stroke,frontArm?vault:trail,leap.power,flyingArm*leap.swing)
       mixArm(frontArm?floatFront:floatBack,brace,leap.land,flyingArm*leap.float)
       mixArm(brace,absorb,m.plunge?.69:.39,flyingArm*leap.land)
       mixArm(coil,coil,0,free*jump*leap.coil)
     }
     mixArm(brace,absorb,.83,free*landing)
     const speed=clamp(cruise+side*bank*.042*sin(pi*cruise))
     if(speed<.5)mixArm(hoverKey,accelerate,smooth(0,.5,speed),free*fly)
     else mixArm(accelerate,soar,smooth(.5,1,speed),free*fly)
     mixArm(draw,strike,hit,punch)
     mixArm(kickGuard,kickBalance,hit,kick)
     setWorldDelta(shoulder,A)
     setWorldDelta(elbow,B,A)
     // Pronation acts on the forearm axis rather than the world's Y.
     // Let the raised right glove present its knuckles, not the thumb.
     bones['ForearmTwist'+tag].quaternion.setFromAxisAngle(v,side*roll)
     return blend*(shiftTarget==='power'?1-.98*open:1)
   }
 })
 // Gloved MCP/PIP/DIP angles in radians. The little finger closes first;
 // the index is less tightly flexed to leave a supporting seat for the thumb.
 const digitProfiles=[
   ['Index',1.4,1.641,1.002,-.072,.03,.042],
   ['Mid',  1.43,1.677,.995,-.018,.09,.064],
   ['Ring', 1.452,1.712,1.021,.024,.154,.097],
   ['Pinky',1.484,1.763,1.07,.096,.21,.121]
 ]
 const palmNormals=[new V(.672,.741,0).normalize(),new V(-.672,.741,0).normalize()]
 const spread=new Q()
 // Opposition folds the metacarpal into the palm, then the two phalanges
 // wrap over the index/middle pair. Each segment retains its bind length.
 const thumbChain=['_L','_R'].map((tag,i)=>{
   const side=i?-1:1
   const joints=[1,2,3].map(n=>'Thumb'+n+tag)
   const bind=joints.map(name=>rest[name].p).concat(new V(side*.6218,.939,.0251))
   const wrist=new V(side*.5747,1.0177,-.0618)
   const axis=wrist.clone().sub(rest['Forearm'+tag].p).normalize()
   const up=new V(-side*axis.y,side*axis.x,0).normalize()
   const across=new V().crossVectors(axis,up).multiplyScalar(side)
   const target=(x,y,z)=>wrist.clone().addScaledVector(axis,x*.001)
     .addScaledVector(up,y*.001).addScaledVector(across,z*.001)
   const complete=[bind[0],target(44,-30,45),target(66,-47,31),target(74,-56,8)]
   const close=joints.map((name,j)=>new Q().setFromUnitVectors(
     bind[j+1].clone().sub(bind[j]).normalize(),
     complete[j+1].clone().sub(complete[j]).normalize()))
   const part=new Q(),parent=new Q()
   // Keep the thumb at the index edge for the straight beam hand; its
   // base and tip do not share the same abduction axis or extension.
   const aligned=[.61,.69,.74].map(angle=>new Q().setFromAxisAngle(up,angle*side))
   return (strength,flat)=>{
     parent.identity()
     for(let j=0;j<3;j++){
       part.identity().slerp(close[j],strength)
       part.slerp(aligned[j],flat)
       setWorldDelta(joints[j],part,parent)
       parent.copy(part)
     }
   }
 })
 const onset={power:.15,sky:.22,slash:.30,shield:.16,flash:.35,cutter:.21,freeze:.19,dart:.18,cyclone:.18,burst:.18}
 const extension=new Q()
 // Compute the whole arc from input, so evaluating a clip out of order
 // produces the same pose. A second impulse starts from the actual first
 // arc (possibly falling), compresses, and releases on the opposite side.
 function leapPhase(stage,age,big,vy,prior,plunge){
   const boost=stage===2&&!plunge,mid=big?.212:.181
   const before=boost&&age<mid,reverse=boost&&!before
   const coil=boost?smooth(0,mid,age)*(1-smooth(mid,big?.508:.430,age)):0
   if(before){
     big=prior?.big??big
     vy=prior?.vy??0
     age=prior?.age??1
   }
   const power=big?1:0
   // Scale the hang and descent by launch velocity, keeping a short
   // impulse at the start even when the flight lasts several seconds.
   const speed=Math.max(8,vy+9.81*age)
   const progress=vy/speed
   const drive=smooth(.033,big?.476:.36,age)
   const swing=smooth(.04,big?.42:.35,age)
   const float=1-smooth(-.17,.72,progress)
   const land=plunge?1:smooth(.055,.95,-progress)
   const turn=(reverse?-1:1)*drive*(1-coil)*(1-land)
   // A second impulse starts above the ground. Account for the extra
   // descent before relaxing the hands, so the fingers do not snap closed
   // when the last 2.8 m of clearance are traversed at high speed.
   const extra=reverse&&prior?Math.max(0,prior.age*(2*prior.vy+9.81*prior.age)):0
   const recover=plunge?.34:smooth(.69,.995,-vy/Math.sqrt(speed*speed+extra))
   return {power,drive,swing,float,land,turn,coil,reverse,recover}
 }
 function pose({phase=0,walk=0,crouch=0,time=0,air=0,lean=0,entry=0,shiftTime=1.48,shiftTarget='multi',beamTime=-1,skillKind='',skillPhase=-1,
   run=0,diveAngle=0,bigJump=true,dive:plunge=false,jumpStage=0,verticalSpeed=0,launchAge=1,priorLaunch=null,flight=0,aimPitch=0,cruise=0,bank=0,climb=0,landing=0,melee='',meleePhase=0}={}){
   run=clamp(run);cruise=clamp(cruise);landing=clamp(landing)
   const fly=clamp(flight),glide=fly*cruise,jump=clamp(air)*(1-fly),a=jump+fly
   const attack=(melee==='kick'||melee==='punch')?smooth(0,.23,meleePhase)*(1-smooth(.73,1,meleePhase)):0
   const punch=melee==='punch'?attack:0,kick=melee==='kick'?attack:0
   const hit=kick?smooth(.29,.52,meleePhase)*(1-smooth(.57,.78,meleePhase))
                  :smooth(.195,.46,meleePhase)*(1-smooth(.51,.81,meleePhase))
   const wind=smooth(.05,.31,meleePhase)*(1-smooth(.73,.986,meleePhase))
   const travel=clamp(walk)*(1-a)*(1-attack),c=clamp(crouch),t=clamp(entry)
   const hover=sin(pi*time*.75)
   const leap=leapPhase(jumpStage,launchAge,bigJump,verticalSpeed,priorLaunch,plunge)
   const load=c/(bigJump?.82:.4)
   // Start the arm swing before toe-off. Keep this independent of the
   // height blend, which changes much faster for a large jump.
   const leaving=jumpStage===1&&air>0&&verticalSpeed>0
   leap.prepare=(leaving?1-smooth(.01,.195,launchAge):smooth(.04,.80,load)*(1-a))*(1-landing)*(bigJump?1:.80)
   leap.release=leaving?.28+.72*smooth(0,.163,launchAge):jump>0?1:.28*smooth(.80,1,load)
   const m={leap,plunge,run,phase,jump,fly,cruise,bank,hover,landing,attack,punch,kick,hit,wind}
   const breath=sin(time*pi*.5),sway=sin(phase)*travel,pace=clamp((lean-.5)*2)
   const lift=smooth(.02,.55,shiftTime)*(1-smooth(.72,1.27,shiftTime))
   const charged=smooth(0,.30,beamTime)*(1-smooth(2.8,3.36,beamTime))
   const brace=smooth(0,.27,beamTime)*(1-smooth(3.05,3.36,beamTime))
   const send=smooth(.89,1.32,beamTime)*(1-smooth(2.8,3.33,beamTime))
   const skill=charged===0&&Object.hasOwn(onset,skillKind)?smooth(0,onset[skillKind],skillPhase)*(1-smooth(skillKind==='shield'?.80:.79,1,skillPhase)):0
   // Unfold from prone flight for the arm cross. Keep the legs trailing
   // and only a light bank, with no ground bracing or in-air footstep.
   const cast=Math.max(brace,skill),action=fly*Math.max(cast,lift)
   const soft=Math.max(c*(1-.84*jump),.085*t,(1-.79*fly)*Math.max((shiftTarget==='power'?.20:shiftTarget==='sky'?.06:.11)*lift,.184*brace+.10*send,skill*(skillKind==='sky'?.086:.168)),.85*landing,.201*punch,.135*kick)
   const airbornePitch=.072+.083*leap.float+.053*leap.land+.058*leap.power*leap.drive
   const pitch=.43*soft+jump*(airbornePitch*(1-leap.coil)+.327*leap.coil)+travel*(.033+.031*pace+.123*run)
     +fly*(.067+.042*cruise+.018*hover*(1-cruise))+.104*landing+.088*punch*hit-.247*kick*hit
   const yaw=punch*(-.265+.636*hit)+kick*(.092+.181*hit)+(.149+.087*leap.power)*jump*leap.turn
   const tilt=.16*kick+.033*landing+.061*jump*leap.turn
   // Knees compress during stance, then the torso floats across each
   // toe-off. Matching both feet to the same curve prevents pelvis snaps.
   const support=(.5+.5*cos(phase*2-1.59*pi))**1.25
   const dip=(.015+.035*sin(phase-.12)**2)*(1-run)+run*(-.022+.10*support)
   // The pelvis follows the extension first. The boots tuck only once
   // they have cleared the ground. Keep the head level over the hips.
   const rise=.014*(1-leap.drive)-.023*leap.float-.008*leap.land
   offset.set(-(.026-.016*run)*cos(phase-.12)*travel+.025*send+.071*kick+.016*punch*hit-.023*jump*leap.turn,
     -.201*soft+jump*(rise*(1-leap.coil)-.061*leap.coil)-travel*dip-.0075*(1-travel)*(1-a)+fly*(.014*hover-.004)*(1-cruise),
     -.111*soft-jump*(.014+.042*leap.coil)+.071*punch*hit-.053*kick*hit)
   hip.position.copy(hipBase).add(offset.clone().applyQuaternion(rootInv).multiplyScalar(1/hipScale))
   // The pelvis is the flight pivot. Pitch the long axis into the wind
   // before banking around it. Counter-rotate the neck to sight forwards.
   const aimBias=fly*cast*Math.max(-.56,Math.min(.91,aimPitch))
   const steep=smooth(.12,1.49,Math.abs(diveAngle))
   const slope=(1.329-.315*climb)*(1-steep)+(pi/2+diveAngle)*steep
   const dive=glide*slope*(1-.90*action)+.70*aimBias
   const neckDive=dive*(1-steep)+glide*1.30*steep*(1-action)
   dq.setFromAxisAngle(ex,dive).multiply(tmp.setFromAxisAngle(ey,-.56*glide*bank*(1-.74*action)))
   setWorldDelta('hip',dq)
   const twist=yaw+(.118+.066*run)*sway
   bend('spineLower',.35*pitch,.245*twist,.034*travel*cos(phase)+.43*tilt)
   bend('spineUpper',.33*pitch-.007*breath,.28*twist-.123*t,.32*tilt)
   bend('spineChest',.25*pitch-.009*breath,.345*twist-.105*t,.25*tilt)
   bend('chestUpper',.07*pitch-.008,.13*twist)
   bend('neckLower',-.31*pitch-.31*neckDive,-.34*twist)
   bend('neckUpper',-.21*pitch-.255*neckDive,-.25*twist)
   bend('head',.018-.36*pitch+.01*breath-.084*t-.415*neckDive-.22*glide*climb*(1-action)*(1-steep)+.57*aimBias,
     -.281*twist+.21*t+.029*sin(time*pi*.25)+.14*glide*bank,-.59*tilt+.014*(1-travel)*(1-action)*(1-glide))
   for(let i=0;i<2;i++){
     leg[i](phase,travel,soft,pace,beamTime,m)
     const d=i?-1:1,tag=i?'_R':'_L'
     // Shoulder girdle advances as the arms cross. Always start from rest, including after release.
     const joint='Collar'+tag,reach=.048*Math.max(charged,t)
     const collar=bones[joint].position.copy(rest[joint].pos)
     collar.x+=d*.60*reach
     collar.z+=reach
     bend('Collar'+tag,-.012*breath,0,d*(.012*breath+.025*a+.054*t+.094*lift+.038*charged))
     const sign=arms[i](d*sway,pace,travel,breath,a,soft,t,shiftTime,beamTime,charged,skillKind,skillPhase,skill,extension,shiftTarget,m)
     const cup=skillKind==='burst'&&i?1:skillKind==='power'?(1-smooth(.5,.6,skillPhase))*.32:0
     const balance=(.124+.49*leap.float+.115*leap.land)*(1-leap.coil*.87)*(1-leap.recover)
     const open=Math.max(sign,charged,skill*(1-cup),fly*(.77+.23*cruise)*(1-attack)*(1-Math.max(skill,lift)),jump*balance*(1-attack),landing*.54,.43*run*travel)
     const grip=.977-.06*travel-.046*a+.017*c+.036*t
     const relax=sin(pi*open)**2
     for(const [name,mcp,pip,dip,fan,delay,restCurl] of digitProfiles){
       // A small temporal offset gives the fingertips a cascade, while
       // keeping a straight line when the beam pose reaches full extension.
       const ext=smooth(delay,.93+delay*.33,open)
       const curl=grip*(1-ext)+restCurl*ext*(1-charged)
       const root=name+'1'+tag
       bend(root,0,0,-d*(mcp*curl+.059*relax))
       const amount=.10+.82*sign+.64*relax-.11*charged+skill*(skillKind==='shield'?1.12:.27)
       bones[root].quaternion.premultiply(spread.setFromAxisAngle(palmNormals[i],d*fan*amount))
       bend(name+'2'+tag,0,0,-d*(pip*curl+.125*relax))
       bend(name+'3'+tag,0,0,-d*(dip*curl+.065*relax))
     }
     // Free the thumb before the fingers unroll, reverse on closing.
     const release=smooth(.0,.635,open)
     thumbChain[i]((.982-.04*travel-.027*a)*(1-release)+.142*release,smooth(.58,.973,charged))
     for(let j=1;j<=4;j++)bones['Carpal0'+j+tag].quaternion.copy(extension)
     if(skill>0)bones['Thumb1'+tag].quaternion.premultiply(extension)
   }
 }
 pose({})
 root.updateMatrixWorld(true)
 // Calibrate against the actual skinned standing pose, not the bind bounds.
 const neutral=new T.Box3().setFromObject(root,true)
 height=(neutral.max.y-neutral.min.y)/scale
 model.position.y=(model.position.y-neutral.min.y)*53/(scale*height)
 scale=53/height
 model.scale.setScalar(scale)
 root.updateMatrixWorld(true)
 return {root,model,feet,pose,bones,scale,height,meshes}
}
