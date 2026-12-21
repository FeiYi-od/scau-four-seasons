# 从主路找到一辆能骑走的车

在 M 大地图搜 113 或小黄113。选择车辆、开始导航。到车身侧面按 E，上车后用 W 加速、B 按铃、C 切换视角、空格刹车。骑行中也可以直接下车。车和人分别继续运动。需要召车或寻找骑过的车，在 P 手机里选出行。

## 可复用的内容接口

模型局部坐标为米，Y 向上，前方为 −Z。车辆的轮轴、踏板、座垫、手把、支撑脚与方向架都以同一底盘为基准。模型可切换，运动状态以世界内的实体 ID 为键。不同车的里程、铃声、滑行、被挪动记录和位置互相独立。

- `content/vehicles/stock.json`、`commuter.json` 保留原件坐标、网格面范围、旧碰撞来源、实际停车坐标及调整原因。掩码在真实车辆接手时隐藏静态投影，离开分区后已移动的车辆不会在原点复现。
- `ride.access` 的 `entry` 和 `stand` 是世界坐标。前者在车排的过道里，后者在能上车的一侧。`trail` 可提供从街道网格进入过道的实际折线。室内有独立进出口时可用 `paths` 的 `destination` 对准带有上车点的实体，路径需经过真实入口。华山停车层的例子见 `content/campus/parking.json`。
- `wushan.space.route({id:'fleet.stock.113'},'walk')` 中的 `requested` 仍是车辆的实时位置，`arrival` 是站位，`boarding.yaw` 是站好后看向车身的角度。最后到不了时保留 `approach` 或阻断原因。地图预览不会加载额外的物理页或替玩家移动。车一旦离开原车位，导航会在新位置重新找可达的一侧。
- 车辆编号与实体 ID 分离。H6716 对应 `fleet.commuter.hs-067-16`。L、P、H 分别取自 life、pond、hs 的来源名。提取工具、存档与协作者始终以完整 ID 连接数据。
- 物理兼容性用双端摘要确认。新添车辆、修正未用旧车位、保留已移动资产分开处理。升级先在隔离世界验证输入和目标位置。损坏的车辆状态仍会被拒绝。

## 旧档中的车位

楼体或地面改变时，检查车身、前后轮和上车点。已调整的车保持实体 ID。在 [bay-history.json](../content/campus/bay-history.json) 为同一批旧泊位登记一次原车身世界坐标，使用 **旧版存档里的物理中心**。把这组名字加入 [checkpoints.json](../content/campus/checkpoints.json) 对应版本的 `baySets`。若该版本还没有这辆车，由 `parkedTag` 新建即可，两种规则不能同时匹配同一辆车。

华山车棚的例子为 `hs67-old-dorm`。迁移只对仍在原位的闲置车生效。已借用、正在上下车、被召唤、移动过的车沿用存档。共享车辆的 245 条室外接驳由 `scripts/campus/boarding-paths.ts` 复建。车棚内的 16 条步行线路使用独立的楼层路径。车库自有车辆和购物车的接驳信息随各自内容包维护。

## 改动后复测

```sh
node --import tsx scripts/inspection/stock-mask.ts
node --import tsx scripts/campus/boarding-paths.ts --verify
node --import tsx scripts/qa/vehicle-directions.ts --walk
node --import tsx scripts/inspection/fleet-entry.ts local/b1-foot.json
node --import tsx scripts/inspection/fleet-exit.ts local/b1-ride.json
node --import tsx scripts/campus/finishes.ts
npm run test:fleet
```

华山 #37 按原车号保存 16 辆可骑单车，泊位布置在投稿车架与柱子之间，保留北侧通道。车位沿用原测绘坐标系，源对象和旧位置留在 `origin`、`bakedP` 与 `bakedYaw`。在重新生成旧车清单后，依次执行以下命令以对齐新车棚、重编步行接驳并实测进出。去掉两个 `--install` 可只校验现有数据，输出文件名需未被占用。

```sh
python3 -B scripts/inspection/hs17/parking.py --install
node --import tsx scripts/inspection/fleet-entry.ts local/h67-on-foot.json --install
node --import tsx scripts/inspection/fleet-exit.ts local/h67-on-bike.json
node --import tsx scripts/qa/vehicle-directions.ts hs-067-{01..16}
node --import tsx --test tests/parking-support.test.ts
```

车辆索引、静态接触或道路调整后，先在独立工作区以 `node --import tsx scripts/campus/finishes.ts --write` 重编铺面，再用 `node --import tsx scripts/campus/boarding-paths.ts --write` 重编车位连接。检查改动、物理测试与旧存档后才更新兼容表。一般的玩法与 UI 开发无需重编校园。

`vehicle-directions.ts --walk` 分别在广场无副作用地规划全程，再把测试起点设到各自道路接点，从该点开始按正常移动和交互指令逐段走到车旁上车。它只实走接驳段。华山原停车层的自行车另测反向驶出。要从广场连续跑到 113 号车再骑走，在服务运行时执行 `FILM=1 node scripts/qa/ride-story.mjs`。该脚本用地图和键鼠，不改角色或车辆位置。

## 调查结论

小范围起步不能证明玩家能从道路进入。绿榕园与田家炳体育馆的 102–106、136–138 曾被拟合到封闭墙体内的地面。将其重新投影到室外支撑面，前五辆沿路缘纵向排列，保留原网格的朝向记录。华山 13 栋 B1 的 H6701 至 H6716 沿北廊，经东梯旁通道和内院接西门。通行由场景的实际几何决定，不给车辆增加按地名触发的刹车或传送规则。

游戏并未登记每一辆远景交通工具。一个场地通过这里的测试仍不能证明每处路口、室内和台阶都可通行。

## 四轮车和到站接驳

当前华农数据包包括 4 辆初始车和 277 辆从原场景逐项迁出的路边车。后者按来源分为 220 辆小蓝小黄、41 辆分布在生活区、水边与华山的通勤车、2 辆校巴、教二 4 辆小汽车和稻香园 10 辆小蓝小黄。登记数描述这个版本的数据包。上游未导出、其他图层和道路动画中的车需要分别核对。

- `content/vehicles/coach-parked.json` 和 `street-parked.json` 保存原件、车位、原页面三角范围、接触面以及从路网节点走向车门的路线。教二四车沿用原水平位置和朝向。稻香园同一排中有四处站位拥挤，挪位上限约 0.42 米。单看车在原图出现过不足以将其登记成可开走的实体。
- `ride.cabin` 以本车轴间中心为基准。两个 `entry` 代表最靠前的左右车门站位，后面可有备选。由低到高给出一侧 `steps` 和两侧共用的脚踏、眼位、座点、仪表、灯、轮距、转向比。平移门由 GLB 的 `ws_door.travel` 驱动。旋转门还需要 `door.hinge`、`door.tip` 与 `door.yaw`，标定右侧前铰链和后缘，左门镜像。导出的门壳、门窗同步旋转。
- 上车前用随底盘倾角旋转的长方体分段检查开门弧。可部分开门时将允许比例写进 `transition.swing`，空间不足时试另一侧。门板本身还没有独立质量、夹物推力或持续铰链碰撞求解。底盘按四轮接触求支撑、俯仰、侧倾和悬挂行程。行驶中离座后底盘保持动量，角色沿离车瞬间的切线落地。
- 召车先从两侧车门试配，再试作者停车点和玩家所在楼层的实际出入口。求解后再按车的最终位置检查路线、最后几步和进门姿势。停车时玩家不会被挪动。处理失败保留旧车位。事件 `vehicle.summoned.data.close` 区分身旁交付与步行接驳。路网有解仍可能因临时路障受阻，导航不会控制油门或强迫减速。

紫荆出行的「召到身边」发送 `{"type":"summon","id":"fleet.blue","keepRoute":true}`。车在可上车距离内交付时，已有的任务导航或地图标记继续指向目的地。送不到身旁而需要走到停车点时，导航优先指向车辆。显式点「找车」仍然切换目标。旧版记录没有 `keepRoute`，回放沿用原有的导航语义。

### 复测入口

```sh
node --import tsx --test tests/cabin.test.ts tests/door-sweep.test.ts tests/powertrain.test.ts
node --import tsx scripts/qa/cabin-bays.ts
node --import tsx scripts/qa/vehicle-directions.ts --walk
node --import tsx scripts/qa/fleet.ts
node --import tsx scripts/inspection/stock-mask.ts
node scripts/qa/phone-pickup.mjs
node scripts/qa/phone-pickup.mjs fleet.street.teaching-wagon 汽车 汽车
node scripts/qa/cabin.mjs paifang
```

最后三项需要已经启动的浏览器试玩服务。可用 `WUSHAN_URL` 指定本地服务，`QA_OUT` 指定输出目录。`phone-pickup` 从默认出生点开始，只通过地图、手机和游戏控件操作。座舱特写的 `cabin` 仅在开场将人物放在实车旁，随后以按键或触控行驶。设 `CATALOG=street-parked` 后可指定 `teaching-wagon`、`teaching-fastback`、`teaching-hatch`、`teaching-sedan`，`MOBILE=1` 检查浏览器触屏模拟。

当前样本的五款四轮设计分别在 62 个旅行点测试过。310 次有 271 次就在身边，39 次沿实际导航从门厅、楼梯和窄路走到车门，步行约 2.63 公里。每次都要求普通交互可上车，再下车站稳。不是 310 个独立地点。

## 从玩家或 Agent 找到一辆特定的车

手机的「出行」保留常用切换，点右上角列表访问每一辆车。独立地图用 M，点「地点 → 车辆」。两边的列表、浏览器和无画面工具读取同一套实体与位置。当前校园中 4 辆起始车和 277 辆路边车均可查。换世界后会读取新地图的实体，不借用校园车号。

在浏览器调用 `wushan.fleet({text:"小黄 002"})`。返回当前时间步、世界版本、总数、命中数和本页记录。按玩家直线距离升序排列。每条记录保留稳定 ID、当前位置（米）、地址、速度（米/秒）、里程（米）、上次使用时间步、当前状态和能否召唤的配置。导航中的行程距离取 `wushan.space.route({id:"fleet.stock.002"},"walk")`。能发起召车不代表在任意位置都有容得下车的空位。查询不触发召车、不把人物转向目标、不预取碰撞页。

```sh
printf '%s\n' '{"text":"小黄 ００２"}' | npm run -s agent -- campus fleet
printf '%s\n' '{"kind":"bus","limit":2}' | npm run -s agent -- campus fleet
npm run -s agent -- campus schema fleet
```

文字按空格取交集，兼容全角编号。可选 kind 为 `bike`、`car`、`bus`。`recent:true` 仅列出开过的车，按最近使用排序。默认每页 40 条。要翻页，用返回的 next 作为下一次请求的 offset。两次查询间世界继续运行时，应检查 tick 是否相同。无画面请求可附 snapshot（`wushan.data()` 或模拟保存的同版存档），缺省为刚启动的世界。

到达导航标记后，选择会短时保留玩家接近的车辆。主动转向另一辆车即可改选。挡住的车门和不足以通过的净空不会给出误导的上车提示。避免缓存上车动作本身，每次执行时仍检查现场。按同一帧先标注后使用也可选中刚标注的可达车辆。

```sh
node --import tsx scripts/qa/vehicle-directions.ts --natural --cadence=3
node --import tsx scripts/qa/vehicle-directions.ts --natural --cadence=8
node --import tsx scripts/qa/fleet-focus.ts
node scripts/qa/fleet-focus-web.mjs --all
MOBILE=1 node scripts/qa/fleet-focus-web.mjs --all
node scripts/qa/fleet-list.mjs
```

前两项把人物摆到各条接驳道起点，再走完最后一段，不在终点重设朝向。WebGL 选车核对使用测试站位。列表回归从正常开局开始，不注入调试命令，按键或触摸完成查车、标记、地图确认、召车、上车和查找历史。
