# 五山来信 · 骑小蓝

[下载离线版](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/ride-v1.0.0/wushan-ride.html) · [小黄和小蓝的车模](../models/) · [作品展](../docs/showcase/) · [共建手册](../REFERENCE.md)

下载后，用支持 WebGL 2 的新版 Chrome、Edge 或 Safari 打开 HTML。地图、模型、配乐都在文件里。当前骑行车辆为小蓝。车漆选项是网页创作功能，不能用来判断校园里有哪些车型。

![从牌坊出发，左上角小地图可打开小蓝车站](../docs/ride/controls.jpg)

| 想做什么 | 操作 |
| --- | --- |
| 起步、转弯、刹车 | W 加速，A / D 左右转，空格刹车，S 后退。手机可按住加速并同时转向 |
| 响铃、回到起点 | B 响铃，R 复位 |
| 换车漆、换地点 | 点小地图或骑行时按 4。地标会带入推荐的季节和光线 |
| 下车逛逛 | 1 环绕、2 步行、3 飞行、4 骑车。点画面可隐藏界面 |
| 等一束光 | 右侧换季，点时间调整日照 |

| 夏天的红满堂 | 综合体育馆 | 冬天的惠泽亭 |
| --- | --- | --- |
| ![红满堂](../docs/ride/red.jpg) | ![综合体育馆](../docs/ride/arena.jpg) | ![惠泽亭](../docs/ride/lake.jpg) |

## 自己动手

[Fork 仓库](https://github.com/KevinYoung-Kw/scau-four-seasons/fork)，把自己的版本克隆到本机。在 [customize.json](customize.json) 中把 `start` 从 `"gate"` 改成 `"library"`，就可以从图书馆出发。

在仓库根目录运行以下命令。只需要 Python 3.9+ 标准库。

```sh
python3 web/build.py
```

打开 `web/dist/wushan-ride.html`，检查起点是否变了。每次修改后重新构建并刷新即可。[把你的版本贴到作品展](../docs/showcase/README.md)。

### 加一个骑行起点

1. 骑到合适的位置停好，打开浏览器开发者控制台，输入 `[cycle.x, cycle.y, cycle.yaw]`。依次是东向米数、北向米数、从正北顺时针转过的角度。
2. 复制 `landmarks` 里的一项，修改 `id`、`name` 和 `position`。用 [places.json](src/places.json) 中对应地点的 **id 减一** 作为 `station`。`season` 从 0 到 3 对应春夏秋冬，`minutes` 为 450 至 1020 之间的 5 的倍数，`tilt` 调整初始俯仰角。
3. 把 `start` 改为新地点的 id，或在打开的 HTML 地址末尾追加 `#library` 之类的片段再刷新。重建后检查起步、转向和复位。

### 自定义车漆

以下是个人创作示例。在 [customize.json](customize.json) 的 `paints` 中把第一项改成你喜欢的颜色，例如下面这行。

```json
{"name":"晚霞橙","color":"#F47942"}
```

[骑行控制](src/ride.js) · [车身运动](src/bicycle.js) · [地形碰撞](src/profile.js) · [WebGL 渲染与车漆](src/gl.js) · [日照](src/sun.js)

网页使用压缩后的独立场景。修改 Blender 文件不会自动同步到网页。地形、通行范围、楼高和植被均有简化，请勿用于现实导航。

## 资料与署名

网页程序沿用 [MIT](../LICENSE-MIT)。模型、配乐、地图和第三方素材请分别核对来源，代码许可不覆盖第三方权利。配乐为本地合成的《过湖的风》。本项目为独立重建，校名与标识权利归原权利人。

- 地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。补充建筑数据来自 Shi 等的 East Asian Buildings（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）和 [Overture Maps](https://overturemaps.org/)。网页对数据做了局部坐标转换与简化。
- 天空与材质取自 [Poly Haven](https://polyhaven.com/license)，环境人物参考 [Mint](https://mint.gg/free-3d-models/collection/casual-people)，CC0。
- Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA. All rights reserved.
