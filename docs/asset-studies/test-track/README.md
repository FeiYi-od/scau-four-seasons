# 紫荆小巴实景路测与五山练习环线

实景路测使用仓库泰山片区的道路和楼体，司机从泰山九栋站出发。另有一条虚构环道供小巴练习上下客和购物车兜风。三份网页可分别构建，打开后均可离线运行。小巴驾驶员与乘客复用五山引擎的基础学生网格。可以跟拍司机进出驾驶室、乘客跨步落座和系带动作，购物车用网篮内的机位和轻微的镜头起伏表现乘坐感。

| 紫荆小巴到站 | 购物车乘坐视角 |
|---|---|
| ![小巴与座位图](shuttle.jpg) | ![购物车第一人称](cart.jpg) |

## 从模型源码开始

在本分支的 `docs/asset-studies/test-track/` 目录执行以下命令。准备 Blender 5.2.2 LTS、Node.js 和 npm，并将 `blender` 加入 PATH。脚本会写入本地 `out/` 目录。请选择尚未生成同名工程的新输出目录。若只试玩一种模型，可以跳过另一组命令。

### 紫荆小巴

使用[紫荆小巴模型](../../../models/zijing_shuttle/)的可动版。车辆应有 1 个驾驶位、16 个乘客座位（副驾 01 号，后五排每排 3 位）、前轮转向节点、方向盘和 4 个轮心。车身文字需要本机中文字体，默认使用 Windows 楷体和黑体。其他平台可按模型说明设置 `WUSHAN_SIMKAI` 和 `WUSHAN_SIMHEI`。

~~~sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P ../../../models/zijing_shuttle/build.py -- out --glb
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P ../../../models/zijing_shuttle/verify.py -- out
~~~

试驾使用独立车辆 `out/Zijing-04.glb`。站牌、路面和植被由演示代码生成，整景文件 `Zijing-04-Scene.glb` 不适合作为输入。

可选的[特写脚本](closeups.py)只在本次渲染里添加第 10、11 个机位，把驾驶位腰带扣好、手咪抬起、侧键按下，副驾腰带保持解开。脚本不保存工程。默认使用 OptiX，可用环境变量 `WUSHAN_DEVICE` 指定 CPU 或 CUDA。

~~~sh
blender --factory-startup -b --disable-autoexec out/Zijing-04.blend --python-exit-code 1 -P closeups.py -P ../render_hq.py -- stills 10 11
~~~

### 校园购物车

使用[购物车模型](../../../models/campus_cart/)生成带转向座和轮心的独立车体 `out/Campus-Cart.glb`。

~~~sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P ../../../models/campus_cart/build.py -- out --glb
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P ../../../models/campus_cart/verify.py -- out
~~~

## 构建与测试

已有相应 GLB 时，可以从这里开始。小巴需要同一分支中的 `engine/src`、`engine/public/models/player.bin.gz` 和 `engine/LICENSE-MIT`。默认读取仓库根目录下的 `engine`，也可以用环境变量 `WUSHAN_ENGINE` 指定本机引擎路径。将文件放进 `out/`，或替换命令里的相对路径。初次安装依赖需要网络或可用的 npm 缓存。

~~~sh
npm ci --ignore-scripts

node bundle.mjs out/Zijing-04.glb out/shuttle.html
node stamp-glb.mjs out/Zijing-04.glb out/Zijing-04-Ride.glb
node test-drive.mjs out/Zijing-04-Ride.glb
node test-motion.mjs out/Zijing-04-Ride.glb --dense

node cart-ride/build.mjs out/Campus-Cart.glb out/cart.html
node cart-ride/test.mjs out/Campus-Cart.glb out/cart.html
~~~

网页打包时自动调用 [stamp-glb.mjs](stamp-glb.mjs)。单独运行该脚本可另存带 16 张码牌和尾踏板的 GLB，输出路径需空闲。输入模型保持原状。[码牌矩阵](fare-matrix.js)来自投稿人提供的图案，使用合并的四边形重建黑色模块，四周留白。点选只改变三维相机，网页不打开链接、不发起支付。

用支持 WebGL 2 的浏览器打开 `out/shuttle.html` 或 `out/cart.html`，无需本地服务器。依赖版本由 `package-lock.json` 固定。模型、生成网页、依赖目录和缓存请留在本机。

## 泰山九栋实景路测

| 泰山九栋站 | 行驶中的仪表 |
|---|---|
| ![站牌与车身](road-station.jpg) | ![时速和转速](road-instruments.jpg) |

使用同一版本的完整仓库和上文的小巴 GLB。由 [build-campus.mjs](build-campus.mjs) 调用五山引擎的地图校验、地形、路床及几何解码，提取 [校园图集](../../../engine/content/campus/atlas.json) 中的泰山片区。另用原有的车站、宿舍外立面、北门、泳场模型和树木数据。无需另装整套引擎依赖。以下命令在 PowerShell 执行。

~~~powershell
$env:WUSHAN_CAMPUS = '1'
node bundle.mjs out/Zijing-04.glb out/campus.html
Remove-Item Env:WUSHAN_CAMPUS
~~~

用浏览器打开 `out/campus.html`。按 B 系带，等带扣合好后按 W 沿紫荆路向泰山宿舍北门开。空格刹停，S 倒车，R 回站。本页专测手动驾驶。采用仓库车队的初始坐标，四个轮位分别读取半米网格插值路面高度，计算车身俯仰和侧倾。路测范围限于约 190 米直路，边界按路宽和车体四角约束。模拟上下客、换座和自动行驶保留在 `out/shuttle.html`。

两份小巴网页都在加载时替换原静态表面、调整方向盘与仪表间距，保留原 GLB。I 切换仪表特写，行车和制动不受影响。左表和数字显示车速，右表按轮径与假定 12 比 1 减速比换算电机转速。电量是按约 80 公里续航和加速负载估算的演示值。转向、挡位、安全带及制动提示读取同一套车辆状态。

首次点按或按键后启用 Web Audio。电机、轮胎、风噪、倒车提示、双音喇叭、带扣及停站声均在本地合成。车内与车外有不同的听感。切换角色、切至后台会暂时静音。M 独立控制车辆声音，保留对讲机原有的音量与开关。

## 试玩

**司机位**　手动驾驶，按 B 系好驾驶位安全带，再按 E 接客。车辆停稳后再按 E 上下客。按 1 进入驾驶位，按 3 跟车。选定视角后上下客不会自动切镜，按 T 可重新打开跟拍。

**乘客位**　任选 01 至 16 号入座。司机与本人依次系好安全带后自动运行。按 1 从所选座位观看，按 3 看车后。点按座前二维码或按 Q 直接靠近对应码牌，再点画面或按 Esc 返回，班车继续停靠和上下客。乘车时驾驶按键不接管车辆。按 P 可以重新选择身份或座位，改变选择后会从泰山九栋重新发车。

| 乘客选座 | 车尾反向座 |
|---|---|
| ![选座](choose.png) | ![尾排](tail.png) |

环线沿用试运行站牌的五个站名，从泰山九栋经教四、经管学院、教六到西南门，再按反序返回。弯道模拟掉头，站间距离和停靠时间仅供演示。

- **全员系带**　每个座位分别显示空位、未系或已系。乘客落座后逐人扣好，到站后解带再下车。司机停稳后可用 B 切换。驾驶员或任一在座乘客没有系好安全带时，手动和自动均无法发车。
- **运营停站**　沿线各站均可上下客。有人到站时先下车，至少等候 3 秒，等下车结束再逐个上客。上下客期间车辆锁定。
- **离车停放**　只有在泰山九栋或西南门的停车框内停稳且车上已无乘客时，按 B 解带，再按 F 离车。再次按 F 返回驾驶。乘客模式到端点时，其他人下车，司机停留 5 秒后继续接客。

| 操作 | 紫荆小巴 | 校园购物车 |
|---|---|---|
| 推进与减速 | W 前进，S 倒车，空格刹车 | W 推行，S 刹停 |
| 转向 | A / D | A / D |
| 系好或解开驾驶位安全带 | B，停稳可用 | — |
| 仪表特写 | I，再按回驾驶位 | — |
| 鸣笛和车辆声音 | 按住 H、屏幕鸣笛键或方向盘中央，M 切换车辆声音 | — |
| 对讲 | 按住 V 或触控对讲键，松开发送 | — |
| 选择身份与自动行驶 | P 选择身份，司机手动驾驶，乘客自动行驶 | F 切换自动推行 |
| 上下车与扣带跟拍 | T，在车外和跟车视角生效 | — |
| 切换视角 | C，跟车、驾驶位、车外、后排乘客位、副驾、手咪、前排安全带、驾驶侧 | V，乘客视角、侧拍、跟随 |
| 返回 | R 回到最近服务过的站点 | R 回到起点 |
| 离车停放与返回驾驶 | F，仅限空车停稳在端点 | — |
| 暂停与继续 | — | 空格 |

方向键可替代 WASD。也可以用屏幕按钮或拖动环视。

| 两点式腰带扣合 | 手咪发射状态 |
|---|---|
| ![前排腰带](buckled.jpg) | ![实体手咪](handset.jpg) |

| 驾驶侧系带 | 右手握咪、左手扶方向盘 |
|---|---|
| ![驾驶侧](driver.jpg) | ![按键呼叫](dispatch.jpg) |

**驾驶员和安全带**　驾驶侧视角可看转向和拿起手咪的动作。驾驶员的位置由驾驶座挂点确定，按引擎坐标将人物旋转半圈。转大弯时允许方向盘在掌下滑动。手咪握持和腰带贴合按基础网格估算。驾驶员在端点下车后站在车旁。第一人称保留手臂、隐藏头部，手咪产品特写会隐藏驾驶员。右脚按加速与刹车踏板挂点移动。单车 GLB 和 Blender 工程不含人物。

在司机模式，停稳且上下客结束时，点座位图中的有人座位可以切换该处腰带。任一乘员未系带都会锁住发车，提示需要扣好的座号。乘客到站后才会自动解带离座。

[第一人称握咪](driver-radio.jpg)

**对讲机**　按住 V、屏幕对讲键或车内的三维手咪，松开后模拟调度按当前车况答复。红灯发射，绿灯接收。手咪视角可点 + 和 − 调音量，点旋钮静音或恢复。无本地普通话语音时使用提示音和字幕。

可选的「双页语音」默认关闭。在同一浏览器打开两个同地址试驾页，两边分别开启并确认。按住时请求麦克风，松开发给同一浏览器分区中该地址下已打开频道的试驾页，单条最长 8 秒。用浏览器 BroadcastChannel 传送，不连接服务器，不保存录音。浏览器需支持安全上下文的麦克风、MediaRecorder 和同源跨页通信。页面失焦会取消本次录音，离车会关闭频道。

**[购物车兜风](cart-ride/)**默认从网篮内自动出发。仅在演示里将购物车等比例放大到 1.65 倍，原始 GLB 保持原尺寸。启用系统的减少动态效果偏好时会从暂停状态开始。此为虚拟体验，请勿在现实中用购物车载人。

## 乘客动作与净空

| 司机跨上踏板 | 乘客换脚、侧身入座 |
|---|---|
| ![驾驶侧入口](enter.jpg) | ![站台侧入口](boarding.jpg) |
| ![乘客拉出腰带](fasten.jpg) | ![中途下车](alight.jpg) |

同一基础角色更换服装，乘客等比缩放至 93%。一班示例最多同时 8 名乘客，自动上下车的人物使用 01、02、04、06、08、10、11、13 号。先坐里侧，靠外的人先下车。中间空座给肘部留出空间。06 号所在排只有一人。最后一排的侧栏和后横杆连续封闭，尚未核实真实上车口，自动上下车的人物不走末排。玩家可以直接坐到 14 至 16 号，面朝车尾。乘客模式会为玩家保留整排。

[真人跨步照片](https://www.pinescountryclub.com/event-details/couples-divorce-open-1)与[脚踏位置特写](https://www.weathertech.ca/en-ca/golf-cart-mat-clubcar-tempoclubcar.html)用来观察脚和手的支撑。[车辆进出动作研究](https://content.xsens.com/hubfs/Downloads/Research%20papers/shippen_may.pdf)用于划分单脚支撑和双脚落地阶段。动作由引擎骨骼、关节求解和轨迹驱动，未使用真人动捕或第三方图片贴图。副驾先坐上垫边再收腿，后排借前方靠背转身，下车先解带再起身。

为给脚和手让出空间，[试驾适配](entrances.js)收浅副驾台面、修整轮拱上缘、平移灭火器、调整软环挂点并卷起右后雨帘。尺寸根据模型估算。试驾版[尾踏板](rear-platform.mjs)沿车尾加长 184 毫米，接续防滑条，增设挡脚边、两侧立柱和两道横杆。原始 GLB 和整校车辆保持原样。

## 验证范围

使用 Windows、Node.js 26.14.0 和 npm 11.21.3，在独立目录安装依赖并用两份独立 GLB 构建页面。两套数值测试均可在无浏览器、无显卡环境运行。

- 小巴测试从车辆 GLB 读取轴距、轮距及转角参数。每秒 30、60、120 次更新时分别连续模拟 16 次停站，检查停靠位置、路缘约束、前进、倒车、内外轮转角和刹停。额外检查全员系带后才可发车、17 套腰带的开合节点、16 个乘客位的排号及朝向、中途下车等候、两端清空乘客和离车锁定。
- 动作测试在 8 个实际调度座位各做一次上、下车，每秒 60 帧检查关键关节跳变。将固定车体网格切成 5 毫米网格柱，与基础人物的蒙皮顶点比较。默认每 3 帧检查接触，传入 `--dense` 逐帧检查。输出各部件单帧最多落入顶点数。开放曲面、饰件、分层衣物和指尖触碰无法完全覆盖。
- 购物车测试加载实际 GLB，检查空挂点、握把位置、车轮接地、弯道差速、整圈绕行、手动转向、刹停和复位。传入网页路径时额外检查许可文本和外部资源标签。

可选浏览器测试需要可从 Node.js 解析的 Playwright 与 Chromium。将 `QA_BROWSER` 指向浏览器可执行文件，可用 `QA_HTML` 指定构建的单文件网页，默认 `out/shuttle.html`。使用 `node test-local.cjs` 复查起步锁、逐座解带、双向停站、驾驶员左右手和右脚动作、手咪按键与移动布局。用 `node test-roles.cjs` 检查司机与乘客选座、两种视角、点击实体码牌、跨站行驶以及模拟触屏。用 `node test-radio.cjs` 在同一浏览器内开两个标签页，以合成音频验证双向传送和松键释放音轨，测试不会打开真实麦克风。

复现动作短片时，先准备 Playwright、Chromium 和 FFmpeg，再运行 `node record.cjs --stills` 预览或 `node record.cjs` 输出 3840×2160、30 帧的无声演示。默认使用 `out/`，可通过 `QA_DIR` 指定现有输出目录。设 `FILM_NVENC=1` 可使用 NVIDIA 编码。已存在的同名影片不会被覆盖。

声音检查使用 `node test-audio.cjs`，对 44.1 kHz 和 48 kHz 离线合成结果检查变调、制动、提示音、喇叭及静音。使用 `node test-campus.cjs` 验证起步、仪表、鸣笛、坡度、制动、倒车与路段边界。用 `node record-campus.cjs --stills` 预览或 `node record-campus.cjs` 录制 16 秒 4K 路测。音轨由同一套声音模块按 30 帧每秒的车辆状态离线合成，编码为 48 kHz 立体声。路测脚本默认读取 `out/campus.html`，如已设置 `QA_HTML`，请指向实景版。

实景页使用局部地形，未接入整校车队、实时班次、存档或完整障碍物碰撞。复核范围为桌面浏览器和模拟触屏。地图来源和许可见[校园署名](../../../engine/content/campus/CREDITS.md)和[引擎说明](../../../engine/LICENSING.md)。

本目录原创代码按 GPL-3.0-only 提供。Three.js 0.180.0 使用 MIT 许可，各网页均内嵌其许可文本。小巴内嵌 [五山引擎的驾驶控制器](../../../engine/src/view/avatar.ts)和 [MIT 许可](../../../engine/LICENSE-MIT)。学生基础模型为 Mint 的 Young Man in White T-Shirt，见[原始 CC0 记录](../../../engine/docs/avatar.md)。只读取基础网格与绑定逻辑，不需要其他角色包或动捕数据。esbuild 0.25.10 仅用于本地打包。模型来源、估算和授权说明见各自模型目录。
