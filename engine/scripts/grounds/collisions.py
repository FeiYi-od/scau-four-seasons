# SPDX-License-Identifier: MIT
"""Compile the NQ-017 game terrain and upper terrace contacts in Three.js metres."""
from pathlib import Path
import json,math
import sys

def make():
    rows=[]
    def block(id,xmin,xmax,zmin,zmax,base,top):
        assert xmin<xmax and zmin<zmax and base<top and all(x['id']!=id for x in rows)
        rows.append(dict(id=id,center=[round(v*.5,6) for v in (xmin+xmax,base+top,zmin+zmax)],
                         size=[round(v,6) for v in (xmax-xmin,top-base,zmax-zmin)]))
    def item(id,x,z,w,d,h):
        block(id,x-w/2,x+w/2,z-d/2,z+d/2,.10,h+.10)
    # Retain the real edge strips. Leave the three campus road openings clear in both meshes.
    block('fence-north',83.76,118.6,448.76,449,.08,1.68)
    block('fence-north-return',129.4,200.36,448.76,449,.08,1.68)
    block('fence-west',83.76,84,448.76,472.1,.08,1.68)
    block('fence-west-return',83.76,84,491.3,496.64,.08,1.68)
    block('fence-plaza',84.76,85,496.64,501.48,.08,1.68)
    block('fence-east',200.12,200.36,448.76,472.1,.08,1.68)
    block('fence-east-return',200.12,200.36,491.3,504.63,.08,1.68)
    # The original collision study gave the three handrails a 4.2 m crest.
    # Model faces have 1.198 m tops and a 0.130 m deck, 0.144 m over the paint.
    # A slim visible extension to 1.68 m keeps the unmodelled side closed.
    block('walkway-deck',84.76,120.43,496.64,501.44,.07,.125)
    block('walkway-front',83.76,116.28,496.585,496.695,.125,1.68)
    block('walkway-return',120.375,120.485,496.59,501.49,.125,1.68)
    block('walkway-rear',84.76,116.05,501.385,501.495,.125,1.68)
    for i,x in enumerate([90.855,99.955,109.055,119.935]):
        block(f'walkway-lamp-{i}',x-.065,x+.065,497.305,497.435,.13,3.441)
    for i,z in enumerate([497.409,500.671]):
        block(f'walkway-sign-{i}',110.954,111.046,z-.046,z+.046,.13,2.84)
    # A return of the east corridor is in front of the older glass corner.
    block('east-corridor-front',182.435,200.36,504.136,504.433,.08,3.496)
    block('east-corridor-return',182.435,182.695,504.242,517.728,.08,3.496)
    block('east-corridor-end',180.41,182.695,517.565,517.825,.08,3.496)
    # The door jambs have a much deeper section than the continuous pane.
    block('foyer-pane-west',128.565,144.751,515.972,516.028,.101,7.101)
    block('foyer-pane-east',148.25,180.434,515.972,516.028,.101,7.101)
    block('foyer-jamb-west',144.688,144.834,515.765,516.235,.101,3.002)
    block('foyer-jamb-east',148.166,148.312,515.765,516.235,.101,3.002)
    block('west-jamb-north',128.345,128.815,518.249,518.394,.101,3.002)
    block('west-jamb-south',128.345,128.815,521.367,521.512,.101,3.002)
    # Thin angled glass strips replace the axis-aligned old frontage boxes.
    # The enamel columns are at a different depth and are individually solid.
    slope=(511.8132-510.7073)/(197.3997-120.0307)
    for label,x0,x1 in [('west',120.0307,144.303),('east',148.854,197.40),
                        ('walkway',115.97,116.997)]:
        mid=511.8132-((x0+x1)/2-120.0307)*slope
        block(f'glass-{label}',x0,x1,mid-.029,mid+.029,.02,6.72)
        rows[-1]['yaw']=round(math.atan(slope),8)
    # The face of each window mullion projects 11.5 cm from the pane. Keep
    # the two existing openings empty; no collision is needed behind the east wing.
    for j in [-2,*range(0,17),*range(19,42)]:
        x=120.0300+j*1.51704; z=511.6982-j*.021685
        block(f'glass-frame-{j+2:02}',x-.04,x+.04,z,z+.13,.02,6.72)
    for i,(x,z) in enumerate([(192.021,509.974),(184.442,510.082),(176.863,510.191),
            (169.284,510.299),(161.705,510.407),(154.126,510.516),(138.967,510.732),
            (131.388,510.841),(123.809,510.949),(196.57,506.10),(200.21,503.82),(116.23,511.057)]):
        block(f'glass-post-{i}',x-.28,x+.28,z-.28,z+.28,.02,6.89)
    block('glass-tangent',197.282,197.427,504.515,510.789,.02,6.72)
    block('glass-wing',197.32,200.36,504.515,504.683,.02,6.72)
    block('gallery-north',120.29,120.61,501.4,504.14,.08,3.56)
    block('gallery-south',120.29,120.61,508.30,517.74,.08,3.56)
    block('gallery-lintel',120.29,120.61,504.14,508.30,2.88,3.56)
    block('gallery-deck',131.4,195.69,503.37,510.87,4.49,5.22)
    block('gallery-east-landing',173.2,181.7,496.24,503.37,4.62,5.22)
    # Full-height columns were formerly approximated only on the ground floor.
    for i in range(9):
        x=132.56+7.75*i
        block(f'gallery-post-{i}',x-.35,x+.35,504.12,504.82,5.22,16.43)
    for name,x1,x2,z1,z2 in [
        ('north',131.38,176.74,503.415,503.525),('return',179.56,195.69,503.415,503.525),
        ('west',131.355,131.495,508.77,509.11),('east',195.58,195.72,503.37,507.88),
        ('front',173.25,181.7,496.32,496.47),('left',173.22,173.37,496.32,503.5),
        ('right',181.56,181.71,502,503.5)]:
        block('gallery-rail-'+name,x1,x2,z1,z2,5.19,6.385)
    block('gallery-rail-south',131.38,195.695,508.24,508.38,5.19,6.385)
    rows[-1]['yaw']=round(math.atan2(.92,64.225),8)
    for side,start,end,z,width in [('west',120.86,131.40,506.22,5.88),('east',196.4,181.70,499.18,5.73)]:
        run=(end-start)/32
        for i in range(32):
            lo,hi=sorted([start+run*i,start+run*(i+1)])
            h=.1+.16*(i+1)
            block(f'{side}-step-{i+1:02}',lo,hi,z-width/2,z+width/2,h-.72,h)
        # Two steps / rail panel. Keep the passage beneath each flight open.
        for sign,label in [(-1,'north'),(1,'south')]:
            for i in range(16):
                lo,hi=sorted([start+2*run*i,start+2*run*(i+1)])
                h=.10+.32*i; v=z+sign*(width/2-.1)
                block(f'{side}-rail-{label}-{i+1:02}',lo,hi,v-.125,v+.125,h-.53,h+1.45)
    # Trunks follow the R78 local forest sample. Those under the eastern stair and
    # the covered walk are shifted onto the adjacent planting strip for passage.
    orchard=[
        (88.8,456.5),(104.3,458.3),(117,451.2),(133.8,455.7),(143.2,457.4),
        (151.8,458.7),(160.4,460),(169.8,461.3),(178.6,461.4),(187.3,461.5),
        (140.7,466.5),(133.1,466.8),(153.4,470.2),
        (113,494.93),(123.5,497.6),(134,497.6),(144.5,497.6),(155,497.6),
        # Grove 19 and its planter clear the new garage approach.
        (173.1,497.6),(176,493.87),(186.5,493.87),(196,461.6),
        # Two additional shade trees mark the corners of the new scooter apron.
        (90.6,463.3),(111.82,471.1)]
    for i,(x,z) in enumerate(orchard,1):
        item(f'grove-{i:02}',x,z,.54,.54,5.04)
        if z>490:
            item(f'basin-{i:02}',x,z,1.94,1.78,.42)
    for i,(x,z) in enumerate([(105.17,491.49),(126.72,497.6),(137.17,497.6),(162.3,497.6),(179.17,493.87),(109.9,461.52)],1):
        item(f'bench-{i:02}',x,z,2.35,.615,.85)
    for i,(x,z) in enumerate([(91.2,473.18),(128.1,473.49),(166.7,473.84),(192.7,474.12)],1):
        item(f'streetlight-{i:02}',x,z,.24,.24,6.8)
    replaces=['west-stair','west-inner','edge-east','edge-north','edge-west','edge-plaza',
              'west-facade','east-facade','plaza-north','plaza-northeast','plaza-south',
              'plaza-lamp','north-lobby-west','north-lobby-east']
    return dict(replaces=replaces,boxes=rows)

if __name__=='__main__':
    doc=make()
    target=Path(sys.argv[1])
    target.write_text('{"replaces":'+json.dumps(doc['replaces'])+',"boxes":[\n'+',\n'.join('  '+json.dumps(r,separators=(',',':')) for r in doc['boxes'])+'\n]}\n',encoding='utf-8')
    print(len(doc['boxes']),'bounds')
