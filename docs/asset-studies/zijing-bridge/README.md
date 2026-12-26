# 五山 · 紫荆桥试装与减速带

[投稿进度](../PROGRESS.md) · [复建方法](https://github.com/FeiYi-od/scau-four-seasons/tree/567ca9afb62f62cd0680c70700087ba5a3009dd0/src/campus/addons/zijing_detail) · [装配偏差](https://github.com/FeiYi-od/scau-four-seasons/blob/567ca9afb62f62cd0680c70700087ba5a3009dd0/docs/model-deviations/zijing-bridge.md) · [车辆接触计算与路测](https://github.com/FeiYi-od/scau-four-seasons/blob/644b00e0e970ff1bd61d3b87a24f49648b58abe6/engine/docs/speed-humps.md)

## 两轮车下坡

[失衡、撑地、扶车再骑实录（13.1 秒，MP4）](zijing-fall.mp4) · [骑行改动](https://github.com/FeiYi-od/scau-four-seasons/commit/eb64ce372ab911513531e0c3b8da22d5549b48a5)

![电动车向一侧滑倒，骑手在另一侧屈膝支撑](rider-landing.jpg)

从紫荆桥向东下坡，起点 X 600、Z 482.1。录屏从 X 623 附近开始，持续按住 W 到失衡。约第 4 秒小蓝冲上四连小带，约第 5 秒骑手撑地，约第 8 秒开始扶车，最后重新跨上车。使用主游戏的碰撞、重力、角色骨架和现有扶车操作，录屏未叠加游戏界面或声音。

同一路段对照测试中，通勤单车、小蓝、moped 和云钛在车道内持续全速下坡时均在第一组四连小带失衡。提前减至约 12 km/h 后保持低速，或从 Z 486.1 处沿低边外侧通过，四款车均能连续通过五组。下表中单车从另一方向上坡，速度和轮胎接触过程也有差异。游戏按骑手重心、轴距、速度、转向、坡度与接触量计算，数据仅用于复现本次模拟。

## 主游戏过带实测

[四段驾驶实录（18.6 秒，MP4）](zijing-humps.mp4) · [本次引擎改动](https://github.com/FeiYi-od/scau-four-seasons/commit/fabdc495884bf9fd5d1869f2b9a93b89c632333f)

在本地整站构建中摆放车辆后，按 E 上车，全程按住 W。左下角显示实测车速，按每秒 30 帧录制。降幅是进入带区至离开期间的局部峰值减去此后的低点，车辆离开后仍可加速。各段起点和入带速度不同，表中是本次驾驶记录，未作实车标定。

| 起始 | 车辆和位置 | 观察 |
| --- | --- | --- |
| 00:00 | 紫荆小巴，桥西大带 | 21.26 → 19.66 km/h |
| 00:04 | 紫荆小巴，东引道第一座减速丘 | 18.89 → 16.98 km/h |
| 00:08 | 通勤单车，东引道第一组小带 | 24.93 → 21.48 km/h，连续起伏 |
| 00:15 | 紫荆小巴，同组小带 | 仍在加速，近乎无感 |

## 从泰山向主校区看

| 原桥 | 同机位局部试装 |
| --- | --- |
| ![原桥](old.jpg) | ![试装](front.jpg) |

| 机动车道 | 非机动车道 | 人行道 |
| --- | --- | --- |
| ![车道](road.jpg) | ![骑行](bike.jpg) | ![人行](walk.jpg) |

局部试装沿用底板和 15 座桥墩。新廊柱靠近小巴原航点，外挑步道超出旧支撑，需要结合导航和碰撞再装配。下图为 Blender 5.2.2 LTS 的 Cycles 渲染缩图，包含减速带近地剖面。

![西接路与桥面](overview.jpg)

## 车辆过带

| 小巴 | 自行车直过 | 电动车沿边绕行 |
| --- | --- | --- |
| ![小巴](hump.jpg) | ![自行车](cycle1.jpg) | ![电动车](blue3.jpg) |

上图为离线回放截图。车辆轨迹按校园引擎 90 Hz 模拟记录，周围显示试装模型。独立引擎分支保留原桥，增加西侧大减速带，并为东门现有两道小减速带补上轮胎接触。西侧大带的高、宽和位置为估算。上图中替换的路面与花箱只用于试装。

底图采用[五山校园 0bdcd52](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/0bdcd524fa12bdfc9f63e8f9bb89335062847b3d)，详见[校园素材署名](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/0bdcd524fa12bdfc9f63e8f9bb89335062847b3d/engine/content/campus/CREDITS.md)及[引擎授权说明](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/0bdcd524fa12bdfc9f63e8f9bb89335062847b3d/engine/LICENSING.md)。路网数据 © OpenStreetMap contributors，适用 [ODbL 1.0](https://www.openstreetmap.org/copyright)。采用贡献者提供的过桥视频作观察参考，未上传视频原件。
