# SPDX-License-Identifier: MIT
"""Extract the original front page only. Neither client nor model data is embedded."""
import argparse
import base64
from hashlib import sha256
from pathlib import Path
import re
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web/source/web"
SRC = WEB / "src"


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def between(text, start, end):
    i = text.index(start)
    return text[i:text.index(end, i+len(start))]


def landing(out):
    if out.exists() and any(out.iterdir()):
        raise ValueError("Choose a new or empty staging directory")
    assets = out / "home"
    assets.mkdir(parents=True)
    # Use the same source cuts, raster files, wordmark and font attribution
    # as the public archive. The cover is useful even without WebGL.
    body = read("direct.html").split("<style>", 1)[0]
    body = body.replace(between(body, '  <section class="loadingState"', " </div>\n <!--FOLIO-->"), "")
    cuts = {"FOLIO":"folio.html", "QUALITY":"quality.html", "SMALLGATE":"paifang.svg",
            "MARK":"wordmark.svg", "MAP-CUT":"map-cut.svg", "BLUE-CUT":"blue-cut.svg"}
    for placeholder, name in cuts.items():
        body = body.replace("<!--"+placeholder+"-->", read(name))
    body = body.replace("骑行漫游<small", "进入游戏<small").replace("从行政楼出发", "从体育馆广场出发")
    body = body.replace("GitHub 共建，打开项目仓库", "在 GitHub 上给项目点 Star 或参与共建，打开仓库")
    guide = "https://github.com/KevinYoung-Kw/scau-four-seasons/tree/main/game"
    link = f'href="{guide}" target="_blank" rel="noopener noreferrer"'
    body = body.replace("GitHub 共建<svg", "<span>GitHub </span>共建<svg")
    body = body.replace("<p>补一处细节，或用模型做自己的作品。</p>",
                        '<p>给项目点个 Star</p><a id="gameGuide" '+link+
                        ' aria-label="五山引擎玩法开发指南（新标签页）">玩法开发<span aria-hidden="true">↗</span></a>')
    journal = """<h3>在广场加一张能坐的长椅</h3>
   <p>用一个 JSON 把长椅、手机导航和坐下的动作连起来。你可以在自己的 GitHub Pages 试玩，也可以提 PR，由维护者合入、复测后发布到这里。无需官网部署权限。</p>
   <a id="journalGameGuide" """ + link + """>跟着示例开发玩法 ↗</a>
   """
    body = body.replace("<h3>还缺你熟悉的那一角</h3>", journal+"<h3>还缺你熟悉的那一角</h3>")
    if body.count(guide) != 2:
        raise ValueError("Check both links to the engine author guide")
    body = body.replace("普通</button>", "自动</button>").replace("精细</button>", "清晰</button>")
    body = body.replace("正在准备校园", "《五山来信》存档").replace("离线版约 39 MB", "离线版 62 MiB")
    body = body.replace("鸟瞰全校，点选地标", "选择地标，规划路线")
    # Keep the original illustrated buttons at their full width, even on phones.
    footer = '  <div class="colophon">'
    if body.count(footer) != 1:
        raise ValueError("Check the cover's season controls")
    departure = """  <div class="departure">
   <a id="explore" href="./explore.html">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 10c0 5-5 9-8 12-3-3-8-7-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.9"/></svg>
    选起点
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 10h15m-6-6 6 6-6 6"/></svg>
   </a>
  </div>
"""
    body = body.replace(footer, departure+footer)
    files = {name+".webp" for name in re.findall(r"@@([a-z0-9-]+)@@", body)}
    files.update("leaf-"+str(i).zfill(2)+".webp" for i in (6,7,8,9,10,23,24,34))
    files.update("film-"+season+".mp4" for season in ("spring","summer","autumn","winter","making"))
    for f in sorted(files):
        copyfile(SRC / f, assets / f)
        body = body.replace("@@"+f.split(".")[0]+"@@", "./home/"+f)
    if "@@" in body or "<!--" in body:
        raise ValueError("Unresolved cover placeholder")
    # Use only the original album, swipe handling, short films and journal.
    js = read("direct.js")
    album = read("folio.js").replace("const file=directManifest.album[pages[i][1+j*2]];\n    return file.path||('data:image/webp;base64'+','+file.inline);",
                                      "return './home/leaf-'+pages[i][1+j*2]+'.webp';")
    behaviour = between(js, "  const byId=id=>document.getElementById(id);", "  let startId=")
    behaviour += between(js, "    const journal=byId('journal')", "    const names=new Map")
    behaviour += between(js, "    const shots=Array.from(byId('scenery')", "    const copyButton=")
    behaviour += between(js, "    const motion=matchMedia", "    function movieSource(")
    behaviour += "    const movieSource=key=>'./home/film-'+key+'.mp4';\n"
    behaviour += between(js, "    function playback(", "    function replaceHash(").replace("failure||starting", "starting")
    behaviour += (Path(__file__).with_name("entry.js")).read_text(encoding="utf-8")
    behaviour += between(js, "    if(location.hash==='#album')", "    status.textContent=directManifest")
    if any(term in behaviour+album for term in ("directManifest", "gameData", "eval(", "failure||")):
        raise ValueError("The original home controller changed")
    script = "'use strict';\n"+album+"\n"+behaviour
    base = read("style.css").splitlines()
    css = "\n".join(base[:8])+"\n"+read("letter.css")+"\n"+read("folio.css")+"""
[hidden]{display:none!important}
a{color:inherit}
#tiers{display:flex;align-items:center;gap:4px}
#tiers button{min-height:44px;min-width:70px;border-radius:9px;font-size:14px}
#tiers [aria-pressed=true]{background:var(--paper);color:var(--ink)}
.brandSymbols{position:absolute}
#beforePrefs .slip{padding-top:12px}
#prepare{font-size:12px}
.sheet{padding-block-end:clamp(6px,7dvh - 22px,100px)}
.departure{display:flex;align-items:center;gap:14px}
.departure::before,.departure::after{content:"";height:1px;flex:1;background:#ffffff50}
#explore{display:inline-flex;align-items:center;min-height:44px;gap:7px;color:#ffe4af;text-decoration:none;font-size:clamp(14px,1.08vw,19px);font-weight:600;letter-spacing:.12em;text-shadow:0 1px 6px #0d1d24}
#explore:hover,#explore:focus-visible{color:var(--paper);text-decoration:underline;text-underline-offset:5px}
.colophon{border-top:0;padding-block-start:clamp(2px,2.2dvh - 22px,10px)}
@media(orientation:portrait),(max-width:710px) and (min-height:530px){.sheet{padding-block-end:clamp(4px,3dvh - 22px,22px)}}
@media(orientation:landscape) and (max-height:570px){.sheet{padding-block-end:3px}.colophon{padding-block-start:0}}
#repository{font-weight:600}
#repository span{margin-right:-.28em}
#gameGuide{display:inline-flex;min-height:44px;gap:5px;align-items:center;position:relative;font-size:15px;font-weight:550;text-decoration:none;white-space:nowrap;padding-inline-start:17px}
#gameGuide::before{position:absolute;inset-inline-start:0;width:1px;height:15px;content:"";background:#fffffe59}
#gameGuide span{font:16px/1 system-ui}
#gameGuide:hover{text-decoration:underline;text-underline-offset:5px}
@media(max-width:1000px){.join p{display:none}#gameGuide{font-size:14px;padding-inline-start:12px}.join{gap:12px}}
@media(max-width:520px){#repository span,#repository svg:last-child,#gameGuide span{display:none}#gameGuide{font-size:13px;padding-inline-start:9px}.join{gap:9px}}
@media(max-width:375px){#gameGuide{padding-inline-start:6px}.join{gap:6px}#repository{gap:4px}.colophon{gap:4px}}
@media(max-width:340px){#postcards button{min-width:31px}#postcards{gap:2px}}
"""
    mark = between(read("scene.html"), "<!-- Official GitHub mark", '<div id="scene">')
    front = """<!-- SPDX-License-Identifier: MIT -->
<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#172523"><meta name="referrer" content="no-referrer">
<meta name="description" content="用 Blender 重建华南农业大学五山校区。翻阅四季影集，加入 GitHub 共建，或进入游历五山自由漫游。">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src HASHES; img-src 'self' data:; media-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'">
<title>五山来信 · 华南农业大学四季校园与游历五山</title>
<link rel="icon" href="./favicon.svg"><link rel="apple-touch-icon" href="./apple-touch-icon.png">
<link rel="manifest" href="./site.webmanifest">
"""
    redirect = """function followCampusLink(){
  const h=location.hash;
  if(/^#[a-z0-9_.-]{1,64}$/i.test(h)&&h!=='#album')location.replace('./play.html'+h);
}
followCampusLink();
window.addEventListener('hashchange',followCampusLink);"""
    def digest(s):
        return "'sha256-"+base64.b64encode(sha256(s.encode()).digest()).decode()+"'"
    front = front.replace("HASHES", digest(redirect)+" "+digest(script))
    license_text = (WEB / "OFL-Iansui.txt").read_text(encoding="utf-8")
    license_text += "\n"+(WEB.parent / "LICENSE-MIT").read_text(encoding="utf-8")
    output = (front+"<script>"+redirect+"</script>\n<style>"+css+"</style></head><body>\n"+
              mark+body+"<script>"+script+"</script>\n<!--\n"+license_text+"\n--></body></html>\n")
    (out / "index.html").write_text(output, encoding="utf-8")
    print("Cover:", len(output.encode()), "bytes and", len(files), "unchanged media files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    landing(parser.parse_args().out)
