# 五山来信 · 网页版

[在线版](https://wushan.kw-aigc.cn/) · [离线版](https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip) · [复建与复测](复建.md) · [共建手册](../REFERENCE.md) · [回到首页](../README.md)

从全景地图找一栋熟悉的楼，或骑小蓝、小黄去上课。想把自己的路线加进来？[从改一个起点开始](#加一个骑行起点)。

[小黄和小蓝的 Blender 模型](../models/) · [五山作品展](../docs/showcase/) · [早期骑行版截图与车漆示例（历史存档）](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/682de5a17459370aff497fbf0fa5370776f1a1f8/web/README.md)

## 先玩一下

下载离线包后解压，用支持 WebGL 2 的新版 Chrome、Edge 或 Safari 打开 `wushan-ride.html`，地图、模型和配乐都在文件里，可断网游玩。也可以直接访问在线版。完整操作说明在页面内的「关于作品」。

| 想做什么 | 操作 |
| --- | --- |
| 开始与移动 | 封面选季节和探索方式。W 加速，S 倒车，A / D 转向，空格刹车。手机左手用摇杆，右手按油门或刹车 |
| 环顾四周 | 拖动画面，或按住 Q / E 向左或向右看 |
| 上下车、换车 | F 下车，走近车座再按 F 上车。G 召唤选中的小蓝或小黄。骑行时按 4 或点小地图选车和起点 |
| 步行与飞行 | 1 环绕、2 步行、3 飞行、4 骑车。步行按空格跳跃 |
| 响铃与复位 | B 响铃，R 回到起点或起身复位 |
| 季节与日照 | 右侧换季，点时钟输入 07:30 至 23:00 或拖动太阳 |
| 分享此刻 | 骑行时点速度/里程条右侧的分享按钮，复制当前位置、季节和时间的短链；离线版不显示该按钮 |
| 隐藏界面 | H 或轻点画面 |

## 目录

- [`source/web/src/`](source/web/src/) 包含客户端脚本、页面模板、图标与影集。起点配置在上一级的 [`customize.json`](source/web/customize.json)。
- [`source/web/assets/`](source/web/assets/) 包含固定版本的基础素材。地形、路面和分区另有预先生成的 `.gz` 网格，由同级的 `pack_*.py` 导出。
- [`pack.py`](pack.py) 调用 [`build_online.py`](source/web/build_online.py) 构建四种页面。网页复测和模型导出见[复建手册](复建.md)。

## 构建

**修改当前仓库**用 Python 3.9+ 即可。仓库已含基础素材，在仓库根目录运行下面的命令可离线构建，无需安装 Blender。

```sh
python3 web/pack.py
```

**只下载了 `wushan-source.zip`** 的话，拿到的是发布时的网页快照。压缩包省略了基础素材，先按[复建步骤](复建.md#准备源码和素材)补齐，再运行 `python3 pack.py`。

| 输出 | 内容 |
| --- | --- |
| `web/publish/` | GitHub Pages 发布目录：`index.html`、`data/`、图标、`credits.txt`、`wushan-ride.zip`、`wushan-source.zip` |
| `web/delivery/` | 单文件离线版 `五山来信 · 双车离线版.html`、在线试玩 `五山来信 · 在线试玩.html`、EdgeOne / Cloudflare 压缩包、`构建与复测.zip` |
| `web/source/web/dist/{github,static,portable,offline}/` | 四种模式的中间产物；浏览器复测读取其中的 `static` 等目录 |

生成的目录都留在本地。只有维护者发布时才把 `web/publish/` 的内容同步到 `gh-pages`，并保留已有的 `archive/` 和 `wushan-fleet.zip`。不要把 `source/` 当作站点根目录。

**本地预览**可以直接打开 `web/delivery/五山来信 · 双车离线版.html`，也可以运行下面的命令，访问 [localhost:8000](http://localhost:8000/)。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 -d web/source/web/dist/static
```

**在单独目录构建**时，用当前仓库的启动器把工作区里的网页源码复制到新的输出目录后再构建。产物在 `Wushan-web/web/publish/` 和 `Wushan-web/web/delivery/`。

```sh
python3 wushan.py web --checkout . --out Wushan-web
```

输出目录要放在仓库的 `web/` 之外。重复运行会核对输入和产物。改过源码、切换过构建方式或使用旧记录时，请换一个新的 `--out` 目录。频繁调试可直接用 `python3 web/pack.py`。正式发布前从干净目录构建，避免把旧的 `data/` 文件一并发出去。

省略 `--checkout .` 时，启动器构建它锁定的发布快照。用 `--web-zip` 可提供与该快照校验值匹配的本地压缩包。`blender-v1.2.7` 的旧启动器仍按 `web/assets` 查找素材，不能用来构建当前工作区。

<details>
<summary>改动基础素材后，怎样检查线上加载？</summary>

GitHub Pages 版从 GitHub Raw（`2d285f9d`）和 jsDelivr（`535e1c7`）的固定提交读取 `web/assets/` 与 `web/src/profile.js` 中的数据，校验失败时回退到同源 `data/`。修改 `source/web/assets/` 或 `source/web/src/profile.js` 后，发布前请复核 [`build_online.py`](source/web/build_online.py) 的提交号、镜像、文件路径和内容安全策略。仅在离线版里看到改动，还无法确认线上能命中外部资源。

</details>

## 自己动手

| 想改什么 | 改哪里 |
| --- | --- |
| 默认起点、季节、光照、分享短域名 | [customize.json](source/web/customize.json) |
| 分享此刻（位置、季节、时间短链） | [share.js](source/web/src/share.js) · [封面](source/web/src/direct.js) · [骑行控制](source/web/src/ride.js) |
| 封面、影集、说明 | [direct.html](source/web/src/direct.html) · [folio.html](source/web/src/folio.html) · [scene.html](source/web/src/scene.html) |
| 骑行和镜头 | [骑行控制](source/web/src/ride.js) · [车身运动](source/web/src/bicycle.js) · [视角与日照](source/web/src/navigation.js) |
| 地形和渲染 | [地形采样](source/web/src/profile.js) · [路面](source/web/src/pavement.js) · [WebGL](source/web/src/gl.js) |
| 地图地标、彩蛋车 | [places.json](source/web/src/places.json) · [finds.json](source/web/src/finds.json) |

从早期骑行版迁移时，请把 `web/build.py` 换成 `web/pack.py`，把起点配置移到 `web/source/web/customize.json`。旧版 `paints` 已移除。新版 `bikes` 里的颜色用于界面标记，修改车身外观要[重新导出对应模型](复建.md#骑行动作与车辆)。

### 加一个骑行起点

**先试试图书馆。** [Fork 仓库](https://github.com/KevinYoung-Kw/scau-four-seasons/fork)并克隆到本机。在 [customize.json](source/web/customize.json) 里把 `start` 从 `"hall"` 改成 `"library"`。运行 `python3 web/pack.py`，打开离线版，点「骑行漫游」，看看是否从图书馆前出发。

**想选一个新位置**，可以用 Chrome 开发者工具读取坐标。

1. 在本地页面骑到想出发的位置，停好车，保持骑行状态。打开「源代码」（Sources），在页面脚本里搜索 `function rideHUD()`，在函数内的 `const c=cycle` 一行设置断点。
2. 回到页面轻按空格刹车。暂停后选中 `rideHUD` 调用帧，在控制台输入 `[cycle.x, cycle.y, cycle.yaw]`。记录东向米数、北向米数和从正北顺时针转过的角度，取消断点并继续运行。
3. 复制 `landmarks` 里的一项，填入新的 `name`、`position` 和唯一的 `id`（小写字母、数字或连字符）。`station` 取 [places.json](source/web/src/places.json) 对应地点的 **id 减一**。`season` 的 0 至 3 对应春夏秋冬，`minutes` 取 450 到 1380 之间的 5 的倍数，`tilt` 控制初始俯仰角。
4. 把 `start` 设为新 `id` 或在页面网址末尾加 `#新id`。重新构建并测试起步、转向、刹车和复位。提交时附上试骑截图，生成的页面留在本地。

修改 Blender 文件后，需要[重新导出网页网格](复建.md)才能看到变化。想单独维护玩法，也可以[参加作品展](../docs/showcase/README.md)。

### 分享此刻（链接里的位置、季节和时间）

封面点选季节明信片时，地址栏会同步成对应的 `#gate`、`#hall` 等起点链接；分享按钮只在骑行中（有车可骑时）出现，不记录、也不分享步行/飞行镜头或上一辆车的位置。

- **链接格式**：`https://wushan.kw-aigc.cn/#here_<x>_<y>_<yaw>_<season>_<minutes>`。`x`/`y` 是虚拟校园米制坐标的**分米**整数，`yaw` 是 0–359 的整数度，`season` 为 0–3（春夏秋冬），`minutes` 为 450–1380。片段只用 `[a-z0-9_-]`、长度不超过 64，因此也满足 `wushan.kw-aigc.cn` 跳转页的白名单；`#gate`、`#album` 和旧的 `?v=` 归档链接不受影响。
- **只含位置与时刻**：链接不含车辆、车钥匙、彩蛋车、访问记录或账号状态；朋友打开后骑的是默认小蓝，不会解锁任何隐藏车辆。
- **落点校验**：`source/web/src/share.js` 先校验数值、范围和地图边界（`CAMPUS_BOUNDS` 与 `immersion.js` 的 `outsideMap()` 共用同一常量，`share_check.cjs` 会核对两者没有漂移）。进入 3D 后复用既有 `bikespot()`/`onSolid()`：落点必须不在湖里、不撞障碍且在校园范围内；最多在 22 米内吸附到可站立点。无解时回退到最近的已登记地标并提示，保留分享里的季节与时间，不会停在空场景。
- **交互**：按 `R` 回到分享落点；从「校园车站」选已登记地标或校园出生点会替换 `#here` 并同步地址栏；从分享链接进入「全景地图」时以最近地标为当前位置，并沿用分享的季节与时间。首页把分享片段改成无效/越界值时按未知片段处理，回到默认起点。
- **短域名**：`source/web/customize.json` 的 `shareBase` 决定复制/分享出去的地址（默认 `https://wushan.kw-aigc.cn/`，与 README 的在线版入口一致）；Fork 或自建部署请改成自己的地址。留空或写错会退回当前页面所在目录；分享链接不带 `?v=` 等查询参数。地址栏始终是当前页面域名 + `#here_…`，与复制出的短链互为兜底。
- **回退顺序**：先更新地址栏哈希，再按 `navigator.share` → `navigator.clipboard.writeText` → `document.execCommand('copy')` → `prompt` 手动复制；用户取消系统分享时不提示错误，只有真正复制成功才显示「已复制」提示。微信/QQ 内置浏览器里的实际表现需真机复测。
- **安全边界**：坐标只落在虚拟校园内，不读取 GPS 或账号；最坏情况是别人构造一个校园内可到达的位置，其能力不超过自己骑过去；仍在湖里/障碍内则回退最近地标。`source/web/src/ride.js` 中 `#here` 落点走的是与地标相同的 `onSolid` 路径，不写入 `landmarks`、车站列表或任何持久状态。

## 复测

`pack.py` 只负责构建，并校验清单里 64 份数据包、影片和影集文件的路径与 SHA-256，不运行浏览器或几何复测。`source/web/dist/static` 等目录要先由 `python3 web/pack.py` 生成。按改动范围选择下表中的检查。完整参数和数据核对步骤见 [复建.md](复建.md)，桥与上下车见 [test47/qa/README.md](test47/qa/README.md)，GPU 测试见 [gpu-tests/回归脚本.md](gpu-tests/回归脚本.md)。

| 范围 | 入口 | 需要 |
| --- | --- | --- |
| 门前铺地、湖桥、碰撞 | 在 `web/source/web` 下运行 `node tools/check_ground.cjs`、`node tools/check_bridges.cjs`、`node tools/check_contacts.cjs` | Node 18+ |
| 校道贴地、紫荆桥 | 在 `web/source/web` 下运行 `node tools/check_ride_surface.cjs --compare`、`node tools/check_zijing.cjs` | Node 18+ |
| 分区网格、立面、门前铺地 | 在 `web/source/web` 下运行 `node tools/check_districts.cjs`、`node tools/check_facade.cjs`、`node tools/check_aprons.cjs`；`python3 pack_districts.py <本地仓库>/src/districts --check`（命令会运行你指定的本地代码，请确认来源可信；需 Python 3.13） | Node 18+ |
| 细部高程、刚性楼栋 | 在 `web/source/web` 下运行 `node tools/check_detail.cjs tools/probes744.json.gz`；`check_rigid.cjs` 先按 [复建.md](复建.md) 下载上一版高程 | Node 18+ |
| 封面、深链接、触屏、碰撞、上下车 | 在仓库根目录运行 `python3 web/cover_qa.py`、`python3 web/routes_qa.py`、`python3 web/screen_qa.py`（加 `offline` 参数测离线资源）、`python3 web/collision_qa.py checks`、`python3 web/test47/qa/boarding.py` | Python Playwright、WebGL 2 Chromium，并设置 `TEST_BROWSER` |
| 日照、灯光、动作、彩蛋车 | 在仓库根目录运行 `python3 web/solar-tests/check_daylight.py --map`、`python3 web/gpu-tests/regression.py`、`python3 web/gpu-tests/motion-regression.py`；`cd web && python3 testfleet.py landscape`、`python3 secret_qa.py mini` | 同上；后两条按 `复建.md` 准备 |
| 界面与移动端 | 在仓库根目录运行 `python3 web/ui_qa.py static library`、`python3 web/ui_qa.py landscape`、`python3 web/ui_qa.py mini`、`python3 web/ui_qa.py mobile` | 同上 |
| 分享链接解析、起点哈希、短链白名单 | 在仓库根目录运行 `node web/source/web/tools/share_check.cjs`（纯 Node，无浏览器） | Node 18+ |
| 封面分享状态、明信片哈希同步、CSP 下的分享落地 | 先 `python3 web/pack.py`，再在仓库根目录运行 `node web/source/web/tools/share_landing_probe.cjs`（默认读取 `web/source/web/dist/static`；`PLAYWRIGHT_MODULE`/`TEST_BROWSER` 可指 Playwright 与浏览器；对构建产物强制真实 CSP，不进入 3D） | Node 18+、Playwright |
| 分享落点、越界/水面回退、`R` 复位、地图入口、步行/飞行隐藏分享按钮 | 手工或真机复测：用带 WebGL 2 的浏览器打开 `web/source/web/dist/static`，分别访问 `#here_…`、`#gate` 与无效片段；无头 SwiftShader 起不来时用有头 Chromium + llvmpipe（B450M 实测约 10–13 s/次）。PR 记录里列出实测矩阵 | Playwright、WebGL 2；不进入快速门禁 |

浏览器复测依赖 Python Playwright 与支持 WebGL 2 的 Chromium；脚本默认按 macOS 的 Playwright / Chrome 路径查找浏览器，其他系统请安装 Playwright 的 Chromium 或直接用 `TEST_BROWSER` 指向可执行文件。自动检查范围见 [GitHub Actions 配置](../.github/workflows/)。

## 资料与署名

本目录的网页客户端、构建与复测脚本采用 [MIT](LICENSE-MIT)，生成的 HTML 内嵌版权声明。仓库内的建模脚本请按[各自许可](../README.md#使用与商用)使用。模型、配乐、标识与第三方素材另行署名。

中文标题使用 Iansui 字体（[SIL Open Font License 1.1](source/web/OFL-Iansui.txt)）。配乐《过湖的风》为本地合成器乐。项目由社区独立重建，校名题字权利归原权利人。

- 地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。补充建筑数据来自 Shi 等的 East Asian Buildings（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）和 [Overture Maps](https://overturemaps.org/)。网页对数据做了局部坐标转换与简化。
- 地形参考 Copernicus DEM 和校道资料，结合 [GEDTM30 v1.1](https://zenodo.org/records/15689805)（Yufeng Ho、Tom Hengl，OpenGeoHub，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）重采样并修正。高差是模型估计，2 米网格不表示测绘精度，不能用于现场导航。
- Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA. All rights reserved.
- 天空与材质取自 [Poly Haven](https://polyhaven.com/license)（CC0，含 grass_ground、asphalt_02、Chinese Hackberry Bark、Kloofendal 38d、Qwantani Late Afternoon）；环境人物参考 [Mint](https://mint.gg/free-3d-models/collection/casual-people)（CC0）。
- 其余模型与素材署名见[车模来源](../models/README.md)、[地形数据来源](../src/campus/terrain74/CREDITS.md)和[复建指南](../docs/REBUILD.md)。第三方素材沿用各自许可，再分发前请分别核对来源。
