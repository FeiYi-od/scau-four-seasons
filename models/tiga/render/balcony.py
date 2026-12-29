# SPDX-License-Identifier: GPL-3.0-only
"""Additional north facade angles. Reuse exactly the same rig and film model."""
import sys
from pathlib import Path
out=Path(__file__).resolve().parent
main=out/'location.py'
code=main.read_text(encoding="utf-8-sig")
# Keep the base renderer, hash the additional camera program as well.
code=code.replace('Path(__file__).read_bytes()', 'main.read_bytes()')
code=code.replace("fingerprint['framing']=", "fingerprint['extension']=hashlib.sha256(Path(__file__).read_bytes()).hexdigest();fingerprint['framing']=")
if __import__('os').environ.get("SCOUT")=="1" and int(sys.argv[sys.argv.index("--")+2])<8000:
    code=code.replace("c.device='GPU'","c.device='CPU'").replace("c.denoiser='OPTIX';c.denoising_use_gpu=True","c.denoiser='OPENIMAGEDENOISE';c.denoising_use_gpu=False")
exec(compile(code,str(main),'exec'))
if site=='qn':
    shot('fenster',(993,177,-1.87),53,(981,289,7),(988.8,179,41.8),174,.978,(126,4.53,.041,.02,30),'Idle',47,look=17,tilt=-4)
    shot('court',(993,175,-1.87),13,(982,287,.7),(988,175,40.7),170,1.04,(167,4.6,.025,.01,21),'Idle',47,look=12,tilt=-4)
