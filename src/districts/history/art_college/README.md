# 艺术学院 · 二十四号楼

陈瑞球林满珍伉俪大楼，粤汉路东侧正门。历史建筑区编号 `LS-027`，游戏实体 `district.art24`。

从[正门](https://kevinyoung-kw.github.io/scau-wushan/play.html#district.art24.entry)进楼，穿过门厅到[一楼美术馆](https://kevinyoung-kw.github.io/scau-wushan/play.html#district.art24.gallery)，或从[西中庭](https://kevinyoung-kw.github.io/scau-wushan/play.html#district.art24.court)上楼到[三楼连廊](https://kevinyoung-kw.github.io/scau-wushan/play.html#district.art24.terrace)。

## 单独打开这栋楼

在仓库根目录用 Blender 5.2 执行下面的命令。将最后一个参数指向空的输出目录。

```sh
blender --factory-startup --disable-autoexec -b --python-exit-code 1 \
  -P src/districts/history/art_college/build_r2.py -- .wushan-run/art24
```

打开产物 `art_college_ls027_combined_v2.blend`，可以分别检查外壳和室内集合。立面与开间从 `geometry.py`、`params.py` 调整，室内从 `interior_geometry.py`、`interior_params.py` 调整。

游戏从 [campus.py](campus.py) 装配。美术库和装配脚本按照 [assembly-inputs.json](assembly-inputs.json) 的顺序核对六份输入，包含题字轮廓。仅编辑导出的 Blender 文件不会自动改变游戏。提交时请一并对照[地块装配、楼层依据与步行检查](../../../../engine/scripts/inspection/art24/README.md)。
