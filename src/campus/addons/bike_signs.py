# SPDX-License-Identifier: MIT
"""Campus bike lettering. These small stroke sketches are drawn on a 10×10 grid.
Each XY pair is a point from the upper left. A space starts a new stroke.
No system fonts, downloaded graphics or precomputed meshes are used here.
"""
from math import hypot

STROKES = {
    '华': '3004 2225 50557995 9254 1797 5659',
    '南': '0292 5054 1914848969 3456 7656 3666 3878 5659',
    '农': '13028284 50553409 36394967 5489 8576',
    '业': '3039 6069 1226 9286 0999',
    '大': '0393 5054351809 558899',
    '学': '1022 4052 8062 05039395 25755659 0797',
    '支': '1292 5054 1484682909 246899',
    '付': '3005 2229 3393 707959 4557',
    '宝': '4052 04029294 2474 2676 5459 7788 0999',
    '哈': '0272 0207373202 609444 604233 4575 4659888646',
    '啰': '0207373202 4181844441 5154 7174 5537 5686765949 5768',
    '出': '11548581 5059 16198986',
    '行': '3003 3306 2529 4181 4494 747959',
    '扫': '0333 101909 0534 41818949 4585',
    '码': '0131 2105 2419393424 418185 5255959979 4777',
    '用': '0911818969 1484 1686 5159',
    '车': '0191 401585 5559 0797',
    '安': '4052 04029294 0595 422689 75772809',
    '全': '045094 2373 1585 5359 0999',
    '骑': '012126 1216464939 0737 5191 605344 6294 4595 858969 4647777646',
    '校': '2009 0232 2306 2335 6072 4282 5345 7395 467899 8649',
    '园': '0109999101 2373 2575 354628 65687877',
    '电': '1317878313 1585 50589997',
    '动': '1131 0444 24083836 53938979 706649',
    '紫': '1013 2023 2141 0333 50538482 8252 343546 623646 267687 444929 2709 6789',
    '荆': '0191 2022 6062 0353 0555 131609 4349 6367 808969',
    '限': '003122341619 4181854541 4383 454947 6589 9677',
    '载': '0131 2023 0393 60768898 8190 0555 240746 3639 0857 95876949',
    '5': '811114648688682809',
    'k': '1119 841719 5589',
    'g': '858464242658785884897949',
}


def lettering(text):
    """Return the unit-width, unit-height relief and independent polygon faces."""
    points, faces = [], []
    width = 11 * len(text) - 2
    for index, glyph in enumerate(text):
        if glyph == ' ':
            continue
        for stroke in STROKES[glyph].split():
            assert len(stroke) % 2 == 0, glyph
            line = [(int(x), int(y)) for x,y in zip(stroke[::2], stroke[1::2])]
            for (x,y),(u,v) in zip(line, line[1:]):
                length = hypot(u-x, v-y)
                if not length:
                    continue
                dx,dy = (u-x)/length*.355, (v-y)/length*.355
                # The short overlap closes gaps at sharp turns.
                x,y,u,v = x-.68*dx, y-.68*dy, u+.68*dx, v+.68*dy
                p = [(x-dy,y+dx),(u-dy,v+dx),(u+dy,v-dx),(x+dy,y-dx)]
                start = len(points)
                for depth in (-.003,.003):
                    points.extend(((a + 11*index - width/2)/(width+1), (.45-b/10), depth) for a,b in p)
                faces.append(tuple(start+j for j in (3,2,1,0)))
                faces.append(tuple(start+j for j in (4,5,6,7)))
                for j in range(4):
                    k = (j+1)%4
                    faces.append((start+j,start+k,start+k+4,start+j+4))
    return points,faces
