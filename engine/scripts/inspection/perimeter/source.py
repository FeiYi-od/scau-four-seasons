# SPDX-License-Identifier: MIT
"""Read decoded source frames without opening authoring files or touching public/."""
from dataclasses import dataclass
import json
import os

import numpy as np
import shapely as sh


VERTEX = np.dtype([('xyz', '<i2', 3), ('rgb', 'u1', 3), ('kind', 'u1'),
                   ('normal', 'i1', 3), ('pad', 'u1')])
DATUM = 6.13
RETAINING = (149, 144, 129)
BED = (156, 150, 133)


def read_json(path):
    return json.loads(path.read_bytes())


def frames(root, tag, rows):
    path = root / (tag + '.raw')
    if path.parent != root:
        raise ValueError('Expected a survey file for ' + tag)
    total = sum(row[0] for row in rows)
    if total * VERTEX.itemsize != os.path.getsize(path):
        raise ValueError('Incomplete source stream ' + tag)
    if not total:
        return
    mesh = np.memmap(path, mode='r', dtype=VERTEX)
    at = 0
    for idx, row in enumerate(rows):
        count, season = row[:2]
        if count % 3 or count < 0:
            raise ValueError('Malformed frame ' + tag + '/' + str(idx))
        batch = mesh[at:at+count].reshape(-1, 3)
        at += count
        if season or not count:
            continue
        yield idx, batch, np.array(row[2:5]), np.array(row[5:8])


@dataclass
class Source:
    tags: list
    points: np.ndarray
    meta: np.ndarray
    ink: np.ndarray
    kind: np.ndarray

    def ref(self, idx):
        if idx < 0:
            return None
        tag, group, face = self.meta[idx]
        return f'{self.tags[tag]}/{group}/{face}'

    def layer(self, tag):
        return self.meta[:, 0] == self.tags.index(tag)

    def swatch(self, rgb):
        return self.layer('site-base') & (self.kind == 0) & (self.ink == rgb).all(axis=1)


def read_source(root, groups, polygon):
    # Reject only triangles whose full projection lies outside the search strip.
    # A long edge crossing the strip must survive even if its centroid is remote.
    strip = sh.buffer(polygon.boundary, 6.)
    sh.prepare(strip)
    xmin, ymin, xmax, ymax = strip.bounds
    packets = []
    for family, (tag, rows) in enumerate(groups.items()):
        for group, batch, centre, step in frames(root, tag, rows):
            x = batch['xyz'][:, :, 0] * step[0] + centre[0]
            sel = (x.max(axis=1) >= xmin) & (x.min(axis=1) <= xmax)
            if not sel.any():
                continue
            y = batch['xyz'][:, :, 1] * step[1] + centre[1]
            sel &= (y.max(axis=1) >= ymin) & (y.min(axis=1) <= ymax)
            if not sel.any():
                continue
            ids = np.flatnonzero(sel)
            p = batch['xyz'][ids] * step + centre
            near = sh.intersects_xy(strip, p[:, 0, 0], p[:, 0, 1])
            near |= (np.ptp(p[:, :, :2], axis=1) > 1.).any(axis=1)
            ids = ids[near]
            if not len(ids):
                continue
            refs = np.column_stack((np.full(len(ids), family), np.full(len(ids), group), ids))
            packets.append((p[near], refs, batch['rgb'][ids, 0], batch['kind'][ids, 0]))
    if not packets:
        raise ValueError('No source faces near the requested perimeter')
    return Source(list(groups), *map(np.concatenate, zip(*packets)))
