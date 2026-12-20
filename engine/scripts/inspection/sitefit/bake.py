# SPDX-License-Identifier: MIT
"""Build only. Never modifies the signed base campus or the source Blender files."""
from assembly import *
from xiyuan import stitch

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for k in ['lineage','trace','surveys','out']:p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--sites',nargs='+',choices=['xy','js','hs'],default=['xy'])
    p.add_argument('--finishes',type=Path)
    p.add_argument('--resolution',type=int,choices=[256,384,512],default=384)
    p.add_argument('--districts',type=Path,help='Compiled inventory from survey.ts')
    args=p.parse_args()
    library=None
    if args.finishes:
        from finishes import finish,surface_library
        library=surface_library(args.finishes,args.resolution)
    l=Ledger(Path('.'),args.lineage)
    plans=[]
    for site in args.sites:
        a=Assembly(l,args.surveys/(site+'full'),args.trace,site)
        if site=='xy':
            stitch(a)
            if args.finishes:
                from welded_verges import compile_edges
                moved=(a.e.ids[list(a.positions)],np.asarray(list(a.positions.values())))
                plans.append(compile_edges(l,a.roadbed,moved))
        if args.finishes:finish(a)
        plans.append((site,*a.report()))
        del a
    extra=[];hints=None
    if args.districts:
        from trim import community
        book=read(args.districts)
        check(book['geometry']==l.atlas['geometry']['sha256']and book['contact']==l.atlas['contact']['sha256'],'Stale districts')
        extra,hints=community(book,args.surveys)
        plans.extend(v.plan(plans[0][1]['roadbed'])for v in extra)
    package(l,plans,args.out,library,extra,hints)
if __name__=='__main__':main()
