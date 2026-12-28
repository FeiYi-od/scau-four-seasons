# SPDX-License-Identifier: GPL-3.0-only
"""LS-027, the playable selection of the R2 model. Local east, north, up (m).
Keep build_r2.py as the editable, whole author deliverable. Only the street
apron and the buried foundation skirts follow the receiving terrain.
"""
from pathlib import Path
import gzip
import json
import math
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import geometry as G
import interior_geometry as I
import params as P
import interior_params as IP

ID = 'history-art-college-24'
OWNER = 'district.art24'
ASSET = 'art24'
PARCEL = '613986253'
ORIGIN = (-633., 1.82, -254.)  # 7.945 m ENU less the 6.13 m game datum, cm contact mesh
AXIS = 9.15
ROAD = 37.12
GATE = 19.8
THROAT = 33.5
HALF = 2.1
PARTS = P.MATERIALS | IP.INTERIOR_MATERIALS
LINK = '16_Street_Court'


def world(x, y, z):
    return [round(ORIGIN[0]+x, 5), round(ORIGIN[1]+z, 5), round(ORIGIN[2]-y, 5)]


def walls(asm, measurements):
    # The left (western) court meets the field behind a retaining wall. The
    # old R74 pad was level; the east wing now has up to 1.55 m of exposed
    # base. Extend the footings only. Never shear a window, roof or doorway.
    for part in asm.parts.values():
        if part.name.startswith('art24.plinth_') or part.name in {
                'art24.west_courtyard', 'art24.entry_apron'}:
            part.verts = [(x, y, -2.45 if z <= -.44 else z) for x, y, z in part.verts]
        # The solid north teaching wing would swallow the wood-lined foyer
        # alcove and the actual door. Recess the south face behind the join.
        if part.name == 'art24.north_1f_base':
            part.verts = [(x, max(y,16.54), z) for x, y, z in part.verts]
        if part.name in ('art24_int.foyer_glass_doors', 'art24_int.foyer_door_handles'):
            # Open both leaves about their original hinges, keeping the pull
            # handles with the glass and leaving a clear central approach.
            def opened(x, y, z):
                side = 1 if y < AXIS else -1
                pivot = 8.9, AXIS - side*1.38
                a = side*(math.radians(77) - .95)
                c, s = math.cos(a), math.sin(a)
                dx, dy = x-pivot[0], y-pivot[1]
                return pivot[0]+c*dx-s*dy, pivot[1]+s*dx+c*dy, z
            part.verts = [opened(*v) for v in part.verts]
    # Upper public landings remain continuous. The destinations of the two
    # south doors are not surveyed. Keep the reveals and close both leaves.
    for floor, level in [(3, 8.70), (5, 16.50)]:
        asm.box(LINK, f'art24.sealed_{floor}f_south', 'int_door_sealed',
                5, 7.6, -4.58, -4.38, level, level+2.60)
    # The submitted link decks and the stair are 20 cm apart vertically.
    # Two shallow granite sills cross the frame instead of a floating lip.
    for floor, level in [(1, .85), (2, 4.81), (3, 8.71)]:
        asm.box(LINK, f'art24.sill_{floor}f', 'int_stair_granite', 6.2, 9.4,
                1.39, 1.76 if floor==1 else 1.60, level-.19, level if floor==1 else level+.10)
    # A continuous side wall at the public end of each wing. No invented
    # office interiors behind the glazing.
    asm.box(LINK, 'art24.north_reveal', 'cream_plaster', -19.27, 4.42, 14.8, 16.54, .84, 4.8)
    # No step nested inside another: the stock boxes shared hundreds of
    # square metres of coplanar side and top faces, including both nosings.
    for i in range(6):
        a, b = 13.08+.34*i, 13.42+.34*i
        h = .84-.14*i
        if i:
            asm.box(LINK, 'art24.entry_steps', 'granite_plinth', a,b,1.85,14.65,-.14,h)
        asm.box(LINK, 'art24.entry_step_nosings', 'granite_accent', b-.04,b+.004,
                1.85,14.65,h-.015,h+.004)
    for i in range(3):
        asm.box(LINK, 'art24.west_entry_steps','granite_plinth',4.02-.38*i,4.4-.38*i,
                3.8,14.50,.25,.84-.18*i)
    # Six observed risers and the paved grid stay horizontal. Subtract the
    # dark bands from the light field so the camera never sees two surfaces.
    xs = [15.12, 16.43,16.61,18.03,18.21,19.53,19.71,GATE]
    ys = [1.75]+[y+d for y in (2.85,5.15,7.15,9.15,11.15,13.15) for d in (-.09,.09)]+[14.65]
    for i,(x,X) in enumerate(zip(xs,xs[1:])):
        for j,(y,Y) in enumerate(zip(ys,ys[1:])):
            accent = i%2 or j%2
            name = 'entry_plaza_bands' if accent else 'entry_apron'
            mat = 'granite_accent' if accent else 'granite_plinth'
            top(asm, name, mat, x, X, y, Y, .02, .02)
    # Continuous stone foundations behind the exposed end of the apron.
    asm.box(LINK, 'art24.court_base', 'stone_base', 13.42,GATE,1.75,14.65,-2.45,.006)
    apron(asm, measurements)


def top(asm, name, mat, x, X, y, Y, h, H):
    asm.part(LINK, 'art24.'+name, mat).add([(x,y,h),(X,y,H),(X,Y,H),(x,Y,h)],[(0,1,2,3)])


def approach(measurements):
    # The actual kerb elevation is sampled on this revision of Yuehan Rd.
    # Keep the distal end a few cm above the grass and short of asphalt.
    heights = {(x,z):h*.01 for x,z,h in measurements['grid']}
    toe = round(max(heights[-600,z] for z in (-266,-264,-262,-260))+.055-ORIGIN[1], 2)
    if not -3.45 < toe < -3.05:
        raise ValueError('Resurvey east apron at Yuehan Road')
    return [(GATE,.02),(20.3,-.04),(29.4,round(toe+.47,2)),(32.,toe+.07),(THROAT,toe)]


def apron(asm, measurements):
    # A map-side connection, not a surveyed stair or an extra road. Split
    # the eased return at each grade change for both view and collision.
    sections = approach(measurements)
    lo, hi = AXIS-HALF, AXIS+HALF
    for i,((x,h),(X,H)) in enumerate(zip(sections, sections[1:])):
        for j,(y,Y) in enumerate(((lo,lo+.15),(lo+.15,hi-.15),(hi-.15,hi))):
            top(asm, 'walk_tiles' if j==1 else 'walk_edging',
                'granite_plinth' if j==1 else 'granite_accent', x,X,y,Y,h,H)
        for y in (lo,hi):
            face = (0,1,2,3) if y==lo else (3,2,1,0)
            asm.part(LINK,'art24.walk_skirt','stone_base').add(
                [(x,y,-4.),(X,y,-4.),(X,y,H),(x,y,h)],[face])
    asm.box(LINK,'art24.kerb_end','granite_accent',THROAT-.06,THROAT,
            lo,hi,-4.,sections[-1][1]-.002)


def build(measurements):
    asm = G.build_scene(False)
    inside = G.SceneAssembler()
    I.build_1f_entry_foyer(inside)
    I.build_1f_art_museum(inside)
    I.build_stair_and_corridors(inside)
    asm.parts.update(inside.parts)
    for key in list(asm.parts):
        name = key[1].split('.')[1]
        if name in {'entry_steps','entry_step_nosings','entry_apron','entry_plaza_bands',
                    'west_entry_steps'} or name.startswith('conn_'):
            del asm.parts[key]
    walls(asm, measurements)
    letters = json.loads(gzip.decompress(Path(__file__).with_name('inscriptions.json.gz').read_bytes()))
    for name,(vertices,indices) in letters['fronts'].items():
        mat = 'sign_white' if 'rotunda' in name else 'sign_gold'
        asm.part('08_Signage_Details',name,mat).add(
            [[v/letters['scale'] for v in p] for p in vertices],indices)
    return asm
