# 十五号楼 · LS-013

依据手持录像《珠江路（自东始往返）》02:17、02:35 和 04:55–04:59 的东西入口、圆牌、北侧窗格及坡差建模。主体约 36.16 × 13.225 米。四层按每层 3.58 米估算，南侧与屋面细部为推定。模型只表现外观，门扇保持关闭，无室内、行人或原片贴图。

## 在真实地形副本中复建

使用 Blender 5.2.2，在本目录执行。保留同仓 [几何工具](../house14/geometry.py)。各输出目录应为新路径。按 [site_patch 取件说明](../../tools/site_patch/README.md) 从 R74.4 的「00 · R74.4 五山地形巡看」中选取 [装配记录](assembly.json) 中 original 的三个对象，邻域为 26 米。原样取件单独审计，保留原件。下列命令中 take/site.blend 指这份取件。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P fit.py -- take/site.blend out/candidate.blend fit
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P preview_fit.py -- take/site.blend out/candidate.blend fit/fitted.blend views
```

第二步写出 fit/fitted.blend，重新打开后双向检查门前高差、净空、窗台与散水，在 fit/result.json 保存结果。取件工具默认把邻域参照锁定并从渲染中隐藏，第三步会在内存中打开显示、赋予不同用途的地面示意色。before-west 与 west 采用同一西门机位，对照新楼直接叠放和按地形适配之后的效果。east 和 overview 检查东门与北立面。支持 OptiX 时在第三步末尾加 `--optix`。如本地已从同一版抽出「LS-013 · 实际植被」集合，可用 `--trees /path/to/LS-013-trees.blend` 恢复原树木。树木仅在预览时载入。

装配到 R74.4 整校工作副本时，直接在目标场景调用 `fit.install(scene, candidate_path)`，随后调用 `fit.verify(scene)`。两个函数均不写文件。只在新副本保存，不改母本。保留原位置与旋转，撤换原楼及相关附属件，仅对本楼旧的完整构件作互斥处理，范围、站点 ID 与复测见[偏差记录](../../docs/model-deviations/LS-013.md)和[检查数据](receipt.json)。未修改游戏端碰撞或发布资源。

## 独立外观比较

需要原楼与候选楼外观对照时，在第一步之后执行以下命令。这里的 SITE 使用独立示意地形，CAM 用于日照和机位。verify.py 报告原始参照的高差，接地修正后的检查以 fit.py 为准。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out --before take/site.blend
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P verify.py -- out --site take/site.blend --render
```

代码遵循 GPL-3.0-only。底图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。原始录像不随源码分发。
