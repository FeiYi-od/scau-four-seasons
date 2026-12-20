# SPDX-License-Identifier: MIT
"""Prepare an isolated East Lab study. --access opts in to a fictional roof route."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import math
from pathlib import Path

from geometry import (HOLE, PACKET, RAW_SHA, RISE, RUN, SIX, START, TOP, TURN,
                      Upgrade, lab, model, world)


def add_contacts(pack):
    prefix = "east.s.core3."
    old = {"east.s.roof", prefix+"plant", prefix+"cap"}
    rows = pack["entities"]
    if {e["id"] for e in rows} & old != old:
        raise ValueError("Check the roof and stair core in the current host")
    rows[:] = [o for o in rows if o["id"] not in old]
    added = []

    def put(name, label, p, body, **options):
        added.append(dict(id="east.access."+name, name=label, p=p, body=body, tags=["game.roof"],
                          yaw=lab.THETA, **options))

    def box(key, label, x0, x1, y0, y1, z0, z1, **options):
        if min(x1-x0, y1-y0, z1-z0) <= 0:
            raise ValueError(key)
        body = dict(mode="fixed", shape="box", size=[x1-x0, z1-z0, y1-y0], friction=.76)
        put(key, label, world((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), body, **options)

    # The real opening pierces every roof layer. Keep the supporting floor
    # continuous everywhere else. The north and two other south cores stay shut.
    x0, x1, y0, y1 = HOLE
    for key, x, r, y, t in [
        ("west", -lab.A, x0, 0, lab.FLOOR), ("east", x1, lab.L-lab.A, 0, lab.FLOOR),
        ("front", x0, x1, 0, y0), ("rear", x0, x1, y1, lab.FLOOR)
    ]:
        box("deck."+key, "南翼屋面保温层", x, r, y, t, TOP-.275, TOP)
    box("six", "六层上行起步平台", -3.587, -1.595, 5.4, START, SIX-.208, SIX)
    ceiling = 25.811
    for key, x, r, y, t in [
        ("west", -4.219, -3.5785, 4.605, 11.675),
        ("east", .4695, 1.183, 4.605, 11.675),
        ("rear", -3.5785, .4695, 10.871, 11.675),
        ("window", -3.5785, -1.3, 4.605, 4.805),
        ("jamb", -.23, .4695, 4.605, 4.805),
    ]:
        box("house."+key, "南翼梯房围护", x, r, y, t, TOP, ceiling)
    box("cap", "原梯房顶盖", -4.37, 1.334, 4.43, 11.85, ceiling, 26.049)
    box("head", "顶层出口门楣", -1.3, -.23, 4.528, 4.828, TOP+2.038, ceiling)
    box("sill", "屋面金属门槛", -1.3, -.23, 4.49, 4.858, TOP, TOP+.014)
    box("leaf", "原百叶门 · 常开", -1.389, -1.3, 3.46, 4.54, TOP+.017, TOP+2.032)
    box("bar", "原百叶门 · 推杆", -1.31, -1.185, 3.623, 4.374, TOP+.97, TOP+1.013)
    box("guard", "梯井防护栏", -3.5785, -1.554, 5.855, 5.965, TOP, TOP+1.078)
    box("turn", "顶层折返平台", -3.578, .469, TURN, 10.87, SIX+RISE*12-.213, SIX+RISE*12)
    for leg, center in enumerate([-2.552, -.532]):
        for i in range(12):
            h = SIX + RISE*(1+i+12*leg)
            y = START + RUN*(11-i if leg else i)
            box(f"run{leg}.t{i}", "屋顶防滑梯级", center-1.0055, center+1.0055,
                y, y+RUN, h-.271, h)
        for side in (-1, 1):
            x = center + side*.889
            a = math.atan2(RISE, RUN) * (1 if leg == 0 else -1)
            box(f"run{leg}.guard{side}", "楼梯扶手", x-.031, x+.031, START, TURN,
                SIX+RISE*(6+12*leg), SIX+RISE*(6+12*leg)+1.03)
            # A sloping guard follows the actual balusters. The only standable
            # walking surfaces on the runs are the individual treads.
            added[-1].pop("yaw")
            added[-1]["body"].update(rotation=[a, lab.THETA, 0],
                                    size=[.062, 1.03*math.cos(a), math.hypot(RISE, RUN)*12])
    # A simple sheet of contact had been missing from the two open glass
    # leaves. Their actual shared clear width at the handles is 1.828 m.
    for i in [-1, 1]:
        center = i*1.041
        box(f"entry{i}", "南门开启玻璃扇", center-.026, center+.026, -.682, .381, .432, 2.828)
        center = i*.976
        box(f"handle{i}", "南门把手", center-.062, center+.062, -.594, -.561, 1.212, 1.802)
    # The visible cylindrical tank is beside the route. Use the authored
    # profile and ladder, not a rectangular envelope across the walking lane.
    put("tank", "原南翼水箱", world(5.254, 7.227, TOP-.036),
        dict(mode="fixed", shape="lathe", sides=60, friction=.72,
             profile=[[0,.182],[.196,3.74],[.375,3.76],[3.274,3.76],
                      [3.412,3.721],[3.437,3.691],[3.48,1.842]]))
    box("ladder", "水箱检修梯", 4.903, 5.605, 3.229, 3.283, TOP+.044, TOP+3.938)
    rows.extend(added)
    return dict(retired=sorted(old), added=[r["id"] for r in added])


def path(paths):
    # Reverse the 423 hall approach to the fourth-floor landing. No jumps
    # or teleports are needed between any pair of points, including the door.
    fourth = world(-.532, 4.5, lab.FOUR)
    branch = paths["upstairs"].index(fourth)
    route = []
    for floor in [4, 5, 6]:
        h = lab.ENTRY + (floor-1)*lab.H
        y, run, rise = (START, RUN, RISE) if floor == 6 else (5.4, .304, lab.H/24)
        turn = y+12*run
        route.append(world(-2.552, 4.56, h))
        route += [world(-2.552, y+j*run, h+rise*j) for j in range(13)]
        route += [world(x, (turn+10.87)/2, h+rise*12) for x in (-2.552, -.532)]
        route += [world(-.532, turn-j*run, h+rise*(12+j)) for j in range(13)]
        if floor < 6:
            route.append(world(-.532, 4.5, h+lab.H))
    route += [world(-.765, y, TOP) for y in (5.37, 4.67, 3.18, 2.)]
    route += [world(x, 2., TOP) for x in (2., 5.254, 8.)]
    return branch, route


def build(args):
    if args.out.exists():
        raise FileExistsError("Select a fresh, detached study directory")
    args.out.mkdir(parents=True)
    source = (args.lab/"meta.json").read_bytes()
    paths = lab.route(json.loads(source))
    paths["sha256"] = sha256(source).hexdigest()
    pack = lab.pack(paths)
    upgrade = Upgrade(args.clear_landings)
    model.encode(args, source=upgrade if args.access else model.raw)
    if args.access:
        change = add_contacts(pack)
        branch, route = path(paths)
        manifest = dict(schema=1, id=PACKET, status="game-addition", source=RAW_SHA, signs=upgrade.signs,
                        branch=branch, route=route, hole=list(HOLE), changed=upgrade.changes,
                        objects=upgrade.groups, contact=change)
        if args.clear_landings:
            from cores import courses
            manifest["cores"] = courses(pack)
        paths["roof"] = manifest
        projection = json.loads((args.out/"projection.json").read_bytes())
        projection["roof"] = dict(id=PACKET, status="game-addition",
            digest=sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest())
        lab.save(args.out/"projection.json", projection)
    lab.save(args.out/"source.json", paths)
    lab.save(args.out/"content/packs/eastlab.json", pack)
    print(len(pack["entities"]), "entities, roof route", args.access)


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("folder", type=Path, help="Raw R79 lab triangle folder")
    cli.add_argument("lab", type=Path, help="R60 day60/lab folder")
    cli.add_argument("out", type=Path, help="New study directory")
    cli.add_argument("--access", action="store_true")
    cli.add_argument("--clear-landings", action="store_true", help="Release the five remaining sixth-floor landing caps")
    args = cli.parse_args()
    if args.clear_landings and not args.access:
        cli.error("--clear-landings is a revision of --access")
    build(args)
