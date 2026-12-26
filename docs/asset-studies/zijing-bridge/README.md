# 五山 · 紫荆桥试装与减速带

[投稿进度](../PROGRESS.md) · [复建方法](https://github.com/FeiYi-od/scau-four-seasons/tree/567ca9afb62f62cd0680c70700087ba5a3009dd0/src/campus/addons/zijing_detail) · [装配偏差](https://github.com/FeiYi-od/scau-four-seasons/blob/567ca9afb62f62cd0680c70700087ba5a3009dd0/docs/model-deviations/zijing-bridge.md) · [车辆接触计算与路测](https://github.com/FeiYi-od/scau-four-seasons/blob/8ac3a9c5fc0511ccf3a0c210a82d85330dd2a47f/engine/docs/speed-humps.md)

## 两轮车下坡

[同速过带与失衡救车对比（双画面 15.5 秒，MP4）](zijing-stack.mp4) · [连续冲击改动](https://github.com/FeiYi-od/scau-four-seasons/commit/8ac3a9c5fc0511ccf3a0c210a82d85330dd2a47f)

![同车、同车道，进入四连小带前车速均为 28.98 km/h，残余摆幅分别为 0.35° 和 1.05°](rider-stack.jpg)

在校园本地试装版的紫荆桥东引道，选小蓝电动车，沿 Z 482.1 向东骑。两次都按 E 上车，随后只按住 W，分别从 X 622 和 X 600 起步。第一座平顶丘在 X 628，后面的四条窄带在 X 656 一带。起步越早，第一次压带时车速越高。画面按到达 X 653 的时刻对齐。

| 试骑起点 | 第一座丘前车速¹ | 四连小带前车速² | 残余摆幅² | 全程直行的结果 |
| --- | --- | --- | --- | --- |
| 近丘 X 622 | 23.11 km/h | 28.98 km/h | 0.35° | 大幅摆动持续约 0.39 秒，随后恢复 |
| 桥上 X 600 | 28.98 km/h | 28.98 km/h | 1.05° | 失稳累积到 1.25 秒，约在 X 668 离车摔倒 |

¹ 取首次经过 X 625.7 的录像帧。² 取首次经过 X 653 的录像帧。摆幅由摆角和角速度共同估算，快速摆过直立位置时仍有惯性。试装录屏每秒 30 帧，按键、车速和摆幅来自逐帧记录，两处定格用于比较。所有参数仅用于游戏体验，未经实车标定。

### 挽回平衡

录像约第 10 秒起，两边都从桥上起步，持续失衡约 0.92 秒时向右倾斜。左画面轻点 D 约 0.30 秒，右画面按空格约 0.47 秒。两次都稳住并继续骑行。左倾时轻点 A，回正就松手。摔倒后松开 W，等车停稳，按 E 扶车，再按 E 上车。车把被护栏挡住时可先召回到空地。

运行 [复测用例](https://github.com/FeiYi-od/scau-four-seasons/blob/8ac3a9c5fc0511ccf3a0c210a82d85330dd2a47f/engine/tests/hump-balance.test.ts) 还可以在同一起点比较先减速与全速骑行。先以 70% 油门过第一座丘，X 635 恢复全油门，进入四连小带前也能达到 28.98 km/h，并且可以直行通过。低边绕行、悬空轮、错误修正、存档回放和摔倒后扶车分别有测试覆盖。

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
