# 十五号楼 · LS-013

独立外观候选，尚未装入整校工程或游戏。依据手持录像《珠江路（自东始往返）》02:17、02:35 和 04:55–04:59 的东西入口、圆牌、北侧窗格及坡差建模。参照 R74.4 的楼体方向与轮廓，主体约 36.16 × 13.225 米。四层按每层 3.58 米估算，南侧及屋面细部为推定。树木、铺地和背景仅用于展示。无室内、行人或原片贴图。

## 后台复建

在本目录执行，使用 Blender 5.2.2，保留同仓的 [几何工具](../house14/geometry.py)。选择新的输出目录，脚本拒绝覆盖已有结果。第二步和第三步的取件路径请指向 [site_patch](../../tools/site_patch/README.md) 提取的 LS-013 原样副本，参照范围 26 米。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out --before /path/to/take/site.blend
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P verify.py -- out --site /path/to/take/site.blend --render
```

只看候选时跳过第二步，并在第三步去掉 `--site` 及其路径。省略 `--render` 可只复核几何。支持 OptiX 的机器可在第三步末尾加 `--optix`。前后对比使用相同的 Overview 日照和机位，另有西门 side 与东门 east。所有生成物仅供本地检查。

## 装配限制

[装配记录](assembly.json) 保存原三件的标识、变换和候选集合。保留原件，候选只供副本中互斥比对，不装载 SITE 和 CAM。根节点已在校园坐标，东门槛高程约 4.214 米，西门槛约 2.474 米。

[检查记录](receipt.json) 分列原样取件审计、独立入口净空和两侧慢行带采样。旧水平散水在西门前高出新门槛约 1.147 米。共用台基、散水、南北旧门阶及防滑刻边均受保护，未裁切或删除。装入整校前须另行解决衔接并复验通行，当前检查不能代替整校巡游。

代码遵循 GPL-3.0-only。底图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。原始录像不随源码分发。
