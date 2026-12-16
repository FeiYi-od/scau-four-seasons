# SPDX-License-Identifier: MIT
"""Attach the WebGL forest to surveyed R74.4 plant pivots using the original XY keys."""
import gzip
import json
from pathlib import Path
import sys
import numpy as np


def pack(model, out):
    source = model.parent
    def read(path):
        return json.loads(path.read_text(encoding="utf-8"))
    ref = read(source/"initial/map.json")
    sp = read(source/"spatial.json")
    table = {}
    def add(p, q):
        # Match WebGL's decimetre grid, retaining the exact corrected pivot.
        key = tuple(int(x) for x in np.rint(p[:2]*10))
        if key in table and max(abs(table[key] - q)) > .01:
            table[key] = np.full(3, np.nan)
        else:
            table[key] = q
    for key, cloud in read(model/"newcloud.json").items():
        if not any(k in key for k in ('乔木','tree','flame','palm','cypress','花径')):
            continue
        old = np.load(source/'initial'/ref[key])['p']
        for index, x, y, z in cloud:
            add(old[int(index)], np.array([x,y,z]))
    for key, diff in read(model/"newroots.json").items():
        if key.startswith(('林下','下层','沿岸','岸畔','宁荫湖 · 草甸')):
            continue
        p = np.array(sp[key][1])[:3,3]
        add(p, p+diff)
    plants = np.frombuffer(gzip.decompress((Path(__file__).parent/'assets/forest.gz').read_bytes()),
                           '<i2').reshape(-1,6)
    # Foliage uses multiple levels of detail with the same instance order.
    # 4 planes, millimetre XY displacements from quantized instancing coordinates,
    # absolute Z in millimetres. Missing matches retain the older grid.
    codes = np.zeros((4,len(plants)), dtype='<i2')
    for i,(x,y,z,*_) in enumerate(plants):
        q = table.get((x,y))
        if q is None or not np.all(np.isfinite(q)):
            continue
        dx,dy = np.rint(q[:2]*1000) - np.array([int(x),int(y)])*100
        if max(abs(dx),abs(dy))>32766:continue
        h = round(q[2]*1000)
        codes[:,i] = [dx,dy,h//1000,1+h%1000]
    out.write_bytes(codes.tobytes())
    used = codes[3]!=0
    print('R74.4 tree pivots', int(used.sum()), 'of',len(plants),'shifted > 20 cm',
          int((np.hypot(codes[0].astype(float), codes[1])>200).sum()))


if __name__=='__main__':
    pack(Path(sys.argv[1]),Path('roots.bin'))
