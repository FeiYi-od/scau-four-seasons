# 制作、试驾与核验两辆电动乘用车

`so7` 是低顶溜背，`cove` 是运动型 SUV。两台车分别使用实体 `fleet.so7`、`fleet.cove`。可以从手机召车，也可以从广场北侧道路走到任一前门上车。出发时按 C 进入第一人称，先打方向，观察前轮和双手，再起步、刹车或倒车。

## 设计尺寸

车长、车宽、车高和轴距分别参照[低顶车公开尺寸](https://new-ams.c.mi.com/global/post/881132)和[跨界车公开尺寸](https://www.mi.com/gr/discover/article?id=5011)。壳体、灯组、轮辐、标志、内饰和人物接触点均由仓内脚本建立。轮距、轮胎尺寸、行程、转向比与减速比是这两台游戏车的设计值。

| 车 | 长 × 宽 × 高（毫米） | 轴距 | 轮距 | 胎宽 × 半径 | 单向悬架行程 | 单速减速比 |
| --- | --- | --- | --- | --- | --- | --- |
| 粟米 So七 | 4997 × 1963 × 1455 | 3000 | 1682 | 248 × 356 | 72 | 9.4 |
| 粟米 悠七 | 4999 × 1996 × 1600 | 3000 | 1706 | 262 × 389 | 98 | 10.2 |

世界和模型均以米为单位，+Y 向上，−Z 向前，原点在两轴之间的轮底平面。表中车宽用于车身碰撞，不包括外后视镜。模型总外廓见 JSON 的 `bounds`。门扇的 `door` 数据定义右门竖轴与外沿，左门镜像，最大转角为 1.11 弧度。转向比均为 11.75。

## 从源码复建

在 `engine/` 目录运行。Python 环境需要 NumPy 和 SciPy。生成器只接受新输出目录，单车重做在目录后加 `so7` 或 `cove`。

```sh
python -m scripts.inspection.series local/series-01
python -m scripts.inspection.series.clearance local/series-01 so7 --margin .006
python -m scripts.inspection.series.clearance local/series-01 cove --margin .006
node scripts/inspection/street-preview.mjs local/check-so7 so7 local/series-01
node scripts/inspection/street-preview.mjs local/check-cove cove local/series-01
```

先看 `front`、`rear`、`driver`、`hands`、`axle` 等视图，确认目线、踏板、车门和轮辋。预览工具在 Node 和断网浏览器中解码 GLB，核对 SHA、部件、单位法线和驾驶室视线。通过后成对更新 `content/vehicles/<model>.json`、`public/models/<model>.glb.gz`。复核入库文件可运行下列命令。

```sh
python -m unittest tests.series_sweep_test
python -m scripts.inspection.series.clearance content/vehicles so7 --models public/models --margin .006
node --import tsx --test tests/cabin.test.ts tests/avatar-low-cabin.test.ts tests/strut-limit.test.ts tests/powertrain.test.ts
```

`clearance` 从各轮完整实物网格量出包络圆柱，连续覆盖自转、悬架行程和前轮左右各 0.725 弧度的内轮极限。它按三角形内点的距离下界细分，另按门轴检查完整开启弧。6 毫米是要求证明的最小间隙下界。证明只覆盖这八个车轮与车身、车门的几何关系。卡钳与轮毂的局部装配、路面碰撞及人体净空分别由装配预览、行驶和人物测试检查。负向回归临时换上 155 毫米长行程，八个轮位都应报出干涉。

壳体和内饰使用逐顶点颜色与 `_WS_PBR`。同侧前后轮只在完整顶点数据一致时共享缓冲，四个节点仍独立旋转与升降。卡钳跟随转角和悬架。驾驶员窄屏与中控共用一次绘制，显示挡位、车速、负荷和时钟。车速、轮角、电机声和方向盘都读取同一次车辆求解的状态。未配置 `electricReduction` 或 `springTravel` 的旧车保留原有传动和行程。

## 游戏内同机位检查

先安装 Node 依赖并准备可用的 Chromium。用一个终端构建并在本机启动，另一个终端运行脚本。选择单图构建时必须使用对应路径。

```sh
node scripts/build.mjs --dev --map=campus
HOST=127.0.0.1 PORT=4187 node scripts/serve.mjs
```

```sh
export WUSHAN_URL=http://127.0.0.1:4187/worlds/campus/index.html
QA_OUT=local/drive-01 node scripts/qa/electric-series.mjs
QA_OUT=local/touch-01 MOBILE=1 node scripts/qa/electric-series.mjs
QA_OUT=local/street-01 REFERENCE=1 node scripts/qa/electric-series.mjs
```

桌面与触控仿真都从出生点执行召车、上车、第一人称、转向、加速、刹车、夜间、降雨和下车。触控使用真实指针输入。每次运行输出 JPEG、状态、相机和渲染记录。外观取景仅改变拍摄视点，驾驶阶段使用游戏相机。对照组取同一广场、同一时间、相对车辆同一机位的两辆旧街车。原街车仍在原位置，采样召车只改本次浏览器运行的状态。

## 车门后视镜

`scripts/inspection/series/glazing.py` 使用驾驶员眼点与后方车道方向的角平分线确定玻璃法线。每块镜片写入所在车门节点的 `extras.ws_mirror`。其他作者可以使用相同字段。以下为示例参数，长度均以米计。

```json
{"schema":1,"center":[-0.14,0.33,0.24],"normal":[0.28,0,0.96],"size":[0.197,0.088],"radius":1.35}
```

`center` 是相对于门轴节点的镜片中心，位置稍靠驾驶员一侧以避开静态玻璃表面。`normal` 是面向驾驶员的单位法线。`size` 为椭圆的完整宽高，`radius` 是凸面曲率半径。局部 Y 轴朝上。驾驶视角沿镜面边界做离轴投影，用近轴光学近似表现凸面扩大后的视野。切换到另一侧时更新取景，镜片之外没有额外覆盖层。

高画质第一人称只绘制当前视野内最靠近中心的一块。目标最长边 224 像素，停车约 5 Hz，行驶至多约 20 Hz，换镜、急转或大幅位移立即刷新。水面、玻璃与地板先申请同一帧唯一的反射机会。目标忙且上一张画面已经失效时显示实体镜片。小屏、软件渲染、低分辨率和第三人称沿用实体材质。离开第一人称或打开手机即释放镜面纹理。

```sh
node --import tsx --test tests/wing-mirror.test.ts tests/reflection.test.ts
QA_OUT=local/mirror-01 node scripts/qa/wing-mirror.mjs
```

几何测试旋转整辆车，对左右门分别投射 157 条驾驶员视线和对应反射光线，验证车门不会遮挡镜片，车侧仍在图像边缘。WebGL 脚本记录左右回看、前视、起步、下车和逐帧性能。设置 `BASELINE_URL` 后，使用另一版本做相同操作。比较运行时开销时应确保两次使用相同的模型和环境。脚本读回一个像素同步 GPU，静止和前进分别取 120 帧，报告最低值、中位数、第 95 百分位与最高值。该测量包含 GPU 同步等待。
