# SPDX-License-Identifier: MIT
from build import read

def add_controls(page):
    return (page.replace('<!--QUALITY-->',read("quality.html"))
        .replace('<button id="sound"',read('gear.html')+'<button id="sound"')
        .replace('</header>', '</header>'+read('settings.html'))
        .replace('<button id="grid"', '<button id="getOff" aria-keyshortcuts="F" type="button" title="下车步行 (F)">下车<kbd aria-hidden="true">F</kbd></button><button id="grid"')
        .replace('</head>', '<style>'+read("quality.css")+read("touch.css")+'</style></head>'))

def ride_upgrade(gl,ride,bike,once):
    ride=once(ride,'cycle={startZ:', 'cycle={pose:1,dip:0,startZ:')
    ride=once(ride,'cycle.look=0;cycle.speed=0;','cycle.wheelBrake=0;cycle.pose=1;cycle.dip=0;cycle.look=0;cycle.speed=0;')
    ride=once(ride,' const axis=Number(on(',''' pedalPose(c,brake||back&&c.speed>.1||performance.now()<(c.wheelBrake||0),power,dt);
 const axis=Number(on(''')
    ride=once(ride,'function startMotor(){', '''function startMotor(){
 if(cycle&&(keys.has(' ')||Array.from(pedals.values()).includes('brake')))
   cycle.wheelBrake=performance.now()+330;''')
    ride=once(ride,'if(y>0){coastUntil=0;', 'if(y>0){cycle.wheelBrake=performance.now()+295;coastUntil=0;')
    ride=once(ride,'if(Math.abs(c.speed)>.003||','if(c.pose!==1||c.dip!==0||Math.abs(c.speed)>.003||')
    ride=once(ride,'bikeAngles:[c.steer,c.phase]','bikeAngles:[c.steer,c.phase],gripRoll:Math.max(0,1-c.pose),hideHands:preferences.hands?0:1')
    ride=once(ride,'eye[2]+=(c.lift-base)*.8;','''eye[2]+=(c.lift-base)*.8;
 if(!reduce){for(let i=0;i<3;i++)eye[i]-=F[i]*c.dip;eye[2]+=Math.min(c.dip,0)*.26}''')
    ride=once(ride,'.154+.089*slim','.154+(.18+.085*clamp((720-innerHeight)/160,0,1))*slim')
    ride=once(ride,'19.85-11.5*slim','18.85-10.75*slim-(reduce?0:c.dip*31)')
    ride=once(ride,'-35,68);','-35,54);')
    ride+="""
preferences.pause=()=>{stopAuto();releaseMotion();panelSun(false)};
preferences.changed=()=>{
  if(cycle){setBikeView(cycle,0);showRig()}
  if(mode)request();
};
"""
    bike=once(bike,'uniform vec2 bikeAngles;', '''uniform vec2 bikeAngles;
layout(location=5) in vec3 gripDelta;
uniform float gripRoll,hideHands;''')
    bike=once(bike,' bool front=kind>28.5;', ''' w+=gripDelta*.0001;
 // Keep the palm in contact with the accelerator. Model-space axis fitted
 // to the Blender grip. Fade rotation toward the elbow, not the fingertips.
 if(abs(kind-24.)<.25&&w.x>.1&&gripRoll>0.){
   vec3 axis=normalize(vec3(.654,-.1171,-.0662)),hub=vec3(.24676,.27888,-.51109);
   float turn=.238*gripRoll*smoothstep(.154,.248,w.y);
   w=hub+twist(w-hub,axis,turn);n=twist(n,axis,turn);
 }
 bool front=kind>28.5;''')
    bike=once(bike,'abs(kind-24.5)<.91?smoothstep(-.154,.152,w.y):1.', 'abs(kind-24.5)<.91?smoothstep(-.142,.105,w.y):1.')
    gl=once(gl,'   locateBike(w,normal,kind);',"""   if(hideHands>.5&&kind>23.5&&kind<26.5){gl_Position=vec4(2.,2.,2.,1.);return;}
   locateBike(w,normal,kind);""")
    gl=once(gl,'const meshes=[];let dial=null;', 'const meshes=[];let dial=null,updateGrip=null;')
    gl=once(gl,'  let first=0;\n  const cells=groups.map',"""  if(id==='blue')updateGrip=bindGrip(gl,await unpack('grip'),packed.length/14);
  let first=0;
  const cells=groups.map""")
    gl=once(gl,'    Object.assign(uniforms,cycle.basis,','    updateGrip?.(cycle.pose);\n    Object.assign(uniforms,cycle.basis,')
    gl=once(gl,' const res=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),compact?1536:3072);',""" const maxTex=gl.getParameter(gl.MAX_TEXTURE_SIZE);
 let high=preferences.fine;
 const shadowSize=()=>Math.min(maxTex,high?(compact?2048:3072):(compact?1024:1536));
 const outerSize=()=>Math.min(maxTex,high?(compact?1536:2048):1024);
 let res=shadowSize();
 const shadows=new Map();""")
    gl=once(gl,' const map=tex(slot);',' const map=tex(slot);shadows.set(slot,map);')
    gl=once(gl,' const farRes=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),compact?1024:2048);',' let farRes=outerSize();')
    gl=once(gl,'  const level=loadLevel(moving);',"""  if(high!==preferences.fine){
    high=preferences.fine;res=shadowSize();farRes=outerSize();
    for(const [slot,size] of [[0,res],[14,farRes]]){
      gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(T,shadows.get(slot));
      gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    }
    mirrorSize();shadowKeys.fill('');tier=slow=stable=0;
  }
  const level=loadLevel(moving);""")
    gl=once(gl,'const budget=moving?', 'const budget=!high?(moving?(compact?[.78,.56,.42]:[1.72,1.28,.86])[level]:compact?1.45:2.44):moving?')
    gl=once(gl,'const density=moving?', 'const density=!high?(moving?1:1.15):moving?')
    gl=once(gl,'let radiusLOD=moving?', 'let radiusLOD=!high?(compact?60:88):moving?')
    return gl,ride,bike
