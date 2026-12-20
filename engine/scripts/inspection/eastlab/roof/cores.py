# SPDX-License-Identifier: MIT
"""Other five stair cores. Only release the fifth-floor headspace. Keep roofs closed."""
from geometry import lab, SIX


def courses(pack):
    entities = {e["id"]: e for e in pack["entities"]}
    rows = []
    for wing in ("s", "n"):
        north = wing == "n"
        for j in range(3):
            x0 = lab.CORES[2-j if north else j]
            def xyz(x, y, z):
                return lab.xyz(x0-x, lab.DEPTH-y, z) if north else lab.xyz(x0+x, y, z)
            owner = f"east.{wing}.core{j+1}"
            if owner != "east.s.core3":
                # Keep a short concrete lip carrying the transverse guard.
                # Its lateral return would no longer have anything to stand on.
                cap = entities[owner+".cap"]
                cap.update(p=xyz(-2.592, 5.54, SIX-.104), tags=["game.clearance"])
                cap["body"]["size"] = [1.993, .208, .28]
                pack["entities"].append(dict(id=owner+".guard", name="原横向防护栏",
                    p=xyz(-2.598, 5.501, SIX+.539), yaw=lab.THETA, tags=["game.clearance"],
                    body=dict(mode="fixed", shape="box", size=[1.954, 1.078, .054], friction=.76)))
            approach = [xyz(0, y, lab.ENTRY) for y in (-1.21, .3, 1.91, 4.52)]
            branch = None
            for f in range(5):
                h = lab.ENTRY+lab.H*f
                if f == 3:
                    branch = len(approach)-1
                approach.append(xyz(-2.552, 4.52, h))
                approach += [xyz(-2.552, 5.4+i*.304, h+lab.H*i/24) for i in range(13)]
                approach += [xyz(x, 9.96, h+lab.H*.5) for x in (-2.552, -.532)]
                approach += [xyz(-.532, 9.048-i*.304, h+lab.H*(.5+i/24)) for i in range(13)]
                approach.append(xyz(-.532, 4.5, h+lab.H))
            room = [approach[branch]]
            h = lab.FOUR
            if north:
                # Use the centre bridge rather than passing through laboratory
                # walls or jumping between the two wings.
                room += [xyz(-4.31, y, h) for y in (4.5, 11.8, 15.5, lab.DEPTH/2)]
                room += [lab.xyz(x0-4.31, y, h) for y in (lab.DEPTH/2, 15.5, 11.8, 4.5, 1.89)]
            else:
                room.append(xyz(-.532, 1.89, h))
            x = x0-4.31 if north else x0-.532
            while x < lab.A+2:
                x = min(lab.A+2, x+12)
                room.append(lab.xyz(x, 1.89, h))
            room += [lab.xyz(lab.LAB+dx, y, h) for dx, y in
                     [(4.41, 1.956), (5.41, 2.346), (5.41, 3.825), (5.81, 4.865), (5.81, 7.945)]]
            rows.append(dict(id=owner, up=approach, room=room, roof=owner=="east.s.core3"))
    return rows
