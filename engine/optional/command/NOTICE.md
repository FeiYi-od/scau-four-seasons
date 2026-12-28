# 五山兵棋 · 素材来源与署名

选装玩法作者为 Qiongkura。以下列出应用包内的数据、声音与图形来源。各项素材保留原许可，宿主的许可与署名随发行版一并保留。

## 校园与地图

- 校园模型、车辆、场馆、地表和场景数据来自 [KevinYoung-Kw/scau-wushan](https://github.com/KevinYoung-Kw/scau-wushan) 及《游历五山》贡献者。兵棋将校园地形和通行信息烘焙为 `campus.dat`、`path.bin`、`foot-campus.bin`，用校园俯视图 `radar.webp` 显示战场。原作与衍生数据保留校园项目的 [GPL 许可](../../../LICENSE) 和宿主发行版 `NOTICE.txt` 所列署名。
- 原始地理数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，采用 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。
- 步兵寻路数据使用 Isaac Mason 的 [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) 0.44.0（MIT）和 [Recast Navigation](https://github.com/recastnavigation/recastnavigation)（zlib）离线生成。参数和生成过程见 [INFANTRY.md](INFANTRY.md)。

## 飞机与近景

- 直-20、UH-1H、F-16C 来自 FeiYi-od 的[《飞越五山》](https://github.com/FeiYi-od/scau-four-seasons/tree/1780737e42964f1e3f78a663d54fb1616080bb72/models/wushan-flight)。兵棋去除机舱细节，调整坐标、材质与旋翼轴心，生成分级网格。模型及转换程序按 GPL-3.0-only 提供，见 [许可证全文](aircraft/COPYING)、[模型原始说明](aircraft/MODELS.md)、[构建及改动记录](AIRCRAFT.md) 和 [转换脚本](bakeAircraft.cjs)。
- 车辆环境反射使用 Andreas Mischok 的 [Park Parking](https://polyhaven.com/a/park_parking) HDRI。道路使用 Charlotte Baglioni 摄影、Dario Barresi 处理的 [Asphalt 01](https://polyhaven.com/a/asphalt_01)，通道转换见 [ASPHALT.md](ASPHALT.md)。两项均由 Poly Haven 按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。
- 树木使用 Daniel Greenheck 的 [EZ-Tree](https://github.com/dgreenheck/ez-tree) 1.1.0 离线生成，许可全文及处理方式见 [GROVE.md](GROVE.md)。叶片图集和季节着色沿用校园场景。
- 墙面碎片使用 [three-pinata](https://github.com/dgreenheck/three-pinata) 2.0.1 和 [Three.js](https://github.com/mrdoob/three.js) 0.187.0 离线切割，详见 [FRAGMENTS.md](FRAGMENTS.md)。运行时复用宿主的 Three.js 和 HDRLoader，沿用宿主的第三方软件许可说明。

## 音效

`assets/sfx/` 的炮声、爆炸、枪声和直升机旋翼声由程序合成并编码为 Ogg。播放时由 `src/fieldAudio.js` 和 `src/audio.js` 根据事件、距离和镜头方位调整音量、滤波与声像。
