# 怎样拿到五山校园，接着做自己的版本

[最新正式版](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/latest) · [在线逛校园](https://wushan.kw-aigc.cn/) · [下载启动脚本](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.2.7/wushan.py) · [追踪源码](../src/campus/build_models.py) · [共建步骤](../CONTRIBUTING.md)

**整校底本是 R74.4，四区立面更新到 R78。** 先用下面的启动器生成整校。要把试装构件加进 Blender，接着按 [R78 装配说明](../src/districts/facade78/README.md) 另存副本。网页版直接包含这些外景的轻量网格。 GitHub 的「Download ZIP」提供仓库文件，几 GB 的整校底本和骑行镜头单独保存在 Releases。下面的脚本能按需下载、校验和组装。

| 我手里有什么 | 能做什么 | 还需要什么 |
| --- | --- | --- |
| Blender | 用来建模、编辑和渲染的软件 | 打开一份 `.blend` 工程，或让脚本创建它 |
| 一份 `.blend` | 直接改这份工程里的模型、材质、灯光和镜头 | 其他分场、建模程序、网页玩法要单独取 |
| Python 脚本 `.py` | 按规则生成几何、安放物体、组装场景和检查结果 | 生成模型要安装 Blender。整校还要已有的地形输入、四季模型和素材 |
| 网页离线包 | 解压后打开 HTML，即可看地图、换季和骑行 | 改玩法请用仓库 `web/` 里的网页源码，改高精度模型请用 Blender |

## 从哪里开始

**想先玩一玩，或拿现成工具做游戏**　[下载游戏工具包](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.2.7/Wushan-Tools.zip)，解压后双击《湖心》调日照，或在《下课之后》里从紫荆桥选一条路。两个示例都可以离线打开，无需安装 Blender。可单独复用[网页渲染算子](../tools/wushan-render/USAGE.md)和[HTML 打包器](../tools/html-pack/USAGE.md)。

**想用最少文件试建模**　[下载独立建模示例](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.2.7/Wushan-Examples.zip)。解压后在含启动脚本的文件夹运行 `python3 wushan.py examples --checkout .`。安装好 Python 和 Blender 后可断网生成 13 份工程，包括单车模型和双车组合。此包只提供示例。

**直接看或改一个模型**　装好 [Blender](https://www.blender.org/download/)，下载[五号楼分层模型](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.0.0/Demo-five-layers.blend)、[综合体育馆](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.0.0/Demo-arena.blend)或[小蓝与小黄](../models/)。单体示例与整校近景的范围不同。

**用一个文件启动**　把 [wushan.py](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.2.7/wushan.py) 保存到新文件夹。首次运行需联网。在该文件夹打开终端，按目的选择一行。测试环境是 Python 3.13 和 Blender 5.2.2 LTS。Windows 可用 `py -3.13` 代替 `python3`，找不到 Blender 时在命令末尾加 `--blender "可执行文件的完整路径"`。发布的启动器按对应版本固定源码与网页快照；要构建当前仓库的网页源码，请用仓库里的 `wushan.py`，见下文“只更新网页时”。

| 我想做什么 | 命令 | 去哪里找结果 |
| --- | --- | --- |
| 先从零生成几辆车、桥和建筑示例 | `python3 wushan.py examples` | `examples/` 和 `Wushan-parts/`，不用下载整校底本 |
| 编辑最新整校和 19 处地标 | `python3 wushan.py campus --install` | `Wushan/Wushan-R74.4.blend` 和 `Wushan-parts/Wushan-Landmarks.blend` |
| 取回已有的 18 份独立工程 | `python3 wushan.py download` | `base/`、`R69/`、`models/`，不启动 Blender |
| 检查上述工程是否少件或损坏 | `python3 wushan.py check` | 逐件列出校验结果，离线可用 |
| 单独修改网页版 | 在仓库改 `web/source/web/` 后运行 `python3 web/pack.py`；或运行 `python3 wushan.py web --checkout . --out Wushan-web` | 仓库 `web/publish/`、`web/delivery/`；用启动器时在输出目录的 `web/` |
| 一次取齐本版已接入的项目 | `python3 wushan.py all --install` | 上述全部内容，建议在新的输出目录执行 |
| 在本地复查整套结果 | `python3 wushan.py verify` | 对照下载清单、构建时记录的文件摘要及 193 份参考数据 |

默认输出到当前文件夹的 `Wushan-kit/`。新开一版可以加 `--out 五山第二版`。整校建议预留 16 GB，全套建议 20 GB。首次下载会校验锁定版本的仓库快照。保留分卷可续传。`--install` 只在输出目录创建虚拟环境并安装[地形计算依赖](../src/campus/terrain74/requirements.txt)。已有公开底本可在 `campus` 或 `all` 命令后加 `--base "文件路径"`。后者将校验底本并复制到输出目录。

**断线后怎么接着做**　重跑同一条命令，已通过校验的分卷和已记录的完整步骤会被复用。中途退出可能留下未完成的工作目录。提示已有文件时请先保留原件，选一个新 `--out`，用 `--base` 指向原来下载好的底本。校验时使用原始输出目录，已手改的内容会被报告为变化。

**已下载 Source code (zip)**　先解压，在根目录执行命令并加 `--checkout .`。只有固定提交的原始快照可传给 `--source-zip`。仓库已含网页源码与素材，解压后可直接运行 `python3 web/pack.py` 构建网页；整校底本、分场和建模素材仍需按需下载。

## 最新整校和已有工程的关系

- **R60.1 是底本。** 约 3.23 GB，含四季、人物、室内外和打包素材。Python 从这份工程提取信息，结合[已有地理输入](../src/campus/terrain74/inputs)重算校道、湖床与坡地。只有 Python 文件时，缺少的原始网格和贴图不会自动出现。
- **R74.4 是整校复建结果。** 在 Blender 的「00 · R74.4 五山地形巡看」场景切换第 1 至 110 帧。第 64 帧看燕山路，88 至 99 帧看教四东坪和泰山一路，100 至 110 帧看楼梯、坡脚和转向平台。季节从场景列表切换。地形含估算，不能用于测绘。老镜头没有逐条重新剪辑。
- **19 处地标从整校提取。** 要改综合体育馆或行政楼，可打开地标工程，按场景选择。用 Blender 的「文件 → 追加 → Collection」把需要的集合加入自己的工程。导出保留校园坐标，重复追加会出现重叠。
- **R69 是三个独立骑行镜头。** 过减速带、取盔和扣盔分别成档。另有 14 份已发布的模型，包括 R66 车手、三角市、教五与自修室。它们沿用各自的版本。与整校底本合计 18 份，[逐件清单和校验入口](../src/fetch_projects.py)。
- **R74.4 网页漫游。** 网页版保留紫荆桥等处的通行修正，在 2 米基础地形上加入 R74.4 的 3,450 个局部细分格、入口台阶、平台、栏杆和灯座。16,524 棵树使用新版基点，其余 315 棵沿用原高度算法。网页使用轻量网格，完整编辑请打开整校 Blender 工程。 选一个起点进入骑行，按 F 下车看坡脚。[工程学院侧阶](https://kevinyoung-kw.github.io/scau-four-seasons/#engineering) · [图书馆后座](https://kevinyoung-kw.github.io/scau-four-seasons/#library-north) · [教师发展中心](https://kevinyoung-kw.github.io/scau-four-seasons/#faculty)
- **《五山来信》网页存档源码在仓库 `web/`。** 构建、起点配置和复测入口见[网页源码与构建](../web/README.md)与[网页复建与复测](../web/复建.md)。`wushan-source.zip` 和 `wushan-ride.zip` 供复建旧版使用。当前《游历五山》使用单独的引擎构建。

原场景制作时用到的部分上游素材、个人工作目录、全部历史试验、成片和配乐不在这套复建流程中。用 `all` 可以得到本页列出的公开工程和构建结果，无法从空白场景重新创作每一个底本物件。

## 按模块共建

在自己的 Fork 根目录工作。**改完代码后，使用本地脚本或给启动脚本加 `--checkout .`**。默认启动脚本会获取发布时的固定版本，避免新版覆盖你的修改。

网页源码就在仓库的 `web/`（即网页源码包根目录），素材在 `web/source/web/assets`。网页相关命令都可以在 `web/` 里照下文的 `source/web/...` 路径运行；在仓库根目录运行也可以，给相对路径加 `web/` 前缀（如 `python3 web/pack.py`、`python3 web/test47/qa/boarding.py`）。建模命令（`src/campus/...`）仍在仓库根目录运行。在 `wushan.py web --out` 的输出目录中，结构同样是 `web/source/web/...`。

| 想改的部分 | 入口 | 最小验证 |
| --- | --- | --- |
| 小蓝、小黄 | [小蓝](../src/campus/addons/build_blue.py) · [小黄](../src/campus/addons/build_yellow.py) · [贴字](../src/campus/addons/bike_signs.py) | `python3 src/campus/build_models.py vehicles --preview` 从零生成车身后装配。默认用手绘笔画，原字体与笔画版贴字有别。加 `--originals` 可直接装配仓库原车 |
| 五山车库 · 11 款载具 | [建模脚本](../src/campus/addons/fleet/) · [车库与控制点](../models/README.md#五山车库) | `python3 src/campus/build_models.py fleet --preview --glb` 生成可编辑车库、合影和 11 份独立 GLB。校徽输入通过 `--emblem` 指定 |
| 紫荆桥、彩蛋车 | [桥面与桥墩](../src/campus/addons/build_zijing.py) · [车库](../src/campus/addons/garage.py) | 分别运行 `python3 src/campus/build_models.py bridge --preview` 和 `python3 src/campus/build_models.py garage`。独立桥复现网页版桥梁 |
| 历史地标单体 | [九处地标](../src/campus/landmarks/landmarks.py) · [单体预览](../tools/preview_landmark.py) | `blender --factory-startup -P tools/preview_landmark.py -- exhibit` 从工作区源码单独生成博物馆。把 `exhibit` 换成 `--help` 查看其他地标。追加 `--out examples/exhibit.blend` 另存新文件，需目标磁盘支持硬链接。 |
| 建筑、植物和材质 | [建筑构件](../src/campus/addons/kit/) · [钟盘](../src/campus/addons/clock.py) · [积雪](../src/campus/addons/snow.py) | 在 `python3 src/campus/build_models.py kit` 中换用 `clock` 或 `snow`。钟盘不含整座塔，积雪是独立的虚构示例 |
| 整校高差 | [地形求解](../src/campus/terrain743/) · [坡脚与入口](../src/campus/terrain744/) | 在已安装地形依赖的环境运行 `python3 src/campus/build_models.py campus --download`，再运行 `python3 src/campus/build_models.py landmarks` |
| 存档的起点、控车、网页渲染 | [网页源码与构建](../web/README.md) · [新站](https://wushan.kw-aigc.cn/) · [旧版离线试玩](https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip) | 改仓库中的 `web/source/web/customize.json` 或 `web/source/web/src/`，运行 `python3 web/pack.py`；或运行 `python3 wushan.py web --checkout . --out 输出目录` |

**改四季影集或操作**　[四季影集](https://kevinyoung-kw.github.io/scau-four-seasons/#album) 每季三幅，翻到对应季节才取内页。网页源码包里的 `source/web/src/folio.js` 管照片顺序和图注，`folio.html` 与 `folio.css` 管相册布局。`paifang.svg` 是茶山牌坊小标志，`gate.svg` 用于加载详图。步行按空格或点触屏跳跃键，骑行按空格刹车，按 F 上下车。跳跃和地面接触见同目录的 `navigation.js`。

**改骑行人物和图标**　网页源码包里的 `source/web/src/body.js` 按坐垫、握把和地面高度生成骑行与步行姿势，头盔随头部转动。第一人称只画手臂和腿，太阳投影使用全身。改衣袖看 `bicycle.js`，改握把动画看 `motor.js`。这套人物属于 WebGL 漫游层。导出单车的 Blender 工程只包含车辆自身的建模内容。网站图标已随包附上，部署时请复制整个 `publish/` 目录。

**改上下车动作**　在网页源码包的 `source/web/src/saddle.js` 调整视线、起身幅度和两手松开车把的时机。`fleet.js` 管理车辆归属和落脚点，`gl.js` 处理第一人称手脚与镜头视角。F 可在中途折返，移动、跳跃和油门会接管动作。开启系统「减少动态效果」可直接切换。构建静态站后，可运行 `python3 test47/qa/boarding.py` 检查两次切换后是否仍是同一辆车。测试用法见同目录 README。

**改校道路面**　在网页源包的 `source/web` 下运行 `node tools/check_ride_surface.cjs --compare`，可以复测 346 条校道、紫荆桥和行政楼前广场。`src/pavement.js` 让路面顶点和车轮共用同一条连续曲面，保留校园纵坡、桥面及台阶。网页沿用道旁地物的高度基准，普通校道比 Blender 实体路面低约 18 厘米。检测针对网页内部的贴地误差。包内已有 `pavement.gz`。改过地形时，装好 NumPy 和 SciPy，运行 `python3 pack_pavement.py /路径/terrain74` 重新采样 R74.4 的 `design.npz` 和 `model/final.npz`。回到网页源包根目录运行 `python3 pack.py`。

**调日照与画质**　点击时钟，输入 07:30 至 23:00 之间的时间，也可以拖动太阳、选择时段或播放。时间输入和日照轨迹在 `source/web/src/navigation.js`，水面反射、阴影和高光柔化在 `gl.js`、`post.js`。精细模式对亮部降采样后做两次一维高斯滤波，普通模式跳过这一步。

**分区外景**　试骑 [华农酸奶文化馆](https://kevinyoung-kw.github.io/scau-four-seasons/#yogurt)、[竹园宾馆](https://kevinyoung-kw.github.io/scau-four-seasons/#bamboo)、[启林南 34 栋](https://kevinyoung-kw.github.io/scau-four-seasons/#q34) 和 [泰山夜骑](https://kevinyoung-kw.github.io/scau-four-seasons/#ts7)。R78 的 14 处外景和原有 6 处局部网格，均由分区建模程序导出。网页保留门廊、台阶、窗格、标识等可见构件，简化了五金、绿化和室内陈设。各地块地坪、面数与校验值见 `source/web/districts.json`（仓库中为 `web/source/web/districts.json`）。

**通行和碰撞**　在 `web/source/web` 下运行 `node tools/check_ground.cjs` 复测门前铺地，`node tools/check_bridges.cjs` 复测五座湖桥，`node tools/check_contacts.cjs` 检查起点和水岸。换底本或改变顶点顺序后，需核对 `src/facades78.js` 和 `src/tower.js` 的替换范围。摔车和回岸镜头在 `src/immersion.js`。

在源码包的 `source/web`（仓库中为 `web/source/web`）下运行 `python3 pack_districts.py /本地仓库/src/districts --check` 对比已接入的 20 处网格。它会运行你指定的建模代码，请使用可信的本地仓库。可加 `--pads /路径/terrain74/model/pads.csv` 核对地坪。若同一站点已修改，确认旧楼匹配和通行范围后去掉 `--check` 才会重新生成本地网格。用 `node tools/check_districts.cjs`、`node tools/check_facade.cjs` 和校道检测复核，再回到网页源码包根目录（仓库中为 `web/`）运行 `python3 pack.py` 构建。新站点需要单独登记和试装。修改本地文件不会自动发布到公网。

**复测湖面节奏**　在 `web/source/web` 下，安装 Python Playwright 并把 `TEST_BROWSER` 指向 Chromium。运行 `python3 tools/bench.py sample --root dist/static`，分别记录起步、拖动时间、湖边日照和水波的 WebGL 提交间隔。每次用一个新名称替换 `sample`。实测环境为 macOS Metal，触控结果来自浏览器模拟。

**只更新网页时**，在仓库里改完直接运行 `python3 web/pack.py` 即可，无需安装 Blender 或下载整校底本。也可以用启动器 `python3 wushan.py web --checkout . --out 输出目录` 从当前工作区构建（不下载网页源码，不改动工作区），或运行 `python3 wushan.py web --out 输出目录` 取最近一次发布的网页快照。用启动器时需使用本仓库的 `wushan.py`：已发布 tag 的启动器固定取旧快照，不能构建移动后的 `web/`。不带 `--checkout` 的默认路径会下载固定快照并运行 `pack_districts.py --check`；Linux 上该核对的浮点误报已在配套的 `improve/web-ci` 分支修复。Linux 或 CI 可直接用 `python3 web/pack.py` 或 `--checkout .`，再用 Node 检查另行复核分区。若要从整校重导网页细节，按网页源码包《复建》（仓库中为 [`web/复建.md`](../web/复建.md)）运行 `pack_detail.py`，再运行 `node tools/check_detail.cjs tools/probes744.json.gz`，核对 385 段楼梯的坡脚和 2,689 个踏面中心。

各模块互相独立。修改车模后，先在 Blender 检查材质与车把，再单独导出网页网格、构建和试骑。改 Blender 文件不会自动更新线上游戏。网页源包内的《复建》（仓库中为 [`web/复建.md`](../web/复建.md)）列出了动作和车辆导出步骤，对应仓库的 `web/` 存档。`wushan.py` 里的固定提交与网页包摘要仍指向最近一次发布，发布新版时需要同步更新；在更新之前，不带 `--checkout` 的 `python3 wushan.py web` 构建的是那次发布的快照。

## 怎样分享自己的版本

能从脚本生成的模型，先分享代码和命令。手工修过、无法从代码恢复的网格和贴图要随底本一起发布。在自己的 Fork 创建 Release，把所需底本版本、输入来源、SHA-256、复建步骤和示例机位写在同一页。见[打底、分卷和发布教程](../tools/release/USAGE.md)。历史下载地址保留给依赖它们的工程，首次下载只需看[当前正式版](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/latest)。

## 如何确认拿对了版本

在仓库根目录，用对应版本的脚本运行以下命令。单独用建模命令生成时，把最后一个路径改成实际输出目录，例如 `Wushan`。

```sh
python3 src/campus/terrain744/compare.py Wushan-kit/Wushan
```

这一步读取生成时的 Blender 回读报告，再检查 193 份派生数据，包括地面、路网、台阶、植被与车辆。参考构建通过了 13 个场景、110 个机位与 140 组网格检查。不同系统的浮点库可能造成字节差别。工具会列出差别文件，便于排查。它不检查你随后手工编辑的场景。

提交共建时，请注明修改的模块、基线版本、运行命令、一个可比较的机位和必要的输入来源。新模块尽量独立运行，避免依赖个人绝对路径。可再生模型优先交生成脚本。原始素材如需单独下载，附来源、许可、版本和校验值。详见[共建手册](../REFERENCE.md)和[数据署名](../src/campus/terrain74/CREDITS.md)。
