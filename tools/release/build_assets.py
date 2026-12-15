# SPDX-License-Identifier: MIT
"""从本地源码生成五山 Release 附件。只读取白名单内文件，不上传。"""
import argparse
from hashlib import sha256
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT/'tools'
EXAMPLES = [
    'LICENSE', 'LICENSE-MIT', 'wushan.py', 'src/export_examples.py',
    'src/campus/build_models.py', 'src/campus/clocktower.py',
    'src/campus/arena/gym.py', 'src/campus/landmarks/landmarks.py',
    'src/campus/demo_arena.py', 'src/campus/demo_landmark.py', 'src/campus/demo_five.py',
    'src/seasons/aquatic.py', 'src/seasons/demo_lotus.py',
]
ADDONS = ['bike_signs', 'build_blue', 'build_yellow', 'build_zijing', 'clock', 'garage',
          'landmarks', 'snow', 'vehicles', 'kit/__init__', 'kit/example', 'kit/finish60',
          'kit/forms', 'kit/props', 'kit/topiary']
GAME = {
    'wushan-render': ['wushan.mjs', 'test.mjs', 'demo.html', 'USAGE.md', 'LICENSE-MIT'],
    'html-pack': ['loader.js', 'pack.py', 'test_pack.py', 'USAGE.md', 'LICENSE-MIT',
                  'demo/index.html', 'demo/assets/walk.json'],
}


def archive(path, files, extra=None):
    with ZipFile(path, 'x') as z:
        for key, raw in sorted({**files, **(extra or {})}.items()):
            info = ZipInfo(path.stem+'/'+key, date_time=(2026, 1, 1, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            z.writestr(info, raw, compress_type=ZIP_DEFLATED, compresslevel=9)


def offline_render():
    """Inline only this known demo's local module. Keep the editable source separate."""
    folder = TOOLS/'wushan-render'
    page = (folder/'demo.html').read_text(encoding='utf-8')
    module = (folder/'wushan.mjs').read_text(encoding='utf-8')
    match = re.search(r"^import (\{[\w, ]+\}) from './wushan\.mjs';$", page, re.M)
    if not match or '</script' in module.lower():
        raise ValueError('渲染示例已变，请更新打包规则')
    names = match[1]
    inline = 'const '+names+'=(()=>{\n'+re.sub(r'^export ', '', module, flags=re.M)+'\nreturn '+names+';})();'
    notice = '<!--\n'+(folder/'LICENSE-MIT').read_text(encoding='utf-8')+'-->\n'
    return page.replace(match[0], inline).replace('<html ', notice+'<html ', 1).encode()


def build(out):
    out.mkdir()
    shutil.copyfile(ROOT/'wushan.py', out/'wushan.py')
    example_files = EXAMPLES + ['src/campus/addons/'+name+'.py' for name in ADDONS]
    archive(out/'Wushan-Examples.zip', {key:(ROOT/key).read_bytes() for key in example_files},
            {'START.txt': ('Python 3.13 + Blender 5.2.2 LTS\n在此目录运行\n'
                           'python3 wushan.py examples --checkout .\n'
                           '输出在 Wushan-kit 内。此包只含独立示例，不含整校。\n').encode()})
    with TemporaryDirectory() as work:
        packer = TOOLS/'html-pack'
        result = Path(work)/'game'
        subprocess.run([sys.executable, packer/'pack.py', packer/'demo', '--out', result, '--mode', 'offline'], check=True)
        files = {folder+'/'+name:(TOOLS/folder/name).read_bytes() for folder in GAME for name in GAME[folder]}
        archive(out/'Wushan-Tools.zip', files, {'湖心.html':offline_render(),
                '下课之后.html':(result/'offline.html').read_bytes()})
    sums = ''.join(sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in sorted(out.iterdir()))
    (out/'SHA256SUMS.txt').write_bytes(sums.encode())
    print(sums)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists() or args.out.is_symlink():
        parser.error('请选择新目录')
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.out.parent) as work:
        dest = Path(work)/'release'
        build(dest)
        dest.rename(args.out)
