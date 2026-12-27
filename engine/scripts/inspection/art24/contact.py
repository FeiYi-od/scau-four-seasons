# SPDX-License-Identifier: GPL-3.0-only
"""Walkable, glass, roof and barrier pages selected from the same mesh as the GLB."""
from collections import defaultdict

import numpy as np
from shapely import Polygon, constrained_delaunay_triangles, get_parts, union_all

from campus import ORIGIN, PARCEL
from model import triangles, separate
from surface import contact_pages

ROOF = 'roof-'+PARCEL
FINISH = {'floor':'stone','stairs':'stone','court':'stone','street':'stone','timber':'wood',
          ROOF:'stone','wall':'solid','rail':'metal','glass':'glass','column':'stone'}
SUPPORT = {'floor','stairs','court','street','timber',ROOF}
GROUND = {'foyer_floor','museum1f_floor','museum1f_threshold','entry_apron',
          'entry_plaza_bands','west_courtyard','atrium_wood_deck'}
SOLID = {'west_retaining_wall','west_retaining_cap','walk_skirt','court_base','kerb_end',
         'north_1f_base','north_reveal','sw_1f_base','ne_tower_body','ne_tower_base',
         'rotunda_1f_base','rotunda_1f_nw_seal','rotunda_1f_slab','rotunda_nw_wall_upper',
         'link_1f_pilaster_s','link_1f_pilaster_n','link_4f_core','link_1f_soffit',
         'link_2f_soffit','link_3f_soffit','link_2f_spandrel_e','link_2f_spandrel_w',
         'link_3f_spandrel_e','link_3f_spandrel_w','foyer_south_portal',
         'foyer_rack','foyer_north_woodwall','stair_guardrail','stair_liner_w',
         'atrium_planters','museum1f_curved_wall','museum1f_west_wall','museum1f_north_wall',
         'museum1f_alcove_back','museum1f_alcove_cheeks','museum1f_vestibule_walls','museum1f_entry_frame',
         'stair_top_ceil','sealed_3f_south','sealed_5f_south','stair_win_glass'}
COLUMNS = {'rotunda_1f_cols','rotunda_1f_col_bases','link_monument_cols',
           'link_monument_cols_collar','link_west_cols'}


def stair_profile(name,p):
    # The capsule rim catches exposed tread edges at the last 16.5 cm rise.
    # Fit one top between the two adjoining slabs. Every visible tread stays
    # in the render model; landings, return clearance and boundary rails are
    # independent contacts. Do not slope either the landing or the courtyard.
    x,y,h=p.min((0,1))
    X,Y,H=p.max((0,1))
    # The author's first tread includes a 16 cm waist below the lower deck.
    low=h+.16
    if '_b_' in name:
        x,X=X,x
    quad=np.array([[x,y,low],[X,y,H],[X,Y,H],[x,Y,low]])
    if x>X:
        quad=quad[::-1]
    return quad[[[0,1,2],[0,2,3]]]


# A closed wing is a building volume, not a floor inside an empty room.
# Its underside still blocks approaches, but a map pin or an old save
# must never select the plinth beneath that volume as a public landing.
CLOSED = {'north_1f_base','north_reveal','sw_1f_base','ne_tower_base'}


def exposed(ground, occupied):
    if not len(ground):
        return ground
    if np.ptp(ground[:,:,2]) > .0001:
        raise ValueError('Non-planar foundation')
    plane = union_all([Polygon(t[:,:2]) for t in ground])
    cells = constrained_delaunay_triangles(plane.difference(occupied))
    out = []
    for cell in get_parts(cells):
        xyz = np.empty((3,3))
        xyz[:,:2] = np.asarray(cell.exterior.coords)[:3]
        xyz[:,2] = ground[0,0,2]
        a,b,c = np.rint(xyz[:,:2]*100)
        if (b[0]-a[0])*(c[1]-a[1]) == (b[1]-a[1])*(c[0]-a[0]):
            continue
        out.append(xyz if cell.exterior.is_ccw else xyz[::-1])
    return np.asarray(out)


def classify(name, p, occupied):
    norm = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    top = norm[:,2] > np.linalg.norm(norm,axis=1)*.76
    side = abs(norm[:,2]) < 1.e-7
    if name.startswith('plinth_'):
        # Concave source prisms may have up-facing triangles on their
        # underside. Only the measured top datum belongs to the floor.
        crown = top & np.all(abs(p[:,:,2]-.84) < .00001,axis=1)
        yield 'floor',exposed(p[crown],occupied)
        yield 'wall',p[side]
    elif name in GROUND:
        kind = 'timber' if name=='atrium_wood_deck' else 'court' if name in {
            'entry_apron','entry_plaza_bands','west_courtyard'} else 'floor'
        yield kind,p[top]
        if name=='west_courtyard':
            yield 'wall',p[side]
    elif name in ('walk_tiles','walk_edging'):
        yield 'street',p[top]
    elif name.startswith(('sill_','stair_landing_','stair_half_landing_')) or name.endswith('_steps'):
        yield 'stairs',stair_profile(name,p) if name.startswith('stair_run_') else p[top]
        # Keep the underside of upper flights. No stair-shaped stack of
        # vertical collision boxes pushing actors away from the next step.
        if name.startswith('stair_run_'):
            yield 'wall',p[~top & ~side]
        if name=='entry_steps':
            yield 'wall',p[side & (abs(norm[:,1])>.001)]
        if name=='west_entry_steps':
            yield 'wall',p[side & (abs(norm[:,1])>.001)]
    elif name.startswith('breezeway_') and name.endswith('_tile'):
        yield 'floor',p[top]
    elif name in COLUMNS:
        yield 'column',p[side]
    elif name in ('foyer_glass_doors','foyer_glass_panes','foyer_glass_frame'):
        yield 'glass',p
    elif name.endswith('_roof') or name in ('rotunda_roof_metal','ne_tower_coping','stair_tower_coping'):
        yield ROOF,p[top]
        yield 'wall',p[~top]
    elif name in SOLID or name.startswith(('stair_wall_','rotunda_core_','sw_core_')) or \
            '_parapet' in name or name in ('sw_penthouse','north_penthouse','north_core'):
        yield 'wall',p
    elif name.startswith('stair_run_') and name.endswith('_rail') or name.startswith('link_') and '_rail_' in name:
        yield 'rail',p


def pages(asm):
    pieces={k:triangles(part) for k,part in asm.parts.items()}
    separate(pieces)
    occupied=union_all([Polygon(t[:,:2]) for (_,key,_),(p,_) in pieces.items()
                        if key.split('.')[1] in CLOSED for t in p if np.ptp(t[:,2]) < 1e-6])
    bins = defaultdict(list)
    for (_,key,_),(p,_) in pieces.items():
        for kind,faces in classify(key.split('.')[1],p,occupied):
            if len(faces):
                bins[kind].append(faces[:,:,[0,2,1]]*[1,1,-1]+ORIGIN)
    if set(bins)!=set(FINISH):
        raise ValueError('Changed contact taxonomy, recheck the entrances')
    header = dict(pages=[],supports=[],materials={})
    body=[]
    for kind,groups in sorted(bins.items()):
        key='art24-'+kind
        if kind in SUPPORT:
            header['supports'].append(key)
        header['materials'][key]=FINISH[kind]
        for row,chunk in contact_pages(key,np.ascontiguousarray(np.concatenate(groups))):
            body.append(chunk)
            header['pages'].append(row)
    return header,b''.join(body)
