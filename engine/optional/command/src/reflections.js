import * as T from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {useArmorPBR,setArmorLight} from './armorPBR.js';
import {assetURL} from './assets.js';
// Indirect light is strictly scoped to the detailed vehicles. The campus
// retains its time-of-day sky, shadows, water and original colour pipeline.
export function reflections(){
 const state={mode:'off'};let texture=null,closed=false,ready=Promise.resolve();
 const abort=new AbortController();
 if(useArmorPBR&&new URLSearchParams(location.search).get('env')!=='0'){
  state.mode='loading';
  ready=fetch(assetURL('park-parking.hdr'),{signal:abort.signal}).then(r=>{
   if(!r.ok)throw Error(String(r.status));
   return r.arrayBuffer()
  }).then(bytes=>{
   if(closed)return;
   const hdr=new HDRLoader().setDataType(T.HalfFloatType).parse(bytes);
   if(hdr.width!==1024||hdr.height!==512)throw Error('HDR dimensions');
   texture=new T.DataTexture(hdr.data,hdr.width,hdr.height,T.RGBAFormat,T.HalfFloatType);
   texture.name='Park Parking / Poly Haven';
   texture.colorSpace=T.LinearSRGBColorSpace;
   texture.mapping=T.EquirectangularReflectionMapping;
   texture.magFilter=texture.minFilter=T.LinearFilter;
   texture.flipY=true;texture.needsUpdate=true;
   setArmorLight(texture);state.mode='ready';
  }).catch(e=>{if(!closed){console.warn('HDRI unavailable',e);state.mode='fallback'}})
 }
 return {state,ready,dispose(){closed=true;abort.abort();setArmorLight(null);texture?.dispose()}}
}
