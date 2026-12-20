# 六一运动场 · 东看台、器材室与球场接地

[现场进球门](https://kevinyoung-kw.github.io/scau-four-seasons/play.html#liuyi.kickoff) · [看台下](https://kevinyoung-kw.github.io/scau-four-seasons/play.html#district.liuyi.arrival) · [东北角器材室](https://kevinyoung-kw.github.io/scau-four-seasons/play.html#district.liuyistore.arrival)

采用 long45343 的 [#36 更新](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/36)及仓内已有的[燕山分区源码](../../src/districts/yanshan/model.py)。建筑细节的依据见[现场记录](../../src/districts/yanshan/evidence.md)。这一页记录分区进入游戏时的处理，尺寸均以米为单位。

## 坐标和高度

六一局部地坪在整校 Blender 里高 3.10。运行时将整校高度减去 6.13，因此局部地坪是 −3.03。局部看台坐标为 x 向东、y 向北、h 向上。用以下换算核对踏步与看台实体。

```text
θ = atan2(−0.563, 202.762)
c = cos(θ)       s = sin(θ)
X = −234.20  + c·x − s·y
Y = −3.03    + h
Z = −626.657 − s·x − c·y
```

[整校采集器](../../src/districts/scene.py)给出的顶点已带水平位置和方向。此时只换轴、换地坪，避免第二次旋转。模型导出时移到局部中心以保持精度，在[实体表](../../engine/content/packs/campus.liuyi.json)用相同中心放回。

| 位置 | 现象和原因 | 处理与复查 |
| --- | --- | --- |
| 旧看台、器材室与球门 | 新分区、基础地形与旧建筑层在同一空间里各有几何或碰撞 | [替换索引](../../engine/scripts/inspection/liuyi/replaced.json)按三个源文件指纹撤下对应旧片。更换底图后先复查来源，保留已有入口。球门由场地参数生成，场地转向时也随之转动。 |
| 跑道弯道、球门后 | 草的视觉抬高盖住低于草面特效的塑胶跑道，实际支撑高度仍正确 | [铺装遮罩](../../engine/scripts/campus/paving.ts)纳入原有跑道弧面。复查南北弯、沙坑和门线交界，保留草场与原有沙地。 |
| 看台下沿 | 跑道到原基座存在高差，容易在第一步被卡住 | 运行时补一段 0.82 米宽的平台，局部 x 从 −3.05 到 −2.23，y 从 −36 到 36，h 为 0.27。外沿与踏面共四个三角形，显示和支撑面来自同一份几何。 |
| 入口和座位 | 混凝土长凳没有单个座位编号，平台上方直接落点的净空有限 | 入口放第三条梯道下的跑道边。按五排坐面高度从低到高编号，四条 1.44 米通道留空。席距按 0.69 米估算，生成 460 个可坐位置。这是游戏交互点的数量，不能推算实际场馆容量。 |
| 电子屏与场地 | 原模型提供屏体。活动需要时钟、队名、比分和球网 | 复用同一块屏体。常态显示校园时间，开赛时显示比分。器材室保留建筑外观和实体碰撞，未添加室内玩法。 |

## 复建与验收

在仓库根目录，使用已安装 Python 建模依赖及 Node.js 依赖的环境运行。默认只核对产物。确认构件、入口和底图来源后，给第一条命令加 `--install` 才会写回引擎。

```sh
python3 -I -B engine/scripts/inspection/liuyi/stadium.py
cd engine
node --import tsx scripts/campus/paving.ts
node --import tsx --test tests/paving.test.ts tests/map-models.test.ts tests/map-district-catalog.test.ts tests/transfers.test.ts tests/football.test.ts
```

构件按分区里的名字选取，增加装饰件不会让墙错用下一个网格。改名、座面排数或高度变化时，检查 [stadium.py](../../engine/scripts/inspection/liuyi/stadium.py) 的来源选择和实际踏面。实机要从跑道沿四条梯道走上顶排，在不同分段坐下再起身，确认人和球不会被旧门框挡住。
