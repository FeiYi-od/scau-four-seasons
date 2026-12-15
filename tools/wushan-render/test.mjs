// SPDX-License-Identifier: MIT
// Expected values sampled from the unmodified Web client at gh-pages 9de2eff.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {
  solarPosition, shadowCascade, createHeightField, decodeGrade, createFrameSizer,
  fullscreenVS, wakeGLSL, edgeGLSL,
} from './wushan.mjs';

function near(actual, expected) {
  assert.ok(Math.abs(actual-expected) < 1e-9, actual+' vs '+expected);
}
const sunAt140030 = [
  [-.36682452398253, -.3664106475460155, .8550923961595612],
  [-.35666960517828294, .03253146856702943, .9336640168148498],
  [-.4473426538072495, -.5727271379038252, .6869266158718701],
  [-.34174105658969434, -.68051208717462, .6481638291745395],
];
sunAt140030.forEach((expected, phase) =>
  solarPosition(phase, 840.5).forEach((v, i) => near(v, expected[i])));
const shadow = shadowCascade([4,12,8], solarPosition(0,840.5), 31, 2048);
assert.equal(shadow.radius, 32);
shadow.focus.forEach((v,i) => near(v, [4.0260649084314775, 15.3288502791759, 8.29561031339501][i]));
assert.ok(shadowCascade([4,12,8], [0,0,1], 31, 2048).focus.every(Number.isFinite));
assert.throws(() => solarPosition(8, 720));

for (const compact of [false,true]) {
  const frame = createFrameSizer({compact});
  const sizes = compact ? [[1411,794],[1215,683],[1033,581],[2171,1221]]
                        : [[2404,1352],[1932,1087],[1508,849],[3676,2068]];
  let now = 1;
  for (let i=0; i<=143; i++) {
    now += i < 13 ? 48 : 16;
    const {width,height,level} = frame(1920,1080,{moving:i!==143,riding:true,dpr:2,now});
    const expected = i<6 ? 0 : i<12 ? 1 : i<77 ? 2 : i<142 ? 1 : 0;
    assert.equal(level,expected);
    assert.deepEqual([width,height],sizes[i===143 ? 3 : expected]);
  }
}

const surface = createHeightField({columns:2, rows:2, samples:[0,1,3,4]});
near(surface(.5,-.5),2);
const bytes = Buffer.alloc(26);
bytes.write('WS74');
[2,2,-5,7,2,2, 100,-50,-250,300, 350].forEach((v,i) => bytes.writeInt16LE(v,4+i*2));
const before = Buffer.from(bytes);
const tiny = decodeGrade(bytes);
near(tiny.rise(-4,6),-.125);
near(tiny.water(-4,6),3.5);
assert.deepEqual(bytes,before);
assert.throws(() => decodeGrade(bytes.subarray(0,24)));
assert.throws(() => decodeGrade(new Uint8Array(16)));
assert.throws(() => createHeightField({columns:1,rows:2,samples:[0,1]}));
for (const [src, digest] of [
  [fullscreenVS,'e30e788c0113d6dbf6eed81a46ec2c7e178874657e924ef0f1345cb23b258bf6'],
  [wakeGLSL,'9ac39e236c434cf653fcd38732048a5e15a153d2a8b7f0bb61f24540286802b2'],
  [edgeGLSL,'aa668a78cd75a6a619f705237b8f0f1ba1830264376f8ebcc06b6d19c5763298'],
]) assert.equal(createHash('sha256').update(src).digest('hex'), digest);
console.log('OK · 日照、阴影、分辨率、地形、三段 GLSL 与参考值一致');

if (process.argv[2]) {
  const grade = decodeGrade(gunzipSync(readFileSync(process.argv[2])));
  for (const [x,y,h,w] of [
    [0,0,-7.24,-1.95], [-460.993,221.127,2.85,2.85], [315.2,-480.9,9.183,3.55],
    [799.75,-599,-2.14,-4.2], [-1900,2000,-6.44,.35], [2000,-2100,-5.4799998,-4.2],
  ]) {
    near(grade.rise(x,y),h);
    near(grade.water(x,y),w);
  }
  console.log('OK · 6 处原版 WS74 地形与水面采样一致');
}
