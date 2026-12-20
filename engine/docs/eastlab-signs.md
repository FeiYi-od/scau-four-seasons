# 东区实验楼的静态标识

[标识页](../content/authoring/signs/index.json)和[东实楼体构件页](r79-blender.md)同源，调查编号 TS-006，宿主 205381523。按游戏世界坐标读取每个标签的包围盒，单位米。标识只用于显示和追溯，不参与碰撞。

例如，读出电梯口的 423 指引与走廊门牌，分别回查源对象。

```sh
python3 - <<'PY'
import gzip, json
from pathlib import Path
page = json.loads(gzip.decompress(Path("content/authoring/signs/taishan-eastlab-signs.json.gz").read_bytes()))
for group in page["objects"]:
    for label in group["labels"]:
        if label["text"] == "423":
            print(group["id"], label["id"], label["name"], label["sourceId"], label["bounds"])
PY
```

项目保留 R79 装配场景中楼体的 224 个 FONT 和静态主梯的 69 个 FONT 的来源计数。这次选入 79 个文字对象，覆盖入口题名、三阶接驳坡、转角、六层候梯厅、四层走向、423 廊侧门牌、讲台和第 21 席。未加载动态电梯副本。键帽、屏幕两种状态、桌面笔记、封闭轿厢内的文字共 214 件留在原件。

## 重建和复测

先按[原始面包说明](r79-blender.md)用 `r79_blender_lab.py` 提取同源楼体与主梯。以下命令在 `engine/` 目录执行，`LAB` 为含 `taishan-eastlab.bin` 和 `taishan-eastlab-lift.bin` 的目录。使用 Blender 5.2.2，几何检查用 Python 3.11 以上和 NumPy，末项回归只需标准库。

```sh
blender --factory-startup --disable-autoexec --background --python-exit-code 1 \
  --python scripts/inspection/eastlab/signs.py -- "$R79_BLEND" --out "$LAB"
python3 scripts/inspection/eastlab/check_signs.py "$LAB" --check-page content/authoring/signs
python3 tests/eastlab_signs_test.py -v
```

重建查询页时将 `--check-page` 改为 `--page`。脚本校验 R79 源摘要，只链接楼体和静态主梯两组集合，校验 Noto Sans CJK SC Medium、DejaVu Sans Mono Book、Iansui Regular 三份内嵌字体的 Unicode 字符映射。输出不含字体文件。复用字体及字形应保留原工程署名和许可。

- `taishan-eastlab-signs.bin` 与 `.json` 对接 `model.py` 的 `raw()`。选中的 72,240 个源三角面只保留朝外正面，共 17,714 面、12 批、13 种原始材质。各批对应一组世界包围盒和独立拾取 ID。只看文字背面或斜面时不会显示原始厚度。
- 每批 `labels[]` 保存原文、字体、原名、材质、包围盒和面段。查询页的 `label.id` 属于标识包，`sourceId` 由楼体或电梯包名和源对象名导出。`start` 是标识二进制包内的全局起始面号。压缩索引的包围盒取整到毫米，面号对应原始标识包。
- 5 个楼梯转角牌的文字在原件里宽约 1.14 至 1.16 米，底板仅 0.795 米。保留斜杠与中心点，将左右数字向内平移，总宽 0.64 米。原文字串和字形不变。每条调整记在 `layout`。
- 每个文字三角形以重心沿字面法线检查前后 50 毫米内的静态宿主。局部量化步长为 0.001 毫米时，实测所有面到宿主的间隙为 1.015 至 39.420 毫米，无反转和退化。可用 `--sign-scale 100000` 对照 0.01 毫米步长，白板笔尖有一个面积仅约 0.00005 平方毫米的三角面反转。此检查只覆盖原始宿主与字面，地形或场景修改后需要复测。
