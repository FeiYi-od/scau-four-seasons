# 游历五山 · SCAU Wushan 网站

[首页、四季影集和建模手记](cover/) · [出发点和缩略图](atlas/) · [游戏源码](../../engine/) · [玩法包](../../game/) · [旧版存档](../../docs/archive/letters.md)

## 从这次提交构建整站

在仓库根目录，使用 Node.js 22 或 24、Python 3.10+。以下命令读取同一分支的引擎、首页和 `game/packs/`，不依赖已部署网站或私仓。

```sh
npm --prefix engine ci
python3 -I tools/gamekit/build.py --source --out _site --serve 4287
```

打开[本地首页](http://127.0.0.1:4287/)。`_site` 必须为空或还未创建。只临时试玩可省略 `--out _site`。只构建可省略 `--serve 4287`。若需引入全部演示，再加 `--example --duet --errand --props`。维护者更新纯基础版的步骤见[发布说明](../../docs/MAINTAINERS.md#更新游历五山的共建内容)。

上面的命令会同时生成主角动作和车辆数据。打开[林风石](http://127.0.0.1:4287/play.html#here_1016_-4642_0_0_600)试跳，或另开终端运行 `BASE=http://127.0.0.1:4287/play.html npm --prefix engine run check:campus` 实测键盘和触屏。部署时一并保留 `motion/` 和 `NOTICE.txt`。

## 只改封面或地图目录

```sh
python3 -I tools/landing/build.py --out .wushan-parts/landing
python3 -m http.server 4881 --bind 127.0.0.1 --directory .wushan-parts/landing
```

[本地封面](http://127.0.0.1:4881/)含四季短片、影集、建模手记、仓库和玩法入口。[选点页](http://127.0.0.1:4881/explore.html)使用 [stops.json](atlas/stops.json) 中的地点 ID 和两种尺寸的预览图。发布时要一起保留 `explore.html` 和 `explore/` 目录。样式和预览图都按内容摘要命名，增加地点后可以复用浏览器缓存的样式。此命令不生成 `play.html`，进游戏请用整站构建。

## 搜索到具体入口

出发点目录按 ID 读取 [校园地点](../../engine/content/campus/locations.json) 的名称和别名，以及[校园内容包](../../engine/content/packs/)中可旅行实体的 `anchor.aliases`。例如搜「东门」去入校侧，搜「东门停车场」去车位间的通道。搜「顺丰」去蓝棚，搜「蓝色厢式轻卡」到驾驶位。两种桥名「紫荆桥东」「紫金桥东」都能到东岸。

新增入口时，把专属搜索词放在实体上，保持地点 ID 稳定。共用的品牌或片区词保留在 `stops.json` 的地点简介和 `alias` 中。目录只给已登记且有预览图的出发点做快捷定位。手动选择的入口和分享链接优先。构建时读取同一次提交的引擎数据，选点时无需下载游戏。

历史建筑区可以搜「体育教研部」「校友会」「十四号楼东门」。某个片区没搜到时，点「全校搜索」就能保留原词跨区查找。单搜「东门」仍去汇景北门。

搜「三角市」到综合楼南广场，搜「三角市木屋」到广场东头的便民服务站。「十五号楼」在历史建筑区，「华山 15 栋」是宿舍。另可搜「飘香路北门」「荷园食堂」「黑山十二栋」直达各自的出发点。

「艺术学院」会列出主楼和音乐楼，默认先选粤汉路的二十四号楼。去华山上音乐课时，搜「音乐楼」或「11 号楼」直达[音乐楼南门](http://127.0.0.1:4287/explore.html#district.hs032.arrival)。搜「华山 11 栋」仍会去宿舍。找「温氏综合训练馆」选启林北，找「温氏楼」选华山。

教一、教二、十七号楼和生科楼可以按简称搜索。燕山的两个新起点分别在园艺学院西北门和莘园饭堂南门。[单体接入流程](../../engine/scripts/inspection/buildings/README.md)列出了源模型、旅行点和实地通行的复核方法。

搜「艺术学院」「24 号楼」或「陈瑞球林满珍伉俪大楼」可到[二十四号楼](http://127.0.0.1:4287/explore.html#district.art24.entry)。从粤汉路正门、一楼美术馆、西中庭和三楼连廊中选择起点，复制地址即可分享。查看[楼体建模源码](../../src/districts/history/art_college/)和[通行复测方法](../../engine/scripts/inspection/art24/README.md)。

华山的[一号楼](http://127.0.0.1:4287/explore.html#district.hs029.arrival)、[七号楼](http://127.0.0.1:4287/explore.html#district.hs030.arrival)、[食品学院楼](http://127.0.0.1:4287/explore.html#district.hs037.arrival)和[温氏楼](http://127.0.0.1:4287/explore.html#district.hs053.arrival)都从楼外出发。搜「人文与法学学院」到七号楼，搜旧楼号「22-2 号楼」到温氏楼。查看[楼体原件](../../src/districts/huashan/buildings/)和[装配与通行检查](../../engine/scripts/inspection/buildings/README.md)。

整站发布时，`tools/gamekit/campus_release.py` 会比对源目录、网站里的默认入口和本版地图实际开放的传送点。目录只精选一部分实景。新增预览请从游戏里拍摄，按已有格式同时提交大图和列表缩略图，并实测选点后真正落地的位置。

首页、选点页与游戏入口使用固定网址。旧分享链接里的 `v` 参数会从地址栏移除，其他参数和地点、房间等片段原样保留，页面不会因此刷新。游戏脚本、地图、应用和预览图继续按内容摘要加载，存档匹配仍使用地图自身的版本。

## 分享与检索

首页、项目指南、出发点和游戏入口由同一次构建生成，浏览器标题、摘要、社交预览、规范地址与站点地图在 [discovery.py](discovery.py) 维护。文字介绍和作者列表无需加载地图或启用 JavaScript。游戏内容仍在打开 `play.html` 后才会下载。

默认使用 GitHub Pages 的项目地址。GitHub Actions 中按 `GITHUB_REPOSITORY` 推导 Fork 的发布路径。自建站可在构建前设置 `WUSHAN_PUBLIC_URL=https://example.org/campus/` 指向自己的 HTTPS 目录。不要把临时预览地址写进主仓。发布时检查 `sitemap.xml` 中的 4 个地址、各页的规范地址和 `wushan.jpg` 是否在同一目录。

## 更新贡献者

[仓库首页](../../README.md#contributors)和网站的项目介绍共用 [credits.json](credits.json)。合入时用 GitHub 的[贡献记录](https://github.com/KevinYoung-Kw/scau-wushan/graphs/contributors)、已合并 PR 和原提交交叉核对，尤其注意压缩合并、共同作者和账号改名。

给 `profiles` 添加 GitHub 用户名、公开数字 ID 和一到几项代表作。每项用简短标题配已合并的 PR 编号或完整提交哈希。持续维护职责可以写进可选的 `role` 字段。若贡献者提供了影像、地形等资料，没有对应的 PR 或提交，按本人确认的措辞填写 `role`，将 `work` 设为 `[]`。无需公开原始资料。

多人共同提供一份资料时，分别登记账号并使用相同的 `role`。生成器将 `work` 为空且说明相同的账号用顿号合在一行，保留每个人的主页链接。另有作品链接的账号仍单独列出。

相同账号的其他公开提交名放在 `aliases`，无法确认账号的提交署名单列到 `signatures`。按用户名排序，不记录邮箱。即使网页换版也保留原作记录。

```sh
python3 -I tools/landing/credits.py --write
python3 -I tools/landing/credits.py --history
```

第一条只更新 README 两个名单标记之间的内容。第二条比对完整的本地 Git 历史。浅克隆可省去 `--history`，只检查名单格式和 README 一致性。署名遗漏时，请附原始提交或 PR 链接，直接改这份名单即可。

## 浏览器复测

保持整站服务运行，另开终端执行 `node tools/landing/check.mjs http://127.0.0.1:4287/`。需要 Chromium。可用 `CHROME_PATH` 指向已安装的 Chrome。通过 `WUSHAN_LANDING_SHOTS` 指定本机截图目录。

- 默认从体育馆广场出发。切换季节再进入时，核对地点和季节。选「全景地图」应打开独立游戏地图。
- 打开影集并翻页，核对手记里的源码、玩法和历史存档链接。首页浏览不应提前下载引擎、模型和分区。
- 选「清晰」，进入出发点目录，搜索足球，分别预览草场、东看台、器材室。搜索「档案馆」应出现中心区和燕山两处。逐个切换天河区馆的紫薇路、查阅大厅、二楼展厅。用「华山十二栋」「华山13栋」进入各自的六人间预览，用「西湖步桥」找星湖石拱桥。用「紫荆桥」或「紫金桥」查找两岸入口，试切换「华山下院」的楼梯上下端、「华山快递站」的货架与轻卡、「清运」的车位与无人车展位，用「华山9栋」「华山十一栋」「华山15栋」「新学活」「华山运动场」分别验证两处门厅、架空层、南广场与西看台。再搜索游泳场、切换起点并进入。画质选项与地点应一并保留。返回首页后再测试小屏布局。
- 保留 `#album`、`#gate` 和带点号的地点链接。静态站点须支持相对路径，预压的 `.gz` 交给引擎解码。保留 [字体许可](cover/OFL-Iansui.txt)、[代码许可](cover/LICENSE-MIT)和[素材说明](../../engine/LICENSING.md)。
