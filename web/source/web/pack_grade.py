# SPDX-License-Identifier: MIT
"""Export a WebGL displacement layer from the R74 trial's exact local grid."""
from pathlib import Path
import argparse, gzip, json, hashlib, struct
import numpy as np

def pack(src, bed, out):
    with np.load(src) as snapshot:
        diff = snapshot["diff"]
        np.testing.assert_array_equal(snapshot["bed"], np.load(bed).reshape(diff.shape))
        np.testing.assert_allclose(snapshot["z"] - snapshot["previous"],diff,atol=1e-5)
        assert diff.shape == (1140,1780) and np.isfinite(diff).all() and abs(diff).max() < 32
        # North-to-south centimetre deltas at the exact original two-metre grid centres.
        cm = np.rint(diff*100).astype("<i2")
        lake = np.rint(snapshot["wet"][::8,::8]*100).astype("<i2")
    encoded=cm.copy()
    encoded[:,1:]-=cm[:,:-1]
    block = struct.pack("<4sHHhhHH", b"WS74", cm.shape[1], cm.shape[0], -1779,1269, 2, 8)
    block += encoded.tobytes() + lake.tobytes()
    data = gzip.compress(block,compresslevel=9,mtime=0)
    out.write_bytes(data)
    err = abs(cm/100.-diff)
    print(json.dumps(dict(bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),samples=cm.size,
        encoding_max_cm=float(err.max()*100),encoding_mean_cm=float(err.mean()*100),
        source_sha256=hashlib.sha256(src.read_bytes()).hexdigest()),indent=2))

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("readback_bed",type=Path)
    parser.add_argument("output",type=Path)
    a=parser.parse_args()
    pack(a.source,a.readback_bed,a.output)
