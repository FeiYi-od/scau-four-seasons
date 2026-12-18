# SPDX-License-Identifier: MIT
"""Rebuild the public V11 from the fixed release inputs."""
from pathlib import Path
import argparse, hashlib, os, subprocess, sys, zipfile

root = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument('--blender', default='blender')
ap.add_argument('--inputs', type=Path, default=root/'Xiyuan-v11-inputs.zip')
args = ap.parse_args()
if hashlib.sha256(args.inputs.read_bytes()).hexdigest() != "7960b1f26d97a673ae4815fc51c03a21d2aabfab4cfed6c7bbd441165e962db1":
    sys.exit('Unexpected input archive. Download Xiyuan-v11-inputs.zip from xiyuan-v11.0.')
with zipfile.ZipFile(args.inputs) as archive:
    archive.extractall(root)

def run(*command):
    subprocess.run(command, cwd=root, check=True, env=env)

env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8', KITS='1',
           HS_V11=str(root/'cache/v11/kit.blend'), TAG='')
env.pop('PREVIEW', None)
cli = [args.blender, '--factory-startup', '-b', '--python-exit-code', '1', '-P']
run('node', '--max-old-space-size=8192', 'generate.cjs', '--v11')
run(*cli, 'render.py', '--', '--v11', 'save')
run(sys.executable, 'pack.py', '--v11')
run('node', 'bundle.cjs', '--v11')
run(sys.executable, 'check.py', '--v11')
run(*cli, 'check_v11.py', '--', '--models')
