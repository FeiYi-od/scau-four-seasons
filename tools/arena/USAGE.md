# 场馆客户端打包与实测

`web/source/web/arena-client.js` 是 [网页源码](../../web/source/web/src/arena/) 与 three.js 的打包结果，随仓库提交，网页构建仍然只依赖 Python 标准库。只有改了客户端或 three.js 版本才需要重新打包。

```sh
npm ci --prefix tools/arena --ignore-scripts
node tools/arena/bundle.mjs
```

场馆的内景模型和外景外壳由 `python3 web/source/web/pack_arena.py` 生成，来源是 [src/campus/arena/indoor](../../src/campus/arena/indoor/README.md)。只改内景时不用 Blender；加 `--shell` 才重新生成外壳。

改了场地数量、尺寸或通道后，运行通行检查。它从每个目的地出发，按四种步长模拟引导步行，确认每个房间、北门和门厅活动台都走得到。

```sh
node tools/arena/walk-check.mjs
```

## 实测入馆路线

需要本机有 Chromium 内核浏览器和 playwright-core。

```sh
python3 web/pack.py
npm i --no-save --prefix tools/arena playwright-core
WS_BROWSER=chrome node tools/arena/test-arena.mjs
```

脚本默认读取 `web/source/web/dist/offline/index.html`，断网打开，从北门前的分享位置骑车到达，下车步行入馆，走完竞赛馆 → 投篮 → 返回场边 → 泳馆 → 步行出馆，再转身走回门前确认还能进馆，并把截图写到 `web/checks/arena/`。北门指综合体育馆竞赛馆北立面、骑楼下的一层入口，不是学校北门。`WS_BROWSER` 选择浏览器通道，默认 `msedge`。只加载自己信任的构建产物。

## 引擎图层与室内灯光

校园引擎用同一份内景模型画场馆：`arena-layer.gz` 是 DS01 几何层，`arena-layer.json` 记录各单元、文字牌和体积，`arena-lights.json` 是每个房间和连廊的顶灯位置。三个文件都随仓库提交。

```sh
python3 web/source/web/pack_arena_layer.py          # 重新生成三个文件
python3 web/source/web/pack_arena_layer.py --check  # 重建并与已提交文件比对，不写盘
node tools/arena/check-arena-layer.mjs              # 按引擎的解码方式逐项校验
```

灯光位置是游戏近似：每个房间在可走范围上按不超过 11 m 排一张网格，高大厅馆把灯挂在屋架以下，引擎每 12 m 一格只取最近的四盏。
