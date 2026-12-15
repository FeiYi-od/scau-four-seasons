// SPDX-License-Identifier: MIT
// Copyright (c) 2026 KevinYoung-Kw
// East, north, up. Distances in metres. See USAGE.md for the WebGL sources.
const rad = Math.PI / 180;
const unit = a => {
  const length = Math.hypot(...a);
  if (!(length > 0 && Number.isFinite(length))) throw new RangeError('Invalid direction');
  return a.map(v => v / length);
};
const cross = (a, b) => [
  a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0],
];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

// NOAA fractional-year approximation. Local civil time, including fractional minutes.
export function solarPosition(phase, minutes, {
  day = [80, 177, 307, 12][phase], latitude = 23.16, longitude = 113.353, utcOffset = 8,
} = {}) {
  if (!(day >= 1 && day <= 365 && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180))
    throw new RangeError('Invalid day or location');
  const g = 2*Math.PI/365 * (day - 1 + (minutes/60 - 12)/24);
  const c = Math.cos, s = Math.sin;
  const equation = 229.18*(.000075 + .001868*c(g) - .032077*s(g) - .014615*c(2*g) - .040849*s(2*g));
  const dec = .006918 - .399912*c(g) + .070257*s(g) - .006758*c(2*g)
    + .000907*s(2*g) - .002697*c(3*g) + .00148*s(3*g);
  const ha = ((minutes + equation)/4 + longitude - utcOffset*15 - 180)*rad;
  const lat = latitude * rad;
  return unit([-c(dec)*s(ha), c(lat)*s(dec) - s(lat)*c(dec)*c(ha), s(lat)*s(dec) + c(lat)*c(dec)*c(ha)]);
}

// Snap an orthographic shadow window in light-space. Cache both axes with the map.
export function shadowCascade(center, direction, radius, size) {
  if (!(radius > 0 && Number.isFinite(radius) && Number.isInteger(size) && size > 0))
    throw new RangeError('Invalid shadow window');
  const sun = unit(direction);
  const U = unit(cross(sun, Math.abs(sun[2]) === 1 ? [0, 1, 0] : [0, 0, 1]));
  const V = cross(U, sun);
  radius = 2 ** (Math.round(Math.log2(radius)*8) / 8);
  const grid = radius*2/size * (size >= 2048 ? 256 : 128);
  const snap = axis => Math.round(dot(center, axis) / grid) * grid;
  const u = snap(U), v = snap(V), z = snap(sun);
  const focus = U.map((a, i) => u*a + v*V[i] + z*sun[i]);
  return {sun, U, V, focus, radius};
}

// One closure per canvas. Skip ripple-only redraws when feeding frame intervals.
export function createFrameSizer({compact = false, maxDpr = 2} = {}) {
  if (!(maxDpr > 0)) throw new RangeError('Invalid pixel ratio cap');
  let previous = 0, slow = 0, stable = 0, tier = 0;
  return function frame(width, height, {
    moving = false, riding = false, dpr = globalThis.devicePixelRatio ?? 1, now = performance.now(),
  } = {}) {
    if (!(width > 0 && height > 0 && Number.isFinite(width * height)))
      throw new RangeError('Expected a visible canvas size');
    const dt = now - previous;
    if (moving && previous && dt > 0 && dt < 750) {
      if (dt > 39) { slow++; stable = 0; }
      else if (dt < 25) { stable++; slow = Math.max(slow-1, 0); }
      else { slow = Math.max(slow-1, 0); stable = 0; }
      if (slow >= 6 && tier < 2) { tier++; slow = stable = 0; }
      if (stable > 64 && tier > 0) { tier--; slow = stable = 0; }
    }
    previous = moving ? now : 0;
    const level = moving ? tier : 0;
    const budget = moving ? (compact ? [1.12, .83, .60] : [3.25, 2.10, 1.28])[level] : (compact ? 2.65 : 7.6);
    const density = moving ? (compact ? 1.1 : riding ? 1.45 : 1.26) : 1.8;
    const scale = Math.min(Math.max(density, dpr), Math.sqrt(budget * 1e6 / (width * height)), maxDpr);
    return {width: Math.max(1, Math.round(width*scale)), height: Math.max(1, Math.round(height*scale)), level, scale};
  };
}

// Row-major, north to south. Clamps to the same interior epsilon as WS74.
export function createHeightField({samples, columns, rows, west = 0, north = 0, spacing = 1, scale = 1}) {
  if (!(Number.isInteger(columns) && Number.isInteger(rows) && columns >= 2 && rows >= 2
      && samples.length === columns*rows && spacing > 0))
    throw new RangeError('Invalid height grid');
  return function rise(x, y) {
    const u = Math.max(0, Math.min(columns-1.00001, (x-west)/spacing));
    const v = Math.max(0, Math.min(rows-1.00001, (north-y)/spacing));
    const i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j, h = i+j*columns;
    return scale*((1-b)*((1-a)*samples[h] + a*samples[h+1])
      + b*((1-a)*samples[h+columns] + a*samples[h+columns+1]));
  };
}

// Accept an uncompressed WS74 ArrayBuffer or Uint8Array. Never mutate the input.
export function decodeGrade(input) {
  const data = ArrayBuffer.isView(input)
    ? new DataView(input.buffer, input.byteOffset, input.byteLength) : new DataView(input);
  if (data.byteLength < 16 || data.getUint32(0) !== 0x57533734) throw Error('Invalid WS74 header');
  const columns = data.getUint16(4, true), rows = data.getUint16(6, true);
  const west = data.getInt16(8, true), north = data.getInt16(10, true);
  const spacing = data.getUint16(12, true), q = data.getUint16(14, true);
  const n = columns*rows, w = Math.ceil(columns/q), h = Math.ceil(rows/q);
  if (columns < 2 || rows < 2 || !spacing || !q || data.byteLength !== 16 + 2*(n + w*h))
    throw Error('Invalid WS74 grid length or dimensions');
  const samples = new Int16Array(n);
  for (let i = 0; i < n; i++)
    samples[i] = data.getInt16(16 + i*2, true) + (i % columns ? samples[i-1] : 0);
  const rise = createHeightField({samples, columns, rows, west, north, spacing, scale: .01});
  function water(x, y) {
    const u = Math.max(0, Math.min(w-1, Math.round((x-west)/(spacing*q))));
    const v = Math.max(0, Math.min(h-1, Math.round((north-y)/(spacing*q))));
    return data.getInt16(16 + 2*(n + u+v*w), true)*.01;
  }
  return {rise, water};
}

// WebGL 2. Include snippet(s) after declaring the uniforms described in USAGE.md.
export const fullscreenVS=`#version 300 es
out vec2 screenUV;
void main(){
 screenUV=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(screenUV*2.-1.,0.,1.);
}`;
export const wakeGLSL = `float wake(vec2 xy,vec2 anchor,vec2 head,float phase,float broken){
 vec2 local=xy-anchor;
 if(dot(local,local)>3.1)return 0.;
 float x=dot(local,head), y=dot(local,vec2(head.y,-head.x));
 float d=length(vec2(x*.81,y));
 float tail=1.-smoothstep(-.49,.36,x);
 float t=elapsed*(3.31+.16*phase);
 float bend=.048*sin(5.7*y+t*.3+phase)+.038*broken;
 float shoulder=length(vec2((x-.22)*.86,y+bend));
 float flank=abs(y+bend)+.29*x+.126*x*x;
 float crest=sin(34.*flank-t+.85*sin(7.9*x+t*.62)+phase);
 float ripples=sin(29.*shoulder-t+phase+broken);
 float crests=mix(ripples,crest,tail)+.24*sin(59.*(d+bend)-1.48*t+phase);
 float envelope=smoothstep(.13,.285,d)*(1.-smoothstep(.38,.85+.44*tail,d));
 return crests*envelope*(.70+.26*sin(12.*x+5.*y+phase+t*.35));
}
`;
export const edgeGLSL = `float yOf(vec3 x){return dot(x,vec3(.241,.64,.119));}
vec3 resolveEdge(vec2 p,vec3 centre){
 vec3 tl=texture(color,p+pixel*vec2(-1.,1.)).rgb,tr=texture(color,p+pixel).rgb;
 vec3 bl=texture(color,p-pixel).rgb,br=texture(color,p+pixel*vec2(1.,-1.)).rgb;
 vec4 y=vec4(yOf(tl),yOf(tr),yOf(bl),yOf(br));
 float lo=min(min(y.x,y.y),min(y.z,y.w)),hi=max(max(y.x,y.y),max(y.z,y.w));
 float contrast=hi-lo;
 if(contrast<max(.084,hi*.17))return centre;
 vec2 edge=vec2(-dot(y,vec4(1.,1.,-1.,-1.)),dot(y,vec4(-1.,1.,-1.,1.)));
 float spread=min(abs(edge.x),abs(edge.y))+.018+.048*hi;
 vec2 u=clamp(edge/spread,-3.3,3.3)*pixel;
 vec3 a=texture(color,p+.214*u).rgb,b=texture(color,p-.214*u).rgb;
 vec3 match=.5*(a+b);
 float dc=abs(yOf(centre)-yOf(match));
 return mix(centre,match,.77*smoothstep(.02,.148,dc));
}
`;
