# SPDX-License-Identifier: GPL-3.0-only
"""Crew access fittings. The additional landings are gameplay accommodations."""
from math import ceil
from parts import B, tx, ty, tz, pipe, tube, start, done


def service_rail(rail_line, a, c, y, h):
    # The roof rails used to run through the ladder exits.
    last = a
    for x in (-13.2, 5., 27.41, 33.1):
        if not a < x < c:
            continue
        rail_line((last, y, h), (x - .37, y, h), .739)
        last = x + .37
    rail_line((last, y, h), (c, y, h), .739)


def platform_ladder(x, y, low, high):
    # A vertical ladder must be outside, not under, the circular gun floor.
    x += 1.635
    for side in (-1, 1):
        zz = y + side * .268
        tz(x, zz, (high + low) / 2, high - low, .031, 6)
        for hh in (low + .12, high - .17):
            tx(x - .123, zz, hh, .269, .025, 4)
        pipe([(x,zz,high),(x,zz,high+.46),(x-.08,zz,high+.52),(x-.286,zz,high+.52)],.026,6)
        tube((x-.234,zz,high-.17),(x-.81,zz,high-1.53),.043,1)
    for j in range(12):
        ty(x,y,low+.206+.284*j,.535,.023,6)
    B(x-.107,y,high-.033,.222,.582,.066,17)
    ty(x-.009,y,high,.566,.014,7)


def mast_steps(x, h1, h2, direction):
    for side in (-1,1):
        tz(x,side*.242,(h1+h2)/2,h2-h1,.026,6)
    n=ceil((h2-h1)/.288)
    for j in range(n):
        h=h1+(h2-h1)*(j+.57)/n
        ty(x,0,h,.489,.019,6)
        if j%4==0:
            for s in (-1,1):
                tube((x,s*.242,h),(x+.354*direction,0,h-.101),.018,1)


def build():
    start('Shell_Access')
    # Narrow, braced shelf around the aft face of the navigating bridge.
    B(-15.279,0,5.059,.754,4.62,.101,1)
    for j in range(11):
        B(-15.593+j*.06,0,5.112,.019,4.57,.009,17)
    for y in (-2.,-1.,0.,1.,2.):
        tube((-15.292,y,4.56),(-14.956,y,5.),.048,1)
        tz(-14.953,y,5.495,.799,.023,6)
    for h in (5.496,5.89):
        ty(-14.953,0,h,4.07,.019,6)
    for s in (-1,1):
        # Cap rails and short returns at the ladder heads.
        for x,z,y in [(-13.2,4.93,2.386),(5.,5.01,2.386),(27.41,4.979,3.031),(33.1,4.979,3.031)]:
            for edge in (-1,1):
                xx=x+edge*.275
                pipe([(xx,s*y,z-.15),(xx,s*y,z+.374),(xx,s*(y-.038),z+.465),
                      (xx+edge*.092,s*(y-.075),z+.583),(xx+edge*.092,s*(y-.075),z+.74)],.024,6)
                for h in (z-.22,z-1.75):
                    ty(xx,s*(y-.082),h,.18,.026,1,8)
            tx(x,s*(y-.037),z+.008,.552,.019,7)
        # Staggered step between the after deckhouse and each raised AA tub.
        for i in range(3):
            B(35.077-i*.215,s*1.646,5.14+i*.248,.24,.682,.072,6)
            ty(35.178-i*.215,s*1.646,5.174+i*.248,.683,.015,7)
        for t in (-1,1):
            y=s*1.646+t*.315
            tube((35.128,y,5.),(34.498,y,5.726),.042,4)
        # The low ammunition stowage is recessed between the aftermost two tubes.
        # A ladder at its aft face keeps the narrow side passage unobstructed.
        y=s*.738
        for side in (-1,1):
            zz=y+.245*side
            tz(24.893,zz,3.801,1.984,.029,6)
            for h in (3.,4.59):
                tx(24.748,zz,h,.292,.025,1)
            pipe([(24.893,zz,4.789),(24.893,zz,5.217),(24.844,zz,5.284),
                  (24.711,zz,5.284),(24.693,zz,5.214),(24.693,zz,4.818)],.022,6)
        for j in range(7):
            ty(24.893,y,3.007+j*.269,.501,.025,6)
        # Paired handles on the aft-mast baskets, clear of the front and aft climbs.
        pipe([(23.612,s*.543,13.076),(23.612,s*.543,13.852),
              (24.783,s*.543,13.852),(24.783,s*.543,13.076)],.021,6)
    mast_steps(23.529,4.79,13.11,1)
    mast_steps(24.662,13.115,19.47,-1)
    # Highest usable signalman's perch, above the antenna yards.
    B(24.286,0,19.444,.734,.983,.066,17)
    for s in (-1,1):
        y=s*.449
        tube((24.344,0,18.782),(23.956,y,19.409),.025,1)
        pipe([(24.603,y,19.45),(24.603,y,20.144),(23.976,y,20.144),
              (23.976,y,19.45)],.023,6)
    ty(23.976,0,20.144,.911,.022,6)
    done()
