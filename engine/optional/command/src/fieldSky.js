// Drive the campus sky, reflected sky, sun shadows and distant terrain together.
// The exercise can change its light without writing to the host's world clock,
// weather or traction. A paused sky holds its cloud phase until play resumes.
export function fieldSky(sky,finish){
 const previous=sky.update,local={season:'spring',cloud:0,mist:0,rain:0};
 const shader=finish?.fragmentShader;
 const colour={value:{x:0,y:0}};
 if(shader?.includes('#include <colorspace_fragment>')&&finish.uniforms){
  // Reuse the native HDR resolve. Amber highlights and a cooler shadow
  // floor keep the time of day visible when the sky is above the frame.
  finish.uniforms.wushanLight=colour;
  finish.fragmentShader='uniform vec2 wushanLight;\n'+shader.replace('#include <colorspace_fragment>',`
   vec3 fieldColor=gl_FragColor.rgb;
   float luminosity=dot(fieldColor,vec3(.2126,.7152,.0722));
   float gold=smoothstep(.022,.32,luminosity);
   vec3 tungsten=fieldColor*mix(vec3(.99,.86,.97),vec3(1.21,.866,.626),gold);
   tungsten+=vec3(.016,.004,.004)*gold;
   vec3 slate=mix(fieldColor,vec3(luminosity),.19)*vec3(.856,.974,1.067);
   fieldColor+=(tungsten-fieldColor)*wushanLight.x+(slate-fieldColor)*wushanLight.y;
   gl_FragColor.rgb=clamp(fieldColor,0.,1.);
   #include <colorspace_fragment>
  `);
  finish.needsUpdate=true
 }
 let sunset=0,clouds=0,time=0,first=true,active=false;
 function update(game,dt){
  const choice=game.weather;
  time=game.s.time;
  active=choice==='clear'||choice==='overcast'||choice==='dusk';
  if(!active){first=true;colour.value.x=colour.value.y=0;return}
  const k=first||game.big?1:1-Math.exp(-Math.min(dt,.18)*4.2);
  first=false;
  const ease=(n,want)=>Math.abs(want-n)<.001?want:n+(want-n)*k;
  sunset=ease(sunset,+(choice==='dusk'));
  clouds=ease(clouds,+(choice==='overcast'));
  colour.value.x=sunset;colour.value.y=clouds;
  local.cloud=.025+.824*clouds+.167*sunset;
  local.mist=.078*clouds+.032*sunset
 }
 sky.update=function(t,h,eye,interior,weather,...rest){
  if(!active)return previous.call(this,t,h,eye,interior,weather,...rest);
  // Keep the key high enough to define the silhouette of people in shade.
  const evening=rest[0]?.longitude!=null?17.96:17.48;
  const result=previous.call(this,time,10.4+(evening-10.4)*sunset,eye,interior,local,...rest);
  sky.fill.intensity+=.072*sunset+.06*clouds;
  sky.sky.intensity*=1+.077*sunset;
  return result
 };
 return {update,dispose(){
  sky.update=previous;
  if(finish?.uniforms?.wushanLight===colour){
   delete finish.uniforms.wushanLight;finish.fragmentShader=shader;finish.needsUpdate=true
  }
 }}
}
