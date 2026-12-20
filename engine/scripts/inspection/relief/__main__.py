# SPDX-License-Identifier: MIT
"""Yuezhou lawn boundary study. No map, content or build output is writable."""
import argparse
from math import hypot
from pathlib import Path
import json

from ..shells import read,source_frames
from .fit import fitted,subdivide
from .inputs import Grid,game_window,overlay_veto,project,replay,upstream_window
from .measure import checks,distribution,edge_changes,inspect,measured,samples,witness
from .repair import Face,gap,plan

HERE = Path(__file__).resolve().parent


def dump(out,name,data):
    with (out/name).open('x',encoding='utf8') as f:
        json.dump(data,f,ensure_ascii=False,allow_nan=False,separators=(',',':'))
        f.write('\n')


def output(path):
    """Never accept asset directories, existing paths or escaped symlinks."""
    base = Path.cwd().resolve()
    if (base/'local').is_symlink() or not path.resolve().is_relative_to(base/'local'):
        raise ValueError('Use a new work directory under local/')
    path.mkdir(parents=True,exist_ok=False)
    return path


def bridge(survey,trace,rows):
    absolute={str(g) for g in trace['proof']['absolute']}
    roads=[r for r in rows if r['stage']=='split' and r['type']=='road'
           and r['frameA'] in absolute and r['frameB'] in absolute]
    row=max(roads,key=lambda r:float(r['gap']))
    # Verify both sides against an actual generated split group, and
    # explicitly check that adding pavement did not alter its elevation.
    checks=[]
    for stage in ('split','elevated'):
        faces={}
        for label,q,c,s,rgb,kind in source_frames(survey/stage,'ground'):
            if label not in absolute:
                continue
            for side in 'AB':
                if label==row['frame'+side]:
                    i=int(row['face'+side])
                    f=Face(label,i,tuple(map(tuple,(q[i]*s+c).tolist())),
                           int.from_bytes(rgb[i,0].tobytes(),'big'),int(kind[i]),'bridge',float(s[1]))
                    faces[f.ref]=f
        checks.append(measured(row,faces))
    if checks[0]!=checks[1] or any(f.kind!=5 for f in checks[0]):
        raise ValueError('Bridge changed')
    return dict(count=len(roads),example=row,reason='absolute road generated before relief')


def change_stats(changes):
    return {k:dict(**distribution([e[k] for e in changes]),
                   withinMM=sum(e[k]<=.001 for e in changes),
                   over30mm=sum(e[k]>.03 for e in changes))
            for k in ('sourceBefore','sourceTrial','gameBefore','gameTrial')}


def save_patch(out,name,old,new):
    if len(old)!=len(new):
        raise ValueError('Missing matched split')
    records=[]
    for a,b in zip(old,new):
        if a.v!=b.v:
            records.append(dict(parent=a.ref,role=a.role,before=a.v,trial=b.v))
    dump(out,name,records)


def summary(source,new,web,game,grid,selected,tables,actor,cohort,moves,declined,refine,out,name):
    trial,links,error=project(source,new,web,game,grid)
    stable=checks(source,new,game,trial)
    changes=edge_changes(selected,tables,new,trial)
    if refine:
        original,proposed,knots=subdivide(source,new,selected,grid)
        before,after,display=subdivide(game,trial,tables['game'],grid)
        if {(tuple(k['xz']),round(k['height'],6)) for k in knots} != {
                (tuple(k['xz']),round(k['height'],6)) for k in display}:
            raise ValueError('Different source and display knots')
    else:
        original,proposed,knots,before,after=source,new,[],game,trial
    save_patch(out,name+'-parents.json',original,proposed)
    stats=dict(edges=changes,stats=change_stats(changes),integrity=stable,links=links,
               maxVerifiedInputError=error,anchors=list(moves.values()),knots=knots,
               rejected=[dict(key=k,reason=v) for k,v in declined.items()],
               actor=witness(before,after,actor,grid),support=samples(before,after,grid,cohort),
               maxDisplayAngle=max(f.slope() for f in after if f.ref in cohort))
    return stats,before,after


def run(survey,joins,trace,out):
    review=read(HERE.parent/'review.json')
    grid=Grid()
    if grid.digest!=review['contact'] or trace['proof']['geometry']!=review['geometry']:
        raise ValueError('Review addresses must be rebound for this geometry')
    witness_card=next(c for c in review['cards'] if c['key']=='tjb')
    actor=witness_card['expectedActor']
    window=(actor[0],actor[2],24.)
    # Eight extra metres include the complete one-ring at the survey edge.
    bounds=(*window[:2],window[2]+8.)
    source=upstream_window(survey,'detailed',bounds,trace)
    web=upstream_window(survey,'.',bounds,trace)
    game=game_window(bounds)
    selected,tables,rows=inspect(joins,source,web,game,window)
    anchors={p for e,(a,b) in selected.items() for p in e if abs(a.y(p)-b.y(p))>.001}
    protected=overlay_veto(source,anchors,grid)
    # Same support sample population for both trials, including unchanged
    # neighbours. Never optimise by discarding difficult triangles.
    cohort={f.ref for f in game if f.kind==4 and any(k in anchors for k in f.keys)}
    report=dict(schema=1,source=trace['proof'],contact=grid.digest,window=window,reviewStep=witness_card['step'],
                cohort=sorted(cohort),bridge=bridge(survey,trace,rows))
    excluded=[r for r in rows if r['stage']=='detailed' and r['type']!='lawn'
              and hypot(float(r['east'])-actor[0],float(r['south'])-actor[2])<=window[2]]
    nums={f.ref:f for f in source}
    for r in excluded:
        measured(r,nums)
    report['otherMaterials']=excluded
    for name,method in [('strict',plan),('constrained',fitted)]:
        new,moves,declined=(method(source,trace['cuts'],selected,protected) if method==plan else
                            method(source,trace['cuts'],selected,protected,grid))
        stats,old,trial=summary(source,new,web,game,grid,selected,tables,actor,cohort,moves,declined,
                                method==fitted,out,name)
        report[name]=stats
        print(name,'points',len(moves),'shared knots',len(stats['knots']),'gaps',stats['stats']['gameTrial'],
              'foot error',round(stats['actor']['trialMinusFoot'],4))
    # Floating-point barycentric interpolation on the bisected baseline
    # may differ in the last ulps. Check the common population explicitly.
    for k,x in report['strict']['support']['before'].items():
        if abs(x-report['constrained']['support']['before'][k])>1.e-8:
            raise ValueError('Mismatched sample population')
    dump(out,'report.json',report)
    dump(out,'window.json',[dict(id=a.ref,ink=a.ink,kind=a.kind,v=a.v,y=[p[1] for p in b.v])
                            for a,b in zip(old,trial,strict=True)])
    return report


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    for key in ('survey','upstream','joins','out'):
        cli.add_argument('--'+key,type=Path,required=True)
    args=cli.parse_args()
    out=output(args.out)
    trace=replay(args.survey,args.upstream)
    run(args.survey,args.joins,trace,out)


if __name__=='__main__':
    main()
