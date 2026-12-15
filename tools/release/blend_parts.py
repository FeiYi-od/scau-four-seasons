# SPDX-License-Identifier: MIT
"""给自己的 GitHub Release 分卷或还原 Blender 底本。只处理本地文件。"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import tempfile

BLOCK = 1024 * 1024


def safe_name(name):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*\.blend', name):
        raise ValueError('请使用英文、数字、点、下划线或连字符命名，例如 Campus-R1.blend')
    return name


def split(source, out, mib):
    name = safe_name(source.name)
    if not 1 <= mib <= 1024 or source.is_symlink() or not source.is_file() or source.stat().st_size == 0:
        raise ValueError('请提供非空的 .blend 文件和 1 到 1024 MiB 的分卷大小')
    size = source.stat().st_size
    parts, whole = [], hashlib.sha256()
    with source.open('rb') as stream:
        while chunk := stream.read(BLOCK):
            path = out/f'{name}.{len(parts)+1:03d}'
            partial = hashlib.sha256()
            with path.open('xb') as dest:
                for i in range(mib):
                    if i:
                        chunk = stream.read(BLOCK)
                    if not chunk:
                        break
                    dest.write(chunk)
                    whole.update(chunk)
                    partial.update(chunk)
            parts.append(dict(name=path.name, size=path.stat().st_size, sha256=partial.hexdigest()))
    if sum(x['size'] for x in parts) != size:
        raise ValueError('读取期间文件大小发生变化')
    info = dict(name=name, size=size, sha256=whole.hexdigest(), parts=parts)
    (out/'base.json').write_text(json.dumps(info, indent=2)+'\n', encoding='utf-8')
    return info


def join(folder, out):
    info = json.loads((folder/'base.json').read_text(encoding='utf-8'))
    name = safe_name(info['name'])
    whole = hashlib.sha256()
    with (out/name).open('xb') as dest:
        for i, part in enumerate(info['parts'], 1):
            path = folder/f'{name}.{i:03d}'
            if part['name'] != path.name or path.is_symlink() or not path.is_file() or path.stat().st_size != part['size']:
                raise ValueError(f'分卷缺失或大小不符 {path.name}')
            partial = hashlib.sha256()
            with path.open('rb') as stream:
                while chunk := stream.read(BLOCK):
                    partial.update(chunk)
                    whole.update(chunk)
                    dest.write(chunk)
            if partial.hexdigest() != part['sha256']:
                raise ValueError(f'分卷校验失败 {path.name}')
        if not dest.tell() or dest.tell() != info['size'] or whole.hexdigest() != info['sha256']:
            raise ValueError('合并后大小或 SHA-256 不符')
    return info


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('split', 'join'))
    parser.add_argument('source', type=Path, help='split 用 .blend 文件，join 用含 base.json 的分卷目录')
    parser.add_argument('--out', type=Path, required=True, help='新目录')
    parser.add_argument('--mib', type=int, default=96, help='每卷 MiB，默认 96')
    args = parser.parse_args()
    target = args.out.expanduser()
    if target.exists() or target.is_symlink():
        parser.error('输出目录已存在，请指定新目录')
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        with tempfile.TemporaryDirectory(dir=target.parent) as temp:
            stage = Path(temp)/'result'
            stage.mkdir()
            source = args.source.expanduser()
            info = split(source, stage, args.mib) if args.action == 'split' else join(source, stage)
            stage.rename(target)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        parser.error(str(exc))
    print(info['name'], len(info['parts']), '卷，SHA-256', info['sha256'])


if __name__ == '__main__':
    main()
