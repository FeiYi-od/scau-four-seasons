# SPDX-License-Identifier: MIT
"""Build in a separate *empty* directory. No mutation of Blender masters or survey pages."""
import argparse
from mesh import *
import life, food
from openings import host36

def frontage(reg):
    edges=[round(life.ORIGIN[0]-life.BAY,5),round(food.BASE[0]+food.HALF,5)]
    host36(reg,[[edges[0],-7.917,-227.96],[edges[1],-2.129,-217.505]])
    return [life.studio(reg),food.studio(reg)]

def attach_routes(region):
    # Last metres under the upper storeys. Keep the street route until the apron;
    # no portals, forced dismounts or teleports on foot. XZ follows the tested waypoints.
    owners={e['id']:e['p'] for e in region.entities}
    for asset,end,chain in [
        ('sichuang36','life',[[896.497,-6.94,-230.15],[896.497,-6.942,-228.06],
            [896.497,-6.829,-227.059],[896.497,-6.749,-225.621],[895.697,-6.749,-225.429],[895.057,-6.749,-225.061]]),
        ('sichuangfood','food',[[904.283,-7.19,-230.19],[904.283,-7.088,-228.071],
            [904.283,-6.912,-226.925],[904.283,-6.898,-225.091]]),
        ('sichuangplant','hall',[[955.954,-8.365,-144.757],[955.954,-8.308,-146.769],[955.954,-8.308,-148.851]]),
        ('sichuangplant','study',[[955.954,-8.365,-144.9],[952.736,-8.362,-144.924],
            [952.736,-8.308,-146.769],[952.736,-8.308,-149.066]])]:
        head='district.'+asset+'.'
        begin=head+'front';finish=head+end
        if begin not in owners:continue
        region.paths.append(dict(id='walk.'+finish,site=begin,destination=finish,walkOnly=True,
                                 points=[owners[begin],*chain,owners[finish]]))

def build():
    p=argparse.ArgumentParser()
    for kind in ('out','base','cache'):p.add_argument('--'+kind,type=Path,required=True)
    p.add_argument('--review',action='store_true',help='Enable unconfirmed site fits in a separate preview directory only')
    p.add_argument('--draft',action='store_true',help='Skip the Blender contact bake for an iteration')
    p.add_argument('places',nargs='*')
    args=p.parse_args()
    if args.out.exists():raise ValueError('Use a fresh output path')
    if len(set(args.places))!=len(args.places):raise ValueError('Duplicate site')
    if '33' in args.places and not args.review:raise ValueError('33 bay is unverified. Use --review in a new staging directory.')
    args.sources=[];args.layer='community'
    reg=District(args)
    reg.draft=args.draft
    (reg.out/'art').symlink_to(Path('art').resolve(),target_is_directory=True)
    if args.draft:(reg.out/'draft-only').write_text('Contact bake disabled.\n')
    if args.review:(reg.out/'review-only').write_text('Unverified bay. Do not install in the public map.\n')
    stops=[];pictures=[];routes={}
    for dest in args.places or ['36']:
        if dest=='36':sites=frontage(reg)
        elif dest=='33' and args.review:
            from plant import studio
            sites=[studio(reg)]
        else:raise ValueError('No supported placement for '+dest)
        for site in sites:
            stops.extend(e for e in reg.entities if e['id'] in site.anchors)
            pictures.extend(site.pictures);routes.update(site.routes)
    attach_routes(reg)
    reg.finish()
    (reg.out/'photos.json').write_text(json.dumps(pictures,ensure_ascii=False,indent=2)+'\n')
    (reg.out/'paths.json').write_text(json.dumps(routes,ensure_ascii=False,indent=2)+'\n')
    (reg.out/'stations.json').write_text(json.dumps(stops,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':build()
