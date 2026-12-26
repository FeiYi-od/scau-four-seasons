# SPDX-License-Identifier: GPL-3.0-only
"""Small fittings at deck height. Measurements in metres are visual estimates."""
from math import cos, sin, pi, ceil
import numpy as np
from parts import B, ty, tz, tube, pipe, start, done
from vessel import Z, W, at


def build():
    start('Shell_RailFittings')
    for s in (-1,1):
        for a,c in [(-57.2,-15.4),(-15.1,58.3)]:
            posts=np.linspace(a,c,ceil((c-a)/1.57)+1)
            for i,x in enumerate(posts):
                y=s*(W(x)-.17)
                z=Z(x)
                # Welded collars and the periodic triangular braces.
                tz(x,y,z+.141,.026,.046,1,8)
                for h in (.37,.884):
                    tz(x,y,z+h,.072,.042,15,8)
                if i%4==1 and i+1<len(posts):
                    x1=x+.42
                    tube((x,y,z+.594),(x1,s*(W(x1)-.17),Z(x1)+.024),.018,6,7)
                    # Swaged eye and tension sleeve. Follow the existing sag.
                    for h in (.37,.884):
                        def pt(u):
                            q=x+u*(posts[i+1]-x)
                            return q,s*(W(q)-.17),Z(q)+h-.16*u*(1-u)
                        for left,right,r,m in [(.078,.108,.031,16),(.108,.2,.027,6),(.2,.226,.031,16)]:
                            tube(pt(left),pt(right),r,m,6)
        # Mooring bitts sit on bolted sole plates.
        for x in (-46,-41,-22.8,11,37,47.2,52.2):
            y=s*(W(x)-.58);z=Z(x)
            for d in (-.454,0,.454):
                for e in (-.174,.174):
                    tz(x+d,y+e,z+.151,.024,.025,4,6)
            for d in (-.32,.32):
                tz(x+d,y,z+.175,.066,.155,4,16)
                tz(x+d,y,z+.527,.02,.123,16,16)
        # Framed scupper slots with a shadowed recess.
        for x in np.arange(-46.5,54.9,3.71):
            z=Z(x)-.326;y=s*at(x,z)
            B(x,y+.035*s,z,.25,.013,.06,10,.013)
            for k in (-1,0,1):
                B(x+k*.061,y+.045*s,z,.012,.017,.066,1)
        # Retaining bolts on the outside of the portlight collars.
        for x in np.arange(-48,55.9,1.884):
            for h in ([2.17,3.91] if x<-15.43 else [1.988]):
                z=h+max(0,(-x-38)*.042)
                y=s*(at(x,z)+.035)
                for a in range(6):
                    ty(x+.136*cos(a*pi/3),y,z+.136*sin(a*pi/3),.018,.012,1,6)
        for x,y0 in [(-31.18,3.077),(-27.3,2.68),(9.964,3.78),(13.44,2.639),
                     (29.116,3.719),(35.296,3.44),(37.725,3.873),(43.24,2.88)]:
            # Locker handles, louvers and hinged backs.
            z=Z(x);y=s*y0
            for d in (-.37,.37):
                tube((x+d-.07,y-.289*s,z+.65),(x+d+.07,y-.289*s,z+.65),.031,6,10)
                for u in (-.063,.063):
                    B(x+d+u,y-.277*s,z+.62,.04,.041,.124,4,.009)
            B(x,y,z+.663,1.092,.593,.017,4,.053)
            B(x,y,z+.743,.975,.499,.01,1,.034)
            B(x,y,z+.75,.949,.474,.009,15,.025)
            for side in (-1,1):
                for k in (-1,1):
                    tz(x+side*.486,y+k*.26,z+.746,.013,.015,16,6)
                q=x+side*.249
                B(q,y+.319*s,z+.603,.047,.014,.092,6,.006)
                for h in (.57,.638):
                    ty(q,y+.33*s,z+h,.015,.012,4,6)
                tube((q-.046,y+.327*s,z+.67),(q+.046,y+.327*s,z+.67),.014,4,10)
            for h in (.194,.255,.316):
                B(x,y+.282*s,z+h,.576,.016,.03,4,.009)
                B(x,y+.302*s,z+h+.012,.596,.034,.018,6,.006)
            pipe([(x-.104,y+.28*s,z+.51),(x-.088,y+.344*s,z+.51),
                  (x+.088,y+.344*s,z+.51),(x+.104,y+.28*s,z+.51)],.016,16)
    done()
