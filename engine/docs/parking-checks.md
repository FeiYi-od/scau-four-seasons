# 路面更新后的车辆验收

地图增加台阶、楼体、树干或新路面时，先在候选工作树运行以下检查。记录源码与数据版本，输出目录按轮次分开。

```sh
node --import tsx --test tests/parking-support.test.ts tests/cabin.test.ts
QA_OUT=local/bay01/directions node --import tsx scripts/qa/vehicle-directions.ts --natural --cadence=8
QA_OUT=local/bay01/routes node --import tsx scripts/qa/fleet-loop.ts
```

第一条检查初始车身、乘员净空、每个轮位下方的实际支撑与驾驶室进场步道。第二条以最后一段步行朝向按普通交互键，8 个模拟 tick 才更新一次输入，检查玩家是否自然选到目标并上车。第三条从每辆车的道路入口出发，走近、上车、驶离、刹停、下车走开，再走回同一辆车并再次登车。入口和出车的目的不同，两项都要跑。

发生失败时，先查 `report.json` 的 `failed[].reason` 和 `target`。前轮下新添的石阶可以让停车时的壳体通过检查，却在上车后的第一个滚动步阻挡车轮。若前轮陷入石阶，按两轮的真实支撑重算高度与俯仰，再对照新 GLB 和旧分区可见地面。若沿旧录制方向真的有了墙或树，更新 `scripts/qa/fleet-courses.json` 的驾驶输入，再跑完整流程。每一段是 `[档位, 行程米, 转向, 转角弧度]`，转向和转角可以省略，档位 0 表示刹停。保留所有碰撞、位移、离开距离和事件断言。

## 路面层的离线测量

```sh
mkdir -p local/bay01
node --import tsx scripts/inspection/roadbed/parking.ts local/bay01/roadbed
```

子目录必须不存在。该命令比较安装道路表层前后的同一位置，写入候选车辆 JSON、`audit.json` 和 `repark.json`，原内容保持不变。只处理实测受道路层影响且仍在同一层的汽车停车高度和步道。楼梯与亭台上单车的单独配准仍需目视检查。兼容存档使用 `repark.json` 中记录的变更前刚体中心，不能将轮胎平面坐标当成刚体中心，也不要覆盖玩家已移动过的车。

## 真实输入复测

先构建并在一个终端运行 `HOST=127.0.0.1 PORT=4187 node scripts/serve.mjs`。单图构建时将下方地址改成 `http://127.0.0.1:4187/worlds/campus/index.html`。浏览器脚本从对应版本的无画面报告读取键位和持续时间，只用调试命令设置初始路面位置。

```sh
export WUSHAN_URL=http://127.0.0.1:4187/
FLEET_INPUT=local/bay01/routes/report.json QA_OUT=local/bay01/desktop \
  node scripts/qa/fleet-loop-web.mjs 035 072 pond-001-04 life-045-02 teaching-hatch

FLEET_THUMB=.48 QA_OUT=local/bay01/stick \
  node --import tsx scripts/qa/fleet-loop.ts 035 072 pond-001-04 teaching-hatch
MOBILE=1 FLEET_INPUT=local/bay01/stick/report.json QA_OUT=local/bay01/touch \
  node scripts/qa/fleet-loop-web.mjs 035 072 pond-001-04 teaching-hatch
```

圆摇杆斜推时，油门和转向共享半径。这里的 `.48` 表示斜推时手指的纵向分量占摇杆半径的 48%，横向分量约为 88%。狭窄出口可以换较小的油门，例如 `life-045-02` 用 `.40` 单独测一轮。先按该角度录制行程，再向网页发送同角度的真实触摸事件，等摇杆确实到位才推进模拟。多层车库的连续转向需使用专门的车库脚本。
