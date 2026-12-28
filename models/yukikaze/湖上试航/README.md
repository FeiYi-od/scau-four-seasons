<!-- SPDX-License-Identifier: MIT -->
# 洪泽湖单舰试航

[下载离线试航页与航区数据](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/yukikaze-hongze-v1.0.0) · [在五山引擎内从岸边登舰](../校内预览/README.md) · [舰上完整操作](../README.md)

![洪泽湖上方的舰外跟航视角](hongze.jpg)

下载 `yukikaze-hongze.html` 后用 Chrome 或 Edge 打开。页面自带一艘原尺寸、打码旗的雪风号，以及五山地图中的洪泽湖和周边地物。无需另行下载模型或登录。

- 从舰外跟航开始，按 **1** 坐到驾驶位，**3** 回舰外，**C** 切换。**W / S** 调整车钟，**A / D** 打舵，**X** 停车。持续按 **S** 可减至零后倒车。
- 先沿初始航向直行，接近岸边会减速停车。反向给车即可退出。湖内前进上限为 3.6 米/秒，倒车上限为 1.2 米/秒。船体很长，适合短航和小幅转向。
- **2** 步行，**E** 交互，登上炮位才能操控。**R** 复位。原有舱室、舷梯、救生设备、炮座和声音沿用海试代码。开阔海域的独立试航仍可单独构建。

## 复建

基于五山项目的仓库版本 `062da711`，使用本机 Chrome、Node.js、Python 及 Blender。在 `models/yukikaze` 下执行。Blender 不在 PATH 时，可给第一条构建命令加 `--blender` 和可执行文件路径。

```sh
python -m pip install numpy "shapely>=2" pillow
npm install --no-save --no-package-lock three@0.180.0 esbuild@0.25.10 playwright@1.57.0
python build.py --model-only
python 湖上试航/build.py
python 湖上试航/verify.py
node 前端/build.cjs --lake 湖上试航/build
node 前端/shore.test.mjs 湖上试航/build/lake.json
node 前端/lakecheck.cjs 湖上试航/build
```

成品为 `湖上试航/build/雪风号湖上试航.html`。两份 Python 脚本均可指定 `--engine`、`--ship` 和 `--out`，打包与测试命令须使用相同输出目录。打包时校验船模指纹和旗面。网页内含地图署名及许可，来源见引擎的 [CREDITS.md](../../../engine/content/campus/CREDITS.md)。

## 航区和检查

只读取洪泽湖水面 `campus.water.m736.p206`，水位为引擎坐标 −10.03 米。船体的水平包围盒约 118.51 × 11.76 米。按岸线内收 3 米，扣除树木及伸入航道的场景几何，生成可航区域。初始航向约 286°，沿该方向验证了 55 米直航范围，船体距原岸线最小约 8.34 米。水面、几何和模型指纹记录于 `lake.json`。

控制器每步检查整舰转向时扫过的区域和停车所需距离。单元测试覆盖缺口、内岛、倒车、转向和岸边停车。独立校验脚本复核水面、全舰轮廓、航段和旗面。浏览器测试断网打开最终文件，覆盖驾驶、步行、炮位和触屏视口。

这是游戏内的平面避岸检查。地图没有提供可供本次验证的湖底测深数据，未模拟实际吃水、搁浅或水下障碍。
