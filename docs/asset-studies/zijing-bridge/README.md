# 五山 · 紫荆桥试装与减速带

[投稿进度](../PROGRESS.md) · [复建方法](https://github.com/FeiYi-od/scau-four-seasons/tree/567ca9afb62f62cd0680c70700087ba5a3009dd0/src/campus/addons/zijing_detail) · [装配偏差](https://github.com/FeiYi-od/scau-four-seasons/blob/567ca9afb62f62cd0680c70700087ba5a3009dd0/docs/model-deviations/zijing-bridge.md) · [车辆接触计算与路测](https://github.com/FeiYi-od/scau-four-seasons/blob/eff2268ea2f6be52f1eecdadf848e98905d5b079/engine/docs/speed-humps.md)

## 两轮车下坡

[直行、方向修正、刹车和摔倒对比（23.5 秒，MP4）](zijing-balance.mp4) · [车身侧摆与回稳](https://github.com/FeiYi-od/scau-four-seasons/commit/eff2268ea2f6be52f1eecdadf848e98905d5b079)

![小蓝下坡过带，顶部平衡标尺随车身移动，提示轻点 D 或空格减速](rider-balance.jpg)

在主游戏本地试装版中，从 X 600、Z 482.1 骑小蓝向东下坡。按 E 上车，按住 W 前进，左倾时轻点 A，右倾时轻点 D，回正就松手。也可按空格减速。标尺在侧摆时出现，回稳后消失。录屏使用同一出发姿态，从 X 650.5 附近截取，每秒 30 帧。录制模式隐藏游戏界面，画面中的按键、车速和倾角由逐帧记录生成。

| 片段起点 | 玩家操作 | 结果 |
| --- | --- | --- |
| 00:00 | 保持全速直行 | 先左倾 10.8°，随后右倾 7.4°，再一次左倾约 5.1°，逐渐回稳 |
| 00:04 | 第一轮左倾轻点 A，右倾轻点 D | 每次按约 0.27 秒，下一轮左倾降到约 3.2° |
| 00:08 | 车身已经左倾约 8° 时短按空格 | 车速降到约 12 km/h，随后向右摆幅约 1.8° |
| 00:13 | 连续向倾斜的反方向打把 | 大幅摆动持续，约在 X 666 失衡离车。等车停稳，按 E 扶车，再按 E 上车 |

四款两轮车（小蓝、通勤单车、moped、云钛）全速直行都能通过东引道五组带。分别从 X 620 左右提前刹至 12 km/h、沿 Z 486.1 低边绕行，以及从 X 681、Z 479.9 向西上坡对照。前两种没有触发侧摆，上坡两组带的摆幅比下坡小。

另在小蓝和通勤单车持续失衡约 1 秒时保存状态。读回同一时刻，短按正确方向或刹车 25 个物理步都能回稳，继续反向修正才摔倒。车把若被护栏挡住，先用游戏原有召回功能移到留有空位的地方再扶车。参数用于游戏体验，未经实车标定。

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
