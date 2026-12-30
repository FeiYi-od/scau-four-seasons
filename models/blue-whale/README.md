# 蓝鲸号 · 五山试骑

[下载模型、离线试骑页和 16K 原图](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/blue-whale-v1.1.0) · [建模脚本](制作/build.py) · [试骑源码](制作/app.mjs)

![蓝鲸号整车预览](preview.jpg)

用 Chrome 或 Edge 打开发布包中的 `blue-whale-ride.html` 或本地构建的 `蓝鲸号试骑.html`。车辆、骑手、试骑场和铃声都在单个文件中，可以断网运行。场地是独立的校园风格平地。此版本未替换《游历五山》里的小蓝，也未改动校园地图、手机召车或存档。

## 试骑

![从前篮取盔、系好下颌带后上车的试骑画面](ride.jpg)

1. 点前篮里的头盔或按 **H** 取出，等拿稳后再按 **H** 戴好。按 **E** 上车通电。未戴盔时无法启动。
2. 按 **W** 加速，松开滑行，**A/D** 转向，**S** 或空格刹车。触屏设备启动后显示转向、制动和加速按钮。到达场地边界会停车调头。
3. **V** 切换跟车与第一视角。按 **B** 或点「响铃」听单响，点「连响」听三连响。「自动」按设备本地时间判断昼夜，18 时至次日 6 时通电亮灯，制动时尾灯变亮。也可以选「白天」和「夜间」对照。
4. 停稳后按 **E** 下车断电，按 **H** 摘盔，点「放回前篮」。**R** 随时回到展车状态并清零本次里程。关闭页面即可退出。

拖动环看，滚轮缩放。「车头」可切换到仪表、车牌、侧贴和后轮。点仪表、车牌或后轮的码面可放大，点画面或按 **Esc** 收起。页面每次载入生成一个 `HL` 加六位数字的展示车号。放大功能只在本地绘制图案，不访问码中地址，也不连接解锁或计费服务。

## 模型与依据

![前围与脚踏的侧视图](side.jpg)

[FeiYi-od](https://github.com/FeiYi-od) 参考约 41 秒的实车近拍，重绘鲸鱼侧贴、踏板、车牌和操作提示，按可见结构搭建前篮、头盔、后轮和侧撑。鞍面针脚沿座垫轮廓等距排列，前灯加入凸透镜和环纹，尾灯两条灯带加入竖向棱纹，左右刹车线补上金属接头和带筋护套。[棚拍脚本](制作/studio.py)在渲染时给座垫、ABS 塑料、握把、喷粉金属和蓝色漆面添加细微凹凸纹理。实时 GLB 保留基础材质。

前轮后方的蓝色护板从踏板侧裙连续上收，内侧深色脚窝向座垫方向后移，轮拱中部为前轮和挡泥板留出转向空间。两个落脚点后移 55 毫米，座下罩壳为脚跟和小腿留空，传动箱前端收在踏板下方。模型中离地 323 毫米处，车身中线从脚窝前壁到轮拱外表面相距约 85 毫米。

尺寸沿用小蓝的骑乘基准，轴距约 1.04 米，轮胎半径约 0.19 米，座面高约 0.776 米。灯内构造、头盔内衬、牌面小字、刹车内侧和安装件根据外形估配，未做实车测绘。展示牌上的圆印写作「五山试骑」。贴图没有使用拍摄原帧。

- `蓝鲸号.blend` 保留分件、曲线和打包贴图。单位为米，+Z 向上，+Y 向前。
- `blue-whale.glb` 以 +Y 向上、−Z 向前，静态网格按关节合并。此版含 281,267 个三角面、36 个节点和 10 张内嵌图。车轮、车把、铃铛、双刹把、曲柄、脚蹬、侧撑、头盔和盔带可独立驱动。动画由试骑页控制，单独打开模型时车辆停放在原点。
- 骑手通过 `PalmL`、`PalmR`、`SoleL`、`SoleR` 和 `Sit` 对齐握点、踏板与座位。若接入主游戏，还需登记车辆、碰撞与上下车位置，并在校园实测通行。

## 从源码复建

从仓库根目录进入本模块。以下命令使用 Node.js 26、npm、Blender 5.2.2 和自带的 glTF 2.0 导出器。重建会覆盖同名输出。图案使用本机字体，Windows 下用微软雅黑和 Segoe UI，其他环境的字形或抗锯齿可能有差异。需要完全相同的贴图时，可直接用发布包里的 PNG，跳过绘图命令。

```sh
cd models/blue-whale
npm --prefix 制作 ci
node -e "process.env.FIXED_PLATE='HL237673'; require('./制作/art.cjs')"
blender --factory-startup -b --python-exit-code 1 -P 制作/build.py -- skip
```

`art.cjs` 生成十张贴图。上述命令固定静态车号，直接执行 `node 制作/art.cjs` 会随机生成。默认复建流程用 `skip` 导出本目录中的 Blender 工程和 GLB，随后可分别打包试骑页或渲染。

### 打包离线试骑页

保留同一版本的 `engine/`。打包基线为 [五山主线 062da711](https://github.com/KevinYoung-Kw/scau-wushan/tree/062da711da435486f125fe7fd8e1a6acab1e8f7e/engine)，用到 `engine/src/`、`engine/content/`、`engine/art/takes/welcome.json` 和 `engine/public/models/player.bin.gz`。在完整仓库内执行第一条即可。独立解压源码包时，改用 `node 制作/pack.cjs "/path/to/scau-wushan/engine"` 指向上述版本。

```sh
node 制作/pack.cjs
npm --prefix 制作 test
npm --prefix 制作 run test:browser
```

第一条生成 `蓝鲸号试骑.html`。第二条运行平地骑行测试，第三条使用 Playwright 在本机 Chrome 检查取盔、戴盔、启停、灯光、响铃、视角、码面放大和窄屏布局，并检查页面是否发起外部 HTTP 请求。触屏用例同时按住加速和转向，分别检查触摸取消、键盘与触屏共用油门、窗口失焦、刹停和还盔。截图保存在 `制作/`。已安装 Edge 时也可设置环境变量 `CHROME_CHANNEL=msedge`。浏览器模拟不能替代真机触屏测试。

[平地模拟](制作/motion.test.mjs)限速 25 km/h。下表按 90 Hz 比较，主仓小蓝基准来自上述版本，数据只用于游戏调校。

| 项目 | 小蓝 | 蓝鲸号 |
| --- | ---: | ---: |
| 静止加速至 25 km/h | 1.37 秒 | 1.20 秒 |
| 25 km/h 松油滑停 | 11.28 米 | 8.01 米 |
| 25 km/h 全力刹停 | 2.97 米 | 2.53 米 |
| 25 km/h 最大前轮转角 | 10.27° | 6.46° |

### 渲染与校验

[转向检查](制作/check_steering.py)会在左右各 31.5° 的范围内抽查 221 个转向角，检测前轮、前叉和挡泥板与前护板、踏板和转向座的相交情况，同时检查五个车壳部件的网格自交，并测量前护板中线五个高度的内外间距。

```sh
blender --factory-startup -b 蓝鲸号.blend --python-exit-code 1 -P 制作/check_steering.py
```

检查骑姿时，先用同一版模型构建试骑页。运行下方命令会在浏览器取出静止和 25 km/h 直行时骑手变形后的双脚及小腿网格，转到车体坐标系，再交给 Blender 与前后护板、踏板和传动部件共七组网格检查相交。该命令同时运行上面的转向检查。可用环境变量 `BLENDER` 指定可执行文件。

```sh
node 制作/check.cjs --fit
```

从已保存的工程渲染。发布版使用 RTX 5080、Cycles 和 OptiX，`ultra` 在原生 15360 × 8640 画布上分块采样，只输出一张 `蓝鲸号-16K.png`。请先检查控制台的 `Render hardware` 是否列出预期设备。单张 16K 渲染需要较多显存和内存。

```sh
blender --factory-startup -b 蓝鲸号.blend --python-exit-code 1 -P 制作/studio.py -- ultra
```

另选 `hq` 可输出九张 3840 × 2560 PNG，含整车、侧面、车把、车牌、扫码区、前篮、后轮、实拍角度和后侧。

```sh
blender --factory-startup -b 蓝鲸号.blend --python-exit-code 1 -P 制作/studio.py -- hq
```

在独立 Python 环境安装校验依赖。默认检查 GLB 结构、交互节点和三处内嵌码面的一致性。已生成 16K 时在最后一行加 `--ultra` 核对 PNG 尺寸和完整性，已生成九张常规图时加 `--hq` 核对九张尺寸和三张近景码面。两项可同时使用。

```sh
python -m pip install Pillow zxing-cpp
python 制作/verify.py
```

## 在主线校园内复测

[校内试装脚本](制作/check-campus.mjs)在独立的无头浏览器中运行。准备好本目录的 `blue-whale.glb`，另备已安装引擎依赖的[主线 534d3bb1](https://github.com/KevinYoung-Kw/scau-wushan/tree/534d3bb162eb88e51a3697ea36151c19401374cf)完整副本。从该副本的 `engine/` 目录执行以下命令。可用 `CHROME_PATH` 指定 Chrome 可执行文件。

```sh
node scripts/build.mjs --map=campus --dev
node /path/to/models/blue-whale/制作/check-campus.mjs . local/blue-whale
```

脚本仅在测试页面里装配通过手机召来的这一辆小蓝。车轮、车把、侧撑和车身使用蓝鲸号，按模型自带的握点、踏板和座位适配骑姿。沿用引擎的可穿戴头盔并把取还位置移到前篮。地形、碰撞、动力和人物动作均由主线处理。脚本依赖未压缩开发版的视图接口，遇到不匹配的构建会停止。不会更改主仓源文件、车队登记或玩家存档。

本次在西北广场通过手机召车、取盔上车、加速、右转、制动、下车和还盔。前后轮心与主线物理轴心的偏差均小于 1 毫米。右转采样速度为 21.84 km/h，制动后速度归零，骑手下车后双脚落地。输出目录包含各阶段截图和 `ride.json`。本次验证范围是广场短途试骑，独立页的触屏和前篮取盔动画另由 `check.cjs` 检查。

## 来源与许可

- 建模脚本按 [GPL-3.0-only](../../LICENSE) 提供，试骑程序和工具以各文件的 SPDX 声明为准。品牌、名称及标识归各自权利人。本作是独立建模和游戏演示。
- 骑手复用五山引擎的 [createAvatar](../../engine/src/view/avatar.ts)、骨架、骑姿和 `player.bin.gz`，取盔位置改为前篮。原版学生网格来自 Mint 的 [Young Man in White T-Shirt](https://mint.gg/free-3d-models/young-man-in-white-t-shirt)，基础网格按 [CC0](../../engine/docs/avatar.md) 提供。动作与其他素材各有来源，见[人物说明](../../engine/art/NOTICE.md)、[引擎许可](../../engine/LICENSING.md)和[第三方声明](../../engine/src/vendor/LICENSES.txt)。
- Three.js r187 按 MIT 许可提供。打包时将[本模块声明](制作/NOTICE.txt)和引擎第三方声明一并写入 HTML。
- 三段铃声截取自贡献者提供的实拍音轨，分别在约 33.76、34.75 和 36.47 秒处。两段单响交替播放，另有一段连响。仪表、车牌和后轮共用贡献者提供的 41 × 41 码面矩阵。拍摄原片未随源码分发。
