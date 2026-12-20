# 东实南翼 423 到露天屋面

这是一条可关闭的**游戏补建路线**。它只在装配东实可选包并启用 `--access` 时存在，不能用作真实校园导航。六楼沿原楼梯再走两跑，穿过 RF 门到南翼露天屋面。屋面门保持常开。路线不要求电梯、跳跃或屋面传送点。

## 原件和补建边界

原件来自 [R79](r79-blender.md) 中保留的 R60 东实、静态主梯与[文字](eastlab-signs.md)。R60 的 `day60/lab/block.py` 在 `core` 的第六层停止生成梯级，用横栏封口。`floorplate` 在顶层生成连续整板，`roof` 里的梯房是实心块。原门板和百叶后无通道。屋面设备检修梯从屋面起步。R79 三角面复核了上述构造。

- 按原楼体局部米制坐标裁开南翼东侧一座梯井。楼体、首层门、四楼 423、原屋顶盖和其它朝向保持原基准，未改地形或物理控制器。原封板与第五层半平台之间的净空仅 1.707 米，缩短封板后为 3.635 米。
- 复用原五楼的双跑梯级、楼梯梁、防滑条、灯条、栏杆和门扇。新增 24 级的水平进深各 0.288 米，共升高 3.866 米。逐级生成支撑，无合成坡面。每级按左中右三条垂线复测，72 处均穿过楼板开口，最小净空 2.379 米。
- 南门两扇开启玻璃与拉手补上固定接触。屋面门取原门板绕铰链转出，保留百叶和门口 14 毫米金属门槛。补建窗、门楣、推杆和防护栏，沿用原工程材质。RF 层牌取自原稿 5 / 6 与 FLOOR 的字形。抽样净高为南门 2.425 米、423 门 2.168 米、屋面门 2.024 米。采样宽度见 `audit.py`，这些值描述模型。
- `source.json.roof` 记录 `status=game-addition`、局部开洞、路径和变换。对象原始面号在 `changed`，`cutBoxes` 每项自起始面取 12 面，`remove` 为左闭右开区间。受影响的原对象保留原 ID。七组新增对象独立使用 `taishan-eastlab-roof.` 前缀。每项 `derivedFrom` 保留原件 ID、对象内起始面号及数量。文字引用按标识包全局面号。基准为东实南翼第三梯井，原点与姿态由 `geometry.py` 给出。
- 游戏补建索引和 GLB 必须一起安装。查询只在模型摘要一致时提供补建页。原有东实与标识页仍可按旧 ID 查询原件。新页按 GLB 节点、primitive 和面号核对，`source.contacts` 列出对应实体，`source.status` 标注补建，查询本身不增加操作权限。

## 六座梯井的净空

加上 `--clear-landings` 后，南北两翼另外五座楼梯只缩短六楼死端封板，保留原横栏并补上对应接触。原站点 ID 和原件 ID 不变。五处原屋面仍封闭，只有南翼第三梯井有游戏补建的通顶出口。去掉这个参数即可复现单梯井版。

`audit.py` 以原三角面复核六座梯井的 30 个折返平台、六处门厅和上方楼板。六座楼梯第五层半平台原净空都是 1.707 米。修订后五处净空 5.506 米，南翼第三梯井 3.635 米，其余折返平台 3.617 米。四楼从六个楼梯口穿过原连桥和走廊进入 423 的路线共 96 段。沿中心线连续检查宽 44 厘米、脚面上方 6 厘米至 1.85 米的空间，原三角面包围盒未侵入。高度和扫掠验证与实际行走分开。

## 复现

从 `engine/` 目录执行。按[东实装配说明](../scripts/inspection/eastlab/README.md)准备 `LAB`、`R60`、`PROOF`、`SHOP`、`SIGN`。LAB 为同一批 R79 三组原始二进制面包的目录，R60 为含 `meta.json` 的原始 `day60/lab` 目录。用 Python 3.11 以上和 NumPy，Node 环境需已安装依赖。使用两个新目录。下列脚本不会写回原模型或正式地图。

```sh
ROOF=scripts/inspection/eastlab/roof
STUDY="$PWD/local/roof-study"
OUT="$PWD/local/roof-trial"
python3 -B "$ROOF/build.py" "$LAB" "$R60" "$STUDY" --access --clear-landings
python3 -B "$ROOF/audit.py" "$LAB" "$STUDY"
python3 -B "$ROOF/register.py" "$LAB" "$STUDY"
python3 -B "$ROOF/register.py" "$LAB" "$STUDY" --check
node --import tsx scripts/inspection/eastlab/stage.ts "$STUDY" "$PROOF" "$SHOP" "$OUT" --banner "$SIGN"
(cd "$OUT" && node scripts/build.mjs --map=campus)
node --import tsx "$ROOF/walk.ts" "$OUT"
node --import tsx "$ROOF/cores.ts" "$OUT"
node "$ROOF/screens.mjs" "$OUT"
node --import tsx "$ROOF/verify.ts" "$OUT" --cores
node --import tsx --test tests/map-lab-roof-route.test.ts tests/map-components.test.ts
```

只运行最后一条即可用登记过的五楼至屋面支撑样本复测控制器，不需要原模型。变更阶梯结构后用 `audit.py --save-fixture` 结合上述两个位置参数重新生成测试样本，核对差异后提交。要关闭补建，用另一个新目录执行不带 `--access` 的构建，跳过屋面专用复核和登记，按标准步骤装配原件。原装资产与新增版应分开保留。

## 验收

`roof-walk.json` 保存起点、落脚点、目标、楼层支撑和每帧最大位移。两次均从南院开始。途中只调用移动和转向。分别走三阶、缓坡进楼，进入 423 后折回四楼楼梯，步行至露天屋面，再下到南院。基线试装的两次往返为 424 和 428 个检查点，途中离地帧 0。视角见 `checks/roof` 的五张离线截图，见证相机独立于走控。最后的 `roof-report.json` 对齐行走、浏览器命中和同版 GLB。

在六梯井版中，`cores.ts` 用校园同一个控制器与地形。每条往返独立从对应起点生成角色，途中只移动和转向。六次从门厅到六楼返回，六次从四楼梯厅到 423 返回。试装记录共 2,064 个检查点、127,612 步模拟，约 2,404 米，未出现离地、传送或自动复位。每次在 `checks/cores` 存下实际支撑、目标和高度。加 `--cores` 的验收会核对所有 12 条记录和地图版本。单梯井版跳过 `cores.ts` 和 `--cores`。跨版本需重新实走。

## 423 座位诊断

`node --import tsx scripts/inspection/eastlab/roof/seats.ts "$OUT" "$REPORT"` 从真实四楼走廊步行进 423，对最近的椅子发出正常坐下请求。指定一个新 JSON 文件作 REPORT。角色在同一场景核对 47 席的脚下地板、落座点站立空间、正前方站位、到达候选的身体扫掠和实际退出计划。第 20 席保留原书包，不参与。左右和后方的几何候选不算坐下成功，移椅距离也只表示直立胶囊第一次避开桌边的位置。此脚本不挪动模型，不改动控制器。

基线试装 assembly8 的七次交互都返回 seat-blocked，47 席全在四楼活动地板，17 席落座点的站立胶囊接触桌边。六席有前方落脚候选，但进出轨迹都碰到桌端板。需另行验证拉椅、侧身入座和椅背避让。

用 `python3 -B scripts/inspection/eastlab/roof/seat_fit.py "$LAB" "$OUT" "$REPORT"` 对原件几何复查候选。17 把椅子的首次避让位移为 1–97 毫米，按毫米离散试算。与原 423 室内家具及其余椅子做移动全过程的三角面包围盒交叠检查，未发现冲突候选。两道桌排间的横向椅背间隔下限保持 0.771 米和 0.780 米。检查只说明这组移动在原房间内有空间，未写回原件。
