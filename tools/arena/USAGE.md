# 场馆客户端打包与实测

`web/source/web/arena-client.js` 是 [网页源码](../../web/source/web/src/arena/) 与 three.js 的打包结果，随仓库提交，网页构建仍然只依赖 Python 标准库。只有改了客户端或 three.js 版本才需要重新打包。

```sh
npm ci --prefix tools/arena --ignore-scripts
node tools/arena/bundle.mjs
```

场馆的内景模型和外景外壳由 `python3 web/source/web/pack_arena.py` 生成，来源是 [src/campus/arena/indoor](../../src/campus/arena/indoor/README.md)。只改内景时不用 Blender；加 `--shell` 才重新生成外壳。默认打包 HD 版（座位完整壳体、12 边圆杆），加 `--web` 打包网页版；两版的通行数据相同，校园步行器读的就是这份文件。

改了场地数量、尺寸或通道后，运行通行检查。它从每个目的地出发，按四种步长模拟引导步行，确认每个房间、北门和门厅活动台都走得到。校园侧的检查不需要浏览器：它用网页里的场馆地面适配器（`arena-surface.js`）走同样的路线，并覆盖进出北门和导览栏的自动步行。

```sh
node tools/arena/walk-check.mjs
node tools/arena/walk-campus-check.mjs
```

## 实测入馆与运动路线

需要本机有 Chromium 内核浏览器；`playwright-core` 已固定在 `tools/arena` 的 devDependencies，随 `npm ci` 安装（不会下载浏览器）。

```sh
python3 web/pack.py
npm ci --prefix tools/arena --ignore-scripts
WS_BROWSER=chrome node tools/arena/test-arena.mjs
```

`WS_BROWSER` 选择该浏览器通道（默认 `msedge`；也可用 `WS_CHROMIUM=/path/to/chrome` 指定可执行文件）。脚本默认无头运行；若本机无头 Chromium 没有 WebGL 2（例如 WSL 上 headless 常无 WebGL，页面会停在「当前浏览器无法使用 WebGL 2」），改用有头：

```sh
# 有头；WSL 可用 WS_BROWSER_ARGS 追加 --use-angle=gl（按本机 GL 情况）
WS_HEADLESS=0 WS_BROWSER=chromium WS_BROWSER_ARGS='--use-angle=gl' node tools/arena/test-arena.mjs
# 需要指定浏览器可执行文件时：
WS_HEADLESS=0 WS_CHROMIUM=/path/to/chrome node tools/arena/test-arena.mjs
```

脚本把单步等待默认设为 180 秒（只防挂起，**不能**让缺少 WebGL 2 的浏览器变成可用）；有头软件渲染（如 WSL 的 llvmpipe）完整走完可能超过 5 分钟，请单独运行、避免并发，并给外层命令足够时间（如 `timeout 600`）。超时或浏览器启动失败时先看退出日志与 `web/checks/arena/` 截图。`playwright-core` 只提供驱动，浏览器仍需本机已有；它不会下载浏览器。`WS_BROWSER_ARGS` 在无头模式下也会透传（用于实验性参数）。

场馆内景由校园网页引擎绘制：步行穿过竞赛馆北门后，校园步行器直接走在场馆地图上，three.js 场馆客户端不再自动打开。走到馆内后，点击校园导览栏里的「全部运动」按钮（`#arenaSports`，脚本注入在 `#arenaDock [data-slot="sports"]`，没有导览栏时用自带的临时容器），或调用 `window.arenaSports.open()`，才会按需打开运动客户端；客户端从步行器当前位置与朝向进入，直接列出可练的运动，结束后点「返回校园」把页面交回，步行器回到打开运动时的位置和朝向。

脚本默认读取 `web/source/web/dist/offline/index.html`，断网打开，从北门前的分享位置骑车到达，下车步行入馆（不按键、不点按钮，确认客户端不会自己打开），走到竞赛馆，点「全部运动」进入运动列表，做一次投篮训练，退出后确认步行器回到打开运动时的位置且朝向一致、校园引擎恢复，再走回北门确认仍不会自动打开，并把截图写到 `web/checks/arena/`。北门指综合体育馆竞赛馆北立面、骑楼下的一层入口，不是学校北门。`WS_BROWSER` 选择浏览器通道，默认 `msedge`。只加载自己信任的构建产物。

只读取场馆地面与步行状态的调试句柄是 `window.__arena`（`active`、`pose`、`view`、`room`、`eye`、`yaw`、`pitch`、`open`、`ready`、`lift`）。校园侧导览栏（`#arenaDock`）、自动步行和路线叠加在 `immersion.js`，只读句柄是 `window.__arenaTour`（`active`、`pose`、`room`、`walking`、`target`、`dock`、`path`）。

## 引擎图层与室内灯光

校园引擎用同一份内景模型画场馆：`arena-layer.gz` 是 DS01 几何层，`arena-layer.json` 记录各单元、文字牌和体积，`arena-lights.json` 是每个房间和连廊的顶灯位置。三个文件都随仓库提交。

```sh
python3 web/source/web/pack_arena_layer.py          # 重新生成三个文件
python3 web/source/web/pack_arena_layer.py --check  # 重建并与已提交文件比对，不写盘
node tools/arena/check-arena-layer.mjs              # 按引擎的解码方式逐项校验
```

灯光位置是游戏近似：每个房间在可走范围上按不超过 11 m 排一张网格，高大厅馆把灯挂在屋架以下，引擎每 12 m 一格只取最近的四盏。
