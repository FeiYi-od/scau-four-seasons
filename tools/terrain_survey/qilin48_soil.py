# SPDX-License-Identifier: GPL-3.0-only
"""Qilin North 48. Keep the live turf below both courses of the new walk.

Reconstruct the full paving island before taking the nine facing surfaces.
A neighbouring stone participates in the shared edge interpolation even
when no grass has to move underneath that stone.
"""

from hashlib import sha256

import numpy as np
import paving_profiles as profiles
import shapely as sh
from claims import reservations
from lawn_faces import SCALE, Lawn
from paving_soil import CLEARANCE, prepare, top
from rim_geometry import Unbound
from songshan_lawn import TURF
from survey import read

SITE = "qilin-48"
KEY = ("f2ae2015d07781e6", 13)
FINE = "8a9b57d24825d497"
COURSES = (
    (FINE, 32, (6,)),
    (FINE, 46, (0, 16)),
    (*KEY, (207, 209, 615, 617, 630, 635)),
)
# These two frames differ. The pre-fan input includes the old corner
# heights. The signed output is the *final* 0.5 m paving tessellation.
SOURCE = "39cea2afc95a63c8b8e4bd0dfe75e72b6d956411cbf5550cd7021c8f4c9f62ce"
TOP = "c04b6477cf03b34447fb77d10db16b73113dd162ae540cd42d8d9f4c12c2c059"
SOIL = "db2c5b306dd0a16f8de477c4c896ab9269660abe5378886742f55b5ce5bce1b7"
# paving_ends.QILIN48 binds both profiles of the exposed x=1141 return.
BANK = {2025, 2054, 2110, 2111, 2143, 2430, 2437}


def facing(tape, indices):
    """Compare the same signed tops on the pre-fan and final rim tapes."""
    at = {(*tape.rows[tape.chunk[i]][:2], int(tape.parent[i])): i for i in indices}
    wanted = [(p, k, n) for p, k, faces in COURSES for n in faces]
    if not all(key in at for key in wanted):
        raise Unbound("missing Qilin 48 paving")
    deck = top(tape, [at[key] for key in wanted])
    if sha256(np.rint(deck * SCALE).astype("<i4").tobytes()).hexdigest() != TOP:
        raise Unbound("changed Qilin 48 paving tops")
    return deck


def paving(site):
    [work] = [s for s in read(profiles.CATALOGUE) if s["site"] == SITE]
    keys = [(p, k, n) for p, k, faces in work["blocks"] for n in faces]
    tape = profiles.inventory(site.capture, keys)
    ids = np.arange(len(keys))
    if profiles.ledger(tape, ids) != SOURCE:
        raise Unbound("changed Qilin 48 pre-fan source")
    profiles.patches(tape, ids, work["box"])
    return facing(tape, ids), sh.union_all(sh.polygons(tape.p[:, :, ::2]))


def underlay(site, grade, deck, island):
    """Solve in the native millimetre grid, with every incident copy present."""
    k = site.index[KEY]
    if site.frames[k][4] != 0.001:
        raise Unbound("changed Qilin 48 lawn lattice")
    span = site.rows(k)
    rows = site.faces[span]
    soil = np.rint(rows["p"].astype(float) * 1000).astype("i8")
    use = np.all(rows["ink"] == TURF, axis=1) & (profiles.normal(soil[:, :, ::2]) > 0)
    soil = soil[use]
    solved = prepare(deck, soil, grade).solve()
    delta = soil[:, :, 1] - solved[:, :, 1]
    changed = (delta > 0).any(1)
    owners = site.ids[span][use][changed].tolist()
    if (
        not owners
        or BANK.intersection(owners)
        or np.any(delta < 0)
        or delta.max() > 46
        or not np.array_equal(soil[:, :, ::2], solved[:, :, ::2])
    ):
        raise Unbound("changed Qilin 48 grass exposure")
    # Require the *entire* changed triangles to stay under hard surfaces,
    # including incident triangles on the opposite side of a curb or seam.
    footprint = sh.union_all(sh.polygons(soil[changed, :, ::2] * 2))
    if not island.covers(footprint):
        raise Unbound("exposed Qilin 48 shoulder")
    for claim in reservations():
        if KEY[0] in claim["pages"] or sh.box(
            *(np.array(claim["bounds"]) * SCALE)
        ).intersects(footprint):
            raise Unbound("reserved Qilin 48 soil")
    if sh.intersects_xy(footprint, *(site.forest[:, [0, 2]] * SCALE).T).any():
        raise Unbound("tree in Qilin 48 pavement")
    return owners, solved[changed] * 2, int(delta.max())


def fit_lawn(site, spec, grade):
    owners, panels, peak = underlay(site, grade, *paving(site))
    lawn = Lawn(site, spec, KEY, (5822, owners, (), SOIL))
    for owner, face in zip(owners, panels, strict=True):
        lawn.panels[owner] = face[None]
    # Single-face replacements preserve the ordinals of every existing
    # root fan, ground edge, paving profile and vertical return.
    if lawn.finish({}) or lawn.edges != lawn.edge:
        raise Unbound("changed Qilin 48 seam addresses")
    lawn.commit(spec)
    return dict(parents=len(owners), added=0, peakMM=peak, clearanceMM=round(CLEARANCE * 1000))
