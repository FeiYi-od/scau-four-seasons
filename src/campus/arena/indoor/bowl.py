# SPDX-License-Identifier: GPL-3.0-only
"""Three-sided competition bowl, retractable bleachers and demountable court decks."""
from math import cos, pi, sin, sqrt
from courts import basketball, volleyball


def seat_bank(c, length, sectors, count, z, rise, pitch, label, folding=False):
    # The stair aisle in a shared bay is not occupied by seats.
    bay = length/sectors
    clear = 1.28 if folding else 1.44
    # Calibrated to the published overall capacity, not a seat-by-seat survey.
    cols = int((bay-clear)/(.505 if folding else .476))
    material = "rubber" if folding else "slate"
    for row in range(count):
        y, h = pitch*(row+.5), z+row*rise
        # Split the north folding bank at its second aisle. Keep every seat.
        offset = .95 if label=="entry" else 0
        spans = [(-1.5*bay-offset, 2*bay), (bay+offset, 3*bay)] if offset else [(0,length)]
        for middle, span in spans:
            c.box(material, middle, y, h-.5*rise-.063, span, pitch, rise+.126)
            c.box("pipe", middle, y-pitch*.5, h-.02, span, .027, .044, fine=True)
        for block in range(sectors):
            centre = -length/2+bay*(block+.5)+(-offset if block<2 else offset)
            opening = not folding and row in (7, 8, 9, 10, 11, 12) and block%2 == 0
            for i in range(cols):
                # Cut back the end seats along the front cross aisle.
                if row == 0 and i in (0, cols-1) and (
                        (label == "W" and block == 1) or (label in ("N", "S") and block%2 == 0)):
                    continue
                if opening and abs(i-(cols-1)/2)<3:
                    continue
                colour = "gold" if ((row//2 + block*2) % 5 < 2 and not folding) else "seat"
                if (row*37+block*53+i*17)%23 == 4:
                    colour = "honey" if colour == "gold" else "charcoal"
                if folding:
                    colour = "charcoal"
                c.use("seat."+colour, centre+(i-(cols-1)/2)*(bay-clear)/cols, y, h)
            if opening and row == 7:
                c.box("night", centre, y+pitch*1.24, h+1.277, 3.2, 2.97, 2.58)
                c.box("teal", centre, y-.52, h+2.354, 3.23, .103, .463)
                c.sign("chalk", label+str(block+1).zfill(2), centre, y-.581, h+2.35, 1.19, .34)
                for s in (-1, 1):
                    c.rod("aluminium", (centre+s*1.64, y-.45, h+.88),
                          (centre+s*1.64, y+4.1, h+3.51), .039)
            if block and not (offset and block==2):
                x = centre-bay/2
                c.box("grout", x, y-pitch*.74, h-rise*.875, clear-.08, pitch/2, rise*.75)
                for k in (0, .5):
                    c.box("wheat", x, y-pitch*k+.043, h+.01-k*rise, clear-.08, .055, .02)
                if not folding and row%4 == 0 and row < count-2:
                    for d in (0, 2):
                        c.rod("pipe", (x, y+d*pitch, h+d*rise), (x, y+d*pitch, h+d*rise+.858), .031)
                    c.rod("aluminium", (x, y, h+.858), (x, y+2*pitch, h+2*rise+.858), .033)
    if not folding:
        c.box("iron", 0, -.76, z-.361, length, 1.536, .69)
        c.box("teal", 0, -1.54, z-.386, length, .054, .94)
        c.rail((-length/2, -1.416), (length/2, -1.416), z)
        for i in range(sectors):
            u = (i+.5)*bay-length/2
            # Photos show an LED ribbon here, not a fixed motto. Keep the venue name only.
            c.sign("chalk", "华南农业大学   •   SCAU", u, -1.59, z-.38, bay*.82, .439)
            if label=="N" and i==2:
                # Passage centre x = -3.50 in bowl coordinates.
                c.box("black", u+2.16, -.92, (z-.83)/2, bay-4.32, .47, z-.83)
                c.box("black", u-4.53, -.92, (z-.83)/2, 1.44, .47, z-.83)
            else:
                c.box("black", u, -.92, (z-.83)/2, bay, .47, z-.83)
            if label=="N" and i==2:
                continue
            if i%2 == 0:
                c.use("door.pair", u, -1.25, 0)
            else:
                for j in range(8):
                    c.box("iron", u, -1.18, .24+j*.369, bay-.67, .059, .21)
        c.rail((-length/2, .07), (-length/2, 1.45), z)
    else:
        for s in (-1, 1):
            x = s*(length/2-.087+offset)
            c.rod("aluminium", (x, 0, 1.04), (x, count*pitch, 1.04+count*rise), .039)
            for i in range(count):
                c.rod("pipe", (x, i*pitch, i*rise), (x, i*pitch, i*rise+1.04), .026)


def corners(c):
    for s in (-1, 1):
        for row in range(20):
            d = .81*(row+.5)
            z = 4.28+.469*row
            with c.at(-27.5-d*.5, s*(16.5+d*.5), z, s*pi/4 if s>0 else 3*pi/4):
                width = (d+1)*sqrt(2)
                c.box("slate", 0, 0, -.297, width, .58, .594)
                n = max(0, int((width-.55)/.52))
                for i in range(n):
                    c.use("seat."+("gold" if (row//2)%5<2 else "seat"), (i-(n-1)/2)*.51, 0, 0)


def stage(c):
    # Scored cladding on the end wall and 2:1 folded strips around the proscenium.
    c.box("panel", 43.76, 0, 8.55, .28, 68.4, 17.1)
    c.box("oak", 40.7, 0, .39, 5.92, 26.6, .78)
    c.box("night", 37.735, 0, .392, .09, 26.61, .748)
    c.box("wheat", 43.52, 0, 7.89, .16, 26.4, 14.3)
    for i in range(-21, 22):
        c.box("panel", 43.429, i*.617, 7.86, .018, .017, 14.1, fine=True)
    for s in (-1, 1):
        c.box("panel", 40.32, s*23.7, 8.6, 5.59, 20.9, 17.2)
        for j in range(8):
            y = (13.3+j*2.61)*s
            slope = 1.58 if j%2 == 0 else -1.58
            c.box("wheat", 37.44, y+s*1.305, 8.53, .168, 2.591, 17.06)
            for i in range(5):
                z = 1.74+3.086*i+(1.58 if j%2 else 0)
                k = 37.33-j%2*.016
                h = 1.211
                c.face("panel" if (j+i)%4 else "reed",
                       (k, y, z), (k, y+2.605*s, z+slope),
                       (k, y+2.605*s, z+slope+h), (k, y, z+h))
            for i in range(5):
                c.box("reed", 37.309, y+s*(i+.5)*.52, 8.43, .02, .016, 16.69, fine=True)
        for i in range(5):
            c.box("oak", 36.3+i*.32, s*11.4, .078*(i+1), .33, 3.24, .156*(i+1))
        c.use("door.pair", 43.27, s*9.51, .78, -pi/2)
    with c.at(38.9, 0, 0, -pi/2):
        c.box("iron", 0, 0, 11.46, 22.16, .696, 5.04)
        c.box("black", 0, -.36, 11.46, 21.84, .063, 4.76)
        c.sign("signal", "S C A U    /    华 南 农 业 大 学", 0, -.409, 12.97, 12.4, .51)
        for s, label in [(-1, "主 队"), (1, "客 队")]:
            c.sign("chalk", label, s*7.95, -.412, 11.7, 3.18, .88)
            c.sign("digit", "00", s*4.3, -.412, 11.298, 3.48, 2.01)
            for i in range(5):
                c.box("signal" if i<3 else "iron", s*(6.95+i*.47), -.42, 10.49, .296, .06, .159)
            c.rod("iron", (s*8.76, 0, 13.96), (s*8.76, 0, 18.11), .092)
        c.sign("digit", "10:00", 0, -.414, 11.53, 4.17, 1.27)
        c.sign("chalk", "第  1  节", 0, -.414, 10.097, 3.6, .57)


def roof(c):
    for s in (-1, 1):
        c.face("roof", (-44.5, 0, 21.37), (43.88, 0, 21.37),
               (43.88, s*35, 20.09), (-44.5, s*35, 20.09))
        bottom = 5.3 if s>0 else -.23
        c.box("night", -.31, s*34.82, (20.23+bottom)/2, 88.58, .32, 20.23-bottom)
        c.box("rubber", -.31, s*34.566, 14.176, 88.58, .297, 3.13)
        for i in range(11):
            x = -40+i*8
            c.box("iron", x, s*34.26, 10.012+bottom/2, .425, .38, 20.024-bottom)
            c.box("pipe", x, s*33.882, 14.63, 7.51, .08, 1.331)
            c.glazing(x, s*33.818, 14.02, 7.145, 1.21, "window")
            c.box("led", x, s*33.426, 15.999, 5.98, .103, .064)
    c.box("night", -44.56, 0, 10.25, .41, 69.7, 20.5)
    for i in range(12):
        x = -43.8+i*7.91
        c.truss(x, 68.46, 19.86, 1.127, 3.24, 20)
        for s in (-1, 1):
            for j in (7.05, 14.16, 23.85, 30):
                c.use("light.stadium", x, s*j, 16.13)
                c.use("light.stadium", x+1.15, s*j, 16.13)
    for i in range(-8, 9):
        y = i*4.153
        z = 20.89-abs(y)*.0331
        c.rod("iron", (-44, y, z), (43.63, y, z), .117)
        if i%2:
            c.rod("pipe", (-44, y, 16.57), (43.63, y, 16.57), .16)
            c.rod("iron", (-44, y, 16.31), (43.63, y, 16.31), .068)
            for j in range(11):
                u = -43.8+j*7.91
                c.rod("pipe", (u, y, 16.49), (u+7.91, y, z), .049, True)
                c.rod("pipe", (u, y, z), (u+7.91, y, 16.49), .049, True)
    for x in (-20, 0, 20):
        for s in (-1, 1):
            y = 12.14*s
            c.rod("iron", (x, y, 15.5), (x, y, 17.96), .033)
            for j in range(8):
                c.box("black", x, y-s*j*j*.008, 15.64-j*.269, .879, .626, .245)
                c.box("iron", x, y-s*(.32+j*j*.008), 15.64-j*.269, .748, .019, .184, fine=True)
    for s in (-1, 1):
        for i in range(16):
            u = -25.68+i*3.756
            with c.at(u, s*26.73, 0, 0 if s>0 else pi):
                c.box("teal" if i%2 else "lacquer", 0, 0, 14.48, 1.918, .059, 2.894)
                c.sign("chalk", "SCAU", 0, -.043, 15.416, 1.493, .277)
                c.sign("chalk", str(i+1).zfill(2), 0, -.043, 14.3, 1.29, 1.14)
                c.box("wheat", 0, -.037, 13.37, 1.53, .01, .06)


def bowl(c):
    # Leave the north undercroft to the foyer and the practice gallery.
    c.box("oak", -.3, -9.09, -.089, 88.85, 51.22, .178)
    c.box("maple", 4.8, -.79, -.035, 66.62, 34.62, .072)
    roof(c)
    stage(c)
    c.layer("fixed")
    for s in (-1, 1):
        with c.at(4.5, s*17, 0, 0 if s>0 else pi):
            seat_bank(c, 63, 6, 20, 4.28, .469, .81, "N" if s>0 else "S")
    with c.at(-28, 0, 0, pi/2):
        seat_bank(c, 32, 3, 20, 4.28, .469, .81, "W")
    corners(c)
    c.layer("retractable")
    for s in (-1, 1):
        with c.at(1.4 if s>0 else 2, s*10.94, 0, 0 if s>0 else pi):
            seat_bank(c, 49, 5, 6, .208, .354, .748, "entry" if s>0 else "", True)
    with c.at(-20.776, 0, 0, pi/2):
        seat_bank(c, 19.82, 2, 7, .208, .354, .747, "", True)
    c.layer("sideline")
    for i in range(11):
        x = (i-5)*2.08
        if abs(x+3.5)<2.6:
            continue
        c.box("iron", x, 10.02, .429, 2.066, .67, .858)
        c.box("teal", x, 9.663, .469, 2.048, .053, .77)
        c.sign("chalk", "SCAU" if i%2 == 0 else "华南农业大学", x, 9.63, .47, 1.92, .342)
        c.box("night", x, 10.088, 1.086, .616, .089, .361, fine=True)
    for s in (-1, 1):
        for i in range(3):
            c.use("bench.1800", s*(12.37+2*i), 10.02, 0)
    c.layer("basketball")
    basketball(c)
    c.layer("volleyball")
    volleyball(c)
    c.layer("teaching")
    for i in range(4):
        with c.at(-16+13.74*i, 0, 0, pi/2):
            volleyball(c)
