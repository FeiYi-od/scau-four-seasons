# SPDX-License-Identifier: MIT
"""Build one standalone vessel or all four independently textured editions."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
FLAGS = ('mosaic', 'red', 'white', 'original')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--flag', choices=(*FLAGS, 'all'), default='mosaic')
    parser.add_argument('--blender', default='blender', help='path to Blender')
    parser.add_argument('--preview', action='store_true', help='render two 4K stills per flag')
    parser.add_argument('--model-only', action='store_true', help='skip the web viewer')
    args = parser.parse_args()
    flags = FLAGS if args.flag == 'all' else (args.flag,)
    blender = [args.blender, '-b', '--factory-startup', '--python-exit-code', '1', '-P']
    for i, flag in enumerate(flags):
        env = dict(os.environ, YUKI_EDITION=flag, PYTHONUTF8='1')

        def run(*argv):
            subprocess.run(argv, cwd=ROOT, env=env, check=True)

        run(*blender, '制作/shoot.py', '--', '3840', 'final', *(['7'] if args.preview else []))
        run(*blender, '制作/audit.py')
        if args.preview:
            run(*blender, '制作/shoot.py', '--', '3840', 'photos', '16')
        if args.model_only:
            continue
        # Cloth is well above walkable decks. Collision data is shared between flags.
        if i == 0:
            run(*blender, '制作/walkmesh.py')
            run(sys.executable, '-B', '制作/walkmesh.py')
        run('node', '前端/build.cjs', '--' + flag)


if __name__ == '__main__':
    main()
