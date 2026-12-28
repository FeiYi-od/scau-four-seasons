# 五山兵棋 · 素材来源与复建索引

选装玩法 `wushan.command` 的作者为 Qiongkura。源码位于 `engine/optional/command/`。入口与打包工具遵循文件中保留的 MIT 声明，详见[引擎代码许可](../../LICENSE-MIT)和[引擎授权说明](../../LICENSING.md)。模型、地图、标识及第三方素材按各自的来源记录和许可处理。

[宿主构建器](../../scripts/mods.mjs) 通过 [package.mjs](package.mjs) 打包本目录的 `assets/` 和运行代码，并从 [模拟线程源码](src/engine13.worker.js) 构建线程脚本。[入口](entry.js) 复用宿主的场景和渲染器。选装版无需额外的 `campus.wfb` 或旧发行包。以下离线工具只用于重建单项数据，正常打包无需安装它们。

## 校园和地图

校园模型、道路、地形、树木和车辆来自 [《游历五山》贡献者](https://github.com/KevinYoung-Kw/scau-wushan#contributors)。原始网页脚本、建模脚本和场景数据的具体来源见[校园署名](../../content/campus/CREDITS.md)、[原始文件摘要](../../content/campus/upstream.json)、[MIT 许可](../../content/campus/LICENSE-MIT)和 [GPL-3.0-only 许可](../../content/campus/LICENSE)。请随宿主发行版保留 `NOTICE.txt` 中的署名。校徽、名称和标识归各自权利人。

原始地图与衍生数据库 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，遵循 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。宿主的校园署名还列有 Shi 等的 East Asian Buildings（CC BY 4.0）和 [Overture Maps](https://overturemaps.org/)。

- `assets/campus.dat` 是适配兵棋的全校碰撞与地形采样，`assets/radar.webp` 是校园俯视图。两者作为已有输入随选装包提供。场景、道路和建筑数据只用于游戏。
- `assets/path.bin` 和 `assets/foot-campus.bin` 从地表通行信息生成。步兵图使用 Isaac Mason 的 [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) 0.44.0（MIT）和 [Recast Navigation](https://github.com/recastnavigation/recastnavigation)（zlib）离线构建。路网与墙面修正表的复建顺序见 [INFANTRY.md](INFANTRY.md)。
- [俯瞰建筑](src/campusLODData.js)、[树木位置与通行数据](src/timberData.js)及[演习布景表](src/terrainSurvey.js)与当前校园采样配套。这里提供的是现有数据，下面的树形生成脚本只重建近景树形。

## 飞行器与近景画面

- 直-20、UH-1H 和 F-16C 来自 FeiYi-od 的[《飞越五山》固定版本 1780737e](https://github.com/FeiYi-od/scau-four-seasons/tree/1780737e42964f1e3f78a663d54fb1616080bb72/models/wushan-flight)。兵棋简化内舱、材质和网格，保留主旋翼和尾桨轴心。机体、原建模程序、自绘仪表图与转换程序按 GPL-3.0-only 提供。见 [COPYING](aircraft/COPYING)、[建模源码与参考图来源](aircraft/MODELS.md)、[转换程序](bakeAircraft.cjs)和[复建步骤](AIRCRAFT.md)。
- 车辆环境反射使用 Andreas Mischok 的 [Park Parking](https://polyhaven.com/a/park_parking)。路面使用 Charlotte Baglioni 摄影、Dario Barresi 处理的 [Asphalt 01](https://polyhaven.com/a/asphalt_01)。两者由 Poly Haven 以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。见[下载规格和通道转换](ASPHALT.md)。
- 树形使用 Daniel Greenheck 的 [EZ-Tree 1.1.0](https://github.com/dgreenheck/ez-tree) 离线生成。叶片图集和季节着色复用宿主场景。见[树形生成及许可](GROVE.md)。
- 墙面碎片由 Daniel Greenheck 的 [three-pinata 2.0.1](https://github.com/dgreenheck/three-pinata) 和 [Three.js 0.187.0](https://github.com/mrdoob/three.js) 离线切割。见[碎片生成及许可](FRAGMENTS.md)。运行时使用宿主的 Three.js 和 HDRLoader。

## 合成音效

[bake-sfx.mjs](bake-sfx.mjs) 用固定种子生成单声道噪声和脉冲，交给带 libvorbis 编码器的 FFmpeg 输出四个 Ogg 文件。枪声、炮声、爆炸与旋翼声由 [fieldAudio.js](src/fieldAudio.js) 和 [audio.js](src/audio.js) 按事件与镜头位置播放。

脚本会覆盖**脚本所在目录**下的同名音效。复建时请在 PowerShell 7 中把 `$commandRoot` 设为本模块的绝对路径，再进入仓库外新建的空目录，只运行副本。需要 Node.js 24 和 FFmpeg。若 FFmpeg 不在搜索路径中，可将其可执行文件路径作为脚本的第一个参数。

```powershell
New-Item -ItemType Directory -Path ./assets/sfx -Force | Out-Null
Copy-Item -LiteralPath "$commandRoot/bake-sfx.mjs" -Destination ./bake-sfx.mjs
node ./bake-sfx.mjs
if ($LASTEXITCODE) { throw '音效编码失败' }
```

输出为 `gunshot.ogg`、`cannon.ogg`、`explosion.ogg` 和 `heli.ogg`，采样率 44,100 Hz。比较时可核对采样率、声道和解码后的声音。Ogg 封装与编码器版本可能导致文件摘要不同。

## EZ-Tree 与 three-pinata 的 MIT 声明

本段沿用两项工具附带的许可文本，以便宿主合并 `NOTICE.txt` 时保留署名。Three.js 的许可全文也随宿主发行。

MIT License

@dgreenheck/ez-tree 1.1.0
Copyright (c) 2024 Daniel Greenheck

@dgreenheck/three-pinata 2.0.1
Copyright (c) 2023 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
