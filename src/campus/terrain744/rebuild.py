# SPDX-License-Identifier: GPL-3.0-only
"""从已公开的 R60.1 底本生成五山整校模型 R74.4。

在仓库根目录操作。请用 Python 3.13、Blender 5.2.2 LTS，并预留约 16 GB。

    python3 -m pip install -r src/campus/terrain74/requirements.txt
    python3 src/campus/terrain74/download.py
    python3 src/campus/terrain744/rebuild.py --out Wushan-R744

底本已下载时可跳过第二步，使用 --base 指向已校验的副本。
完整场景写入输出目录的 Wushan-R74.4.blend。文件会重新打开并检查。
选择「00 · R74.4 五山地形巡看」场景，在时间轴选择 1 至 110 帧。
独立制图脚本另需安装 matplotlib。其余来源和许可见 ../terrain74/CREDITS.md。高程是建模估算。
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
PREV = HERE.parent / "terrain74"
BASE = json.loads((PREV / "base.json").read_text(encoding="utf-8"))
EXTRACT = "inventory74 extract74 anchors inspect_surfaces facade_scan extractbasin paint74 rootsource".split()
MODELLING = """earth roads74 profiles decks join74 bends terrace743 contacts canopyground
lakebed edges shots place rooted details reclip portal74 footings returns74 waterpass
wallplate west74 sport74 rim74 registercap approaches lidclip pierfit bents place west74
bank744 threshold744 lane744 apron744 shoreplants traffic74""".split()
CHECKS = """traffic74 audit74 headroom pier74 approaches undercheck gapnet surfaceaudit
checkmesh integrity74 waterqa doorqa lakeqa shoreqa plantqa porchqa cycleqa courtqa
landingqa sealqa lanescheck lightsqa apronqa verifykit""".split()


def check_base(path):
    if not path.is_file():
        raise SystemExit("请先运行 python3 src/campus/terrain74/download.py，或用 --base 指定已下载的公开底本。")
    with path.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    if digest != BASE['sha256']:
        raise SystemExit(f"公开底本校验失败，SHA256 为 {digest}")


def prepare(out):
    if out.exists():
        raise SystemExit(f"请选择尚不存在的输出目录，保留已有文件。{out}")
    shutil.copytree(PREV/'inputs', out)
    work = out/'terrain74'
    (out/'arena').mkdir(exist_ok=True)
    (out/'logs').mkdir()
    (work/'model').mkdir()
    (work/'curbbase').mkdir()
    shutil.copyfile(HERE.parent/'arena/gym.py', out/'arena/gym.py')
    # Reuse the original survey masks and the extraction code paired with them.
    for stage in EXTRACT:
        source = PREV/(stage+'.py')
        if source.is_file():
            shutil.copyfile(source, work/source.name)
    # The R74.4 directory holds only the Python modules changed since R74.3.
    for folder in (HERE.parent/'terrain743', HERE):
        for source in folder.glob('*.py'):
            if source.name != 'rebuild.py':
                shutil.copyfile(source, work/source.name)
    return work


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', type=Path, default=Path('Wushan-R744'))
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--base', type=Path, default=Path(BASE['name']))
    source.add_argument('--download', action='store_true', help='如需底本，从已有 GitHub Release 下载到当前目录')
    parser.add_argument('--blender', default=os.getenv('BLENDER') or shutil.which('blender') or
                        '/Applications/Blender.app/Contents/MacOS/Blender')
    parser.add_argument('--gis', action='store_true', help='另存坐标化地形、道路、机位与水深数据')
    args = parser.parse_args()
    if not __debug__ or sys.version_info < (3, 12):
        parser.error('请用 Python 3.12 以上版本并保留断言。')
    blender = shutil.which(args.blender)
    if not blender:
        parser.error('请用 --blender 指向 Blender 可执行文件。')
    for package in ('numpy', 'scipy', 'shapely', 'rasterio'):
        __import__(package)
    base = args.base.expanduser().resolve()
    out = args.out.expanduser().resolve()
    if out.exists():
        parser.error(f'请指定新目录，避免覆盖现有文件。{out}')
    if args.download:
        subprocess.run([sys.executable, PREV/'download.py', '--out', base.parent], check=True)
    check_base(base)
    work = prepare(out)
    result = out/'Wushan-R74.4.blend'
    env = dict(os.environ, T=str(work), DEST='checked', PYTHONUTF8='1', PYTHONHASHSEED='0',
               PYTHONDONTWRITEBYTECODE='1', OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1',
               VECLIB_MAXIMUM_THREADS='1')
    for k in ('TARGET', 'PYTHONPATH', 'PYTHONOPTIMIZE', 'SCAU_GROUND_ONLY'):
        env.pop(k, None)
    counter = 0

    def run(stage, command, **extra):
        nonlocal counter
        counter += 1
        log = out/'logs'/f'{counter:02d}-{stage}.log'
        print(log.stem, flush=True)
        with log.open('wb') as stream:
            task = subprocess.run(command, cwd=work, env={**env, **extra},
                                  stdout=stream, stderr=subprocess.STDOUT)
        if task.returncode:
            print(log.read_text(errors='replace')[-1700:], file=sys.stderr)
            raise SystemExit(f'{stage} 失败，日志见 {log}')

    def py(stage, *args):
        run(stage, [sys.executable, '-B', '-u', stage+'.py', *args])

    def scene(path, stages, **extra):
        cmd = [blender, '-b', '-t', '10', '--factory-startup', '--disable-autoexec',
               str(path), '--python-exit-code', '1']
        for stage in stages:
            cmd.extend(['-P', stage+'.py'])
        run(stages[0], cmd, **extra)

    scene(base, EXTRACT)
    # Solve the previous road lattice first. Only the boundary of the east
    # court is blended into the second solution. Both use the public surveys.
    py('trend742')
    py('design742')
    (work/'design.npz').replace(work/'curbbase/road742.npz')
    py('trend')
    py('mesh74')
    py('design')
    for stage in MODELLING:
        py(stage)
    # Evaluate the finished pavement before seating bikes, then start fresh
    # to avoid applying any object displacement twice.
    scene(base, ['contact_pass'])
    # Lamp clearance uses the same terrace footprints as parking.
    py('light744')
    py('cycleseat')
    scene(base, ['apply74'], TARGET=str(result))
    scene(result, ['readback'])
    for stage in CHECKS:
        py(stage, 'checked')
    if args.gis:
        py('geofields', 'checked', str(out/'GIS'))
    print('已复建并回读', result)
    print('模型检查', work/'checked/reopen.json')


if __name__ == '__main__':
    main()
