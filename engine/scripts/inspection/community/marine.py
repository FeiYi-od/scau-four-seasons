# SPDX-License-Identifier: MIT
"""Aquarium and marine exhibits. No third-party bitmap textures."""
from study import Survey
from joinery import *
from shopfront import line

def stone(a,size,seed,colors):
    w,d,h=size;rng=np.random.default_rng(seed)
    n=8
    levels=[]
    for k,(z,rad) in enumerate([(.0,.79),(.366,1),(.754,.713),(.937,.354)]):
        ang=np.arange(n)*tau/n+.186*k
        pts=rad*rng.uniform(.85,1.089,n)
        levels.append(np.stack([np.cos(ang)*w*.5*pts,np.sin(ang)*d*.5*pts,z*h*rng.uniform(.919,1.031,n)],1))
    for j in range(n):
        for k in range(len(levels)-1):
            a.quad([levels[k][j-1],levels[k][j],levels[k+1][j],levels[k+1][j-1]],colors[(seed+j+k*3)%len(colors)])
        a.quad([levels[-1][j-1],levels[-1][j],[.057*w,0,h],[0,-.071*d,h]],colors[(j+seed)%len(colors)])

def fish(a,kind):
    # An ellipsoidal body with a narrow peduncle and flexible fins. Body runs along X.
    palette=[
        ('6a85bb','414994','539cdb','afc6e8','d4b95a'),
        ('438bc1','233260','386bbc','c1cfdb','f5c441'),
        ('96aebf','525685','d3d9e7','e5dbbe','8392b4'),
        ('dcc176','c7703a','edb837','fce7ac','dda244')]
    back,bars,mid,belly,tail=palette[kind]
    def scale(x,y,z):return [x*.116,y*.026,z*.063]
    rings=[]
    for j,r in enumerate([.095,.169,.48,.773,.965,1,.891,.664,.293,.058]):
        x=[-1,-.789,-.52,-.29,-.04,.247,.475,.68,.829,.921][j]
        rings.append([scale(x,r*sin(a),r*cos(a)-.06*x)for a in np.arange(10)*tau/10])
    for j in range(len(rings)-1):
        for k in range(10):
            c=back if k in (0,1,8,9)else belly if k in (4,5)else mid
            if (kind in (0,2)and j in (2,4,6)and k not in (4,5))or (kind==1 and k in (1,8) and j>2):c=bars
            a.quad([rings[j][k],rings[j][(k+1)%10],rings[j+1][(k+1)%10],rings[j+1][k]],c)
    for k in (-1,1):
        a.quad([scale(-.868,.0,.15*k),scale(-1.452,.0,.716*k),scale(-1.308,.018,.034*k),scale(-.823,0,0)],tail)
        a.quad([scale(-.517,0,.761*k),scale(-.053,0,1.192*k),scale(.397,0,1.254*k),scale(.598,0,.655*k)],back)
        a.quad([scale(.25,k*.98,.03),scale(-.15,k*1.34,-.329),scale(-.152,k*1.12,-.512),scale(.232,k*.83,-.231)],tail)
        for r,h,c in ((.01,.018,'e4ddc9'),(.0064,.022,'172933'),(.0021,.024,'f4fbff')):
            a.pipe([.069,k*.008,.012],[.069,k*h,.012],r,c,'paint',n=10)

def tuft(s):
    for i in range(9):
        a=s.at(0,0,0,i*2.401)
        c=['347341','458533','97b44e','75a443','2c6e52'][i%5]
        def leaf(t,u):
            return [.018*u*(.081+sin(t*pi)),.021+(.058+.047*sin(i*2.418))*t+.012*sin(t*11+i),
                    t*(.216+.153*cos(3*i))-.013*abs(u)*sin(t*pi)]
        for j in range(5):
            a.quad([leaf(t/5,u)for t,u in [(j,-1),(j,1),(j+1,1),(j+1,-1)]],c)
    a.pole(0,0,.0,.023,.047,'40623e','paint',n=6)

def pool(q,w,fresh):
    q=q.at(room='水草缸'if fresh else'蓝光缸')
    s=q.part('架台 · 分段底柜','furniture')
    steel='626d71' if fresh else 'a3aeb5'
    d=.757 if fresh else .67
    v=.827;depth=.784 if fresh else .662;end=v+depth
    s.box(0,0,end/2,w,d,end,None,hit='shell')
    s.box(0,0,.05,w-.09,d-.086,.106,'3b4147')
    s.box(0,0,.443,w,d,.715,steel,'metal')
    n=max(2,round(w/.766))
    for i in range(n):
        x=(i-(n-1)/2)*w/n
        s.box(x,-d*.5-.009,.443,w/n-.013,.028,.689,'dfe4e2'if fresh else'e4e1d5')
        s.box(x,-d*.5-.027,.754,.161,.014,.019,steel,'metal')
    for z in (v-.012,end+.043):
        s.box(0,0,z,w+.011,d+.008,.066,steel,'metal')
    a=q.part('四边玻璃与水线','window')
    for k in (-1,1):
        a.box(w*.49*k,0,(v+end)/2,.013,d,depth,'94ceb9','pane')
        a.box((w*.5-.019)*k,-d*.49,(v+end)/2,.032,.017,depth,'576574','metal')
        a.box(0,k*d*.49,v+depth-.085,w-.028,.012,.007,'bdcbdd')
    a.box(0,-d*.49,v+depth*.5,w,.011,depth,'afd3e8','water-glass')
    a.box(0,d*.49,v+depth*.5,w,.024,depth,'466e5d'if fresh else'313459')
    a.box(0,0,end-.083,w-.027,d-.023,.011,'a2e3d8'if fresh else 'a4acef','water-glass')
    a.box(0,0,v+.042,w-.044,d-.048,.056,'a0a978'if fresh else'b3abe4')
    # Parallel light bars and curved pipework on the planted tanks; hanging lamps on old tanks.
    a=q.part('灯架与管线','lighting')
    a.box(0,.025,end+.123,w+.032,.192,.054,'333b41','metal')
    for i in (-1,1):
        a.box(i*(w*.5-.031),0,end+.081,.019,.185,.119,'454758','metal')
        a.box(0,.031+.061*i,end+.09,w-.066,.048,.011,'edfcf4'if fresh else'7774f0','light'if fresh else'marine-light')
    if not fresh:
        for i in range(n):
            x=(i-(n-1)/2)*(w-.019)/n
            a.pole(x,-.176,end+.05,.06,.064,'616580','metal',n=12,top=.039)
            a.pole(x,-.176,end+.044,.049,.022,'acadfd','marine-light',n=12)
    for i in range(2 if fresh else 1):
        side=(-1)**i
        x=(.5*w-.072)*side
        a.pipe([x,.196,v+.074],[x,.196,end+.047],.016,'8f9e96',n=9)
        a.pipe([x,.196,end+.047],[x-.115*side,.196,end+.047],.013,'5b665d',n=9)
        a.pole(x,.196,v+.07,.026,.174,'3f4648','paint',n=10)
    rng=np.random.default_rng(216)
    a=q.part('缸内 · 礁石和底砂','detail')
    for j in range(21 if fresh else 11):
        x=(rng.uniform(.103,.89)-.5)*w
        y=rng.uniform(-.12,.142)
        r=rng.uniform(.044,.331)
        stone(a.at(x,y,v+.069),[r,r*.793,r*rng.uniform(.46,1.05)],j,
              ['625c4e','50533b','74715f','9d936f']if fresh else['494970','424368','6b669e','595281'])
    for j in range(36 if fresh else 10):
        t=j*.75
        x=(j/(35 if fresh else 9)-.5)*(w-.334)
        y=.049+.179*sin(t)
        if fresh:
            linked(a.at(x,y,v+.069,t,name='水草丛 '+str(j+1),role='plant'),'aquatic-herb',tuft,18)
        else:a.pole(x,y,v+.076,.023,.015,'9988be','paint',n=7)
    for j in range(8 if fresh else 6):
        k=j%3 if not fresh else 3
        fish_at=a.at((j/(7 if fresh else 5)-.5)*(w-.534),-.172+.072*cos(j*1.451),
                     v+.402+.123*sin(j*4.28),pi*(j%2)+.305*sin(1.2*j),
                     name='陈列鱼 '+str(j+1),role='detail')
        linked(fish_at,'reef-fish-'+str(k),lambda b:fish(b,k),19)

def aquaria(ctx):
    m=Survey(ctx,'scocean','tank','海洋学院 · 水族观察角','2026 年 12 月','按学院研学照还原水草、鱼群墙和灯架。鱼只只作尺度参照，未核定种类和数量。','marine.py')
    s=m.s
    s.slab(0,-.406,0,4.302,3.137,.108,'e2d9c7',pitch=.123)
    tile_lines(s,0,-.399,0,4.294,3.095,.597,'bcbeb3')
    s.wall(0,1.11,1.548,4.302,.1,3.102,'bed6e5')
    s.wall(2.098,-.322,1.51,.103,2.823,3.029,'c1d9e6')
    for j in range(74):
        x=1.994-3.821*j/74
        z=1.906+.262*sin(2.572*x)+.27*sin(j*8.914)*(.977-j/80)
        u=s.at(x,1.051,z,name='墙上鱼群',role='sign')
        u.quad([[-.037,0,0],[0,0,.012],[.058,0,.002],[0,0,-.011]],'234263')
        u.quad([[-.028,0,0],[-.056,0,.013],[-.057,0,-.011],[-.038,0,-.002]],'254364')
    for i,name in enumerate(['识鱼','珊瑚礁','海草床','潮间带','红树林']):
        t=s.at(-1.641+.812*i,1.038,2.636,name='生境图板 · '+name,role='sign')
        t.box(0,0,0,.802,.051,.658,'f4f0de')
        t.plaque(0,-.028,0,.788,.646,name,'e1ecee','29536b',kind='ill/marinelife/'+str(i))
    pool(s.at(-.472,.547),2.855,True)
    s=s.at(1.546,.418,name='展缸端部支架',role='furniture')
    for k in (-1,1):
        for j in (-1,1):
            s.box(.378*k,.311*j,.405,.031,.034,.803,'333d43','metal')
    s.box(0,0,.839,.86,.711,.093,'374247')
    s.box(0,0,1.129,.786,.687,.53,'85bdbb','pane')
    for z in (.857,1.398):s.box(0,0,z,.836,.714,.037,'33434b')
    m.camera('全景',[-1.415,-5.966,2.11],[-.071,.477,1.41],38)
    m.camera('看水草',[-1.269,-1.357,1.426],[-.606,.37,1.206],37)
    m.camera('看鱼群',[1.433,-1.116,1.744],[.807,.861,2.111],39)
    return m
