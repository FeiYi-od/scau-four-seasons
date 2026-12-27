# 华山 11–13 栋分区重建

`east`、`west`、`court` 和 `gallery` 共同生成东门、西院、11–12 栋之间的车棚和 12–13 栋连廊。坐标以米计，游戏 X 向东、Y 向上、Z 向南。西院的低坪、平台、上院分别为 −1.74、−0.54、0.66 米，两段各 8 级。照片遮挡处的尺寸和停车数量为估算。

## 重建分区

从仓库根目录运行。需有下列源提交的 Git 对象，并把 `OUT` 设为仓库外尚不存在的绝对目录。复验使用 Python 3.10.11、NumPy 2.2.6 和 Node.js 24.19.0。只在新副本内初始化空树冠表，避免重复套用已经装配的高程。

源文件在仓库里采用 LF。原始装配按字节记录输入，`east.py` 当时使用 CRLF，部分脚本末尾多一个空行。以下命令在副本中恢复这两处格式，并核验全部 13 份输入。

```bash
set -euo pipefail
: "${OUT:?Set OUT to a new absolute path outside the repository}"
base=4f1dcb60c2ae997015feffea4f67cb4fbedb401a
mkdir "$OUT"
mkdir "$OUT/base" "$OUT/tmp"
export TMPDIR="$OUT/tmp" TEMP="$OUT/tmp" TMP="$OUT/tmp"
git archive "$base" engine tools/gamekit | tar -xf - -C "$OUT/base"
python -IB -X utf8 - "$OUT/base" <<'PY'
from hashlib import sha256
from pathlib import Path
import sys

root = Path(sys.argv[1])
folder = Path("engine/scripts/inspection/hs1113")
dest = root / folder
dest.mkdir()
names = ("arc.py blocks.mjs court.py draws.py east.py gallery.py install.py "
         "layers.py relevel.py scene.py seam.py survey.py west.py").split()
bundle = sha256()
for name in names:
    data = (folder / name).read_bytes().replace(b"\r\n", b"\n")
    if name not in ("court.py", "west.py"):
        data += b"\n"
    if name == "east.py":
        data = data.replace(b"\n", b"\r\n")
    bundle.update(name.encode() + b"\0" + sha256(data).digest())
    (dest / name).write_bytes(data)
if bundle.hexdigest() != "32f98aa8c2721c1525b3ba232d062878d8db79e82c08b133cd5498735d52a31e":
    raise SystemExit("The original recipe has changed")
(root / "engine/src/adapters/huashanCrowns.json").write_bytes(b'{"schema":1,"groups":[]}\n')
PY
npm --prefix "$OUT/base/engine" ci --ignore-scripts --no-audit --no-fund --cache "$OUT/npm"
(
  cd "$OUT/base/engine"
  python -IB -X utf8 scripts/inspection/hs1113/install.py \
    "$OUT/regional" --parts east west court gallery
)
python -IB -X utf8 - "$OUT/regional" <<'PY'
from hashlib import sha256
import json
from pathlib import Path
import sys

stage = Path(sys.argv[1])
receipt = (stage / "receipt.json").read_bytes()
if sha256(receipt).hexdigest() != "37954169bfd8827707092bf845330b64745be86ace59acc4418cbf9d14e8fec5":
    raise SystemExit("Unexpected regional receipt")
files = json.loads(receipt)["files"]
for name, spec in files.items():
    if sha256((stage / name).read_bytes()).hexdigest() != spec["sha256"]:
        raise SystemExit(name)
print(len(files), "regional files checked")
PY
```

## 与整校地图的边界

`regional/receipt.json` 记录输入、移除的三角面、支撑、树木、停车位和 35 个分区文件。9 份 GLB、配套来源页与 2 个索引，以及 `cover`、`hs17`、`hsreal`、`sitefit` 四份地表文件可直接按摘要比对。

这一步只复现分区装配。整校另行衔接了 `relief.bin.gz`、图层索引、湖边道路、传送点、停车和步行路线。请保留整校的 `atlas.json`、`corridors.json`、`locations.json`、`parking.json` 和 `campus.hsroads.json`。分区目录不能直接覆盖当前游戏。整校复验见[地图装配说明](../../../docs/map-assembly.md)。
