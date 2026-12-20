#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Create or verify a private Wushan master archive. Standard library, no cloud access."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import struct
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
SLUG = re.compile(r'[a-z][a-z0-9_-]{0,47}')
SHA = re.compile(r'[0-9a-f]{64}')
MODELS = {'mesh': 'hy-3d-3.6', 'rig': 'hy-3d-rigging', 'motion': 'hy-3d-motion'}
TOOLS = ('inspect-character.py', 'surface.py', 'wardrobe.py', 'texture-profile.mjs', 'texture-codec.py')
SLOTS = ('head', 'hand.R', 'hand.L', 'lower')
TIERS = ('balanced', 'lite')
MAX_FILE, MAX_TOTAL = 64 << 20, 2 << 30
MOTION_URL = 'https://cloud.tencent.com/document/product/1823/137780'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False) + '\n').encode()


def unpack_json(raw):
    def fields(pairs):
        require(len(dict(pairs)) == len(pairs), 'JSON 含重复字段')
        return dict(pairs)
    return json.loads(raw, object_pairs_hook=fields, parse_constant=lambda _: require(False, '非有限数字'))


def safe_id(value):
    require(isinstance(value, str) and SLUG.fullmatch(value)
            and not re.search(r'(^|[-_])(auth|credentials?|key|account|secret|receipt|token|private|local)([-_]|$)', value),
            '素材代号不合规')
    return value


def regular(root, name, optional=False):
    path = root
    for part in name.split('/'):
        require(part not in ('', '.', '..') and '\\' not in part, '路径不合规')
        path /= part
        require(not path.is_symlink(), '不接受符号链接')
    if optional and not path.exists():
        return None
    require(path.is_file() and 0 < path.stat().st_size <= MAX_FILE, '缺失或过大的输入文件 ' + name)
    return path.read_bytes()


def discover(root, collection):
    parent = root / 'art' / collection
    require(not (root / 'art').is_symlink() and not parent.is_symlink(), '不接受素材目录链接')
    if not parent.exists():
        return []
    result = []
    for item in parent.iterdir():
        if not SLUG.fullmatch(item.name):
            continue
        require(not item.is_symlink(), '不接受素材目录链接')
        if item.is_dir() and (item / 'asset.json').is_file():
            result.append(safe_id(item.name))
    return sorted(result)


def screen(data, name):
    """Reject private transport details instead of rewriting embedded provenance."""
    lower = data.lower()
    bad = (b'q-sign-', b'x-amz-signature', b'x-cos-security-token', b'authorization: bearer ',
           b'secretid=', b'secretkey=', b'?signature=', b'&signature=', b'://console.cloud.tencent.com',
           b'.tencentcos.cn', b'.myqcloud.com', b'/users/', b'\\users\\', b'/home/', b'-----begin private key',
           b'-----begin rsa private key', b'-----begin openssh private key', b'-----begin ec private key',
           b'api_key=', b'api-key:', b'accountid=', b'userid=', b'uin=', b'appid=', b'"appid":', b'"uin":')
    require(not any(p in lower for p in bad), '检测到敏感来源，拒绝归档 ' + name)
    if b'akid' in lower or b'sk-' in lower:
        require(not re.search(rb'AKID[\w-]{12,}|sk-[\w-]{20,}', data), '疑似凭据，拒绝归档 ' + name)
    if b'http' in lower:
        for url in re.findall(rb'https?://[\x21-\x7e]+', lower):
            require(b'?' not in url and b'@' not in url, '检测到带参数或身份的链接 ' + name)
    if name.endswith(('.json', '.mjs', '.py')):
        require(not re.search(rb'\b(?:account(?:[_-]?id)?|app[_-]?id|uin|user[_-]?id|api[_-]?key|password|token|'
                              rb'credentials?|secret(?:[_-]?(?:id|key))?|access[_-]?key|authorization|signature|receipt)'
                              rb'["\x27]?\s*[:=]', lower),
                '发现账号或鉴权字段 ' + name)


def check_strings(value):
    if isinstance(value, dict):
        for item in value.values():
            check_strings(item)
    elif isinstance(value, list):
        for item in value:
            check_strings(item)
    elif isinstance(value, str):
        require(('://' not in value or value == MOTION_URL)
                and not re.search(r'\b\d{8,}\b|[\w.-]+@[\w.-]+\.[a-zA-Z]+|[\x00-\x08]', value),
                '清单含未登记链接或疑似身份信息')


def job_id(body):
    # Match the local job addressing used by hy_studio.plan. Never open a receipt.
    return sha(json.dumps(body, sort_keys=True).encode())


def model_ids(info, png):
    mesh = job_id(dict(model=MODELS['mesh'], generate_type='Normal',
                       image_base64=base64.b64encode(png).decode(), enable_pbr=info['mesh']['pbr'],
                       tex_res='4k', tex_fmt='jpeg', bake_lighting=False, face_count=info['mesh']['targetFaces'],
                       face_strict_mode=False, seam_less=False))
    rig = job_id(dict(model=MODELS['rig'], source=mesh, motion_type=info['rig']['motionType']))
    return mesh, rig


def clip_id(info):
    return job_id(dict(model=MODELS['motion'], prompt=info['prompt'], duration=info['seconds'],
                       enable_mesh=False, enable_rewrite=False, enable_duration_est=False))


def cloud_file(kind, slug, digest):
    return 'local/studio/hy/' + kind + '.' + slug + '/' + digest[:16] + '/original.' + ('glb' if kind == 'mesh' else 'fbx')


def glb(raw):
    magic, version, size, n, label = struct.unpack_from('<4sIII4s', raw)
    require((magic, version, size, label) == (b'glTF', 2, len(raw), b'JSON'), 'GLB 头无效')
    doc = unpack_json(raw[20:20+n])
    screen(canonical(doc), 'embedded-glb.json')
    check_strings(doc)
    length, tag = struct.unpack_from('<I4s', raw, 20+n)
    require(tag == b'BIN\0' and length+28+n == size and len(doc['buffers']) == 1, 'GLB 数据块无效')
    require(all('uri' not in v for v in doc['buffers'] + doc['images']), 'GLB 不可依赖外部文件')
    images = []
    views = {v['bufferView'] for v in doc['images']}
    geometry = hashlib.sha256()
    for i, view in enumerate(doc['bufferViews']):
        start, count = view.get('byteOffset', 0), view['byteLength']
        require(view['buffer'] == 0 and start >= 0 and count > 0 and start+count <= length, '无效的 GLB 视图')
        block = raw[28+n+start:28+n+start+count]
        if i not in views:
            geometry.update(struct.pack('<II', i, count))
            geometry.update(block)
    for img in doc['images']:
        view = doc['bufferViews'][img['bufferView']]
        start = 28+n+view.get('byteOffset', 0)
        images.append(raw[start:start+view['byteLength']])
    return doc, images, geometry.hexdigest()


def jpeg4k(image):
    pos = 2
    while image.startswith(b'\xff\xd8') and pos+9 <= len(image) and image[pos] == 255:
        marker = image[pos+1]
        if marker in (192, 193, 194):
            return struct.unpack_from('>HH', image, pos+5) == (4096, 4096)
        if marker == 218:
            break
        pos += 2 + int.from_bytes(image[pos+2:pos+4], 'big')
    return False


def fields(obj, allowed):
    require(isinstance(obj, dict) and set(obj) == set(allowed.split()), '出现未知或缺少的清单字段')


def spec(data, slug, actor):
    common = 'schema id name theme reference mesh rig'
    fields(data, common + (' actor role heightMetres identity clips' if actor else
                           ' subject kind slot description') + (' seams' if 'seams' in data else ''))
    fields(data['reference'], 'file sha256 source description')
    fields(data['mesh'], 'targetFaces texture pbr')
    fields(data['rig'], 'motionType posture')
    if 'seams' in data:
        fields(data['seams'], 'collar cuffs armGap hem')
    ref = data['reference']
    require(data['schema'] == 1 and data['id'] == slug and ref['source'] == 'original-imagegen'
            and ref['file'] == 'reference.png' and data['mesh']['texture'] == '4k'
            and re.fullmatch(r'[a-z][a-z0-9_.-]{0,63}', data['theme']), '创作信息不匹配')
    if actor:
        require(data['actor'] in ('player','town.' + slug) and isinstance(data['clips'], list), '角色信息不匹配')
    else:
        require(data['kind'] == 'outfit' and data['slot'] == 'outer', '外衣声明不匹配')


def validate_take(take, motion, source):
    fields(take, 'schema source duration frames')
    fields(take['source'], 'format sha256 name license credit url start')
    origin = take['source']
    require(take['schema'] == 'wushan.motion.v1' and origin['format'] == 'fbx'
            and origin['url'] == MOTION_URL and origin['sha256'] == sha(source)
            and origin['name'] == 'HY Motion ' + motion['id'] and take['frames'] and take['duration'] > 0,
            '可用动作与原片不匹配')
    for frame in take['frames']:
        fields(frame, 'root yaw travel hip contact curl q')
        for key, n in [('root', 3), ('travel', 2), ('hip', 3), ('curl', 2), ('q', 68)]:
            require(isinstance(frame[key], list) and len(frame[key]) == n
                    and all(type(x) in (int, float) for x in frame[key]), '动作帧格式不匹配')
        require(all(type(frame[k]) in (int, float) for k in ('yaw', 'contact')), '动作数据格式不匹配')


def assemble(read, emit, cast, wardrobe, studio_hash):
    """Same schema replay for build and verify. Names never come from paths inside an asset."""
    require(cast and len(set(cast+wardrobe)) == len(cast+wardrobe) and SHA.fullmatch(studio_hash), '角色清单或工具指纹无效')
    entries, people, motions, themes, clips = {}, {}, {}, set(), set()
    def put(name, data, kind):
        require(name not in entries and 0 < len(data) <= MAX_FILE, '归档包含重复或异常文件')
        entries[name] = dict(kind=kind, bytes=len(data), sha256=sha(data))
        emit(name, data)

    def add(name, kind, origin=None, optional=False):
        raw = read(name, origin or name, optional)
        if raw is None and optional:
            return None
        screen(raw, name)
        if name.endswith('.fbx'):
            require(raw.startswith(b'Kaydara FBX Binary'), 'FBX 头无效')
        put(name, raw, kind)
        return raw

    def record(name, kind):
        raw = add(name, kind)
        obj = unpack_json(raw)
        screen(canonical(obj), name)
        check_strings(obj)
        return obj

    for tool in TOOLS:
        add('scripts/art/'+tool, 'offline-tool')
    for slug in cast+wardrobe:
        actor = slug in cast
        folder = 'art/' + ('cast/' if actor else 'wardrobe/') + safe_id(slug) + '/'
        info = record(folder+'asset.json', 'character' if actor else 'outfit')
        spec(info, slug, actor)
        subject = slug if actor else info['subject']
        require(subject in cast, '外衣没有匹配的角色')
        themes.add(info['theme'])
        png = add(folder+'reference.png', 'imagegen')
        require(png.startswith(b'\x89PNG\r\n\x1a\n') and sha(png) == info['reference']['sha256'], '原画指纹不匹配')
        mesh_id, rig_id = model_ids(info, png)
        mesh_path, rig_path = 'masters/'+slug+'/mesh.glb', 'masters/'+slug+'/rig.fbx'
        mesh = add(mesh_path, 'hy-3d-3.6', cloud_file('mesh', slug, mesh_id))
        mesh_doc, textures, _ = glb(mesh)
        require(len(textures) == 3 and all(map(jpeg4k, textures)), '母版缺少三张 4K 贴图')
        rig = add(rig_path, 'hy-3d-rigging', cloud_file('rig', slug, rig_id))
        mat = mesh_doc['materials'][0]
        for slot in (mat['pbrMetallicRoughness']['baseColorTexture'], mat['normalTexture']):
            require(textures[mesh_doc['textures'][slot['index']]['source']] in rig, '原始绑骨 FBX 与模型不匹配')
        fit_path = 'fit/'+slug+'/rig.glb'
        fitted = add(fit_path, 'fitted', 'local/studio/'+fit_path)
        fit_doc, embedded, _ = glb(fitted)
        fit = fit_doc['asset']['extras']['wushan']
        require(fit['surface'] == sha(mesh) and SHA.fullmatch(fit['weights']) and fit_doc['skins']
                and sorted(map(sha, embedded)) == sorted(map(sha, textures)), '校正骨架未匹配原始表面')
        piece_path = 'pieces/'+slug+'.glb'
        piece = add(piece_path, 'cut', 'local/studio/'+piece_path)
        piece_doc, _, geo = glb(piece)
        facts = piece_doc['asset']['extras']['wushan']
        ids = facts['identity']
        fields(ids, 'head hand.R hand.L lower outer')
        require(all(SHA.fullmatch(v) for v in ids.values()) and facts['actor'] == subject
                and facts['matchedEdges'] == facts['seamEdges'] > 0
                and facts['outfit'] == (slug+'-home' if actor else slug)
                and facts['part'] == ('body' if actor else 'outer')
                and {m['name'] for m in piece_doc['meshes']} == (set(ids) if actor else {'outer'}),
                '裁片身份、角色或接缝不匹配')
        if actor:
            require(facts['master'] == sha(fitted) and facts['garment'] is None, '角色骨架指纹不匹配')
            people[slug] = dict(name=info['name'], actor=info['actor'], heightMetres=info['heightMetres'],
                                identity={k:ids[k] for k in SLOTS}, fitted=fit_path, clips=info['clips'], outfits={})
            clips.update(safe_id(k) for k in info['clips'])
        person = people[subject]
        require(facts['height'] == person['heightMetres'] and facts['master'] == entries[person['fitted']]['sha256']
                and all(ids[k] == person['identity'][k] for k in SLOTS)
                and (actor or facts['garment'] == sha(fitted)), '换装会改变主角身份或衣物来源')
        profiles = {}
        for tier in TIERS:
            path = tier+'/'+slug+'.glb'
            variant = add(path, tier, 'local/studio/'+path, True)
            if variant is not None:
                variant_doc, _, signature = glb(variant)
                require(signature == geo and all(variant_doc.get(k) == piece_doc.get(k)
                        for k in ('asset', 'materials', 'meshes', 'nodes', 'skins', 'accessors', 'animations')),
                        '分档版本的裁片或骨架不匹配')
                profiles[tier] = path
        person['outfits'][facts['outfit']] = dict(name='原装' if actor else info['name'], spec=folder+'asset.json',
            reference=folder+'reference.png', mesh=mesh_path, rig=rig_path, fitted=fit_path, cut=piece_path,
            outer=ids['outer'], matchedEdges=facts['matchedEdges'], profiles=profiles)
    for theme in sorted(themes):
        data = record('art/themes/'+theme+'.json', 'direction')
        fields(data, 'schema id name direction swatches referencePrompt checkViews')
        require(data['id'] == theme and data['schema'] == 1, '创作规范不匹配')
    for slug in sorted(clips):
        motion = record('art/motions/'+slug+'.json', 'motion-brief')
        fields(motion, 'schema id name seconds prompt')
        require(motion['id'] == slug and motion['schema'] == 1, '动作清单不匹配')
        path = 'masters/motion/'+slug+'.fbx'
        original = add(path, 'hy-3d-motion', cloud_file('motion', slug, clip_id(motion)))
        take_path = 'art/takes/'+slug+'.json'
        take = record(take_path, 'playable-motion')
        validate_take(take, motion, original)
        motions[slug] = dict(name=motion['name'], original=path, take=take_path, frames=len(take['frames']))
    manifest = dict(schema='wushan.private-art.v1', files=entries, characters=people, motions=motions,
                    production=dict(images='ImageGen', models='腾讯混元', services=MODELS,
                                    planner=dict(file='scripts/art/hy_studio.py', sha256=studio_hash, included=False, snapshot='archive')))
    put('README.md', guide(people, motions), 'guide')
    payload = canonical(manifest)
    emit('manifest.json', payload)
    sums = {name:f['sha256'] for name, f in entries.items()}
    sums['manifest.json'] = sha(payload)
    emit('SHA256SUMS', ''.join(sums[p]+'  '+p+'\n' for p in sorted(sums)).encode())
    return len(entries)+2


def guide(people, motions):
    lines = ['# 五山 · 私有美术母版', '',
             '原画由 ImageGen 生成。建模、绑骨与动作生成使用腾讯混元。原始文件及其内嵌标识按原字节保留。请私下保管，复用时另行核对素材来源和使用条件。', '',
             '## 角色和衣物', '']
    for slug, person in people.items():
        labels = '、'.join(f"{row['name']}（{key}）" for key, row in person['outfits'].items())
        lines.append(f"- {person['name']}（{slug}）有{labels}。")
    lines += ['', '使用 pieces 里的角色本体，替换 outer 外衣层。头、双手、下身始终来自同一角色。外衣校正母版中的人脸与手不用于替换身份。balanced 和 lite 只在已有对应版本时收录。',
              '', '## 动作', '', '、'.join(f"{m['name']}（{key}）" for key, m in motions.items())+'。',
              '从 art/takes 读取游戏动作，从 masters/motion 取回原始 FBX。', '',
              '## 重新制作与核验', '',
              'art 保存创作规范、原画和动作设计。masters 保存原始 4K 模型与绑骨文件。fit 保留校正骨架。scripts/art 提供离线处理工具，需另备 Blender、Python、NumPy、SciPy、Pillow 和 Node.js。',
              'manifest.json 记录角色和裁片对应、来源与文件指纹。SHA256SUMS 可在解压目录运行 shasum -a 256 -c SHA256SUMS 核对。整包 SHA-256 另存于包外。',
              '这是未加密的私有存档。工具代码的许可仅覆盖对应代码。', '']
    return '\n'.join(lines).encode()


def file_sha(path):
    h = hashlib.sha256()
    with path.open('rb') as src:
        for chunk in iter(lambda: src.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def verify(path, expected=None):
    digest = file_sha(path)
    require(expected is None or expected.lower() == digest, '整包 SHA-256 不匹配')
    with path.open('rb') as stream:
        stream.seek(-22, os.SEEK_END)
        require(stream.read(4) == b'PK\x05\x06', 'ZIP 结尾不合规')
    with zipfile.ZipFile(path) as archive:
        info = archive.infolist()
        names = set(archive.namelist())
        require(not archive.comment and info and info[0].header_offset == 0 and len(names) == len(info) <= 2048 and 'manifest.json' in names
                and sum(f.file_size for f in info) <= MAX_TOTAL, '归档目录不合规')
        for f in info:
            require(0 < f.file_size <= MAX_FILE and not f.extra and not f.comment and not f.flag_bits & 1
                    and f.orig_filename == f.filename and f.compress_type in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED)
                    and stat.S_ISREG(f.external_attr >> 16)
                    and re.fullmatch(r'[a-zA-Z0-9_.-]+(?:/[a-zA-Z0-9_.-]+)*', f.filename)
                    and not any(p in ('.','..') for p in f.filename.split('/')), '归档存在不安全的成员')
        def ids(group):
            return sorted(safe_id(p.split('/')[2]) for p in names if re.fullmatch('art/'+group+'/[^/]+/asset.json', p))
        def read(name, _, optional):
            return None if optional and name not in names else archive.read(name)
        verified = set()
        def check(name, payload):
            if name in ('manifest.json', 'README.md', 'SHA256SUMS'):
                require(archive.read(name) == payload, '归档内容或校验清单已改变')
            verified.add(name)
        planner_sha = unpack_json(archive.read('manifest.json'))['production']['planner']['sha256']
        count = assemble(read, check, ids('cast'), ids('wardrobe'), planner_sha)
        require(verified == names and count == len(names), '归档含白名单外的文件')
    return dict(files=count, bytes=path.stat().st_size, sha256=digest)


def build(root, output, profiles=None, only=None):
    root = root.resolve(strict=True)
    require(output.suffix.lower() == '.zip' and not output.exists() and not output.is_symlink(), '需新的 ZIP 文件路径')
    cast, outfits = discover(root, 'cast'), discover(root, 'wardrobe')
    require(not only or set(only) <= set(cast), '指定的角色未登记')
    if only:
        cast = sorted(set(only))
        outfits = [s for s in outfits if unpack_json(regular(root, 'art/wardrobe/'+s+'/asset.json'))['subject'] in cast]
    # Draft designs have neither a fitted rig nor a cut piece. Any partial
    # or mismatched production pair still fails closed.
    pending = [] if only else [s for s in cast + outfits if not (root/('local/studio/fit/'+s+'/rig.glb')).exists()
                              and not (root/('local/studio/pieces/'+s+'.glb')).exists()]
    cast = [s for s in cast if s not in pending]
    outfits = [s for s in outfits if s not in pending]
    studio_hash = sha(regular(root, 'scripts/art/hy_studio.py'))
    def read(name, origin, optional):
        if optional and profiles is not None:
            require(not profiles.is_symlink(), '分档目录不可为符号链接')
            return regular(profiles, name, True)
        return regular(root, origin, optional)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.wushan-private-', dir=output.parent) as tmp:
        staged = Path(tmp) / 'master.zip'
        with zipfile.ZipFile(staged, 'x') as archive:
            def write(name, data):
                item = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                item.create_system = 3
                item.external_attr = (stat.S_IFREG | 0o600) << 16
                method = zipfile.ZIP_STORED if name.endswith(('.png', '.glb')) else zipfile.ZIP_DEFLATED
                archive.writestr(item, data, compress_type=method, compresslevel=6)
            assemble(read, write, cast, outfits, studio_hash)
        staged.chmod(0o600)
        report = verify(staged)
        os.link(staged, output)  # No incomplete ZIP and no overwriting an existing file.
        return dict(report, pending=pending)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(required=True, dest='command')
    create = commands.add_parser('build')
    create.add_argument('output', type=Path)
    create.add_argument('--root', type=Path, default=ROOT)
    create.add_argument('--only', nargs='+', help='include named actors and their outfits; require finished inputs')
    create.add_argument('--profiles', type=Path, help='optional parent containing balanced/ and lite/ instead of local/studio/')
    check = commands.add_parser('verify')
    check.add_argument('file', type=Path)
    check.add_argument('--sha256')
    args = cli.parse_args()
    try:
        result = build(args.root, args.output, args.profiles, args.only) if args.command == 'build' else verify(args.file, args.sha256)
    except (ValueError, TypeError, KeyError, IndexError, OSError, struct.error, zipfile.BadZipFile) as exc:
        cli.exit(1, '美术归档失败 · '+(str(exc) if type(exc) is ValueError else type(exc).__name__)+'\n')
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
