# SPDX-License-Identifier: MIT
"""Build the static online edition from a matching checkout of the WebGL client."""
import argparse
import base64
import hashlib
import json
import re
from parked import add_parking
from tower import campus_upgrade
from enhanced import ride_upgrade,add_controls
from build import LAYERS, ROOT, constant, read, validate

DEFAULT_COMMIT = "2d285f9d8d55dd13026788c2fb4eb59dc8478a0b"
REPO = "KevinYoung-Kw/scau-four-seasons"


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError("网页源码已有变更，请核对这段接入代码 " + old[:64])
    return text.replace(old, new, 1)


def build_online(commit, repo, mode):
    if not re.fullmatch("[0-9a-f]{40}", commit) or not re.fullmatch(r"[\w.-]+/[\w.-]+", repo):
        raise ValueError("需要完整的 Git 提交号和 owner/repository")
    places = json.loads(read("places.json"))
    config = json.loads((ROOT / "customize.json").read_text(encoding="utf-8"))
    validate(config, len(places))
    # Remote sources are the pinned upstream commit, whose tree stores these files
    # at web/assets/... and web/src/profile.js. The repository now keeps the same
    # assets at source/web/assets/... and source/web/src/profile.js. They must stay
    # byte-identical to the pin; changing them means updating the pin, CDN mirror,
    # paths and CSP together, or remote verification fails over to local data/.
    # Git trees for web/assets and web/src/profile.js are identical in these two
    # commits. Only mirror the verified snapshot that fits the CDN package limit.
    mirror = ("535e1c713874f413a546c00936a96581f53f7992"
              if (repo,commit)==(REPO,DEFAULT_COMMIT) else commit)
    sources = [f"https://raw.githubusercontent.com/{repo}/{commit}/",
               f"https://cdn.jsdelivr.net/gh/{repo}@{mirror}/"]
    files = {}

    def add(key, name):
        data = (ROOT / name).read_bytes()
        files[key] = dict(path="web/" + name, size=len(data), sha256=hashlib.sha256(data).hexdigest())

    for key, file in LAYERS.items():
        add(key, "assets/" + file)
    for entry in places:
        entry["thumb"] = f'thumb.{entry["id"]}'
        add(entry["thumb"], f'assets/thumbs/{entry["id"]}.webp')
    # These two JSON arrays hold terrain samples/masks. Ship the decoder locally
    # and read only the verified data slices from the unmodified upstream file.
    add("profile", "src/profile.js")
    # The client slices the original UTF-8 bytes, including any CR in a CRLF checkout.
    profile = (ROOT / "src/profile.js").read_bytes().decode("utf-8")
    original = profile
    sections = {}
    for name in ("asphalt", "sites"):
        marker = f"const {name}="
        start = original.index(marker) + len(marker)
        values, end = json.JSONDecoder().raw_decode(original,start)
        assert isinstance(values, list) and values
        sections[name] = [len(original[:pos].encode()) for pos in (start,end)]
        profile = replace_once(profile, marker + original[start:end], marker + f"wushanNet.take('{name}')")
    from shutil import copyfile
    out = ROOT / "dist" / mode
    out.mkdir(parents=True,exist_ok=True)
    add("fleet","fleet.gz")
    add("yellow","yellow.gz")
    add("grade", "grade.gz")
    add("pavement", "pavement.gz")
    add("districts","districts.gz")
    add("detail744", "detail744.gz")
    add("grip", "grip.gz")
    # 综合体育馆的内景模型和外景外壳。首次进馆时才读取，见 src/arena-link.js。
    add("arenaIndoor", "arena-indoor.gz")
    add("arenaShell", "arena-shell.bin.gz")
    # 校园引擎绘制的体育馆内景网格（DS01，绝对坐标）。
    add("arenaLayer", "arena-layer.gz")
    # Pack IDs index the post-grade R78 triangle stream. Abort if the input changed.
    inventory=json.loads((ROOT/'site-assets.json').read_text(encoding='utf-8'))
    for name,expected in inventory["source"].items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=expected:
            raise ValueError("需重测楼体和地形范围 " + name)
    for name,record in inventory["packs"].items():
        key='site.'+name
        add(key,'site-'+name+'.gz')
        if files[key]['sha256']!=record['sha256']:
            raise ValueError("建筑网格及步行图未同步 " + name)
    for key in ('signs','facade'):
        add('site.'+key,'site-'+key+'.webp')
    (out/"data").mkdir(exist_ok=True)
    for key,info in files.items():
        if key.startswith("site.") or key in ("grade","pavement","districts","detail744","grip","yellow","fleet","arenaIndoor","arenaShell","arenaLayer") or mode != "portable":
            file = ROOT / info["path"][4:]
            info["pack"] = f'data/{info["sha256"][:24]}.bin'
            if mode not in ("portable","offline"):
                copyfile(file,out / info["pack"])
            else:
                info["inline"] = base64.b64encode(file.read_bytes()).decode()
    # Static, deterministic build metadata for the copy-only failure diagnostics.
    # github keeps external-first order and adds a 3 s stall hedge against
    # the same-origin packs; static is local-first; portable/offline have no
    # same-origin pack set to hedge with.
    hedge = 3000 if mode == "github" else 0
    manifest = dict(sources=sources, files=files, sections=sections, localFirst=mode=="static",hedgeMs=hedge,
                    offline=mode=="offline",build=dict(mode=mode, dataCommit=commit))
    gl = read("localmap.js") + "\n" + read("gl.js")
    gl = replace_once(gl, """const bin=atob(document.getElementById(id).textContent.trim()),p=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)p[i]=bin.charCodeAt(i);""", "const p=wushanNet.take(id);")
    gl = replace_once(gl, "img.src='data:image/webp;base64,'+document.getElementById(id).textContent.trim();",
                      "wushanNet.image(img,id);")
    gl = replace_once(gl, "if(document.getElementById(id))await decode", "if(wushanNet.has(id))await decode")
    ride = replace_once(read("ride.js"), "routeImage.src='data:image/webp;base64,'+$('guideMap').textContent.trim();",
                        "wushanNet.image(routeImage,'guideMap');")
    main = replace_once(read("main.js"), "img.src=p.thumb;", "img.dataset.thumb=img.dataset.key=p.thumb;")
    main = replace_once(main, "function openPanel(isInfo){",
                        "function openPanel(isInfo){\n if(!isInfo)wushanNet.thumbnails();")
    main = replace_once(main, """if(!p.src){p.src='data:audio/mp4;base64,'+$('tune').textContent.trim();p.volume=.6}
 try{if(p.paused)await p.play();else p.pause()}catch(e){toast('当前浏览器无法播放 AAC 音频')}""",
                        "await wushanNet.music(p,$('sound'),toast);")
    # Terrain, contact geometry, shadows, lake planes, trees, cameras and markers.
    gl = replace_once(gl, "const packed=new Uint8Array(bytes,4+len);",
                      """let packed=new Uint8Array(bytes,4+len);
  if(id!=='districts'&&id!=='arenaLayer'&&!id.startsWith('site.')){
  if(id==='ground')packed=grade.split(groups,packed);
  if(id==='fine')packed=gatePlanters(groups,gateStones(groups,packed));
  if(id!=='blue')grade.elevate(id,groups,packed);
  packed=grade.detail.apply(id,groups,packed);
  if(id==='ground')planDistricts(groups,packed);
  packed=installFrontage(id,groups,packed);
  grade.buildings.retire(id,packed);
  }""")
    gl = replace_once(gl,"  let k=Math.floor(x/47), l=Math.floor(y/47);", """  const pivots=grade.detail.roots,treeCount=plants.byteLength/12,slot=i/12;
  if(pivots.length!==treeCount*4)throw Error('R74.4 forest mismatch');
  if(pivots[slot+3*treeCount]){
    x+=.001*pivots[slot];y+=.001*pivots[slot+treeCount];
    z=pivots[slot+2*treeCount]+.001*(pivots[slot+3*treeCount]-1);
  }else z+=grade.rise(x,y);
  if(grade.buildings.tree(x,y)){tile=null;continue}
  let k=Math.floor(x/47), l=Math.floor(y/47);""")
    gl = replace_once(gl,"r:g[11],first", "r:g[11],cut:g[12]||0,first")
    gl = replace_once(gl,"if(c.summer&&season!=c.summer||!bike&&!visible(c.center,c.r))continue;", """if(c.summer&&season!=c.summer||!bike&&!visible(c.center,c.r))continue;
       if(c.cut){
         const limit=c.r+c.cut*(compact&&moving?.76:1);
         if((c.center[0]-eye[0])**2+(c.center[1]-eye[1])**2+(c.center[2]-eye[2])**2>limit*limit)continue;
       }""")
    gl = replace_once(gl,"(l+.5)*47,11]", "(l+.5)*47,11+grade.rise(x,y)]")
    gl = replace_once(gl,"uniform float radius,clipNear,phase,time;", "uniform float radius,clipNear,phase,time,waterZ;")
    gl = replace_once(gl,"q.z=-1.10-w.z-eye.z;", "q.z=2.*waterZ-w.z-eye.z;")
    gl = replace_once(gl,"w.z<-.54", "w.z<waterZ+.01")
    gl = replace_once(gl,"ray.z=-1.10-eye.z-w.z;", "ray.z=2.*waterZ-eye.z-w.z;")
    gl = replace_once(gl,"-1.1-eye[2]", "2*waterZ-eye[2]")
    gl = replace_once(gl,"const uniforms={screen:", "const waterZ=grade.water(focus[0],focus[1])-.55;const uniforms={waterZ,screen:")
    gl = replace_once(gl, "bool lakeReflection=(k==3&&hasMirror==1&&pass==0);","bool lakeReflection=(k==3&&hasMirror==1&&pass==0&&abs(w.z-waterZ)<.3);")
    profile = replace_once(profile,"return rideTerrain.surface(x,y,land)",
        "const deck=grade.buildings.rideHeight(x,y);if(deck!=null)return deck;"
        "const z=rideTerrain.surface(x,y,land)+grade.rise(x,y);if(grade.zijing(x,y)!=null)return z;const road=grade.detail.support(x,y,z);return contacts?.surface(x,y,road)??road")
    profile = replace_once(profile,"return rideTerrain.clear(x,y,land)",
        "return onSolid(x,y,land)&&(grade.buildings.rideHeight(x,y)!=null||grade.zijing(x,y)!=null||contacts.bridges.height(x,y)!=null||rideTerrain.clear(x,y,land))")
    main = replace_once(main,"let inStudy=false;", "sites.forEach(grade.relocate);Object.values(study).forEach(grade.relocate);let inStudy=false;")
    main = replace_once(main,"renderer.land.height(...eyeAt())","rideSurface(...eyeAt().slice(0,2),renderer.land)")
    visits = replace_once(read("visits.js"),"let visit=null;", "for(const stop of visits)stop.slice(2).forEach(grade.relocate);let visit=null;")
    nav = replace_once(read("navigation.js"),"renderer.land.height(...eye)","rideSurface(eye[0],eye[1],renderer.land)")
    nav = replace_once(nav,"view[2]-.39","view[2]-grade.rise(...view)-.39")
    nav = replace_once(nav,"clamp(view[2]+u,-.38,160)", "clamp(view[2]+u,grade.rise(...view)-.38,160)")
    nav = replace_once(nav,"Math.max(view[2],-.39)","Math.max(view[2],grade.rise(...view)-.39)")
    ride = replace_once(ride,"$('rideCaption').textContent=c.label;", """$('rideCaption').textContent=c.label;
 const rise=c.lift-c.startZ;
 $('slope').textContent=(rise>=.05?'+':'')+(Math.abs(rise)<.05?0:rise).toFixed(1)+' m';""")
    ride = replace_once(ride, "cycle={x,y,yaw,spot", "cycle={startZ:rideSurface(x,y,renderer.land),x,y,yaw,spot")
    nav=replace_once(nav,"if(dialog.open||e.metaKey",'''if(dialog.open||$('settings').open||!$('landing').hidden||e.metaKey''')
    nav=replace_once(nav,"if(!rig){\n   if(e.key=='ArrowRight')",'''if(e.key.toLowerCase()==='h'&&!e.repeat){document.body.classList.toggle('clear');return}
 if(!rig){
   if(e.key=='ArrowRight')''')
    gl,ride,bike=ride_upgrade(gl,ride,read("bicycle.js"),replace_once)
    gl,bike=add_parking(gl,bike,replace_once)
    gl=campus_upgrade(gl,read,replace_once)
    shell=[3*row.get('shell',0) for row in json.loads((ROOT/'districts.json').read_text(encoding='utf-8'))["sites"].values()]
    gl=read("facades78.js")+'\n'+constant("shellCounts",shell)+'\n'+gl
    gl=replace_once(gl,'const cells=groups.map(g=>{','const cells=groups.map((g,index)=>{')
    gl=replace_once(gl,'first+=cell.n;return cell;', "if(id==='districts')cell.shell=shellCounts[index];first+=cell.n;return cell;")
    gl=replace_once(gl,'       if(m.level>=2){', '''       if(c.shell){
         if(u.fine!=null)gl.uniform1f(u.fine,0);
         gl.uniform3fv(u.origin,c.origin);gl.uniform3fv(u.unitMetres,c.unit);
         gl.drawArrays(gl.TRIANGLES,c.first,c.shell);
         if(u.fine!=null)gl.uniform1f(u.fine,1);
         const range=c.r+uniforms.facadeRange[1]+(pass===1?16:0);
         if((c.center[0]-eye[0])**2+(c.center[1]-eye[1])**2+(c.center[2]-eye[2])**2<=range*range)
           gl.drawArrays(gl.TRIANGLES,c.first+c.shell,c.n-c.shell);
         continue;
       }
       if(m.level>=2){''')
    gl=replace_once(gl,"  if(id==='pond')petalNormals(packed,groups);",
                    "  packed=openArenaGallery(id,groups,packed);\n  if(id==='pond')petalNormals(packed,groups);")
    gl=replace_once(gl," for(let [i,id]of ['ground'", " contacts=campusContacts(grade,await groundPromise);\n for(let [i,id]of ['ground'")
    gl=replace_once(gl,"  if(id==='pond')petalNormals(packed,groups);",
                    "  if(id!=='arenaLayer'&&!id.startsWith('site.'))contacts.bake(id,groups,packed);\n  if(id==='pond')petalNormals(packed,groups);")
    gl=replace_once(gl,"  nursery.set([x,y,z,t,r,", "  contacts.trunk(x,y,z,r,heights[t]*p.getUint8(i+10)/110);\n  nursery.set([x,y,z,t,r,")
    gl=replace_once(gl," const occlusion=ink.getImageData", " contacts.finish();\n const occlusion=ink.getImageData")
    gl=replace_once(gl,"const roll=cycle?.lean*.53||0;","const roll=view.roll||cycle?.lean*.53||0;")
    engine = "\n".join(read(name + ".js") for name in
                       ("decoder","nav","sun","sprigs","post","markers","petal","clock"))
    # The gym walk map shares the campus scope; strip its ESM exports and keep
    # its helpers inside a closure so they cannot collide with page names.
    arena_walk = "const WalkMap=(()=>{\n" + re.sub(
        r"^export\s+", "", read("arena/walk.mjs"), flags=re.M) + "\nreturn WalkMap})();\n"
    controls = "\n".join([profile, constant("roadSpawns", json.loads(read("roads.json"))),
                          constant("customize", config), constant("finds",json.loads(read("finds.json"))),constant("parkedStock",json.loads(read("parking.json"))),ride, visits, read("fleet.js"),read("saddle.js"),nav,read("bridges.js"),read("contact.js"),read("immersion.js"),arena_walk,read("arena-surface.js")])
    # The standalone editions embed compressed clips. The web editions request
    # only the selected shot and leave the album and the 3D data independent.
    manifest['films']={}
    for subject in ('spring','summer','autumn','winter','making'):
        movie=ROOT/'src'/('film-'+subject+'.mp4')
        data=movie.read_bytes()
        if mode in ('offline','portable'):
            manifest['films'][subject]={'inline':base64.b64encode(data).decode('ascii')}
        else:
            path='data/'+hashlib.sha256(data).hexdigest()[:24]+'.mp4'
            copyfile(movie,out/path)
            manifest['films'][subject]={'path':path}
    manifest["album"]={}
    for n in ('07','23','06','08','09','10','24','34'):
        image=ROOT/'src'/('leaf-'+n+'.webp')
        data=image.read_bytes()
        if mode in ('offline','portable'):
            manifest['album'][n]={'inline':base64.b64encode(data).decode('ascii')}
        else:
            path='data/'+hashlib.sha256(data).hexdigest()[:24]+'.webp'
            copyfile(image,out/path)
            manifest['album'][n]={'path':path}
    manifest["starts"] = [[p["id"],[p["name"],p["season"]]] for p in config["landmarks"]]
    manifest["defaultStart"] = config["start"]
    arena_client = (ROOT / "arena-client.js").read_text(encoding="utf-8").strip()
    script = "\n".join([
        constant("directManifest", manifest), read("share.js"), read("failure.js"), read("folio.js"), read("site-walk.js"), read("direct.js"),
        read("grade.js"), read("pavement.js"), read("relief.js"), read("steps.js"), read("lamps.js"), read("detail744.js"), read("preferences.js"), read("motor.js"), arena_client, "function runCampus(grade){", read("gate.js"), read("planters.js"), read("body.js"), bike, constant("reel", places), constant("arenaLightsData", json.loads((ROOT/"arena-lights.json").read_text(encoding="utf-8")) if (ROOT/"arena-lights.json").is_file() else []), engine, gl,
        replace_once(main,"/*CAMERAS*/",controls) + "\n" + read("arena-link.js"), "}",
        "try{wushanNet.init()}catch(error){wushanNet.fail({code:'render',error})}"
    ])
    if "</script" in script.lower() or "base64," in script:
        raise ValueError("请检查是否意外嵌入了资源或脚本结束标签")
    notice = (ROOT.parent / "LICENSE-MIT").read_text(encoding="utf-8")
    page = read("scene.html")
    page = page[:page.index('<div id="landing">')] + read("direct.html") + page[page.index("<!--PACK-->"):]
    # Subpath-safe external icons for Pages. Standalone editions have no
    # dependency on adjacent files, so their favicons are embedded.
    icons = []
    standalone = mode in ("portable", "offline")
    def head_asset(name, rel, mime, sizes=""):
        src = ROOT / "src" / ("site-icon.svg" if name=="favicon.svg" else name)
        if standalone:
            url = "data:"+mime+";base64,"+base64.b64encode(src.read_bytes()).decode()
        else:
            copyfile(src,out/name)
            icons.append(name)
            url="./"+name
        size = f' sizes="{sizes}"' if sizes else ""
        return f'<link rel="{rel}" type="{mime}"{size} href="{url}">'
    links = '<meta name="apple-mobile-web-app-title" content="五山来信">'
    if not standalone:
        links += head_asset("favicon.ico","icon","image/x-icon","16x16 32x32 48x48")
        links += head_asset("apple-touch-icon.png","apple-touch-icon","image/png","180x180")
        links += head_asset("site.webmanifest","manifest","application/manifest+json")
        for n in ("wushan-192.png","wushan-512.png"):
            copyfile(ROOT/"src"/n,out/n)
            icons.append(n)
    links += head_asset("favicon-32.png","icon","image/png","32x32")
    links += head_asset("favicon.svg","icon","image/svg+xml","any")
    manifest["icons"]=icons
    page = (page.replace('<!--FOLIO-->',read('folio.html'))
            .replace('<!--SMALLGATE-->',read('paifang.svg'))
            .replace('<!--SIGNATURE-->',read('wordmark.svg'))
            .replace("/*CSS*/",read("style.css")+read("ride.css")+read("immersion.css"))
            .replace("<!--RIDING-->",read("ride.html"))
            .replace("<!--PACK-->",f"<!-- Web client code\n{notice} -->")
            .replace("<title>",links+'<meta name="referrer" content="no-referrer"><title>'))
    page = replace_once(page, '<div id="trip">', '<div id="trip"><span id="ascent" title="与起点的相对高度"><span>相对起点</span><b id="slope">0.0 m</b></span>')
    page = replace_once(page, '<h3>制作与资料</h3>', '<h3>五山地形 · R74.4</h3><p>骑行仪表显示相对起点的高差。网页版沿用全校高程网格，并从 R74.4 导入局部坡脚、门前平台、台阶和路灯。远景和部分校园模型为轻量版本。地形参考 Copernicus DEM、GEDTM30 和校道资料，非现场测绘。</p><h3>制作与资料</h3>')
    page = replace_once(page,'<!--GATE-->',read('gate.svg'))
    page = replace_once(page,'<!--MARK-->',read('wordmark.svg'))
    page = replace_once(page,'<!--MAP-CUT-->',read('map-cut.svg'))
    page = replace_once(page,'<!--BLUE-CUT-->',read('blue-cut.svg'))
    ofl=(ROOT/'OFL-Iansui.txt').read_text(encoding='utf-8')
    page = page.replace('<!-- Web client code','<!-- 五山来信字形 · Iansui\n'+ofl+'-->\n<!-- Web client code')
    # The gym module keeps each file's own SPDX identifier. Some of its files
    # are GPL-3.0-only, so the page carries that licence next to the MIT one.
    three=(ROOT/'three-LICENSE.txt').read_text(encoding='utf-8')
    gpl=(ROOT.parent/'LICENSE').read_text(encoding='utf-8')
    page = page.replace('<!-- Web client code','<!-- 综合体育馆模块 · three.js MIT；模块内部分文件为 GPL-3.0-only\n'+three+'\n'+gpl+'-->\n<!-- Web client code')
    page = replace_once(page,'/*LETTER*/',read('letter.css')+read('folio.css'))
    # One copy of each cover image per build, also for the offline file.
    def cover(match):
        data=(ROOT/'src'/(match[1]+'.webp')).read_bytes()
        return "data:image/webp;base64,"+base64.b64encode(data).decode("ascii")
    page = re.sub(r'@@([a-z0-9-]+)@@',cover,page)
    # Insert the script last: the gym client carries its own markup, including
    # tags such as </header> that add_controls replaces in the page template.
    page = add_controls(page).replace("/*JS*/",script)
    if mode=="offline":
        page=re.sub(r'<a id="download"[^>]*>[^<]*</a>',"",page)
    if mode=='github':
        # The original ?v= link remains a permalink to the archived playable build.
        oldLink="""(()=>{
 const pageURL=new URL(location.href),version=pageURL.searchParams.get('v');
 if(!version||!(/^[0-9a-f]{7,40}$/i).test(version))return;
 pageURL.searchParams.delete('v');
 if(version.toLowerCase()==='b150ec5'){
   const archive=new URL('./archive/b150ec5/',pageURL);
   archive.search=pageURL.search;archive.hash=pageURL.hash;
   location.replace(archive.href);return;
 }
 try{history.replaceState(history.state,'',pageURL.pathname+pageURL.search+pageURL.hash)}catch{}
})();
"""
        page=replace_once(page,'<script>'+script,'<script>'+oldLink+script)
        script=oldLink+script
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    policy = (f"default-src 'none'; script-src 'sha256-{digest}'; style-src 'unsafe-inline'; "
              f"connect-src 'self' {' '.join(sources)}; img-src 'self' data: blob:; media-src 'self' blob:; manifest-src 'self'; "
              "frame-ancestors 'self'; base-uri 'none'; form-action 'none';")
    (out / "index.html").write_bytes(page.encode())
    (out / "policy.txt").write_text(policy + "\n",encoding="utf-8")
    (out / "manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    print(out, len(page.encode()), "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit",default=DEFAULT_COMMIT)
    parser.add_argument("--repo",default=REPO)
    parser.add_argument("--mode", choices=["github","portable","static","offline"],default="github")
    args = parser.parse_args()
    build_online(args.commit,args.repo,args.mode)
