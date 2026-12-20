#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Recover the original skinned pieces from a verified private art pack.

Run the installed tools only. Re-bind from the master FBX and mesh offline,
preserve the existing identity on metadata-only changes, and require every
rebuilt cut to match the archived cut byte for byte before publishing anything.
"""
import argparse
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from archive import canonical, require, sha, verify, SLUG


def parts(raw):
    magic, ver, size, n, tag = struct.unpack_from('<4sIII4s', raw)
    require((magic, ver, size, tag) == (b'glTF', 2, len(raw), b'JSON'), '无效的 GLB 文件')
    length, kind = struct.unpack_from('<I4s', raw, 20+n)
    require(length+28+n == size and kind == b'BIN\0', 'GLB 二进制段不完整')
    return json.loads(raw[20:20+n]), raw[:28+n], raw[28+n:]


def match_fit(frozen, rebuilt):
    if frozen == rebuilt:
        return rebuilt, 'exact'
    before, header, binary = parts(frozen)
    after, _, live = parts(rebuilt)
    require(binary == live, '绑定或材质数据变化，请检查原件、身高、Blender 和数值库版本')
    # Four early fits predate the provenance annotation. The entire fit digest
    # is used by the shipped garment. Always keep the verified catalog header,
    # never discard new or unknown fields, and never substitute the old mesh.
    tags = before['asset']['extras']['wushan']
    require('fit' not in tags and 'provenance' not in tags, '接收到了未知的母版差异')
    tags.update(fit='campus-a1', provenance='AI-generated / Tencent HY 3D 3.6 and Rigging')
    require(canonical(before) == canonical(after), '除来源标记外的绑定描述发生变化')
    return header+live, 'archived-header'


def run(source, dest, expected, actor=None, blender='blender'):
    require(not dest.exists(), '请指定一个全新的输出目录')
    archive = verify(source, expected)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp, zipfile.ZipFile(source) as z:
        rows = json.loads(z.read('manifest.json'))['characters']
        require(actor is None or actor in rows, '母版内没有指定人物')
        out = Path(tmp)/'verified'
        (out/'pieces').mkdir(parents=True)
        jobs = []
        for name, person in rows.items():
            if actor and actor != name:
                continue
            home = name+'-home'
            original = person['outfits'][home]
            for outfit, row in [(home, original)]+[(key, item) for key, item in person['outfits'].items() if key != home]:
                base = outfit == home
                slug = name if base else outfit
                require(SLUG.fullmatch(slug), '人物或外衣代号无效')
                work = Path(tmp)/'input'/slug
                work.mkdir(parents=True)
                for field, path in [('mesh', 'mesh.glb'), ('rig', 'rig.fbx'), ('spec', 'asset.json')]:
                    (work/path).write_bytes(z.read(row[field]))
                print('重建', slug, flush=True)
                subprocess.run([blender, '--background', '--factory-startup', '--offline-mode', '--disable-autoexec',
                                '--python-exit-code', '1', '--python', HERE/'inspect-character.py', '--',
                                work/'rig.fbx', '--report', work/'report.json', '--out', work/'bind.glb'],
                               stdout=subprocess.DEVNULL, check=True)
                py = [sys.executable, '-B']
                subprocess.run([*py, HERE/'surface.py', work/'mesh.glb', work/'bind.glb', work/'new.glb',
                                '--height', str(person['heightMetres'])], check=True, stdout=subprocess.DEVNULL)
                restored, comparison = match_fit(z.read(row['fitted']), (work/'new.glb').read_bytes())
                (work/'fit.glb').write_bytes(restored)
                first = work.parent/name
                target = out/'pieces'/(slug+'.glb')
                args = [*py, HERE/'wardrobe.py', first/'fit.glb', first/'asset.json', target]
                if not base:
                    args += ['--donor', work/'fit.glb', '--garment', work/'asset.json', '--layer']
                subprocess.run(args, check=True, stdout=subprocess.DEVNULL)
                raw = target.read_bytes()
                require(raw == z.read(row['cut']), slug+' 的裁片与母版不同')
                report = json.loads((work/'report.json').read_text(encoding='utf8'))
                jobs.append(dict(actor=name, outfit=outfit, fit=comparison, sourceWarnings=[
                    issue['code'] for issue in report['issues']], sha256=sha(raw), edges=row['matchedEdges']))
        result = dict(schema=1, archive=archive, verified=jobs)
        (out/'validation.json').write_bytes(canonical(result))
        require(not dest.exists(), '目标目录已存在')
        out.rename(dest)
    return result


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--sha256', required=True, help='之前独立留存的整包校验值')
    parser.add_argument('--actor')
    parser.add_argument('--blender', default='blender')
    args = parser.parse_args()
    try:
        check = run(args.archive, args.output, args.sha256, args.actor, args.blender)
        print('逐字节一致的裁片', len(check['verified']))
    except (ValueError, OSError, subprocess.CalledProcessError, KeyError, struct.error, zipfile.BadZipFile) as error:
        parser.exit(1, '人物重建未通过 · '+str(error)+'\n')
