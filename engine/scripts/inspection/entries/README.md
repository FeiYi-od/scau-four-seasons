# 按现役模型排查楼梯

从 `engine/` 离线运行。只需公开地图、项目依赖和新的输出路径。先用现场坐标做小范围查询。采集框应覆盖整条楼梯和入口外侧，最后一个数字是地表采样间距，WSP 踏面始终按原始精度读取。

```sh
node --import tsx scripts/inspection/sitefit/capture.ts local/observatory-mesh -820 -355 -754 -265 3 --authoring
node --import tsx scripts/inspection/entries/survey.ts local/observatory-mesh local/observatory.json --near=-780,-306,12
node --import tsx scripts/inspection/entries/survey.ts local/observatory-mesh local/observatory-walk.json --walk=c4d17d1313187fe9/10/922 --trace --strict
```

全校采集框用 `-1600 -1152 1600 832 8`。报告只纳入至少一处踏面中心在框内的梯段。`--near=x,z,r` 再按踏面投影与半径相交筛选。工具检查世界版本、层、WSP 与接触表指纹，并拒绝 `--relief-plan` 的装配前数据。正式复测须重新采集修改后的世界。两个命令都保留已有报告。

## 读报告

- 每个 `rows[].id` 是最低踏面一侧的 `page/chunk/sourceFace`。每级保存两块原三角面、材质、中心和宽深。按同一 WSP 版本的键查，不用临近楼名推定所有者。外门的 `groundFaces` 属于原建模集合，不能当成 WSP 面号。归属通过已放置的建筑部件核对。
- `samples` 按足迹中心及两肩采样。记录可见草面、上层铺石、原格网、最近可站层及其高度差。连续两级中心误差大于 8 cm 归入 `support`，侧边缺失归入 `margin`。草面超出踏步 12 mm 记 `soil`。若整级被邻近饰面覆盖达八成，优先列入 `overlaid`。离地超过 1.2 m 的起步单列 `raised`。原值和源面仍全部保留。
- 上述分组只提供排查线索。仪器提取的是至少三级连续、近似矩形、梯高 5.5–25.5 cm 的 WSP 踏面。旋转楼梯、单级门槛、独立 GLB 和非矩形踏面可能遗漏。高处设备层、实墙、栏杆、上锁门以及有意设置的中央分隔需要回看原模型。
- `portals` 单列当前外门台账，有名入口与未登记梯段可以分别检索。`--prior=路径` 可读同一版 `walk.ts` 的正式报告，附上台账路线的另一次实走结果。分区报告中 `matched=false` 只表示本次未识别，不能断定门已缺失。

## 实走和追查

用逗号分隔多个 `--walk=地址,地址`，或合用 `--near=x,z,r --walk=near`。默认走中、左、右三线，`--lanes=1` 只走中线。一次调试定位在底阶外完成，此后由同一玩家连续上行、停步、下行。无可判定的起步层时返回 `unresolved`。到达失败、腾空和行走偏离石面分别记录为 `incomplete`、`airborne`、`off-stone`。加 `--trace` 保留逐帧脚底与支撑。加 `--strict` 会先写报告，任何选中路线未通过都以非零状态退出。

`walk.blockedBy` 取自实际碰撞事件，`nearby` 是同一接触页里最靠近玩家胶囊轴取样点的面。它提供当前面号、回溯的原始面号、三角形坐标和距离，供复查时定位。实体、树干或没有相邻接触面的阻挡只列事件。现场应同时核对原作入口方向、原台地与立面，避免把真实封闭的墙拆掉。

带 `--trace` 时，`samples[].riser` 会记录能与下一级可见踏步前沿对上的原立面。仅当角色着地、脚底圆弧同这条边的相切预测与实测相差不超过 5 毫米时才写入。用 `id`、`sourceFace` 和 `activeFace` 核对接触页，`point` 为边上的最近点，`axisDistance` 是它到角色脚底球心的距离。预测使用角色半径和当前控制器的 12 毫米留隙，`error` 为实测脚高减去 `expectedY`，单位为米。若控制器留隙改变，应同步核对 `riser.ts`。这些字段只说明几何关系，不替代碰撞事件，也不改变 `off-stone` 或 `--strict` 的结果。最后一级缺少下一块踏面的证据，保留原始记录。

回归用 `node --import tsx --test tests/entry-survey.test.ts`。
