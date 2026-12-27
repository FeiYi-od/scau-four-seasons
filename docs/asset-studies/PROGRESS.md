# 五山校区 · 投稿进度

最近复核的上游为 [5e8b930](https://github.com/KevinYoung-Kw/scau-wushan/commit/5e8b9301c2a8aa9f55ef833655bbe7aabaf9b2fa)。同步时对照[补建任务书](../../docs/progress/districts/missing-only.md)和[逐栋表](../../docs/progress/districts/exteriors.csv)查重。下表记录源码接受情况，整校安装与线上发布须单独验收。

| 范围 | 投稿 | 当前情况 |
|---|---|---|
| 启林南运动场 | [#74](https://github.com/KevinYoung-Kw/scau-wushan/pull/74) · [全场与踩沙](qilin-south-stadium/) · [主席台试装](qilin-west-stand/) | 独立全场已复建。游戏里西侧约 40 米为试装，东南侧有可踩出脚印的沙坑。正式换场与主仓合入待核。 |
| 洪泽湖北岸 12、13 号楼 | [#25](https://github.com/KevinYoung-Kw/scau-wushan/pull/25) 已合并 | 可分别导出。另有 [#37 的六人间试装](https://github.com/KevinYoung-Kw/scau-wushan/pull/37) 已合并，整校替换前需复核实测尺寸和临湖地坪。 |
| 黑色网篮购物车 | [#26](https://github.com/KevinYoung-Kw/scau-wushan/pull/26) 已合并 | 四个脚轮可独立旋转，乘坐演示只在本分支。 |
| 东门、西门 | [#27](https://github.com/KevinYoung-Kw/scau-wushan/pull/27) 已合并 | [主仓门区装配说明](https://github.com/KevinYoung-Kw/scau-wushan/blob/6acf2f609e2fd222e3a6bd014fe9089fe8781f87/engine/docs/gates.md)记录了两处入口的坐标、底本和碰撞。东门广场仍使用原分区工程。 |
| 东门修订 | [#32](https://github.com/KevinYoung-Kw/scau-wushan/pull/32) 已合并 | 9 组门禁控制、四层外卖架、圆弧减速带、白色直行箭头及每格 20×20 砖的拼花铺地，可用[离线浏览页](east-viewer/)复查。 |
| 东门与林下停车场 | [#57](https://github.com/KevinYoung-Kw/scau-wushan/pull/57) 已合并 | [同机位对照](east-parking/) · [入库演示源码](east-parking/viewer/)。[主仓装配记录](https://github.com/KevinYoung-Kw/scau-wushan/blob/6acf2f609e2fd222e3a6bd014fe9089fe8781f87/docs/model-deviations/east-gate.md)确认两排共 26 格、52 个轮挡。12 辆展示车仅在独立场景，游戏内车位留给可驾驶载具。 |
| 东门入库测试 | [#64](https://github.com/KevinYoung-Kw/scau-wushan/pull/64) 已投稿，待审 | Blender 复核南排第 5、7、9 位的左右轮挡、入库净距与四轮接地。6,897 个采样姿态通过。仅验证独立场景的几何关系。 |
| 紫荆小巴和泰山九栋站 | [#29](https://github.com/KevinYoung-Kw/scau-wushan/pull/29) 已合并 | 初版可动车体、历史站牌和道路场景。新座位布局见下一行。 |
| 紫荆小巴实拍修订 | [#35](https://github.com/KevinYoung-Kw/scau-wushan/pull/35) 已合并 | 司机旁仅 01 号，后五排各三人，合计 16 个乘客位。细化驾驶舱、扫码贴、收费表与分段雨帘。17 套腰带可独立切换，含手咪、按键和驾驶姿态挂点。 |
| 紫荆小巴驾驶位手咪 | [#65](https://github.com/KevinYoung-Kw/scau-wushan/pull/65) 已投稿，待审 | 校园引擎源码构建实测。接管后按住 K 或长按手咪，红灯亮，松开回弹。保留到站绿灯，仅本地模拟。[按下](shuttle-radio/keyboard-tx.png) · [松开](shuttle-radio/keyboard-off.png) · [触控](shuttle-radio/touch-tx.png) |
| 紫荆小巴乘车动作 | [独立试驾](test-track/) 已更新 | 驾乘人员跨步、落座、拉带和解带，全员扣好才能发车。手咪可按键对讲。沿途可上下客，两端可离车停放。 |
| 紫荆小巴实景路测 | [泰山九栋与紫荆路](test-track/#泰山九栋实景路测) | 已在仓库的泰山路段试车。数字时速、双指针、挡位和提示灯随车况变化，可按 I 查看仪表、H 鸣笛、M 切换车声。 |
| 历史区十四号楼 LS-012 | [#30](https://github.com/KevinYoung-Kw/scau-wushan/pull/30) 已合并，地脚和旧门阶仍需现场核实 | 轮廓 383469182，单体候选，实拍与底本有高差。 |
| 车辆过减速带 | [#50](https://github.com/KevinYoung-Kw/scau-wushan/pull/50) 已合并 | [主仓引擎](https://github.com/KevinYoung-Kw/scau-wushan/blob/e2149aa5f2d28ba985342ee34982c8588e1ab1cd/engine/docs/speed-humps.md)已接入紫荆桥西接路和东门单车闸，按车轮接触计算减速、起伏和侧倾。两轮车可沿低边绕行。 |
| 紫荆桥精修 | [#51](https://github.com/KevinYoung-Kw/scau-wushan/pull/51) 已合并 | [同机位对比与减速带剖面](zijing-bridge/)。主仓已[装配精修桥并校正过桥方向、步行支撑和侧向碰撞](https://github.com/KevinYoung-Kw/scau-wushan/blob/6acf2f609e2fd222e3a6bd014fe9089fe8781f87/docs/model-deviations/zijing-bridge.md)。 |
| 紫荆桥及东引道减速带 | [#68](https://github.com/KevinYoung-Kw/scau-wushan/pull/68) 已投稿，待审 | [四段驾驶实录](zijing-bridge/)来自校园游戏。三组大带与三组四连小带共用轮胎接触，按质量、轮径和轴距调整反馈。27 种底盘共 636 次双向穿越通过。连续压带会叠加残余侧摆。小蓝同速直行可因前一丘留下的晃动不同而回稳或摔倒，方向和刹车均可救车。见[双画面对比](zijing-bridge/#两轮车下坡)。小带高度按模型估算。[路面接缝色差](https://github.com/KevinYoung-Kw/scau-wushan/issues/66)仅提建议。 |
| 教四北侧 · 东区实验楼 TS-006 | [#69](https://github.com/KevinYoung-Kw/scau-wushan/pull/69) 已投稿，待审 | [三组同机位对照](eastlab-plinth/)。东北角外廊沿坡补基座、踏面与侧向碰撞。复核入口双向步行、车体扫掠及旧档位置。基座样式待现场核对。 |
| 泰山快递站 | [#56](https://github.com/KevinYoung-Kw/scau-wushan/pull/56) 已合并 | [五个机位预览](taishan-express/) · [主仓分区源件](https://github.com/KevinYoung-Kw/scau-wushan/tree/6acf2f609e2fd222e3a6bd014fe9089fe8781f87/src/districts/taishan/express)。主厅、空架、取件柜、蓝篷、京东和顺丰标志已独立复建。[主仓装配记录](https://github.com/KevinYoung-Kw/scau-wushan/blob/6acf2f609e2fd222e3a6bd014fe9089fe8781f87/docs/model-deviations/taishan-express.md)确认主厅、取件柜、钢架和蓝棚已接入，树木与道路复用校园场景。 |
| 泰山游泳馆、室外泳池 | 已有主体 | 跳过，未重复建模。 |

本表以主仓源码为准，未复核[官网游戏](https://kevinyoung-kw.github.io/scau-wushan/play.html)当前部署版本。

已核对 [#33 的 11 款载具](../../game/rides/README.md)。[主仓紫荆小巴环线](https://github.com/KevinYoung-Kw/scau-wushan/blob/6acf2f609e2fd222e3a6bd014fe9089fe8781f87/engine/docs/zijing-loop.md)已引用本分支的独立试驾，并采用 #29 与 #35 的车体修订，共 16 个乘客位。主仓已独立实现环线运营、上下车与驾驶接管。以下手动对讲、逐座查带和扫码拉近等描述仅指独立试驾。另已同步 [#38 天河区国家档案馆](https://github.com/KevinYoung-Kw/scau-wushan/pull/38)。这里没有修改整校统计。上下客使用虚构练习环线，单独的实景页沿紫荆路手动路测。司机和乘客均复用引擎的基础学生角色。可跟拍上车、系带、驾驶和下车。试驾可手动开车或选择 01 至 16 号座乘车，第一、第三视角独立切换。乘客模式自动停站，点二维码拉近镜头时班车照常行驶。尾排加深踏板和下部围栏为估算，未计入上游车体。每班最多同时 8 名乘客。

[渲染图集](README.md) · [离线演示与复建方法](test-track/)
