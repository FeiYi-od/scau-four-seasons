# 航空分队 · 机体来源与再构建

直-20、UH-1H、F-16C 的原始模型、建模程序和仪表底图来自 FeiYi-od 的[《飞越五山》PR #75](https://github.com/KevinYoung-Kw/scau-wushan/pull/75)。固定版本为 [1780737e](https://github.com/FeiYi-od/scau-four-seasons/tree/1780737e42964f1e3f78a663d54fb1616080bb72/models/wushan-flight)，保留 GPL-3.0-only 许可。随本版源码附 aircraft/COPYING、原始导出程序 export.py、validate.py、modeling 和 MODELS.md。对应原始照片参考链接见 MODELS.md。未引入其飞行原型、声音、驾驶员或游戏运行代码。

2026-12-27 兵棋适配公开改动如下。使用原程序从 Blender 生成 GLB。在 bakeAircraft.cjs 中转换到米制 Y 向上坐标，保留外形、涂装、机身细节和直升机主尾桨轴心。去除内舱细节，材质压至顶点，生成双档细节并量化为 .air。衍生机体和转换脚本按 GPL-3.0-only 提供。许可证全文见 aircraft/COPYING。

重建时将 aircraft 复制到独立工作目录 AIR。在该目录用 Blender 后台执行 export.py。本版验证用 Blender 5.3.1。按原说明在 AIR/build 生成并校验三个 GLB。AIR/node_modules 提供 pngjs 7，ENGINE/node_modules 提供 three 0.187 与 meshoptimizer 1.0.1。执行 node bakeAircraft.cjs AIR ENGINE OUTPUT，OUTPUT 使用新的空目录。把输出的三个 .air 放入兵棋 assets/ 后构建。最终选装文件与随包源码配套提供。
