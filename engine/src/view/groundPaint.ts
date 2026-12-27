// SPDX-License-Identifier: MIT
import {matches} from './exterior'
import {streetAsphalt,streetSlabs,streetTone} from '../content/landscape'

// Separate asphalt from kerbs, bars and amber road markings that are
// stored in the same WSP group. The gate plaza has no matching way.
export const asphalt=streetAsphalt
export const slabs=streetSlabs
// The three mown swatches from campus/fields.py and their lit WSP
// equivalents. Never tint the white pitch markings or meadow material.
export const cutGrass=[0x629547,0x5a8c42,0x5e9148,0x73a54d,0x689747,0x6e9d4b,0x437043,0x72a44c]
export const soil=/*glsl*/`
uniform sampler2D treeShade,turf;
uniform vec3 treeCentre;
uniform float groundSeason,wearSpan;
uniform sampler2D roadWear;
uniform vec2 wearOrigin;
`
export const meadow=/*glsl*/`
      // Long mottling, dense bunches, and fibres at walking distance.
      vec2 axis=vec2(uv.x*.81-uv.y*.58,uv.x*.58+uv.y*.81);
      float dry,grain;
      if(k==4.||k==7.){
        // Two scales of the same seamless short grass. Gradually bend
        // the axes with the long patches to avoid repeating bands.
        vec3 clump=texture2D(surfaceNoise,axis*vec2(.007,.006)+scale.zy*.003).rgb-.5;
        vec2 curl=scale.xy*.053+clump.yz*.117;
        float top=texture2D(turf,axis*1.121+curl).r-.385;
        float bottom=texture2D(turf,uv.yx*.634+curl.yx).r-.385;
        // Local thatch varies more than the colour of an entire verge.
        // Large yellow patches at the noise period make a lawn look stippled.
        dry=smoothstep(-.56,.68,variation*.29+scale.r*.26+clump.b*.52+fleck.b*.32);
        grain=clump.r*.07+scale.y*.097+scale.b*.075+fleck.g*.231;
        float horizon=smoothstep(.63,.99,facing)*(1.-smoothstep(.01,.05,pixel));
        float fibre=(top*.85+bottom*.73)*(1.-smoothstep(.015,.09,pixel));
        grain=grain*(1.-.28*horizon)+close*(fibre+.058*fleck.r);
        // Broad sheen on bent blades. Distance and wetness damp the
        // warm translucent edge in silhouette, including in the rain.
        float back=max(0.,dot(-eye,sunDir));
        specular+=vec3(.015,.021,.006)*sun*back*back*facing*(1.-.63*wetness);
      }else{
        vec3 strands=texture2D(surfaceNoise,axis*vec2(.344,.074)+scale.xy*.006).rgb-.5;
        dry=smoothstep(-.38,.43,variation*.91+scale.r*.44+fleck.b*.16);
        grain=scale.y*.21+scale.b*.11+fleck.g*.245+close*(strands.r*.28+strands.b*.18);
      }
      vec3 meadow=mix(vec3(.215,.352,.182),vec3(.493,.551,.241),dry);
      if(k==4.||k==7.)meadow=mix(vec3(.204,.347,.212),vec3(.415,.523,.255),dry);
      if(groundSeason==1.)meadow*=vec3(.83,.93,.91);
      if(groundSeason==2.)meadow*=vec3(1.08,.97,.89);
      if(groundSeason==3.)meadow=mix(meadow,vec3(.54,.49,.296),.37);
      if(k==8.)meadow=mix(meadow,paint.rgb,.47);
      if(k==9.)meadow=mix(meadow,vec3(.39,.37,.24),.52);
      tint=mix(tint,meadow,k==4.||k==7.?.826:.77);
      tint*=.96+grain;
      if(k==8.)tint*=1.+.071*close*sin(uv.x*12.7+uv.y*1.37);
      tint*=1.-.116*wetness;
`
export const paving=/*glsl*/`
      float filmCover=1.;
      if(k==5.&&up>.68&&(${matches(asphalt)})){
        // Continuous patch variation and angular gravel at walking
        // distance. A dry road has a broad, restrained sky sheen.
        vec2 st=(point.xz-wearOrigin+scale.rg*.11+variation*.23)/wearSpan;
        vec2 tracks=texture2D(roadWear,st+.5).rg;
        float fade=1.-smoothstep(21.,37.,d);
        float wheel=tracks.r*fade;
        float verge=(1.-abs(2.*tracks.g-1.))*fade;
        vec3 chips=texture2D(surfaceNoise,uv*.49+scale.rg*.011).rgb-.5;
        vec3 grit=texture2D(surfaceNoise,uv.yx*.853+chips.bg*.003).rgb-.5;
        float stone=smoothstep(.26,.435,chips.g+.22*grit.b);
        vec2 bed=texture2D(surfaceNoise,uv*.0057+scale.xy*.0025).rg-.5;
        float body=scale.b*.18+variation*.38+bed.r*.47+fleck.g*.071;
        float wear=wheel*clamp(.82+variation*.48+scale.r*.37,.0,1.);
        float shoulder=verge*clamp(.83+variation*.92+scale.b*.64+fleck.r*.41,.0,1.);
        float tar=smoothstep(.094,.195,body);
        float flint=smoothstep(.16,.39,bed.g+scale.g*.22)*close;
        float rough=close*(.156*chips.r+.18*grit.r+.145*grit.g+.196*stone);
        rough+=flint*(.086*chips.b+.081*fleck.b);
        // A join can cross a survey year or a GLB. Use the same dry base
        // before the continuous metre-scale aggregate, wet film and shade.
        tint=vec3(${streetTone.map(v=>v.toFixed(7)).join(',')});
        tint*=.93+variation*.11+scale.g*.061+fleck.r*.073+rough-.069*tar+.093*wear;
        tint=mix(tint,vec3(.431,.386,.322),shoulder*.315);
        tint*=1.-.124*shoulder;
        filmCover=.81+.185*wear+.21*tar-.13*flint+.092*fleck.b+.076*chips.b;
        smoothness=.058+.117*wear-.038*shoulder;
        float gloss=sky*(.007+.012*wear)*pow(facing,2.4)*(1.-shoulder*.73);
        specular+=skyTint*gloss;
      }else if(k==0.&&up>.97&&(${matches(cutGrass)})){
        // The authored mowing strips stay aligned to the surveyed pitch.
        // Short pile and scattered darker infill share the existing grass
        // and noise maps. Fade fibres before they turn into moire on a run.
        vec2 st=mat2(.8616,-.5076,.5076,.8616)*uv;
        float blade=1.-smoothstep(.006,.039,pixel);
        float pile=texture2D(turf,st*1.31+scale.rg*.05).r-.39;
        vec3 tuft=texture2D(surfaceNoise,st*vec2(.67,.26)+scale.gb*.014).rgb-.5;
        float sand=smoothstep(.17,.46,tuft.r+.24*tuft.b);
        float salt=(pile*.42+tuft.g*.21-sand*.105)*blade;
        float nap=.91+.19*(tint.g-.6)+.086*scale.b+.074*variation;
        tint=mix(tint,vec3(.236,.402,.256),.41);
        tint*=nap+.135*fleck.r+.064*fleck.b+salt;
        tint+=vec3(.012,.019,.014)*sky*facing;
        filmCover=.31;
        smoothness=.032+.021*fine;
      }else if(k==0.&&up>.68&&(${matches(slabs)})){
        vec2 st=(point.xz-wearOrigin+scale.rg*.076+variation*.14)/wearSpan;
        float side=texture2D(roadWear,st+.5).g;
        float verge=(1.-smoothstep(.04,.33,side))*smoothstep(.0,.077,side);
        float dust=smoothstep(-.29,.36,scale.y*.66+variation+fleck.b*.37);
        float dirt=verge*dust*(1.-smoothstep(21.,37.,d));
        vec4 slab=coursing(uv+fleck.xy*.0041,vec2(.82,.52),.0061,pixel);
        vec3 crystal=texture2D(surfaceNoise,uv*.634+scale.rg*.014).rgb-.5;
        float pitted=smoothstep(.21,.46,-crystal.b+.23*fleck.b);
        tint*=.941+.072*slab.x+variation*.11+fleck.r*.067+scale.x*.072;
        tint*=1.+close*(crystal.g*.122-.105*pitted);
        tint=mix(tint,vec3(.39,.354,.284),.31*dirt);
        tint=mix(tint,vec3(.347,.322,.281)*(.95+.24*scale.b),(.486+.189*dust)*slab.y);
        filmCover=.89+.21*dust-.26*slab.y;
        sun*=1.+.52*dot(slab.zw,sunDir.xz)-.18*slab.y;
        ambient*=1.-.21*slab.y;
        smoothness=.105*close*(1.-slab.y);
      }
`
export const shade=/*glsl*/`
    if(up>.32&&d<85.&&(k==4.||k==7.||k==9.||k==8.||k==5.||k==0.)){
      vec4 canopy=texture2D(treeShade,.5+(point.xz-treeCentre.xz)/160.);
      float dy=abs(point.y-treeCentre.y-(canopy.a*255.-128.)*.25);
      float reach=(1.-smoothstep(54.,69.,d))*(1.-smoothstep(.64,2.45,dy))*up;
      float shelter=canopy.r*reach,root=canopy.g*reach;
      float pockets=clamp(.91+.37*scale.r+.52*scale.b+.29*fleck.r,0.,1.35);
      root*=clamp(.66+fleck.g*.47+scale.x*.47,.26,.95);
      ambient*=1.-.281*shelter-.08*root;
      sun*=1.-min(.91,shelter*pockets*(.17+.64*smoothstep(16.,32.,d))+.19*root);
      tint*=1.-.102*shelter;
      if(k==4.||k==7.)tint=mix(tint,vec3(.271,.219,.14),min(.71,root+.08*shelter));
      if(d<18.&&shelter>.038){
        // Stable fallen petals. Their colour follows the nearest flowering
        // crown, with no transparent sprites or material draw per tree.
        float species=floor(canopy.b*10.625+.5)-1.;
        vec3 litter=vec3(.508,.397,.215);
        float abundance=.086;
        if(groundSeason==0.&&(species==3.||species==6.||species==7.)){
          litter=species==3.?vec3(.99,.682,.775):species==6.?vec3(.97,.748,.264):vec3(1.,.946,.869);
          abundance=.51;
        }
        if(groundSeason==1.&&species==2.){litter=vec3(.918,.298,.175);abundance=.55;}
        if(groundSeason==2.&&species==8.){litter=vec3(.955,.49,.674);abundance=.65;}
        if(groundSeason==3.&&species==4.){litter=vec3(.864,.47,.122);abundance=.91;}
        vec2 cell=uv*5.72;
        vec2 hash=vec2(seed(floor(cell)),seed(floor(cell)+27.3));
        float angle=hash.x*37.7;
        vec2 axes=vec2(cos(angle),sin(angle));
        vec2 delta=fract(cell)-.17-.66*hash;
        float ellipse=length(vec2(dot(delta,axes),dot(delta,vec2(axes.y,-axes.x))*1.77));
        float petal=step(hash.y,abundance*max(0.,shelter-.06+scale.y*.63+scale.r*.67+variation*.41))*
          (1.-smoothstep(.047,.136+pixel*2.,ellipse))*(1.-smoothstep(8.,18.,d));
        tint=mix(tint,litter*(.71+.36*hash.x),petal*.8);
      }
    }
`
