# SPDX-License-Identifier: MIT
"""Rebuild the retired public downloads or check a fresh download against Pages history."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

# Fixed, public tree only. Never sweep a local build, user files or later versions.
PAGES = '88fb1ce3f1f466d8b7361d1b60948cf4bbdc97e6'
TAG = 'wushan-letters-downloads'
WEB = 'archive-pages.zip'
FOLDERS = ('archive/b150ec5/', 'archive/d6991615be2b/')
ROOT = tuple('wushan-'+item+'.zip' for item in ('fleet', 'ride', 'source'))
KEEP = ('index.html', 'credits.txt', '.nojekyll')


def original(repo):
    def git(*args):
        return subprocess.check_output(['git', '-C', str(repo), *args])
    files = {}
    for row in git('ls-tree', '-rz', PAGES, '--', *ROOT, *FOLDERS).split(b'\0'):
        if not row:
            continue
        entry, path = row.decode('ascii').split('\t')
        mode, kind, blob = entry.split()
        if (mode != '100644' or kind != 'blob' or path in files or
                not (path in ROOT or path.startswith(FOLDERS)) or '..' in path.split('/')):
            raise ValueError(path)
        files[path] = blob
    if len(files) != 110 or not set(ROOT).issubset(files):
        raise ValueError('旧站文件清单不完整')
    for path in sorted(files, key=lambda p: (p not in ROOT, p)):
        yield path, git('cat-file', 'blob', files[path])


def digest(data):
    return hashlib.sha256(data).hexdigest()


def snapshot(repo, out, create=False):
    """For verification derive each name from Git, never from untrusted ZIP or JSON."""
    if create:
        out.mkdir(exist_ok=False)
    rows, assets, packed, aliases = {}, {}, [], {}

    def check(name, data):
        path = out / name
        if create:
            with path.open('xb') as dest:
                dest.write(data)
        if path.is_symlink() or path.read_bytes() != data:
            raise ValueError(f'发布附件不匹配 {name}')
        assets[name] = digest(data)

    with zipfile.ZipFile(out / WEB, 'x' if create else 'r') as web:
        for path, data in original(repo):
            key = digest(data)
            if path.endswith('.zip'):
                name = Path(path).name if path in ROOT else path.split('/')[1]+'-'+Path(path).name
                name = aliases.setdefault(key, name)
                if name not in assets:
                    check(name, data)
                    with zipfile.ZipFile(out / name) as kit:
                        if kit.testzip() is not None:
                            raise ValueError(name)
            else:
                name = WEB
                packed.append(path)
                if create:
                    # Preserve the original paths and bytes, without filesystem timestamps.
                    web.writestr(zipfile.ZipInfo(path), data)
                elif web.read(path) != data:
                    raise ValueError(path)
            rows[path] = dict(asset=name, bytes=len(data), sha256=key,
                              retain=Path(path).name in KEEP)
        if sorted(web.namelist()) != sorted(packed):
            raise ValueError(WEB)
    assets[WEB] = digest((out / WEB).read_bytes())
    catalog = dict(schema=1, pages=PAGES, tag=TAG, paths=rows)
    check('paths.json', (json.dumps(catalog, sort_keys=True, indent=2)+'\n').encode())
    check('SHA256SUMS', ''.join(f'{sig}  {name}\n' for name, sig in sorted(assets.items())).encode())
    if {p.name for p in out.iterdir()} != set(assets):
        raise ValueError('请使用只含发布附件的独立目录')
    return rows


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--pages', type=Path, required=True, help='含迁移前提交的 gh-pages 仓库')
    action = cli.add_mutually_exclusive_group(required=True)
    action.add_argument('--pack', type=Path, help='输出到全新目录')
    action.add_argument('--verify', type=Path, help='核对已下载的全部附件')
    args = cli.parse_args()
    if args.pack:
        snapshot(args.pages, args.pack, True)
    rows = snapshot(args.pages, args.pack or args.verify)
    retired = [item for item in rows.values() if not item['retain']]
    print(f'{len(rows)} paths verified, {len(retired)} retired, {sum(i["bytes"] for i in retired)} bytes')
