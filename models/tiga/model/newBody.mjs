import {series as section} from './loft.mjs'
import {neckPleats} from './neckPleats.mjs'
// Original procedural suit. Axes in metres, +Y up, +Z forward, anatomical left +X.
// One continuous surface from the sole through a saddle-shaped inseam to the collar.
// Colour transitions split polygons without hardening the underlying normals.
const pi=Math.PI,{sin,cos,abs,exp,max,min,sqrt}=Math
const clamp=t=>max(0,min(1,t))
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const lerp=(a,b,t)=>a+(b-a)*t
const bell=(x,w)=>exp(-(x*x)/(w*w))
function profile(keys,x){
 let i=0
 while(i<keys.length-2&&x>keys[i+1][0])i++
 const p=keys[max(0,i-1)],a=keys[i],b=keys[i+1],c=keys[min(keys.length-1,i+2)]
 const d=b[0]-a[0],t=clamp((x-a[0])/d)
 return a.slice(1).map((aa,k)=>{
   const j=k+1,bb=b[j],lo=d*(bb-p[j])/(b[0]-p[0]),hi=d*(c[j]-aa)/(c[0]-a[0])
   return lerp(aa,bb,t*t*(3-2*t))+t*(1-t)*((1-t)*lo-t*hi)
 })
}
const pelvis=.848
// The suit spans the front of the pelvis. Keep the saddle continuous across
// both leg loops and the first torso ring even with the legs widely apart.
function gusset(x,y,z){
 const bridge=bell(x,.067)*bell(y-pelvis,.072)
 return [y+.018*bridge,z+.017*bridge]
}
// Compression rolls have a rounded lit shoulder, a tight valley and a
// softer returning edge. All dimensions are measured at wardrobe scale.
function roll(d,w){
 const u=d/w
 return .81*bell(u-.73,.90)-.73*bell(u+.12,.47)+.22*bell(u+1.03,.68)
}
// Stature, lateral reach, posterior and anterior contours
const body=[
 [pelvis,.197,-.144,.081],[.887,.194,-.157,.086],[.936,.184,-.154,.094],
 [.982,.172,-.134,.099],[1.024,.16,-.117,.105],[1.067,.141,-.098,.110],
 [1.116,.129,-.085,.109],[1.15,.129,-.084,.106],[1.20,.141,-.092,.108],
 [1.26,.16,-.105,.115],[1.32,.176,-.128,.118],[1.36,.183,-.132,.112],
 [1.40,.193,-.13,.085],[1.425,.205,-.12,.065],[1.438,.205,-.115,.056],
 [1.447,.193,-.11,.049],[1.463,.148,-.103,.038],[1.471,.11,-.1,.033],
 [1.477,.079,-.098,.031],[1.486,.064,-.096,.032],[1.498,.058,-.093,.035],
 [1.516,.056,-.09,.04],[1.55,.054,-.087,.047],[1.57,.055,-.089,.049],
 [1.588,.060,-.090,.055],[1.605,.059,-.086,.059],[1.626,.049,-.071,.054],[1.645,.033,-.047,.047],[1.649,.002,-.004,.003]
]
// Stature, limb centre, half-width, back and front. Deliberate longer Achilles taper.
const legs=[
 [0,.185,.042,-.131,.119],[.002,.185,.045,-.134,.122],[.004,.185,.046,-.135,.123],
 [.006,.185,.046,-.135,.123],[.007,.185,.0454,-.1347,.1227],[.008,.185,.046,-.135,.123],
 [.010,.185,.0464,-.135,.123],[.011,.185,.0464,-.135,.123],[.012,.185,.045,-.134,.1215],
 [.013,.185,.045,-.134,.121],[.015,.185,.046,-.135,.122],
 [.024,.185,.0466,-.136,.120],[.035,.185,.047,-.135,.111],
 [.042,.185,.0466,-.134,.097],[.049,.185,.0455,-.133,.072],[.056,.185,.0445,-.132,.051],
 [.068,.184,.043,-.131,.020],[.081,.183,.041,-.129,-.001],[.097,.182,.039,-.128,-.018],
 [.110,.181,.037,-.128,-.028],[.127,.181,.035,-.129,-.035],
 [.135,.181,.035,-.13,-.036],[.138,.181,.035,-.13,-.036],
 [.139,.181,.036,-.1305,-.0355],[.14,.181,.038,-.1325,-.0335],
 [.142,.181,.039,-.133,-.033],[.144,.181,.0385,-.132,-.034],
 [.152,.181,.0376,-.131,-.035],[.171,.18,.037,-.132,-.036],
 [.207,.178,.039,-.133,-.037],[.255,.173,.043,-.138,-.037],
 [.324,.167,.051,-.149,-.030],[.377,.163,.058,-.159,-.024],
 [.412,.160,.060,-.159,-.019],[.453,.156,.058,-.148,-.011],
 [.486,.153,.055,-.129,.000],[.513,.152,.0555,-.117,.010],
 [.544,.149,.0565,-.111,.016],[.576,.144,.0575,-.106,.022],
 [.617,.137,.064,-.106,.031],[.68,.128,.073,-.112,.049],
 [.733,.118,.081,-.116,.064],[.79,.108,.0905,-.122,.075],
 [.823,.102,.096,-.132,.079],[pelvis,.0985,.0985,-.144,.081]
]
function weights(y,x,z,side){
 const suffix=side===1?'_L':'_R',foot='Foot'+suffix,shin='Shin'+suffix,thigh='Thigh'+suffix
 if(y<.28){
  const u=smooth(.089,.195,y-.184*max(0,z+.091))
  return {[foot]:1-u,[shin]:u}
 }
 if(y<.735){
  const u=smooth(.456,.593,y+.055*(z+.052))
  return {[shin]:1-u,[thigh]:u}
 }
 if(y<1.023){
  const u=smooth(.746,.994,y+.045*(1-smooth(.014,.107,x)))*smooth(.003,.07,x)
  const v=lerp(smooth(.735,pelvis,y),u,smooth(.002,.060,x))
  return {[thigh]:1-v,hip:v}
 }
 let names=['hip','spineLower','spineUpper','spineChest','chestUpper','neckLower','neckUpper','head']
 const heights=[1.023,1.111,1.183,1.272,1.417,1.49,1.536,1.574]
 let i=0
 while(i<6&&y>heights[i+1])i++
 const u=smooth(heights[i],heights[i+1],y)
 return {[names[i]]:1-u,[names[i+1]]:u}
}
const pigments=[[.8,.002,.002],[.094,.012,.807],[.72,.74,.76]]
// Evaluate signed, overlapping colour fields. Intersections are solved exactly
// on each face rather than snapped to the nearest row of the surface.
// In the orthographic study, one portrait pixel spans 2.239 mm at human scale.
// These are separate upper and lower contours; the silver V is rounder at the
// sides than a scaled copy of its inner edge. Columns are straight-on pixels:
// lateral distance from centre, silver lower edge, silver top, red ribbon top.
const chevron=[
 [0,362,315.6,298.5],[8,350,303.2,286.1],[16,341,293.1,278.2],
 [26,331.5,281.6,271.1],[36,322.5,273.2,267.1],[48,311,267.9,263.3],
 [58,298.3,263.8,258.8],[66,284.4,259.3,251],[73,268,252.6,241],
 [78,250,245,233],[86,230.2,228.1,224.8]
]
const neckline=[
 [184,.093],[187,.073],[191,.061],[196,.052],[204,.045],
 [218,.040],[232,.035],[246,.029],[258,.019],[267,.0075],[272,-.0002]
]
function paint(y,x,z,q,front,legSide){
 const f=front?1:smooth(.84,1,q)
 if(y>=pelvis){
  const unit=.002239, px=x/unit, py=(1.8859-y)/unit
  const bottom=lerp(1.062+.136*q+.013*q*q+.045*q**7,1.8859-unit*section(chevron,px),f)
  const top=lerp(1.214+.111*q**.763+.029*q**7,1.8859-unit*section(chevron,px,2),f)
  const redTip=lerp(top+.025*(1-.56*q),1.8859-unit*section(chevron,px,3),f)
  const throat=section(neckline,py)-.002239*max(0,py-272)
  // Carry the same neck cut over the shoulder tangent before widening
  // the violet panel on the back. A discontinuity here leaves red teeth.
  const opening=front?x-throat:lerp(.016+.524*q**.82,x-throat,smooth(.87,1,q))
  const purple=min(1.476-y,y-redTip,opening)
  const sideBand=(q-lerp(.78,.63,smooth(.855,1.058,y)))*.17
  const violet=max(min(sideBand,bottom-y-.019),purple)
  const silver=min(top-y,y-bottom)
  return [0,violet,silver]
 }
 // A long silver slash crosses the knee and a smaller return cuts into the shin.
 const a=legSide
 const seam=.2168
 const hiCross=.563+.223*clamp((1-a)/(1-seam))**1.56
 const loCross=.539-.190*clamp(1-a)**.86
 const high=min(y-hiCross,.14*(a-seam))
 const low=min(loCross-y,a*.088,y-.163-.084*(a-.39)**2)
 const redTop=min(y-.559-.227*clamp((a+1)/(1+seam))**1.38, .1*(seam-a))
 const redLow=min(.511-.162*clamp(a+1)**.76-y,-.088*a,y-.166-.08*(a+.39)**2)
 const red=max(redTop,redLow)
 const violet=max(high,low)
 const silver=-max(red,violet)
 return [red,violet,silver]
}
function torso(y,a,side){
 const q=sin(a),h=cos(a),front=h>=0
 const [radius,back,face]=profile(body,y)
 const k=front?smooth(pelvis,.946,y):smooth(pelvis,1.002,y),flat=smooth(pelvis,.95,y)
 const X=lerp(q*q,q,flat),p=lerp(2*X-1,X,k)
 const center=(back+face)*.5,depth=(face-back)*.5
 let x=radius*X,z=center+depth*(front?1:-1)*sqrt(max(0,1-p*p))
 // Waist creases, pectoral and oblique transitions. No sharp cut at centre.
 const line=bell(x,.012)
 const flanks=bell(q-.79,.22)
 // Tension travels obliquely from the hip to the side waist. Vary the
 // pitch and termination of each fold instead of ribbing the whole flank.
 const waist=y+.18*z-.048*side*(x-.10)
 const ripple=flanks*(.00146*bell(waist-1.048,.009)-.00078*bell(waist-1.057,.004)
                     +.00095*bell(y-.30*z-1.082,.008)*bell(z+.015,.062)
                     -.00063*bell(y-.30*z-1.075,.004)*bell(z+.015,.067))
 // The main pleat dies out towards the navel. Two shorter ones radiate
 // from the iliac crest, with less compression over the spine.
 const flank=smooth(.12,.94,q),offset=side*.0037*flank
 const band=y-1.034+.17*x*smooth(0,.064,x)-.084*z+offset
 // Compression spreads obliquely from the side seams. The central panel
 // remains under tension, so the rolls fade well short of its centre.
 const drape=smooth(.10,.82,q)*bell(z-.028,.142)*(
       (.00153+.00029*side)*roll(band+.024*h*h,.0165)*bell(h-.38,.82)
       +.00169*roll(y-1.081-.18*z+.021*h*h+offset,.012)*bell(h-.07,.68)
       +.00146*roll(y-1.113+.13*z-.011*flank-offset,.014)*bell(h-.27,.57))
 const stretch=.00133*roll(y-.925-.31*x-.13*x*q+.098*z-offset,.016)*bell(x-.126,.066)*smooth(-.2,.59,h)*flank
 // The pull from the silver chevron catches on the side waist. Keep its
 // short return off the abdomen and let the two sides settle differently.
 const cinch=y-1.133+.031*h-.018*h*h+.004*side*flank
 const release=flank*(.00107*roll(cinch,.0098)*bell(h-.32,.39)
     +.00069*roll(cinch+.012-.019*h,.0078)*bell(h+.14,.26))
 const cut=(.8*ripple+drape+.86*stretch+release)*smooth(pelvis,.914,y)
 x+=q*cut
 z+=h*cut
 // Carry the fold around the side of the neck, feathering it towards
 // the nape so that the silhouette has no stop at the profile tangent.
 const nape=smooth(1.476,1.496,y)*smooth(1.557,1.522,y)
 // The turn of the head puts one side of the collar in compression.
 // The long diagonal ridge runs down from the ear, with just one soft
 // crease splitting into two short returns behind it at the base.
 const lean=side*q
 const ridge=bell(h-.51+6.9*(y-1.507)-.06*lean,.32)
 const underEar=bell(h+.32,.38)*smooth(1.50,1.54,y)
 const rise=y-1.502+.018*h-.006*lean+.012*h*h
 const collarRoll=roll(rise,.0068)*bell(h+.095,.59)
 const fork=roll(rise+.010+.015*h,.0054)*bell(h+.26,.28)
 // Below the jaw the elastic bunches against the tendon. The return
 // grows out of the main pinch and stops before reaching the throat.
 const jawFold=y-1.526+.021*h+.005*lean-.011*h*h
 const pinch=roll(jawFold,.0068)*bell(h-.18,.39)
 const tail=roll(jawFold+.008-.013*h,.0047)*bell(h-.026,.23)
 const necklineRelief=nape*(.00177*ridge-.00117*underEar+
     q*q*((.00112+.00025*lean)*collarRoll+.00059*fork+
         (.00099-.00023*lean)*pinch+.00048*tail))
 x+=q*necklineRelief
 z+=h*necklineRelief
 if(front){
   // Elastic stretched over the obliques and the soft plane of the belly.
   z+=h*(.0063*bell(y-1.047,.086)*bell(x,.096)
       -.0035*bell(x-.074-(y-1.085)*.26,.022)*bell(y-1.123,.125)
       -.00024*bell(x,.012)*bell(y-1.062,.093))
   z+=bell(y-1.19,.14)*(.003*bell(x-.046,.05)-.0025*line*smooth(1.069,1.22,y))*h
   z+=.0084*bell(x-.080,.064)*bell(y-1.332,.063)*h
   // Clavicle and neck have shallow continuous relief. The small transverse
   // creases are concentrated at the sides where the suit bunches.
   const collar=bell(y-1.451-.089*x,.016)
   const tendon=bell(x-.033-(y-1.48)*.255,.011)*bell(y-1.507,.052)
   z+=h*(.0023*tendon+.0018*collar-.0021*bell(x,.017)*bell(y-1.464,.016))
   const hollow=y-1.491-.14*x-.005*lean
   z+=nape*h*(.00067*roll(hollow,.0063)*bell(x-.034,.018)
       -.00041*bell(hollow-.012,.006)*bell(x-.024,.016))
   // A shallow tension line runs from the collar bone towards the trim.
   // Use a longitudinal profile so its ends vanish under a moving shoulder.
   const draw=y-1.461+.29*(x-.071)-.005*lean
   z+=h*smooth(.019,.046,x)*bell(x-.071,.032)*(
       .00139*roll(draw,.0091)+.00058*roll(draw+.010+.19*(x-.071),.0067))
   z-=.0014*bell(y-1.311-.13*x,.012)*h
   z+=.0017*bell(y-1.271-.095*x,.081)*bell(x-.071,.04)*h
   // Short, fan-shaped gathers between the armpit and the red piping.
   const gather=y-1.268-.34*(x-.126)-.24*(x-.126)*q-.004*lean
   z+=h*bell(x-.134,.034)*bell(y-1.269,.058)*(
       .00066*roll(gather,.009)+.00043*roll(gather+.024+.15*(x-.126),.0073))
   z+=.0016*bell(x-.046,.016)*bell(y-1.493,.046)*h
   const taper=bell(x-.103,.044)*h
   z+=taper*(.00195*bell(y-1.064+.36*x,.012)-.00097*bell(y-1.054+.36*x,.005)
            +.00142*bell(y-1.094+.42*x,.009)*smooth(.054,.138,x))
 }else{
   z+=abs(h)*(.006*line*bell(y-1.193,.18)+.011*line*bell(y-.924,.061))
   z-=abs(h)*.0043*bell(y-1.311,.057)*bell(x-.089,.058)
 }
 const color=paint(y,x,z,q,front)
 if(y>1.185){
   const u=x/.002239,v=(1.8859-y)/.002239
   const facing=smooth(0,.31,h)
   // Local occlusion where the raised metal trim and crystal meet
   // the flexible fabric. Coordinates are in the front drawing frame.
   const seamY=section([[0,271],[7,266.6],[20,258.6],[36,251],[54,243.3],[68,235],[75,224],[83,204],[96,180]],u)
   const rimX=section([[174,56],[194,56],[206,54],[211,51],[216,45],[220,37],[226,20],[247,13],[268,5],[272,3]],v)
   const accent=smooth(274,262,v)*smooth(176,186,v)*bell(u-rimX,5.3)
   const strap=smooth(0,7,u)*smooth(92,77,u)*bell(v-seamY-1.5,4.35)
   const socket=bell(u,12.1)*bell(v-224.5,14.75)+.54*bell(u,7.4)*bell(v-240.6,9.)
   const chin=bell(v-166,15.3)*smooth(1,.16,q)
   const underarm=.54*bell(y-1.337,.073)*smooth(.73,.972,q)
   const tuck=.032*bell(rise,.005)*q*q*bell(h+.095,.59)
   color[3]=max(.39,1-underarm-tuck-.32*chin-facing*(.31*accent+.47*strap+.61*socket))
 }
 const [Y,Z]=gusset(x,y,z)
 const skin=weights(y,x,z,side)
 const settled=neckPleats(x,Y,Z,q,h,side,skin)
 return [...settled,color,skin]
}


// Continuous plantar contact at the heel and ball of the foot. Give the
// medial arch more lift and roll the toe upwards ahead of the metatarsals.
function soleLift(x,z){
 const arch=.0116*bell(z+.031,.041)*smooth(-.093,-.053,z)*smooth(.043,-.005,z)
 return arch*(.35+.65*smooth(.222,.154,x))+.0108*smooth(.066,.131,z)**1.35
       +.0038*smooth(-.103,-.14,z)**1.4
}
function leg(y,a,side){
 const phi=a*2-pi*.5,q=sin(phi),h=cos(phi)
 const [cx,w,b,f]=profile(legs,y)
 const foot=smooth(.11,.04,y)
 const u=lerp(q,Math.sign(q)*abs(q)**.756,foot)
 const v=lerp(h,Math.sign(h)*abs(h)**.827,foot)
 const depth=(f-b)/2,center=(f+b)/2
 const toe=clamp((v+.75)/1.65)
 const toeWidth=.87+.198*bell(toe-.782,.214)-.088*bell(toe-.363,.169)
 let x=cx+w*u*lerp(1,toeWidth,foot)
 let z=center+depth*v
 x+=.010*foot*toe**1.4
 // Heel counter narrows under the ankle. The medial ball projects further
 // than the lateral one, with extra width just behind the toe box.
 x-=foot*.0048*bell(z+.022,.047)*smooth(-.15,-.94,u)
 z-=foot*.009*smooth(.23,.96,u)*smooth(.053,.12,z)
 // Quadriceps and teardrop shape above the patella.
 const lateral=bell(y-.69,.098)*smooth(pelvis,.787,y)
 const thigh=smooth(.513,.60,y)*smooth(pelvis,.79,y)
 const sweep=thigh*(.0047*bell(y-.65,.092)-.0025*bell(y-.795,.06))
 x+=sweep+q*(.006*lateral*max(q,0)+.0042*bell(y-.579,.045)*max(-q,0))
 const anterior=smooth(.06,.72,h),posterior=smooth(-.04,-.76,h)
 z+=thigh*(anterior*(.0045*bell(q-.13,.54)-.0026*bell(q-.58,.20))
        -posterior*(.0046*bell(q+.33,.36)+.0027*bell(q-.49,.36)))
 z+=h*anterior*(.0054*bell(y-.701,.106)*bell(q-.31,.52)*smooth(pelvis,.80,y)
       +.0059*bell(y-.565,.048)*bell(q+.43,.29)
       -.00165*bell(y-.596,.068)*bell(q+.045,.16))
 // Keep the patella broad and slightly flattened across the front, with
 // narrower depressions either side of the short tendon below it.
 const knee=y-.517-.004*q
 z+=anterior*(.0065*bell(knee,.032)*bell(q,.546)
       -.00145*bell(knee-.029,.012)*bell(q,.39)
       -.0021*bell(knee+.021,.017)*bell(abs(q)-.56,.21))
 x+=q*(.0012*bell(knee,.029)-.00175*bell(knee+.039,.020))
 // Shin crest, the two heads of the calf and the Achilles tendon.
 z+=anterior*bell(y-.358,.114)*(.0033*bell(q+.12,.26)-.0013*bell(q+.51,.22))
 z-=posterior*(.0057*bell(y-.391,.077)*bell(q+.36,.39)+.0036*bell(y-.42,.056)*bell(q-.45,.38)
              +.0021*bell(y-.202,.070)*bell(q,.24))
 x-=.0046*bell(y-.377,.063)*smooth(-.17,-.92,q)
 x+=.0045*bell(y-.403,.073)*smooth(.05,.91,q)-.0026*bell(y-.270,.082)
 z-=.0036*posterior*bell(y-.372,.064)
 const compression=.0025*roll(y-.545-.022*q+.011*h+.004*side,.007)*bell(h+.47,.50)
       +.0019*roll(y-.473+.026*q+.003*side,.0065)*bell(h+.19,.47)
       +.0017*roll(y-.702-.065*q+.01*side,.012)*bell(h+.81,.34)
       +.00122*roll(y-.785+.038*q*q-.034*q+.006*side,.011)*anterior*bell(q+.39,.53)
 x+=q*compression;z+=h*compression
 // Two irregular compression folds gather between the hamstring tendons.
 const kneeFold=y-.507+.014*q+.006*q*q+side*.003*(1-q*q)
 const tuck=posterior*(.00093*roll(kneeFold-.026+.021*q,.007)*bell(q+.39,.34)
        +.00076*roll(kneeFold+.019-.033*q,.006)*bell(q-.37,.31))
 const ankleFold=y-.122+.013*q+.004*h
 const instep=y-.077-.013*q+.004*q*q
 const fold=tuck+posterior*bell(q,.81)*(.0014*bell(kneeFold+.014,.006)-.00164*bell(kneeFold+.006,.005)
       +.00118*bell(y-.519-.011*q,.005))
   +(.00134*bell(ankleFold-.036,.008)-.001*bell(ankleFold-.043,.004))*(.58+.42*anterior)
   +anterior*(.0023*bell(ankleFold,.007)-.00127*bell(ankleFold+.007,.004)
       +.00212*bell(instep,.006)-.00124*bell(instep-.006,.004)
       +.00151*bell(y-.094+.012*q,.005)*smooth(.59,-.6,q))
   +.0033*bell(y-.094+.008*q,.017)*bell(h+.06,.45)
   -.00179*bell(y-.067,.021)*bell(h+.37,.36)
 // The upper bends over the instep. A pinched pleat under the cuff forks
 // towards the malleolus and fades into the heel counter.
 const ankle=.0029*roll(y-.109-.018*q+.007*h+.003*side,.0057)*bell(h-.25,.59)
       +.0027*roll(y-.128-.009*q-.004*h,.0055)*bell(h+.54,.51)
       +.002*roll(y-.172+.012*q-.013*h,.007)*bell(h-.57,.63)
       +.0015*roll(y-.186-.019*q,.0055)*bell(h+.55,.42)
       +.0019*roll(y-.057+.012*q+.14*(z-.049),.005)*anterior*bell(z-.045,.041)
 const edge=smooth(.017,.029,y)*smooth(.099,.052,y)
 const vamp=edge*bell(z-.086+.016*q,.0035)
 const trim=edge*bell(z+.1-.44*(y-.024),.0036)
 x+=u*(fold+ankle+.00088*vamp+.001*trim)
 z+=h*(fold+ankle+.00088*vamp+.001*trim)
 const lift=soleLift(x,z)*smooth(.094,.014,y)
 const cuff=bell(y-.139,.019)*(.0042*q-.0047*h-.0035*q*h)
 const color=paint(y,x,z,0,h>0,q)
 if(y<.024)color[3]=.31+.65*smooth(.005,.015,y)-.171*bell(y-.007,.0009)-.226*bell(y-.012,.0014)
 else color[3]=1-.29*bell(y-.138,.002)-.10*anterior*bell(instep-.006,.004)
   -.064*posterior*bell(kneeFold+.006,.006)-.073*anterior*bell(ankleFold+.007,.004)
 color[3]*=1-.08*trim-.07*vamp
 const [Y,Z]=gusset(x,y,z)
 return [side*x,Y+lift+cuff,Z,color,weights(y,x,z,side)]
}

export function makeBody(T,emit){
 const count=144
 const pos=[],norm=[],ink=[],weightsOut=[],idx=[],map=new Map()
 // Collapse coincident seam stations. This keeps both the inseam and the
 // cylindrical leg closures watertight through extreme knee and hip bends.
 const vertices=[],tri=[],registry=new Map()
 function point(v){
   const [x,y,z,c,w]=v, key=Math.round(x*1e7)+','+Math.round(y*1e7)+','+Math.round(z*1e7)
   if(registry.has(key))return registry.get(key)
   const id=vertices.length
   vertices.push({id,p:new T.Vector3(x,y,z),n:new T.Vector3(),c,w})
   registry.set(key,id)
   return id
 }
 const e1=new T.Vector3(),e2=new T.Vector3()
 function face(a,b,c){
   if(a===b||a===c||c===b)return
   const x=vertices[a],y=vertices[b],z=vertices[c]
   e1.subVectors(y.p,x.p).cross(e2.subVectors(z.p,x.p))
   if(e1.lengthSq()<1e-20)return
   // Angle weighting works across uneven boot loops and the armpit.
   e1.normalize()
   x.n.add(e1);y.n.add(e1);z.n.add(e1)
   tri.push([x,y,z])
 }
 const rows=new Set()
 // Extra support loops are concentrated where the fabric actually folds.
 steps(.019,.065,29);steps(.103,.194,58);steps(.456,.561,52)
 steps(.65,.847,51);steps(.85,.995,41);steps(.998,1.14,51);steps(1.478,1.543,48)
 for(const [y] of [...legs,...body])rows.add(y)
 function steps(start,end,n){for(let k=1;k<n;k++)rows.add(start+(end-start)*k/n)}
 steps(.016,.054,17);steps(.054,.171,78);steps(.171,.207,12);steps(.207,.44,31);steps(.44,.60,58)
 steps(.60,pelvis,32);steps(pelvis,1.023,31);steps(1.023,1.12,28);steps(1.12,1.37,46);steps(1.37,1.57,87);steps(1.447,1.48,18);steps(1.19,1.29,21);steps(1.57,1.645,11)
 const heights=[...rows].sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>.00008)
 for(const side of [1,-1]){
   let prev
   for(const y of heights){
     const next=[]
     for(let i=0;i<=count;i++){
       const a=pi*i/count
       const v=y<pelvis?leg(y,a,side):torso(y,a,side)
       if(i===count&&y<=pelvis)next.push(next[0]);else next.push(point(v))
     }
     if(prev)for(let i=0;i<count;i++){
       const a=prev[i],b=prev[i+1],c=next[i],d=next[i+1]
       if(side>0){face(a,b,c);face(c,b,d)}
       else {face(a,c,b);face(c,d,b)}
     }
     if(y===0){
       // Fill the curved underside with concentric rings. The same lift
       // function on the rim and interior prevents a flat cap across the arch.
       const shoe={[side===1?'Foot_L':'Foot_R']:1}
       let edge=next
       for(let level=32;level>=0;level--){
         const ring=[],r=level/33
         for(let i=0;i<count;i++){
           const p=vertices[next[i]].p
           const x=lerp(.188,abs(p.x),r),z=lerp(-.009,p.z,r)
           ring.push(point([side*x,soleLift(x,z),z,[0,0,1,.30],shoe]))
         }
         ring.push(ring[0])
         for(let i=0;i<count;i++){
           const a=edge[i],b=edge[i+1],c=ring[i],d=ring[i+1]
           if(side===1){face(a,c,b);face(c,d,b)}
           else {face(a,b,c);face(c,b,d)}
         }
         edge=ring
       }
     }
     prev=next
   }
 }
 for(const v of vertices)v.n.normalize()
 // Cut every paint boundary as a separate smooth polygon with constant ink.
 // Splits carry interpolated bone weights, avoiding colour cracks in motion.
 function put(v,pigment){
   const key=3*v.id+pigment
   if(map.has(key))return map.get(key)
   const i=pos.length/3
   v.p.toArray(pos,i*3);v.n.toArray(norm,i*3)
   for(const c of pigments[pigment])ink.push(c*(v.c[3]??1))
   weightsOut.push(v.w)
   map.set(key,i)
   return i
 }
 const splits=new Map()
 let serial=vertices.length
 function cross(a,b,t,lo,hi){
   if(t<1e-6)return a
   if(t>1-1e-6)return b
   const key=min(a.id,b.id)+':'+max(a.id,b.id)+':'+min(lo,hi)+':'+max(lo,hi)
   if(splits.has(key))return splits.get(key)
   const p=a.p.clone().lerp(b.p,t),n=a.n.clone().lerp(b.n,t).normalize()
   const c=[0,1,2].map(k=>lerp(a.c[k],b.c[k],t))
   c[3]=lerp(a.c[3]??1,b.c[3]??1,t)
   const w={}
   for(const k of new Set([...Object.keys(a.w),...Object.keys(b.w)])){
     const value=lerp(a.w[k]??0,b.w[k]??0,t)
     if(value>1e-9)w[k]=value
   }
   const v={p,n,c,w,id:serial++}
   splits.set(key,v)
   return v
 }
 function clip(poly,a,b){
   const polygon=[]
   let prev=poly[poly.length-1],d=prev.c[a]-prev.c[b]
   for(const v of poly){
     const e=v.c[a]-v.c[b]
     if((e>=0)!==(d>=0))polygon.push(cross(prev,v,d/(d-e),a,b))
     if(e>=0)polygon.push(v)
     d=e;prev=v
   }
   return polygon
 }
 function dominant(v){return v.c[0]>=v.c[1]&&v.c[0]>=v.c[2]?0:v.c[1]>=v.c[2]?1:2}
 for(const t of tri){
   const a=dominant(t[0])
   if(a===dominant(t[1])&&a===dominant(t[2])){
     idx.push(put(t[0],a),put(t[1],a),put(t[2],a))
     continue
   }
   for(let k=0;k<3;k++){
     let poly=clip(t,k,(k+1)%3)
     if(poly.length<3)continue
     poly=clip(poly,k,(k+2)%3)
     if(poly.length<3)continue
     const first=put(poly[0],k)
     for(let j=1;j<poly.length-1;j++){
       const second=put(poly[j],k),third=put(poly[j+1],k)
       if(first!==second&&first!==third&&second!==third)idx.push(first,second,third)
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
 g.setAttribute('ink',new T.Float32BufferAttribute(ink,3))
 g.setIndex(idx)
 emit(g,weightsOut,'Body')
}
