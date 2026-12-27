# SPDX-License-Identifier: MIT
"""Render a neighbourhood from the current assembled world, outside the release tree.

Run from engine/. A trial has no installable manifest or simulation state.
Use --asset for a replacement, --at for an anchor or --box for a seam.
"""
import argparse
import hashlib
import html
from string import Template
import subprocess
import time
from pathlib import Path

import numpy as np

from flight_tiles import groups, tile, unchanged
from trial_delta import compare, crop, digest, envelope, focus, heights, overlap
from fixed import Model, read, require, write
from overflight import Plate, pointer

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]


def select(book,target,frame):
    require(all(frame[i]<=target[i]<target[i+2]<=frame[i+2] for i in (0,1)),
            'Focus including its border is outside this campus')
    # The owner of a station is not the footprint of its imagery. The
    # approaches to a bridge can cross several overlapping transfer sheets.
    hits=[(bounds,places) for bounds,places in groups(book['points']) if overlap(bounds,target)]
    window=envelope([target]+[b for b,_ in hits])
    require(all(frame[i]<=window[i]<window[i+2]<=frame[i+2] for i in (0,1)),
            'A neighbouring sector is outside the survey')
    return hits,window


def sample(plate,window,rect,geometry):
    a=plate.scale
    buf=np.ascontiguousarray(crop(plate.buf,window,rect,a))
    return tile(plate.lib,buf,rect,a,geometry)


def receipt(out,target,window,book,meta,plate,hits,models,installed):
    cap=meta['trialProjection']
    previous=installed['source']
    require(installed['schema']==1 and 'projection' not in meta,'Regional trial only')
    report=dict(schema=1,trial=True,world=meta.get('trialWorld'),focus=target,window=window,geometry=book['geometry'],source=book['source'],
                contact=book['contact'],navigation=meta['navigation'],projection=cap,models=models,
                layers={r['path']:r['sha256'] for r in meta['layers']},sectors=[])
    report['changes']={}
    for kind,current in [('models',{f['asset']:f['sha256'] for f in book['files']}),
                         ('layers',report['layers']),('projection',cap)]:
        old=previous[kind]
        report['changes'][kind]=sorted(k for k in set(current)|set(old) if current.get(k)!=old.get(k))
    report['changes']['base']=[key for key in ('geometry','contact','source') if previous[key]!=book[key]]
    report['neighbours']=[{k:v[k] for k in ['id','asset','name','bounds','digest','removedFaces','removedContacts']}
                          for v in book['sites'] if v.get('bounds') and overlap(target,v['bounds'])]
    report['anchors']=[v for v in book['points'] if target[0]<=v['p'][0]<=target[2] and target[1]<=v['p'][2]<=target[3]]
    old={r['file']:r for r in installed['tiles']}
    for rect,places in hits:
        header,colour,height=sample(plate,window,rect,book['geometry'])
        stem='sector-%d-%d'%tuple(rect[:2])
        file=stem+'.bin.gz'
        prior=old.get(file)
        same=bool(prior and unchanged(ROOT/'public/campus/flight'/file,prior,header,colour,height))
        (out/(stem+'.webp')).write_bytes(colour)
        (out/(stem+'-depth.png')).write_bytes(height)
        report['sectors'].append(dict(file=file,box=rect,anchors=places,matchesInstalled=same,
            sameAnchors=bool(prior and prior['places']==places),preview=stem+'.webp',
            colourSHA256=hashlib.sha256(colour).hexdigest(),heightSHA256=hashlib.sha256(height).hexdigest()))
    _,colour,height=sample(plate,window,target,book['geometry'])
    (out/'focus.webp').write_bytes(colour)
    (out/'height.png').write_bytes(height)
    return report


def page(report,probe=''):
    def text(value):return html.escape(str(value),quote=True)
    def extent(box):
        x,z,r,b=box
        return f'X {x} 至 {r}　Z {z} 至 {b} 米'
    def scene(label,box,compare=False):
        after='after.webp' if compare else 'focus.webp'
        content=f'<img src="{after}" alt="{label}">'
        if compare:
            content+='<img id="earlier" class="over compare" src="before.webp" alt="左侧为上次装配">'
            content+='<img hidden id="delta" class="over" src="delta.png" alt="标出表层变化的位置">'
        return (f'<div class="scene pick" tabindex="0" role="group" aria-label="点图选取坐标，方向键逐格移动" data-box="{",".join(map(str,box))}">{content}<i id="pin" hidden></i></div>'
                '<div class="line"><output aria-live="polite">点图可读游戏坐标</output>'
                f'<a id="original" href="{after}">{"本次原图" if compare else "查看原图"}</a></div>'
                '<div class="line" id="probe" hidden><span id="level" aria-live="polite"></span>'
                '<fieldset aria-label="逐格移动"><button data-dx="-1" aria-label="向西">←</button>'
                '<button data-dz="-1" aria-label="向北">↑</button>'
                '<button data-dz="1" aria-label="向南">↓</button>'
                '<button data-dx="1" aria-label="向东">→</button></fieldset></div>')
    cards=[]
    matches=0
    for r in report['sectors']:
        same=r["matchesInstalled"] and r["sameAnchors"]
        matches+=int(same)
        flag='与已装航拍一致' if same else '分区有变化，需复核'
        caption=f'{flag} · {len(r["anchors"])} 个落点'
        alt='分区俯视图，'+extent(r['box'])
        cards.append(f'<figure><a href="{r["preview"]}"><img alt="{alt}" loading="lazy" src="{r["preview"]}"></a>'
                     f'<figcaption>{caption}<br>{extent(r["box"])}</figcaption></figure>')
    count=f'{matches} / {len(cards)} 个分区与已装航拍一致' if cards else '此处没有传送分区'
    preview=scene('本次实装模型与周边地形的俯视图',report['focus'])
    compare=''
    diff=report.get('against')
    if diff and 'samples' in diff:
        sides=diff['samples']
        def area(key):return f"{sides[key]*diff['metresPerPixel']**2:,.2f} m²"
        partial=diff['coverage']=='partial'
        zone='两版共同覆盖的范围，'+extent(diff['box']) if partial else '左侧为上次，右侧为本次'
        highest=diff['largest']
        line='' if not highest else (f'<p class="sub">最大表层高差位于 X {highest["x"]:.2f}，Z {highest["z"]:.2f}。'
                                     f'高度从 {highest["before"]:.2f} 米变为 {highest["after"]:.2f} 米。 '
                                     f'<button id="peak" data-x="{highest["x"]}" data-z="{highest["z"]}">定位这格</button></p>')
        compare=f"""
<div class="toolbar"><fieldset aria-label="对照方式">
<button aria-pressed="true" data-mode="both">对照</button>
<button aria-pressed="false" data-mode="delta">变化</button>
<button aria-pressed="false" data-mode="old">上次</button>
<button aria-pressed="false" data-mode="new">本次</button>
</fieldset><small id="caption">{zone}</small></div>
{scene('本次试烘焙',diff['box'],True)}
<label class="line" id="slide">上次<input aria-label="左侧上次画面的占比" type="range" min="0" max="100" value="50">本次</label>
<div class="legend" id="legend" hidden><span style="--tone:#d23712">升高 {area('raised')}</span>
<span style="--tone:#006bad">降低 {area('lowered')}</span><span style="--tone:#f0b118">表面变化 {area('surface')}</span></div>
<p class="sub">每格 12.5 厘米。升降标出超过 2 厘米的顶层变化，包含屋顶和树冠。黄色标出其余颜色或材质变化。</p>{line}"""
        preview=('<details><summary>查看完整范围</summary><div class="scene">'
                 '<img alt="本次完整范围" src="focus.webp"></div></details>') if partial else ''
    elif diff:
        compare='<p>上次没有保留此处的高程文件，仅比较地块归属和落点记录。</p>'
    advice='俯视图会遮住室内和桥下。沿道路中心、左右边缘双向通行，贴地检查坡面和门槛。'
    if diff:
        advice=f'与上次调查相比，{len(diff["sites"])} 个地块记录、{len(diff["anchors"])} 个落点记录发生变化。'+advice
    rows=[]
    for row in report['neighbours']:
        model=text(row.get('name') or row['asset'])
        rows.append(f'<tr><td>{model}</td><td>{text(row["asset"])}</td>'
                    f'<td>{text(row["removedFaces"])}</td><td>{text(row["removedContacts"])}</td></tr>')
    neighbours=(f'<details><summary>相邻地块 · {len(rows)} 处</summary><table>'
                '<tr><th scope="col">地点</th><th scope="col">资产</th><th scope="col">已退可见面</th>'
                '<th scope="col">已退接触面</th></tr>'+''.join(rows)+'</table></details>')
    return Template((HERE/'trial.html').read_text(encoding='utf-8')).substitute(
        probe=probe,title=text(report['title']),scope=extent(report['focus']),count=count,compare=compare,focus=preview,
        advice=advice,neighbours=neighbours,cards=''.join(cards) or '<p>无需单独更新传送分区。</p>')


def title(args,book,previous):
    for b in [book,previous]:
        if not b:continue
        rows=b['sites'] if args.asset else b['points']
        for r in rows:
            if (r['asset'] if args.asset else r['id'])==(args.asset or args.at) and r.get('name'):
                return r['name']
    return args.asset or args.at or '地形接缝'




def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    where=parser.add_mutually_exclusive_group(required=True)
    where.add_argument('--asset')
    where.add_argument('--at')
    where.add_argument('--box',nargs=4,type=float,metavar=('X0','Z0','X1','Z1'))
    parser.add_argument('--border',type=float,default=14,help='metres beyond the model or test box')
    parser.add_argument('--against',type=Path,help='Previous survey or trial directory, or its fixed.json')
    parser.add_argument('--title',help='Short caption for the comparison')
    args=parser.parse_args()
    prior=None
    if args.against:
        root=args.against.resolve()
        if root.is_file():
            require(root.name=='fixed.json','Use the previous fixed.json or its parent')
            root=root.parent
        prior=read(root/'fixed.json')
        require(prior.get('schema')==1 and all(k in prior for k in ('sites','points','files')),
                'Expected a previous survey')
    require(Path.cwd().resolve()==ROOT,'Run from engine/')
    out=args.out.resolve()
    require(not any(out.is_relative_to(ROOT/p) for p in ('public','content','dist','src')),
            'Use a separate authoring directory')
    out.mkdir(parents=True)
    start=time.monotonic()
    def run(script,*argv):
        subprocess.run(['node','--import','tsx',str(HERE/script),*map(str,argv)],check=True)
    run('survey.ts',out/'fixed.json')
    book=read(out/'fixed.json')
    installed=read(ROOT/'content/authoring/flight-regions.json')
    target=focus(book,args,prior)
    hits,window=select(book,target,installed['source']['box'])
    run('capture.ts',out/'scene',*window,4,'--trial')
    meta=read(out/'scene/capture.json')
    atlas=read(ROOT/'content/campus/atlas.json')
    for k in ['source','geometry','contact']:
        require(meta[k]==book[k]==(atlas[k] if k=='source' else atlas[k]['sha256']),'Recapture '+k)
    require(meta['layers']==atlas['layers'] and meta['navigation']==atlas['navigation']['sha256'],
            'The map changed during capture')
    plate=Plate(out/'scene',out,8,True,window)
    models={}
    for row in book['files']:
        n=plate.total
        plate.include(Model(row,ROOT))
        if n!=plate.total:models[row['asset']]=row['sha256']
    plate.lib.canopies(*plate.spec,len(plate.trees),pointer(plate.trees))
    plate.buf.flush()
    report=receipt(out,target,window,book,meta,plate,hits,models,installed)
    report['title']=args.title or title(args,book,prior)
    report['fieldSHA256']=digest(out/'world.field')
    report['fixedSHA256']=digest(out/'fixed.json')
    probe=[]
    if prior:
        report['against']=compare(out,root,prior,book,args,target,plate,window,probe)
    if not probe:probe.append(heights(crop(plate.buf,window,target,plate.scale)))
    report['seconds']=round(time.monotonic()-start,2)
    write(out/'trial.json',report,True)
    (out/'index.html').write_text(page(report,probe[0]),encoding='utf-8')
    print('Trial',window,len(hits),'sectors,',sum(r['matchesInstalled'] for r in report['sectors']),
          'identical,',len(models),'model files in window,',report['seconds'],'s',flush=True)


if __name__=='__main__':
    main()
