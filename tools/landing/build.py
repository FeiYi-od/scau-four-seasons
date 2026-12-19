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
    body = body.replace("补一处细节，或用模型做自己的作品。", "给项目点个 Star，或补上你熟悉的一角。")
    body = body.replace("普通</button>", "自动</button>").replace("精细</button>", "清晰</button>")
    body = body.replace("正在准备校园", "《五山来信》存档").replace("离线版约 39 MB", "离线版 62 MiB")
    body = body.replace("鸟瞰全校，点选地标", "选择地标，规划路线")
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
#repository{font-weight:600}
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
