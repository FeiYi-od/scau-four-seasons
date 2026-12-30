# SPDX-License-Identifier: GPL-3.0-only
"""Display-only left root fairing for F-16C. No internal mechanism."""
from math import cos, sin, pi, tau
import bpy
from forge import node, rgb

N = 64


def build(root):
    vertices, faces, colors = [], [], []
    dark, black, silver, skin, seam, rim, soot = [
        rgb(h)[:3] for h in ('272e37', '090a0d', 'aaa8a4', '677381', '414851', '8a8580', '4a4848')
    ]

    def sheet(rows, closed=True):
        # Each section is shared by its adjacent strips, rolling over into the lip.
        prev = None
        for pts, shade in rows:
            row = []
            for i, point in enumerate(pts):
                tint = shade(i) if callable(shade) else shade
                if row and point == vertices[row[-1]]:
                    row.append(row[-1])
                else:
                    row.append(len(vertices))
                    vertices.append(point)
                    colors.extend((*tint, 1))
            if prev is not None:
                for i in range(len(row) if closed else len(row)-1):
                    j = (i+1) % len(row)
                    if prev[i] != prev[j]:
                        faces.append((prev[i], prev[j], row[i]))
                    if row[i] != row[j]:
                        faces.append((prev[j], row[j], row[i]))
            prev = row

    def ring(fn, n=N):
        return [fn(tau*i/n) for i in range(n)]

    def section(x, h, y, a, b, rake=0, offset=0):
        return lambda t: (x-rake*sin(t)-offset*cos(t), y+b*cos(t), h+a*sin(t))

    def base(x, t, d=0):
        s = x-.85
        return section(x, 2.267+.018*s, .777+.018*s, .195-.018*s+d, .199-.028*s+d)(t)

    def band(x, c, d=0):
        return ring(lambda t: base(x, t, d)), c

    def metal(i):
        return tuple(v*(.75+.14*sin(tau*i/N*5)+.09*cos(tau*i/N*2)) for v in rim)

    sheet([
        (ring(section(.05, 2.258, .674, .059, .086)), skin),
        (ring(section(.31, 2.265, .703, .119, .154)), skin),
        (ring(section(.51, 2.265, .739, .166, .183)), skin),
        band(.705, skin), band(.789, skin), band(.793, seam, -.002), band(.799, dark, -.002),
        band(.804, skin), band(.851, skin), band(.893, skin), band(.898, dark, -.001),
        band(.905, rim, .0004), band(.911, metal, .001), band(.94, metal)
    ])

    def strip(a, b, lo, hi, ca, cb):
        steps = round((hi-lo)*N/tau)
        sheet([([base(x, lo+(hi-lo)*i/steps) for i in range(steps+1)], c)
               for x, c in ((a, ca), (b, cb))], False)

    def shade(x):
        return tuple(s+(r-s)*(1.35-x)*1.4 for s, r in zip(soot, rim))

    # Recessed slots and their wraparound metal edges.
    lo, hi = 2*tau/N, 14*tau/N
    last = .94
    for a, b in ((1.004, 1.078), (1.153, 1.227)):
        strip(last, a, lo, lo+tau, shade(last), shade(a))
        strip(a, b, hi, lo+tau, shade(a), shade(b))

        def outline(inset, d, radius=.011):
            pts = []
            for sx, sy, angle in ((1, 1, pi), (-1, 1, 1.5*pi), (-1, -1, 0), (1, -1, pi/2)):
                x = (a if sx > 0 else b)+sx*inset
                t = (lo if sy > 0 else hi)+5*sy*inset
                for k in range(6):
                    v = angle+k*pi/10
                    u, q = x+radius*(cos(v)+sx), t+5*radius*(sin(v)+sy)
                    pts.append(base(u, q, d))
                    if k == 5 and sx != sy:
                        pts.extend(base(u, q+(lo+hi-2*q)*j/12, d) for j in range(1, 12))
            return pts

        sheet([(outline(0, 0, 0), shade(a)), (outline(.002, .0003), shade(a)),
               (outline(.006, .001), silver), (outline(.009, -.0017), soot),
               (outline(.011, -.011), dark), (outline(.012, -.021), black)])
        sheet([([base(x, lo+(hi-lo)*i/16, -.020) for x in (a, b)], black) for i in range(17)], False)
        last = b
    strip(last, 1.275, lo, lo+tau, shade(last), soot)

    def lip(x, r, c, k=1.64):
        return ring(section(x, 2.322, .809, r, r, r*k, r*.53)), c

    sheet([
        band(1.275, soot),
        (ring(section(1.348, 2.283, .790, .170, .176, .039, .017)), soot),
        (ring(section(1.462, 2.287, .797, .144, .146, .090, .038)), metal),
        (ring(section(1.542, 2.301, .803, .118, .117, .128, .045)), soot),
        lip(1.649, .093, soot), lip(1.669, .081, rim), lip(1.675, .077, silver),
        lip(1.675, .071, rim), lip(1.672, .068, soot), lip(1.662, .066, dark),
        lip(1.623, .064, tuple(c*.56 for c in dark)), lip(1.566, .064, black, 1.36),
        lip(1.538, .059, black, 1.17), lip(1.537, 0, black, 1.17)
    ])
    for x in (.855, .954, 1.115, 1.25):
        for t in (-.29, .055, 1.54):
            def stud(r, d, c):
                return ring(lambda v: base(x+r*cos(v), t+5*r*sin(v), d), 12), c

            sheet([stud(.009, .0003, dark), stud(.007, .002, soot), stud(.006, .0028, silver),
                   stud(.0026, .0028, rim), stud(.002, .001, dark), stud(.00001, .001, dark)])

    mesh = bpy.data.meshes.new('F16_PortFairing')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True]*len(faces))
    layer = mesh.color_attributes.new(name='Finish', type='FLOAT_COLOR', domain='POINT')
    layer.data.foreach_set('color', colors)
    mesh.color_attributes.active_color = layer
    paint = bpy.data.materials.new('AV_Viper_PortFairing')
    tree = paint.node_tree
    surface = tree.nodes['Principled BSDF']
    surface.inputs['Metallic'].default_value = .28
    surface.inputs['Roughness'].default_value = .49
    tint = tree.nodes.new('ShaderNodeVertexColor')
    tint.layer_name = layer.name
    tint.location = (-440, 210)
    tree.links.new(tint.outputs['Color'], surface.inputs['Base Color'])
    mesh.materials.append(paint)
    return node(mesh.name, root, mesh=mesh)
