# SPDX-License-Identifier: MIT
"""下载并逐件核验已经公开的 Blender 工程。只下载，不运行 Blender。

    python3 src/fetch_projects.py --out Wushan-kit

R60.1 是整校底本。R69 是三个独立骑行镜头。其余 14 份工程可单独打开。
每个文件均按原发布版本的大小和 SHA-256 核验。大文件失败后可接续。
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import shutil
import tempfile
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent/'campus/terrain74'
sys.path.insert(0, str(HERE))
from download import BASE, assemble, obtain, valid, publish

RIDES = json.loads((HERE/'rides.json').read_text(encoding='utf8'))
# Pinned, hash-checked assets from blender-v1.0.0. The source repository stores no new binary.
PARTS = [
    ('Bikes-Steering.blend', 14657644, '59b7e6b610d98cde9e0817fc8ceee6493049d473a7f7fd5a8ae56b19c9fa4f61'),
    ('Demo-arena.blend', 2627988, 'd871f25e1c003670275ea6a92aff1bc7864bfe14b924d64567b98d493c231c9c'),
    ('Demo-five-layers.blend', 4707222, 'ca7e3961cae1cf7c6073e51d35863bf9d368f102063aa22190521186ca433030'),
    ('Demo-five.blend', 4726414, '8180bcfe53d5ca3e5f84f6c86e9bc3914fb2b341655ce101803ae0dd4c45f374'),
    ('Demo-landmark.blend', 1015909, '012ac3df1cf3ef223da97189bc4c10219d99e65a9f9d58331d4b995ab4c3dedf'),
    ('Demo-lotus.blend', 1385386, '68f30adbd8c01ead65bbfa631b97e18e85c78f9109cac16c2b32325efea19936'),
    ('Five-Hall-assembly.blend', 9102192, '25c75f484a52d7e8e928978624fc6d285c740890bbe0ace3f3bbf7cac001b9d0'),
    ('Huize-Pavilion.blend', 32268548, '6936cefda8e58f78bcb84f921ee17c2cc7215f0b0c8fb1801e766e01def52bdb'),
    ('R62-Market.blend', 36971412, '6762242ea6ffa3ad405539db279af0e6bdbb0de6c138b065c62f8c5fcd137511'),
    ('R62-Teaching-5.blend', 31594605, '9d27fa9221fcc93f882d85fa9b5dab010ff3fc0d20a1dab17226ff61b4685c60'),
    ('R63-A03.blend', 1739566, '7e6be4e9328e53e4e7fc98f4b6b89239485257f7b8cb85a60fe4c797b4a1713e'),
    ('R63-A702.blend', 32212192, '3e50335c6797ac56d6c880832c8478bb96054ba7b31e5fd9fb52293f3d23aeb9'),
    ('R63-h01.blend', 972710, '575fdb0340df38552c962441555802f7ca6a99d87138a3b799539f4cc3244957'),
    ('R66-Bike-Rider.blend', 37223253, '50f72ce4921d4628deaeccc0adba512c663cd5318f94fccc38ccf05edffd3cb9'),
]


def inventory(mode):
    if mode in ('all','campus'):
        yield Path('base'), BASE
    if mode in ('all','rides'):
        for spec in RIDES.values():
            yield Path('R69'), spec
    if mode in ('all','models'):
        for name, size, digest in PARTS:
            yield Path('models'), dict(name=name, size=size, sha256=digest)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', type=Path, default=Path('Wushan-kit'))
    parser.add_argument('--only', choices=['campus','rides','models','all'], default='all')
    parser.add_argument('--check', action='store_true', help='仅在本地校验，不下载')
    parser.add_argument('--base', type=Path, help='复用本地公开底本，避免重复下载')
    args = parser.parse_args()
    folder = args.out.expanduser().resolve()
    if args.base:
        if args.check or args.only not in ('all', 'campus'):
            parser.error('--base 仅用于含整校底本的下载任务')
        folder_base = folder/'base'
        folder_base.mkdir(parents=True, exist_ok=True)
        target = folder_base/BASE['name']
        if not target.exists():
            source = args.base.expanduser().resolve()
            if not valid(source, BASE):
                parser.error('本地底本与公开 R60.1 校验值不符')
            with tempfile.TemporaryDirectory(dir=folder_base) as temp:
                staged = Path(temp)/'base'
                shutil.copyfile(source, staged)
                if not valid(staged, BASE):
                    raise ValueError('底本复制后校验失败')
                publish(staged, target)
    items = list(inventory(args.only))
    print(f'目标 {len(items)} 件，合并后 {sum(i["size"] for _, i in items)/1e9:.2f} GB', flush=True)
    if not args.check:
        for sub, spec in items:
            if 'parts' in spec:
                assemble(spec, folder/sub)
        if args.only in ('models','all'):
            (folder/'models').mkdir(parents=True, exist_ok=True)
            with ThreadPoolExecutor(max_workers=3) as pool:
                tasks = [pool.submit(obtain, spec, folder/sub, False) for sub, spec in items if 'parts' not in spec]
                for task in tasks:
                    task.result()
    missing = []
    for sub, spec in items:
        target = folder/sub/spec['name']
        if not valid(target, spec):
            missing.append(str(target))
        else:
            print('已核验', target.relative_to(folder))
    if missing:
        raise SystemExit('下列工程缺失或不匹配，已保留本地文件。\n' + '\n'.join(missing))
    print(f'已通过 SHA-256 校验 {len(items)}/{len(items)}')


if __name__ == '__main__':
    main()
