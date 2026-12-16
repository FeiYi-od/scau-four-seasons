# SPDX-License-Identifier: MIT
"""Link the web mesh edits to the exact R69 files audited against the Blender cache."""
from hashlib import sha256
from build import ROOT

ASSETS = {
    'details':'0ea0f571fb0302a25481452e07268f3a0be98c6c0c62b85feb169e37211fa56f',
    'urban_near':'e76a42e44d6f7a15f28728244c973b2a6fe6734212de32a4471e49266869a8a3',
    'life': 'dfabacc0e39696f776690966f3d80fd3987ce4739505e3f22a6a383dd4782055',
    'urban': '23c24f0a10e56e5927f096395b677c45b31504359d2fdc6e22dafa506aa76f9b',
}

def campus_upgrade(gl, read, once):
    for layer, expected in ASSETS.items():
        buf = (ROOT / 'assets' / (layer + '.bin.gz')).read_bytes()
        if sha256(buf).hexdigest() != expected:
            raise ValueError('源资产已变化，请先重新核对三角形范围 ' + layer)
    gl = once(gl, ' async function decode(id,level){',
              ' let campusClock;\n async function decode(id,level){')
    gl = once(gl, "  if(id==='ground')packed=grade.split(groups,packed);",
              """  if(id==='life')packed=compactCampusFaces(groups,packed,retiredFaces);
  if(id==='ground')packed=grade.split(groups,packed);""")
    gl = once(gl, "  if(id==='pond')petalNormals(packed,groups);",
              """  if(id==='urban'){
    campusClock=installCampusClock(gl,meshes,groups,packed,grade);
    if(campusClock)packed=compactCampusFaces(groups,packed,[...clockFaces].sort((a,b)=>a[0]-b[0]));
  }
  if(id==='pond')petalNormals(packed,groups);""")
    gl = once(gl, '  const sun=solarPosition(season,minutes);',
              '''  campusClock?.(minutes,eye);
  const sun=solarPosition(season,minutes);''')
    return read('tower.js') + '\n' + gl
