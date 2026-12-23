# SPDX-License-Identifier: GPL-3.0-only
"""片头林带和街树，供试装布光。坐标、株数及树形均为估计，不替换校区植被。"""
from math import cos, sin, sqrt, tau
from random import Random

from kit import material, mesh


def _offset(p, a, distance, rise=0):
    return p[0] + cos(a)*distance, p[1] + sin(a)*distance, p[2] + rise


class _Planting:
    def __init__(self):
        self.rng = Random(2819)
        self.buffers = {}
        self.bark = [material('树皮' + str(i), c, rough=.91, noise=.78)
                     for i, c in enumerate(('#4B4034', '#625443', '#766450'))]
        self.lime = material('树干涂白', '#DDDCCF', rough=.94, noise=.65)
        self.greens = ['#182F20', '#203A21', '#304D26', '#476028',
                       '#526F33', '#70913A', '#90A94A', '#ABBB59']

    def part(self, group, color, points, faces):
        v, f = self.buffers.setdefault((group, color), ([], []))
        n = len(v)
        v.extend(points)
        f.extend(tuple(n+i for i in face) for face in faces)

    def limb(self, p, q, r0, r1, n, color, flare=0):
        # 两端的截面均垂直于枝轴。干基交错加厚，形成板根。
        if n == 12 and 31 < p[0] < 37 and -16 < p[1] < -12:
            self.bole(p, q, r0, r1, color, flare)
            return
        x, y, z = (q[i]-p[i] for i in range(3))
        h = sqrt(x*x + y*y)
        length = sqrt(h*h + z*z)
        s, c = (y/h, x/h) if h else (0., 1.)
        v = []
        for origin, radius in ((p, r0), (q, r1)):
            for j in range(n):
                r = radius * (1+flare*(j % 2)) if origin is p else radius
                a = j*tau/n
                u, w = r*cos(a), r*sin(a) / length
                v.append((origin[0] - u*s - w*c*z, origin[1] + u*c - w*s*z,
                          origin[2] + w*h))
        f = [(i, (i+1) % n, (i+1) % n + n, i+n) for i in range(n)]
        f.extend((tuple(reversed(range(n))), tuple(range(n, n*2))))
        self.part('环境/树干与枝', color, v, f)

    def bole(self, p, q, r0, r1, color, flare):
        # 林下红牌旁的树皮纵沟。用独立相位保持相邻截面的轮廓吻合。
        n, levels = 72, max(3, round((q[2]-p[2])*6))
        points, faces = [], []
        for j in range(levels+1):
            t = j/levels
            x, y, z = (a+(b-a)*t for a,b in zip(p,q))
            for i in range(n):
                a = i*tau/n
                w = .022*sin(12*a+z*3)+.032*cos(24*a+sin(z*6+a))
                r = (r0+(r1-r0)*t)*(1+w+flare*(1-t)**2*(.5+.5*cos(6*a)))
                points.append(_offset((x,y,z), a+.025*sin(z*4), r))
                if j:
                    s, u = (j-1)*n+i, (j-1)*n+(i+1)%n
                    faces.append((s,u,u+n,s+n))
        faces.extend((tuple(reversed(range(n))),tuple(range(levels*n,(levels+1)*n))))
        self.part('环境/近景树皮', color, points, faces)

    def tuft(self, p, radius, count, shade, ground=False):
        # 内层暗叶团遮住枝梢，外层独立披针叶透出光隙。倾角随离枝距离增大。
        rng = self.rng
        group = '环境/林下' if ground else '环境/乔木'
        width, height = radius, radius*rng.uniform(.54, .84)
        phase = rng.uniform(0, tau)
        body = [(p[0], p[1], p[2] - .54*height),
                (p[0], p[1], p[2] + .67*height)]
        for j in range(9):
            body.append(_offset(p, phase+j*tau/9, radius*rng.uniform(.46, .76),
                                rng.uniform(-.24, .28)*height))
        self.part(group, self.greens[shade-1], body,
                  [(1, 2+j, 2+(j+1) % 9) for j in range(9)] +
                  [(0, 2+(j+1) % 9, 2+j) for j in range(9)])
        for _ in range(count):
            a = rng.uniform(0, tau)
            z = rng.uniform(-.87, .98)
            distance = width * sqrt(1-z*z) * rng.uniform(.44, 1.04)
            p0 = _offset(p, a, distance, z*height)
            a += rng.uniform(-.82, .82)
            size = rng.uniform(.16, .32) * min(1.18, .60+width*.52)
            span = size * rng.uniform(.17, .32)
            rise = size * (rng.uniform(-.62, .58) + z*.48)
            tilt = rng.uniform(-.9, .9)*span
            center = _offset(p0, a, .45*size, .45*rise + .07*size)
            left = _offset(center, a+tau/4, span, tilt)
            right = _offset(center, a-tau/4, span, -tilt)
            tip = _offset(p0, a, size, rise)
            tone = shade + round(z*1.3 + rng.uniform(-1.1, 1.4))
            self.part(group, self.greens[min(7, max(0, tone))],
                      (p0, right, tip, left), ((0, 1, 2), (0, 2, 3)))

    def tree(self, x, y, z, tier):
        # 0 远林，1 近坡及蓝篷背后，2 街树。分杈、顶枝和冠层共用一组生长点。
        rng = self.rng
        street = tier == 2
        bark = rng.choice(self.bark)
        r = rng.uniform(.16, .24) if street else rng.uniform(.11, .21)
        size = rng.uniform(.88, 1.14)
        phase = rng.uniform(0, tau)
        base = (x, y, z-.12)
        foot = _offset(base, phase, .023, .39)
        white = _offset(foot, phase, .06, .90)
        fork = _offset(white, phase+.9, .18, rng.uniform(1.7, 2.42))
        trunk = self.lime if street else bark
        self.limb(base, foot, 1.25*r, r, 12, trunk, .42)
        self.limb(_offset(foot, 0, 0, -.016), white, r, .92*r, 12, trunk)
        self.limb(_offset(white, 0, 0, -.019), fork, .92*r, .78*r, 12, bark)
        if street:
            for j in range(7):
                end = _offset(base, j*tau/7 + phase, rng.uniform(.44, .77), .103)
                self.limb(_offset(foot, 0, 0, -.08), end, r*.48, .022, 6, self.bark[0])
        shade = rng.choice((2, 3, 3, 4)) if not street else rng.choice((3, 4))
        branches, split, count = ((6, 3, 36), (7, 4, 65), (9, 5, 114))[tier]
        for i in range(branches):
            a = phase+i*2.39996
            base = _offset(fork, 0, 0, -.10)
            # 后抽出的枝条更高、更直，最高的一枝形成冠顶。
            t = i/(branches-1)
            spread = size*(3.3-2.6*t) * (1.13 if street else .99)
            rise = size*(2.3+3.6*t)
            mid = _offset(base, a, spread*.33, rise*.55)
            end = _offset(mid, a+rng.uniform(-.28, .28), spread*.46, rise*.26)
            self.limb(base, mid, .43*r, .30*r, 7, bark)
            self.limb(mid, end, .30*r, .17*r, 6, bark)
            for j in range(split):
                angle = a + (j-split/2)*.65 + rng.uniform(-.28, .28)
                pos = _offset(end, angle, rng.uniform(.52, 1.56),
                              .17*rise+rng.uniform(-.64, .49))
                self.limb(end, pos, r*.15, .012, 5, bark)
                self.tuft(pos, rng.uniform(.89, 1.42), count, shade + (t > .68))

    def verge(self, x, y):
        """树池附近的短草和落叶。独立种子避免改变上层树冠的投影。"""
        rnd = Random(int(x * 19))
        rand = rnd.uniform
        for _ in range(145):
            center = _offset((x, y, -.009), rand(0, tau), rand(.38, 1.29))
            for j in range(9):
                a = j*tau/9 + rand(-.2, .2)
                p = _offset(center, a, rand(.009, .092))
                side = rand(.004, .013)
                q = _offset(p, a, rand(.032, .116), rand(.045, .155))
                r = _offset(p, a, .021, (q[2]-p[2])*.57)
                self.part('环境/街树根际', rnd.choice(self.greens[3:]),
                          (_offset(p, a-tau/4, side), _offset(r, a-tau/4, side*.72),
                           q, _offset(r, a+tau/4, side*.72), _offset(p, a+tau/4, side)),
                          ((0, 1, 3, 4), (1, 2, 3)))
        for _ in range(65):
            a = rand(0, tau)
            p = _offset((x, y, .004), rand(0, tau), rand(.30, 1.28))
            length = rand(.055, .146)
            radius = length*rand(.18, .32)
            q = _offset(p, a, .43*length)
            self.part('环境/街树根际', rnd.choice(('#AC7A37', '#98713D', '#9E913E')),
                      (p, _offset(q, a-tau/4, radius, .006), _offset(p, a, length),
                       _offset(q, a+tau/4, radius, .01)), ((0, 1, 2), (0, 2, 3)))

    def finish(self):
        for (group, color), (v, f) in self.buffers.items():
            mesh(group, v, f, color)


def closeup():
    """红牌后侧的叶丛、地表落叶和纵深林缘。所有坐标在试装参照层。"""
    p = _Planting()
    p.rng.seed(195)
    rand = p.rng.uniform
    # 以多层枝条和树冠替代镜头平视处的远景空白。
    for i in range(9):
        x, y = rand(37.5, 42), -24.6+i*1.36
        a = (x, y, -.32)
        b = _offset(a, rand(0,tau), .35, rand(4.1,6.2))
        p.limb(a,b,.146,.072,10,p.bark[i%3])
        for j in range(11):
            t = rand(.12,.88)
            u = tuple(s+(e-s)*t for s,e in zip(a,b))
            v = _offset(u, j*2.4, rand(.4,1.24), rand(.4,1.42))
            p.limb(u,v,.051,.018,6,p.bark[i%3])
            p.tuft(v,rand(1.04,1.65),75,2+j%3,True)
    for i in range(38):
        x,y = rand(33.5,37.3), rand(-18.6,-12.98)
        z = rand(.42,1.78)
        p.limb((x,y,-.13),(x,y,z),.035,.012,5,p.bark[0])
        p.tuft((x,y,z),rand(.55,1.13),54,2+i%3,True)
    # 近景每一簇由一枝互生小叶构成。中脉起脊，尖端略下垂。
    for _ in range(390):
        x,y = rand(31.8,34.95),rand(-16.15,-12.42)
        a = rand(0,tau)
        origin = (x,y,-.041)
        h = rand(.26,.98)
        p.limb(origin,_offset(origin,a,.18,h),.008,.002,4,'#51602F')
        for j in range(11):
            t = 1-.068*j
            u = _offset(origin,a,.18*t,h*t)
            phi = a + 2.4*j
            size = rand(.09,.205)
            slope = rand(-.36,.56)
            v = [u]
            for at, span in ((.33,.19),(.67,.166)):
                m = _offset(u,phi,size*at,size*(at*slope+.105))
                v.extend((_offset(m,phi-tau/4,size*span,-.027*size),
                          m, _offset(m,phi+tau/4,size*span,-.062*size)))
            v.append(_offset(u,phi,size,(slope-.04)*size))
            p.part('环境/红牌林缘', p.greens[p.rng.choice((2,3,4,5,6))], v,
                   ((0,1,2),(0,2,3),(1,4,5,2),(2,5,6,3),(4,7,5),(5,7,6)))
    for _ in range(690):
        u = (rand(30.32,31.98),rand(-15.85,-12.18),rand(-.032,-.027))
        phi = rand(0,tau)
        size = rand(.029,.138)
        v = _offset(u,phi,size*.48)
        p.part('环境/林缘落叶', p.rng.choice(('#9D7844','#AA8951','#5B4C2C','#667333')),
               (u,_offset(v,phi-tau/4,.21*size,.008),_offset(u,phi,size,.003),
                _offset(v,phi+tau/4,.21*size,.014)), ((0,1,2),(0,2,3)))
    p.finish()


def build(detailed=True):
    p = _Planting()
    rand = p.rng.uniform

    def bank(y):
        return -.12 + (y-7)*.35

    for n, y, distance, tier in ((10, 14.8, 5.65, 0), (11, 9.7, 5.18, 1)):
        for i in range(n):
            x, v = -13 + i*distance + rand(-.8, .8), y + rand(-1., 1.)
            p.tree(x, v, bank(v), tier)
    for i in range(5):
        p.tree(rand(39.8, 41.4), -12.5 + i*4.4, -.12, 1)
    for _ in range(95):
        x, y = rand(-14, 40), rand(8.0, 12.9)
        tip = (x, y, bank(y)+rand(.18, .8))
        p.limb((x+.06, y, bank(y)-.08), tip, .042, .015, 5, p.bark[0])
        p.tuft(tip, rand(.55, 1.28), 45, 3, True)
    for x, y in ((-3.1, -8.84), (10.9, -9.48), (18.15, -9.70), (22.8, -8.9)):
        p.tree(x, y, 0, 2)
        p.verge(x, y)
    for x,y in ((31.416,-12.384),(32.04,-14.42),(33.8,-15.26),(36.07,-14.26)):
        p.tree(x,y,-.03,0)
    for j in range(15):
        p.tuft((rand(31.91,34.21),rand(-15.5,-12.5),.075),rand(.18,.39),23,4,True)
    for i in range(95):
        p.tuft((rand(31.8,34.6),rand(-15.85,-12.6),rand(.08,.43)),rand(.31,.65),20,3,True)
    for i in range(5):
        p.tree(31.6+i*2.24,-17.14+rand(-.7,.7),-.13,1)
    p.finish()
    if detailed:
        closeup()
