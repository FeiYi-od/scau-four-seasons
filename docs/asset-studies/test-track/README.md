# 五山练习环线

紫荆小巴和校园购物车共用一条虚构的环道。两个演示可以分别构建，生成的单文件网页能离线打开。场景中没有人物模型。小巴用座位图和上下客计数表现载客过程，购物车用网篮内的机位和轻微的镜头起伏表现乘坐感。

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

### 校园购物车

使用[购物车模型](../../../models/campus_cart/)生成带转向座和轮心的独立车体 `out/Campus-Cart.glb`。

~~~sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P ../../../models/campus_cart/build.py -- out --glb
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P ../../../models/campus_cart/verify.py -- out
~~~

## 构建与测试

已有相应 GLB 时，可以从这里开始。将文件放进 `out/`，或替换命令里的相对路径。初次安装依赖需要网络或可用的 npm 缓存。

~~~sh
npm ci --ignore-scripts

node bundle.mjs out/Zijing-04.glb out/shuttle.html
node test-drive.mjs out/Zijing-04.glb

node cart-ride/build.mjs out/Campus-Cart.glb out/cart.html
node cart-ride/test.mjs out/Campus-Cart.glb out/cart.html
~~~

用支持 WebGL 2 的浏览器打开 `out/shuttle.html` 或 `out/cart.html`，无需本地服务器。依赖版本由 `package-lock.json` 固定。模型、生成网页、依赖目录和缓存请留在本机。

## 试玩

**紫荆小巴**从泰山九栋起步。按 E 模拟上下客，座位图会逐个更新。沿外侧车道驶入下一站绿色停车框，停稳后再按 E。按 P 可体验自动停站，也可以随时接管。环线沿用试运行站牌的五个站名，从泰山九栋经教四、经管学院、教六到西南门，再按反序返回。弯道模拟掉头，站间距离和停靠时间仅供演示。

- **运营停站**　沿线各站均可上下客。有人到站时先下车，至少等候 3 秒，等下车结束再逐个上客。上下客期间车辆锁定。
- **离车停放**　只有在泰山九栋或西南门的停车框内停稳且车上已无乘客时，才能按 F 离车。再次按 F 返回驾驶。自动模式到端点清客后，留出 4 秒供离车操作，未离车就继续接客。

| 操作 | 紫荆小巴 | 校园购物车 |
|---|---|---|
| 推进与减速 | W 前进，S 倒车，空格刹车 | W 推行，S 刹停 |
| 转向 | A / D | A / D |
| 切换自动模式 | P | F |
| 切换视角 | C，跟车、驾驶位、车外、后排乘客位、副驾 | V，乘客视角、侧拍、跟随 |
| 返回 | R 回到最近服务过的站点 | R 回到起点 |
| 离车停放与返回驾驶 | F，仅限空车停稳在端点 | — |
| 暂停与继续 | — | 空格 |

方向键可替代 WASD。也可以用屏幕按钮或拖动环视。

**[购物车兜风](cart-ride/)**默认从网篮内自动出发。仅在演示里将购物车等比例放大到 1.65 倍，原始 GLB 保持原尺寸。启用系统的减少动态效果偏好时会从暂停状态开始。此为虚拟体验，请勿在现实中用购物车载人。

## 验证范围

使用 Windows、Node.js 26.14.0 和 npm 11.21.3，在独立目录安装依赖并用两份独立 GLB 构建页面。两套数值测试均可在无浏览器、无显卡环境运行。

- 小巴测试从车辆 GLB 读取轴距、轮距及转角参数。每秒 30、60、120 次更新时分别连续模拟 16 次停站，检查停靠位置、路缘约束、前进、倒车、内外轮转角和刹停。额外检查 16 个乘客位的排号及朝向、中途下车等候、两端清空乘客和离车锁定。
- 购物车测试加载实际 GLB，检查空挂点、握把位置、车轮接地、弯道差速、整圈绕行、手动转向、刹停和复位。传入网页路径时额外检查许可文本和外部资源标签。

这里的场地、站点、道路引导和上下客逻辑只在练习环线上使用。没有接入整校地形、现行班次、多人同步或正式游戏存档。数值测试不覆盖所有浏览器、手机性能或真实道路上的通行碰撞。

本目录原创代码按 GPL-3.0-only 提供。Three.js 0.180.0 使用 MIT 许可，两个网页都内嵌其许可文本。esbuild 0.25.10 仅用于本地打包。模型来源、估算和授权说明见各自模型目录。
