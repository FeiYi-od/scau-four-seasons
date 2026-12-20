# SPDX-License-Identifier: MIT
"""Withdraw the four old R74 entrance assemblies, including their unowned footings."""
import numpy as np

from common import binary
from inspection.districts.seams import decode
from inspection.shells import scene_frames
from structures.entrances import read
from structures.layer import pair


def matches(entry, points, ink):
    # Project every corner into the exact old door frame. Nearby retaining
    # courses share material 41, but do not share both margins and depths.
    start = np.array(entry['route']['centers'][0])
    outside = np.array(entry['route']['outside'])
    offset = (points-start)[:,:,[0,2]]
    u = offset @ outside
    v = abs(offset @ (outside[::-1]*[1,-1]))
    width = entry['width']*.5
    def box(low, high, side):
        return ((u>low-.004)&(u<high+.004)&(abs(v-side)<.004)).all(1)
    step = box(-.78,.78,width-.035) | box(.69,1.63,width)
    foot = box(-.294,1.616,width-.037)
    if entry['extra']:
        step |= box(1.629,1.942,1.2)
    lip = box(1.89,1.912,1.105) if entry['extra'] else False
    return ((ink==40)&step) | ((ink==41)&foot) | ((ink==42)&lip)


def approaches(lot, pages, body):
    entries = [e for e in read(lot)['items'] if e['key']==lot.parcel]
    if [e['row'] for e in entries] != [617,618,619,620]:
        raise ValueError('Changed YS-019 doorway index')
    mesh, triangles = [], []
    first = byte = 0
    for page in pages:
        n, x0, _, z0, x1, _, z1, size = page[3:11]
        if x0 < -490 and x1 > -557 and z0 < -562 and z1 > -598:
            data = binary(dict(pages=[page]),body[byte:byte+size])
            index = first
            for _, q, center, scale, _, ink in scene_frames(data):
                if np.any((ink>=40)&(ink<=42)):
                    corners = q*scale + center
                    for entry in entries:
                        ids = np.flatnonzero(matches(entry,corners,ink))
                        if len(ids):
                            mesh.extend(index+ids)
                            triangles.extend(corners[ids])
                index += len(q)
        first += n
        byte += size
    # Four sets of four treads and four foundations. Only row 620 has
    # a fifth tread and two lip faces. Each box has ten exterior faces.
    if len(set(mesh))!=332 or len(mesh)!=332:
        raise ValueError('Unexpected staircase geometry '+str(len(mesh)))
    points = np.asarray(triangles)
    contacts = []
    first = 0
    byte = lot.offset
    for i,j,kind,count,x0,z0,x1,z1 in lot.header['pages']:
        if kind=='wall-ground' and x0 < -490 and x1 > -557 and z0 < -562 and z1 > -598:
            walls = decode(lot.contact[byte:byte+count*18],count,i,j)
            _, ids, _ = pair(points,walls,points[:,:,1])
            contacts.extend(first+ids)
        byte += count*18
        first += count
    if len(contacts)!=96:
        raise ValueError('Changed YS-019 footings '+str(len(contacts)))
    return mesh, contacts
