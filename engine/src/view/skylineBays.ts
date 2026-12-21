// SPDX-License-Identifier: MIT
// Quiet contextual buildings, recessed bays cut in the material. There
// are no door drawings, simulated interiors or implied new entrances.
import {firstWall,stride} from './shellPlan'

export const bayVertex=/*glsl*/`
      float phase=floor(fract(paneCorner)*256.+.5);
      float code=floor(paneCorner)-${firstWall}.;
      float tier=1.+floor(mod(code,${stride}.)/120.);
      float v=mod(code,120.);
      panel=vec3(floor(code/${stride}.),v<64.?(v-92.)/48.:tier+(v-64.)/48.,-tier-phase*8.);
`

export const bayFinish=/*glsl*/`
      vec2 coord=panel.xy;
      float faceId=floor(-panel.z+.5);
      float tiers=mod(faceId,8.);
      vec2 cell=floor(coord),local=fract(coord)-.5;
      vec2 aa=clamp(fwidth(coord)*.57,vec2(.001),vec2(.34));
      float nearDetail=1.-smoothstep(.018,.099,max(aa.x,aa.y));
      float marble=step(.665,paint.r);
      float breeze=marble*(1.-step(.578,paint.b));
      // The tangent follows the positive major coordinate, independent of winding.
      vec3 axis=vec3(n.z,0.,-n.x);
      if((abs(axis.x)>abs(axis.z)?axis.x:axis.z)<0.)axis=-axis;
      float plane=floor(faceId*.125);
      float tenant=seed(cell+vec2(plane,marble*3.125+breeze));
      float bank=seed(vec2(plane,cell.x));
      float surface=clamp((tiers-coord.y)*2.41,0.,1.);
      float above=smoothstep(-.08,.029,coord.y);
      float rhythm=step(.66,bank)*breeze;
      float inset=step(.69,bank)*(1.-breeze);
      float strip=step(.88,bank)*marble;
      vec2 extent=vec2(.284+.061*breeze-.051*rhythm+.055*inset,.279+.032*inset);
      vec2 corner=local-vec2(0.,.036);
      float inRange=smoothstep(-.076,.0,coord.y)*(1.-smoothstep(tiers-.031,tiers+.045,coord.y));
      vec2 lip=extent-abs(corner);
      vec2 outline=smoothstep(-aa,aa,lip);
      float opening=outline.x*outline.y*inRange;

      // Rendered concrete frame, narrow tiled reveals and offset sills.
      float eave=1.-smoothstep(.015-aa.y,.044+aa.y,abs(coord.y-tiers+.041));
      float breakLine=(1.-smoothstep(.007-aa.y,.013+aa.y,.5-abs(local.y)))*inRange;
      float piers=(1.-smoothstep(.021-aa.x,.033+aa.x,.5-abs(local.x)))*above;
      vec3 shade=mix(vec3(.745,.736,.687),vec3(.822,.77,.696),marble);
      shade=mix(shade,vec3(.778,.801,.782),breeze);
      vec3 rib=mix(vec3(.622,.541,.453),vec3(.506,.611,.616),breeze);
      vec3 outer=mix(shade,rib,strip*.63+.39*inset);
      outer=mix(outer,vec3(.46,.494,.51),.78*(1.-above));
      float seam=1.-smoothstep(.006-aa.x,.013+aa.x,abs(abs(corner.x)-extent.x-.056));
      float foot=1.-smoothstep(.07-aa.y,.089+aa.y,abs(corner.y+.362));
      outer*=1.+fleck.g*.063*close+scale.r*.102+.06*variation;
      outer*=1.-.17*foot*inRange-.17*breakLine-.077*seam*nearDetail+.065*piers;
      outer=mix(outer,vec3(.856,.812,.736),eave*.67);
      outer*=.823+.177*surface;
      float profile=coord.y-tiers;
      outer*=1.-.19*(1.-smoothstep(.023,.135,abs(profile+.094)));
      vec2 sill=smoothstep(-aa,aa,vec2(extent.x+.042,.022)-abs(corner+vec2(0.,extent.y+.017)));
      outer=mix(outer,vec3(.85,.848,.789),sill.x*sill.y*inRange*nearDetail);
      tint=outer;

      if(opening>.0001){
        vec2 look=vec2(dot(axis,eye),eye.y);
        vec2 behind=corner-.046*look/max(.255,1.-facing);
        vec2 reveal=extent-abs(behind)-.014;
        vec2 edges=smoothstep(-aa,aa,reveal);
        float frame=1.-smoothstep(.005-aa.x,.012+aa.x,abs(behind.x));
        float transom=1.-smoothstep(.004-aa.y,.009+aa.y,abs(behind.y-.143));
        float glass=edges.x*edges.y*(1.-max(frame,transom)*nearDetail);
        float blind=smoothstep(.57,.74,tenant)*(1.-smoothstep(.073,.098,behind.x-.23*tenant));
        float grille=(.5+.5*cos(behind.y*114.))*nearDetail;
        float shadow=mix(.53,1.,smoothstep(.018,.162,lip.y));
        float tucked=clamp(.68+1.9*min(lip.x,lip.y),.68,1.);
        vec3 metal=mix(vec3(.198,.221,.229),vec3(.505,.528,.488),step(.0,behind.y-corner.y));
        vec3 interior=mix(vec3(.194,.257,.279),vec3(.351,.398,.418),tenant);
        interior=mix(interior,vec3(.638,.618,.535)*(.876+.118*grille),blind*.78);
        float sillShade=1.-.18*smoothstep(.19,.319,corner.y);
        tint=mix(tint,mix(metal,interior,glass)*tucked*sillShade,opening);
        sun*=1.-opening*(.53+.37*glass);
        vec3 r=reflect(-eye,n);
        float grazing=.053+.34*pow(facing,4.);
        vec3 env=angularSky(r,cloud);
        float sheen=opening*glass*tucked*shadow*(.43+.526*tenant);
        specular+=sheen*grazing*env;
        float lived=smoothstep(.68,.78,seed(cell+vec2(3.2,plane+9.61)));
        vec3 lamp=mix(vec3(.42,.225,.096),vec3(.254,.226,.181),tenant);
        emitted+=sheen*(1.-smoothstep(.06,.51,day))*lived*lamp*(.8+.76*behind.y);
      }
`
