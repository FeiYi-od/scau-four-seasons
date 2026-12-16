# 五山来信 · 网页版

[在线版](https://wushan.kw-aigc.cn/) · [离线版](https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip) · [复建与复测](复建.md) · [共建手册](../REFERENCE.md) · [回到首页](../README.md)

本目录是网页版的唯一源码。仓库里的 `web/` 就是网页源码包根目录，`pack.py` 用这里的 `source/web/` 和素材离线构建线上页面；`gh-pages` 上的页面、`wushan-source.zip` 和 `wushan-ride.zip` 都由它生成。旧版早期骑行页面已经移出，改网页或复建线上玩法都以这里为准。

## 先玩一下

下载离线包后解压，用支持 WebGL 2 的新版 Chrome、Edge 或 Safari 打开 `wushan-ride.html`，地图、模型和配乐都在文件里，可断网游玩。也可以直接访问在线版。完整操作说明在页面内的「关于作品」。

| 想做什么 | 操作 |
| --- | --- |
| 开始与移动 | 封面选季节或起点；W 加速，S 倒车，A / D 转向，空格刹车。手机用左手摇杆和右侧踏板 |
| 下车、换车 | F 上下车，G 把选中的小蓝或小黄召到面前；4 或点小地图换车、换地点 |
| 步行与飞行 | 1 环绕、2 步行、3 飞行、4 骑车；步行按空格跳跃 |
| 响铃与复位 | B 响铃，R 回到起点或起身复位 |
| 季节与日照 | 右侧换季，点时钟输入 07:30 至 23:00 或拖动太阳 |
| 隐藏界面 | H 或轻点画面 |

## 目录

```text
web/
  pack.py                 # 唯一构建入口，生成 publish/ 与 delivery/
  README.md               # 本页：结构、构建、常见改动、QA 入口与署名
  复建.md                  # 建模数据重烘焙、动作与车辆导出、完整复测命令
  LICENSE-MIT             # 网页客户端与构建/复测脚本的 MIT 许可（同 source/LICENSE-MIT）
  collision_qa.py cover_qa.py routes_qa.py screen_qa.py touch_qa.py ui_qa.py
  loadcheck.py secret_qa.py testfleet.py test_ui.sh
  bike.cjs motion.py motion_pack.py yellow_mesh.py grade.json
  fleet/  gpu-tests/  solar-tests/  test47/qa/
  source/
    LICENSE-MIT
    web/
      build_online.py     # 组装 github / static / portable / offline 四种页面
      build.py            # 转发到 pack.py
      src/                # 客户端源码、页面模板、影集、图标与字体
      assets/             # 上游固定素材（来自提交 2d285f9d）
      *.gz  pack_*.py     # 预烘焙地形、分区、路面、细部数据与导出脚本
      tools/              # Node / Playwright 检测与导出工具
```

- `source/web/src/`：线上客户端源码与页面模板。`scene.html` 管页面和「关于作品」，`customize.json` 管起点，`places.json` 管地图地标。
- `source/web/assets/`：与上游固定提交 `2d285f9d` 一致的基础素材（约 21 MB）。`build_online.py` 会把它们的摘要写进清单，在线读取时逐份校验。这里通常不单独改；换模型素材按 [复建.md](复建.md) 重烘焙。
- `source/web/*.gz`、`pack_*.py`、`tools/`：预烘焙数据和重烘焙、核对脚本，步骤见 [复建.md](复建.md)。
- `web/` 根目录的 `*_qa.py`、`test47/`、`gpu-tests/`、`solar-tests/`、`fleet/`：复测与建模导出脚本。

## 构建

需要 Python 3.9+，只用标准库；构建本身不联网。在仓库根目录运行：

```sh
python3 web/pack.py
```

也可以 `cd web && python3 pack.py`。本机（Python 3.14）约 12 秒，生成：

| 输出 | 内容 |
| --- | --- |
| `web/publish/` | GitHub Pages 发布目录：`index.html`、`data/`、图标、`credits.txt`、`wushan-ride.zip`、`wushan-source.zip` |
| `web/delivery/` | 单文件离线版 `五山来信 · 双车离线版.html`、在线试玩 `五山来信 · 在线试玩.html`、EdgeOne / Cloudflare 压缩包、`构建与复测.zip` |
| `web/source/web/dist/{github,static,portable,offline}/` | 四种模式的中间产物；浏览器复测读取其中的 `static` 等目录 |

这些输出都不入库，见根目录 [`.gitignore`](../.gitignore)。每次构建会先清空并重建 `source/web/dist/`、`publish/` 与 `delivery/`，避免改过素材、影片或配置后残留旧哈希文件；`web/publish/` 的内容复制到 `gh-pages` 发布，保留原有的 `archive/` 和 `wushan-fleet.zip`（它们不在 `publish/` 中生成）；不要把 `source/` 当作站点根目录。

**快速预览。** 单文件离线版资源全部内嵌，可直接在浏览器打开，适合检查起点、季节和渲染改动。也可以在构建后把 `web/source/web/dist/static` 起一个本地静态服务：

```sh
python3 -m http.server 8000 -d web/source/web/dist/static
```

`web/publish/` 是部署产物：其中的 GitHub 模式清单仍以固定上游提交 `2d285f9d` 为外部源（jsDelivr 镜像 `535e1c7`，路径为上游的 `web/assets/...` 与 `web/src/profile.js`），默认先取 raw / jsDelivr，失败才回退到同源 `data/`。仓库里的 `source/web/assets/` 和 `source/web/src/profile.js` 目前与它们逐字节一致，所以校验能通过；以后修改这两处时，需要一并评估 `build_online.py` 里的固定提交、镜像、路径和 CSP，否则外部源会校验失败并回退到同源 `data/`。其余 `src/` 代码都打进页面，不走外部源。无网环境请用离线单文件或 `dist/static`。

**用启动器构建。** 使用本仓库的 `wushan.py`，在仓库根目录运行下面这行，会把当前工作区的 `web/` 复制到输出目录再构建，不下载网页源码，也不改动你的工作区：

```sh
python3 wushan.py web --checkout . --out Wushan-web
```

产物在 `Wushan-web/web/publish/` 和 `Wushan-web/web/delivery/`。启动器按新布局查找 `web/source/web`；`blender-v1.2.7` 等已发布 tag 的启动器仍固定取旧快照，用 `--checkout .` 指向新布局会因找不到 `web/assets` 报 `[Errno 2]`，请改用本仓库的启动器或直接 `python3 web/pack.py`。

不带 `--checkout` 时，`wushan.py web` 仍按启动器里固定的发布快照下载构建；`--web-zip` 也仍可指定旧版 `wushan-source.zip`。发布新版本时再同步更新 `wushan.py` 里的固定提交与摘要；在那之前，默认命令构建的是上一次发布的网页快照。这条默认路径还会运行 `pack_districts.py --check` 对比分区网格；Linux 上该核对的浮点误报已在配套的 `improve/web-ci` 分支修复。新构建流程仍建议直接用 `python3 web/pack.py` 或加 `--checkout .`，并可用下面的 Node 检查另行复核分区。

## 自己动手

网页源码就在仓库里，改完直接重新构建。常见入口：

| 想改什么 | 改哪里 |
| --- | --- |
| 起点、默认起点、季节与光照 | `source/web/customize.json`（见下节） |
| 页面文案、操作说明、署名 | `source/web/src/scene.html`、`direct.html`、`folio.html` |
| 骑行、镜头、渲染、人物 | `source/web/src/*.js`、`*.css`（入口见 [复建.md](复建.md) 各段） |
| 地图地标、彩蛋车 | `source/web/src/places.json`、`finds.json` |
| 地形、分区、路面等预烘焙数据 | `source/web/pack_*.py` 与 `*.gz`，按 [复建.md](复建.md) 重烘焙 |
| 上游基础素材 | `source/web/assets/`，来自固定提交 `2d285f9d`，一般不改 |

`source/web/src/` 里的客户端代码与仓库一起维护，许可为 MIT（`LICENSE-MIT`，同 `source/LICENSE-MIT`，构建时嵌入页面）。修改后重新运行 `python3 web/pack.py`，不要把 `publish/`、`delivery/`、`dist/` 提交进仓库。模型重烘焙、骑行动作导出和车辆导出的完整命令见 [复建.md](复建.md)。

### 加一个骑行起点

起点、默认起点和地标列表都在 [`source/web/customize.json`](source/web/customize.json)，字段校验在 `source/web/build.py` 的 `validate()`。以把默认起点从行政楼改到图书馆为例：

1. [Fork 仓库](https://github.com/KevinYoung-Kw/scau-four-seasons/fork) 并克隆到本机；在 `customize.json` 里把 `start` 从 `"hall"` 改成 `"library"`，运行 `python3 web/pack.py`，打开 `web/delivery/五山来信 · 双车离线版.html` 检查是否从图书馆出发。
2. 新增地点时，先骑到合适的位置停好，在浏览器开发者控制台输入 `[cycle.x, cycle.y, cycle.yaw]`。依次是东向米数、北向米数和从正北顺时针转过的角度。
3. 复制 `landmarks` 里的一项，修改 `id`（小写字母、数字和连字符）、`name` 和 `position`。`station` 用 [`source/web/src/places.json`](source/web/src/places.json) 中对应地点的 **id 减一**；`season` 从 0 到 3 对应春夏秋冬；`minutes` 为 450 至 1380 之间 5 的倍数；`tilt` 是初始俯仰角。`start` 必须是某个已登记的 `id`。
4. 重新构建后检查起步位置、转向、刹车和复位；也可以给地址末尾加 `#library` 之类的片段直接进入。提交配置或源码即可，生成的页面留在本地。

想保留独立玩法或单独维护 Fork，可以[贴到作品展](../docs/showcase/README.md)。

## 复测

`pack.py` 只负责构建，并校验清单里 64 份数据包、影片和影集文件的路径与 SHA-256，不运行浏览器或几何复测。`source/web/dist/static` 等目录要先由 `python3 web/pack.py` 生成。改到哪里就按表复测；完整参数和数据核对步骤见 [复建.md](复建.md)，桥与上下车见 [test47/qa/README.md](test47/qa/README.md)，GPU 测试见 [gpu-tests/回归脚本.md](gpu-tests/回归脚本.md)。

| 范围 | 入口 | 需要 |
| --- | --- | --- |
| 门前铺地、湖桥、碰撞 | 在 `web/source/web` 下运行 `node tools/check_ground.cjs`、`node tools/check_bridges.cjs`、`node tools/check_contacts.cjs` | Node 18+ |
| 校道贴地、紫荆桥 | 在 `web/source/web` 下运行 `node tools/check_ride_surface.cjs --compare`、`node tools/check_zijing.cjs` | Node 18+ |
| 分区网格、立面、门前铺地 | 在 `web/source/web` 下运行 `node tools/check_districts.cjs`、`node tools/check_facade.cjs`、`node tools/check_aprons.cjs`；`python3 pack_districts.py <本地仓库>/src/districts --check`（命令会运行你指定的本地代码，请确认来源可信；需 Python 3.13） | Node 18+ |
| 细部高程、刚性楼栋 | 在 `web/source/web` 下运行 `node tools/check_detail.cjs tools/probes744.json.gz`；`check_rigid.cjs` 先按 [复建.md](复建.md) 下载上一版高程 | Node 18+ |
| 封面、深链接、触屏、碰撞、上下车 | 在仓库根目录运行 `python3 web/cover_qa.py`、`python3 web/routes_qa.py`、`python3 web/screen_qa.py`（加 `offline` 参数测离线资源）、`python3 web/collision_qa.py checks`、`python3 web/test47/qa/boarding.py` | Python Playwright、WebGL 2 Chromium，并设置 `TEST_BROWSER` |
| 日照、灯光、动作、彩蛋车 | 在仓库根目录运行 `python3 web/solar-tests/check_daylight.py --map`、`python3 web/gpu-tests/regression.py`、`python3 web/gpu-tests/motion-regression.py`；`cd web && python3 testfleet.py landscape`、`python3 secret_qa.py mini` | 同上；后两条按 `复建.md` 准备 |
| 界面与移动端 | 在仓库根目录运行 `python3 web/ui_qa.py static library`、`python3 web/ui_qa.py landscape`、`python3 web/ui_qa.py mini`、`python3 web/ui_qa.py mobile` | 同上 |

浏览器复测依赖 Python Playwright 与支持 WebGL 2 的 Chromium。`web/qa/browser.py` 负责查找浏览器：优先 `TEST_BROWSER`，否则用 Playwright 安装的 Chromium（`python3 -m playwright install chromium`），仅当它未安装时才退回 macOS 缓存或系统 Chrome；macOS 传 Metal 参数，其他系统自动改用 SwiftShader 参数。入口冒烟脚本（`cover_qa.py`、`loadcheck.py`、`ui_qa.py error`）支持 `QA_OUT` 指定截图与日志目录；其余复测脚本按上表手动运行，并自行设置 `TEST_BROWSER`。

`.github/workflows/web-qa.yml` 在改动 `web/`、`wushan.py`、`tools/` 或 `src/districts/` 的 PR 上运行两个任务：`web-static` 用 `wushan.py web --checkout .` 构建并校验产物、运行 `pack_districts.py --check`、构建确定性、Node 复测与工具单测；`web-landing-smoke` 运行上述三个入口冒烟脚本。完整 3D、触屏、音频、GPU 性能与建模导出仍需在真机/GPU 环境手动复测，不进入 PR 门禁。

## 资料与署名

网页客户端源码、构建与复测脚本按包根 [`LICENSE-MIT`](LICENSE-MIT)（与 `source/LICENSE-MIT` 同文）以 MIT 许可提供，生成的 HTML 内嵌版权声明。`web/` 中已标注 SPDX 的文件均为 MIT；另有 20 个构建/复测脚本和 9 个 HTML/CSS 模板尚未逐文件标注 SPDX，待维护者确认后补齐，本次未擅自补标。仓库根目录的 `LICENSE`（GPL-3.0-only）对应 `src/` 等仓库内建模脚本，不在网页源码包内；`src/` 中 GPL 与 MIT 混用属既有状态，不在本次处理范围。中文标题字使用 Iansui（[SIL Open Font License 1.1](source/web/OFL-Iansui.txt)，构建时嵌入页面）。配乐《过湖的风》为本地合成器乐；校名题字权利归原权利人。本作品为独立数字重建实验，代码许可不覆盖第三方模型、素材和标识。

- 地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。补充建筑数据来自 Shi 等的 East Asian Buildings（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）和 [Overture Maps](https://overturemaps.org/)。网页对数据做了局部坐标转换与简化。
- 地形参考 Copernicus DEM 和校道资料，结合 [GEDTM30 v1.1](https://zenodo.org/records/15689805)（Yufeng Ho、Tom Hengl，OpenGeoHub，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）重采样并修正。高差是模型估计，2 米网格不表示测绘精度，不能用于现场导航。
- Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA. All rights reserved.
- 天空与材质取自 [Poly Haven](https://polyhaven.com/license)（CC0，含 grass_ground、asphalt_02、Chinese Hackberry Bark、Kloofendal 38d、Qwantani Late Afternoon）；环境人物参考 [Mint](https://mint.gg/free-3d-models/collection/casual-people)（CC0）。
- 其余模型与素材署名见[车模来源](../models/README.md)、[地形数据来源](../src/campus/terrain74/CREDITS.md)和[复建指南](../docs/REBUILD.md)。第三方素材沿用各自许可，再分发前请分别核对来源。
