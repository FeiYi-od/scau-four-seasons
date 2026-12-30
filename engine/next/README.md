<!-- SPDX-License-Identifier: MIT -->
# 游历五山 · 主角动作与驾驶

在五山原地图里使用现有人物工坊、车辆、居民、日程和操作界面。包含动作资源的校园构建默认使用新版主角和驾驶，原出生点、开场捏脸、地点分享与季节参数照常生效。需要对照时使用 `?movement=0`。无动作资源的构建保留原控制器。

## 在本机运行

使用 Node 24。在仓库根目录执行以下命令。

```sh
cd engine
npm ci
npm run build:movement
npm run preview:movement
```

打开 [本机校园](http://127.0.0.1:4187/worlds/campus/)。要复访原先的车边起点，使用[东区实验楼南院](http://127.0.0.1:4187/worlds/campus/?movement=1)。可以直接打开[绛梅](http://127.0.0.1:4187/worlds/campus/?movement=1&vehicle=f76Plum)。构建读取本仓库的资源和 next/data，不需要人物工坊私有原片、旧开发树、完整 Git 历史或本机 C++ 工具链。关掉服务按 Ctrl+C。

| 位置 | 操作 |
| --- | --- |
| 步行 | WASD 移动，Shift 跑，N 或 Ctrl 蹲走，空格跳，拖动环顾，滚轮调整距离 |
| 障碍物前 | 朝低台持续前进可迈上或跨过。按空格起跳或撑翻。抓住高沿后，按住前进可连续攀上，松开方向则悬挂，再按空格上去或按 N 松手 |
| 车旁 | E 或 F 进入驾驶位，单人时按 Shift+F 选乘客位。默认轿车从左右两侧各上对应后座，当前多排车辆可按 Y 选座 |
| 车内 | WASD 驾驶，空格急刹，C 切换视角，B 鸣笛，G 开灯，E 离车 |
| 车旁显示 | 默认沉浸模式不弹出驾驶与乘客提示。触屏以车辆和座椅图标区分，停留时跟随原有控件淡出。开启操作指引可看文字。接桶需主动开启，日常装货不触发接桶教学 |
| 留门 | 停稳按 E 下车会顺手关门。要留门，在下车过程中重新按住方向键或推摇杆，走开时保持到脚落地。短按、残留的油门和转向不会触发。靠近后按 X 或点关门，也可直接再上车 |
| 其他 | M 地图，P 手机，V 声音，L 释放鼠标，X 中断动作 |

## 随身物品与水域

| 位置 | 操作与预期 |
| --- | --- |
| [体育馆外的相机](http://127.0.0.1:4187/worlds/campus/?movement=1#here_960_-4702_270_0_600) | E 拿起，按住 Q 取景，R 变焦，回车拍照。相机需要双手，G 放下。低头对准箱体，G 可单拿器材箱。 |
| [自行车旁的玩具](http://127.0.0.1:4187/worlds/campus/?movement=1#here_949_-4714_0_0_600) | E 拿起，Y 换手。按 A 贴近自行车，N 蹲下，G 放手，再按 N 起身、E 骑车。 |
| [篮球场](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1429_-5491_0_0_600) | E 拿球，推动方向运球，按住回车蓄力，松开投出。 |
| [运动场边的泳池](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7025_-4443_90_0_600) | W 入水，深处按 Q 下潜，空格上浮。回到池壁后向岸上推，手空出来才能撑上池沿。触屏沿用上浮、下潜。 |
| [宁荫湖](http://127.0.0.1:4187/worlds/campus/?movement=1#here_-5213_2982_242_0_600) | 沿岸坡下水，浅处涉水，深处游泳，反向退回岸上。 |
| [车侧](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7714_-5590_284_0_600) | P 打开手机，进超市选相机。包裹到达后按 E 收件，G 放下，再按 Shift+F 去后座。刚放下的物品可用 G 捡回，低头时 E 也优先拿物品。 |

手机界面和屏幕贴图跟随当前人物的左手。拍照沿用校园镜头，自拍时从实际手机取景。搬运、攀越和上下车时让出双手，第一人称取景时隐藏机身。在超市选双件组合后可以分别放下。拿到东西及进入水域时，[交接](src/activities.ts) 把胶囊、手腕、物品约束和游泳交还给校园同一时钟。原有双手握持、接球、球拍、瞄准、换手、装填、搬运和浮力逻辑继续工作。接触点按角色根节点缩放换算，抓箱体要看准目标表面。

## 在校园里试跳

每次从新标签页打开。触屏沿用左侧摇杆和右侧跳跃，悬挂时用原位置的攀上或松手。

| 地点 | 操作与预期 |
| --- | --- |
| [林风石正面](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1016_-4642_0_0_600) | 往前走，按空格抓住石面，继续前进。上到顶面前松开方向，留在石顶。 |
| [近距离挂住](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1016_-4630_0_0_600) | 原地跳。抓稳后再按空格，或按 N 松手。朝后退时起跳不会吸向石头。 |
| [东区长椅](http://127.0.0.1:4187/worlds/campus/?movement=1#here_6990_-5580_0_0_600) | 按 Shift 和 W 助跑，距椅子两米左右按空格。触屏摇杆推到底，另一根手指按跳跃，接触屏幕时起跳。 |
| [南院车头](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7660_-5575_90_0_600) | 面向静止的车按空格，上引擎盖后继续向前走上车顶，再跳回地面。 |
| [南院车侧](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7690_-5559_180_0_600) | 贴近车身按空格，撑上车顶。车在明显移动时不能当作固定落点。 |
| [体育馆西侧低段](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1212_-5028_180_0_600) | 按一次空格。手撑斜扶手，越过后落在楼梯上。 |
| [同段楼梯高处](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1225_-5028_180_0_600) | 按空格悬挂，两手随斜度一高一低。再按一次撑过，落脚避开台阶接缝。 |
| [东区石墙前](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7015_-4891_180_0_600) | 按空格抓住，按 N 松手。落地后按住 W 再跳，连续上到墙顶。 |
| [东区助跑](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7015_-4858_180_0_600) | Shift + W 起跑约两步再按空格。起跳时尚未够到墙，在空中抓沿，继续按住 W 拉起。 |
| [华山围栏](http://127.0.0.1:4187/worlds/campus/?movement=1#here_-13341_3152_275_0_600) | 空格抓横杆，继续前推或再按空格，越过窄顶后下落。 |

[路线判定](src/traversal.ts) 在起跳时和飞行途中分别测前方阻挡、接触角、两侧支撑、越顶净空和落点。能顺利飞过的跳跃保留原抛物线。接近最高点时若只差小腿的净空，会收腿通过。高墙要能抓到且有脚能蹬的面，狭窄墙顶要有可达的另一侧。够不到、顶上有雨棚、是单根立柱或对面没有落脚面，都可能只跳不抓。

[起跳判定](src/flight.ts) 用实际步行胶囊和空中胶囊预判完整脚步。跑跳根据支撑相位选择蹬地脚，原地连续跳换脚。对 [车辆接触面](src/fleet/deck.ts)，从六辆车的原始模型读取纵剖面，合并车盖、风挡和顶棚边界。换模型时先对照实际脚点，再用 `node next/tools/fleet/decks.mjs dist/worlds/campus` 更新数据。车灯、后视镜和天线不当作双脚支点。

[几何读取](tools/clearance.ts) 使用仓库现有 GLB、WSP 和实体接触数据，在构建时提取扶手、护栏柱帽、指示牌、顶棚和场内柜台。沿用原素材授权。模型变动后重新运行 `npm run prepare:movement`。给新人物接动作时可复用[肢体尺寸](src/locomotion.ts)、[接触坐标](src/scramble.ts)和[骨架映射](src/body.ts)，应为新蒙皮重测手掌和鞋底。

[校园实体](src/campusContacts.ts) 直接使用世界里的石墩、花盆、篮筐和减速带形状。箱子、柜门、垃圾桶等跟随原物件的位置和朝向，拿走、放回和切换室内布置会同步更新。球和手持小件继续由原世界处理碰撞和拾取。[场景部件](tools/solid-props.ts) 按原始部件索引和校验值读取，不把整排路桩、整栋楼或一丛树叶框成一个大障碍。装饰和细小物未逐一补碰撞。

## 遇到校园居民

沿用原有校园居民、任务和日程。车辆经过时，居民根据车身宽度、速度和方向避让，随后回到原来的路线。车辆占用时的后座由玩家乘坐。

[车轮](src/tyres.ts)从实际支撑面的材质区分硬地和松软地面。停车位和地下车库可能没有寻路标记，直接按寻路成本会把硬地算成草地。草地起步时保留较小的滚阻，随速度增加到上限，车重较大的校巴也能开动。原车位测试涵盖粤汉、牌坊和货车的起步、刹停、倒车，以及校巴的草地起步。

[路边灌木](tools/soft-stems.ts)只对照实景细节层中枝条与叶片同时吻合的面。按顶点逐一检查，校道同一块地上的金属杆、护栏和树干照常挡车。两套碰撞查询共用这份修订，轮胎穿过枝叶时有额外阻力。[画面中的枝叶](../src/view/brushMaterial.ts)按当前车身的位置和朝向压低，退出时恢复。仅处理原校园街道植被色组，在普通漫游入口不启用。换地图后重新生成并复查匹配结果。

[车辆互撞](../src/systems/vehicleImpact.ts)先用两个车身的相对位移扫出第一次接触，再按接触点速度、双方质量、偏心距离和转动惯量分配冲量。正面对齐时取重叠面的中心，以免单点偏差引起甩头。斜撞时沿接触面取扫掠得到的接触点，保留车角受力的转向。对撞时双方都有反应，低速紧贴时不反弹。持续给油会推着停放的车辆滚动，松开后逐渐恢复制动。推到下一辆车会把力传过去。顶到建筑时先保留最后一小段可走的距离，倒车可以退出。空车和有人驾驶的车共用车型参数，质量是驾驶调校值。

[转动中的车身](src/rotatingCast.ts) 按同一校园步内已经确定的起点与终点插值。旋转时，车角有额外的速度。先沿分离方向估算最早可能接触的时间，再用 Rapier 复查实际表面。车头、车顶和尾厢属于同一个车身，碰到两段也只施加一次冲量。车列被夹住时，剩余滑动还要检查第二个接触面。车身在斜面停稳后如有轻微重叠，倒车脱离必须向外并且通过周边净空检查。

[接触回归](tests/live-contacts.test.ts) 包括车尾滑向静止的轿车或校巴、车角偏转后再次接触、倒车接触失衡的两轮车、校道四车位连续顶推和倒车。树干前用真实车身外壳检查接触，允许保险杠两端分别受力。

校巴线路仍由校园管理。行驶中的班车受撞后由司机踩刹车，不把它交给空车滑行逻辑。正在上下客、扶车或装卸的车辆保持锁定。两轮车仍由原校园判定侧翻和扶正。部分触点采用简化车身，未模拟钣金损坏和翻滚变形。

在运行中的本机校园用 `node next/tools/vehicle-contact.mjs` 检查四种接触。可用 BASE 指定校园地址，OUTPUT 指定截图和轨迹目录。脚本安排初始位置，对撞场景还给迎面车一次起始速度。驾驶、刹车和倒车都用网页按键。用 `node --import tsx --test next/tests/live-contacts.test.ts` 验证桌面上难以稳定复现的多车顶墙、原地受撞和班车制动。

[人、车与物体的接触](docs/sources.md#校园碰撞)沿用原校园实体。迎面靠近居民会避让或停下，擦肩时保留沿接触面的移动。轿车撞到停放的车辆会按质量和碰撞位置推移或偏转，两轮车侧向受力有可能倾倒。靠近倒地的车按 E 扶起，动作中按 X 可中止。扶稳后再按 E 上车。相邻车挡住低侧时，[扶车路径](../src/systems/rightBike.ts)会检查车身倾斜引起的车把和座垫横向偏移。偏移在 16 厘米内才会尝试从另一侧扶稳，重新检查全程脚步和车架所需的空间。两侧都被挤住时，先给车把和落脚点腾出空位。靠近器材箱可取物，想跨过去时按空格。

## 姿势与支撑

- 蹲走的落脚跟随步幅，手臂给膝盖留出空间。低梁下按起身，走出后才会站直。再按一次可以取消。
- 较宽的高墙顶可以搭膝。先用手掌稳定上身，再移到膝盖，另一脚站稳后才收回支撑腿。对侧有落点的窄栏走撑越分支。接触位置按目标骨架和当前墙沿求解。
- [姿势测试](tests/posture.test.ts)检查原人物蒙皮的手指、膝和鞋底。[校园路径测试](tests/campus-crossings.test.ts)检查东区墙沿的承重手、膝支点和髋踝间距。[物理与素材来源](docs/sources.md)列出 Jolt 的使用范围与对照实现。

## 桥口复测

沿用游戏的地点分享链接。下列三个起点只按住 W 即可试走。松开前进键时，角色在已经选好的落点停步。

- [紫荆桥东端上台](http://127.0.0.1:4187/worlds/campus/?movement=1#here_5620_-4751_270_0_600)
- [从车道侧走向球场](http://127.0.0.1:4187/worlds/campus/?movement=1#here_5570_-4769_0_0_600)
- [从人行道走回车道](http://127.0.0.1:4187/worlds/campus/?movement=1#here_5570_-4742_180_0_600)

探测障碍正面、顶部宽度、身体通过空间及落脚面。约 46 厘米以内可自动抬脚，通过角度、移动意图和落点检查后起步。57 厘米以下使用腿部支撑，更高的障碍逐渐加入手撑。窄栏和高台需要主动跳跃，空中可接近可抓握的高沿。矮台背后是深落差时保留普通跳跃，不自动把人带到桥下。

## 同场对照

用[校道](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7450_-5560_0_0_600)侧看走跑，或到[体育馆小蓝](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1012_-4661_270_0_600)、[东区小黄](http://127.0.0.1:4187/worlds/campus/?movement=1#here_7917_-5663_263_0_600)、[轿车旁](http://127.0.0.1:4187/worlds/campus/?movement=1#here_1466_-4759_12_0_600)。删去查询参数 `?movement=1` 可比较同一地点的普通校园控制器。保持同一人物、同一方向输入并观察停步、松键与反向。

[动作衔接](src/campusMotion.ts) 在同一具骨架上调用原校园步跑和头盔踏板车动作。收步后回到安静的站姿。下蹲、攀越、轿车和其他座位沿用接触动作。切换时保持手脚目标，按上下肢长度重算关节，最后再让工坊按身材拟合衣袖。跑跳落地前若仍向前输入且前方够迈一步，前脚落地后顺势换步。松开方向、落到窄台或从高处掉落时保留双脚缓冲。

## 分工与验证

- [主角接口](src/body.ts) 将米制、朝 +Z 的动画控制骨架映射到仓库中朝 −Z 的 [BodyRig](../src/view/avatar/identity.ts)。现有 [makeHuman](../src/view/avatar/human.ts) 管网格、材质与蒙皮。调整肩宽、臂长、鞋底、服装时先校准映射，复测相同接触点。换新外形不应重写驾驶代码。
- [动作混合](src/performance.ts)、[落脚](src/stride.ts) 和 [攀越](src/traversal.ts) 共用同一角色位置。原校园可试东区南楼入口坡道护栏、泰山入口高沿。[查找原生点位](tools/campus-edges.ts) 只读原地图的碰撞面。
- [车体](src/drive.ts) 每秒 60 次更新，每次分两步算悬挂和轮胎。[车型结构](src/fleet/schema.ts) 声明座位、铰链、轮心、驾驶视点和握点。车门由[独立碰撞查询](src/doors.ts)管理，乘员离开后仍保留。见[默认车](docs/car.md)、[轿车](docs/cars.md)、[两轮车](docs/bikes.md)、[班车](docs/shuttle.md)、[其他车辆](docs/work.md)。
- [路边停车](src/parking.ts) 从原校园车队近邻索引找车。上车时按原实体 ID 接管，驾驶时反写坐标、姿态和里程。可从近旁进入空车，原车位不会补刷车辆。运行中的班车、倒地车辆、存放中的车辆和静态展品不在此列。可选车型共 29 项，含静态展品 HN-001。原地图没有单独车位的车型仍可通过 vehicle 参数联调。
- [五山接入](src/project.ts) 使用 [World](../src/kernel/world.ts) 的时钟、居民、地图与场景，以及原 [输入](../src/app/input.ts) 和 [HUD](../src/ui/hud.ts)。不增加练习人群、专用墙或选车面板。自动化回归另有隔离场景。此入口用于单人角色与驾驶，尚未接入联机动作同步、完整存档回放、小游戏、外部 GLB 换人和所有道具手势。
- 资源与许可见 [数据说明](data/README.md) 和 [复用记录](docs/sources.md)。使用原角色做接触回归即可验证公开版本。

构建后在 engine 目录运行以下检查。

```sh
npm run typecheck
npm run test:movement
npm test
```

浏览器复测需 Chrome。设置 BASE 指向刚启动的服务，额外的录屏需要 ffmpeg 及 ffprobe。触控为浏览器模拟。录制按网页真实时间进行，泰山用项目的分享位置命令设起点。

[开场和触控检查](tools/default-entry.mjs) 使用空白浏览器分别进入捏脸、手机、同行、地点和原版对照。[驾驶交接检查](tools/default-drive.mjs) 依次测试电动车与 So7 的模拟手柄、行驶中存档再导入、导航与刹车接管、电影镜头、重置和下车。

[房间动作检查](tools/room-movement.mjs) 需要把 `BASE` 指向同时提供校园网页与同源 /room 的本机服务。设置 `QA_OUT` 保存关键帧和骨骼数据，另设 `FILM=1` 可分别录制玩家和同伴视角。进房沿用 F2 或手机的同行入口。新版房间服务与网页协商同步蹲姿、看手机、跳跃和攀越。旧的 v2 服务仍可同乘，无法转发这些附加动作。乘客和球赛期间由原有房间逻辑接管，离座或退场后继续使用新版动作。

[入口检查](tools/entry.mjs) 依次打开默认链接、`?movement=1` 和 `?movement=0`，核对主角控制器、联机房间和实际提交给显卡的灌木着色器。普通版也要测一次。将 `BASE` 指向普通校园网页，运行 `node next/tools/entry.mjs --stock`。从动作版复制过来的链接应保留普通控制和联机功能。

```sh
export BASE=http://127.0.0.1:4187/worlds/campus/
node next/tools/entry.mjs
node next/tools/campus.mjs desktop
node next/tools/handset.mjs
node next/tools/furniture.mjs
node next/tools/stone.mjs
node --import tsx next/tools/contact-sweeps.ts
node next/tools/items.mjs
node next/tools/item-poses.mjs
node next/tools/market.mjs
node next/tools/cargo.mjs
node next/tools/active-campus.mjs
node next/tools/fleet/decks.mjs dist/worlds/campus --check
node --import tsx next/tools/obstacle-audit.ts --arcs
node next/tools/campus-touch.mjs
node next/tools/campus-touch.mjs portrait
node next/tools/touch-crossings.mjs
node next/tools/cadence.mjs --check bridge walk run eyes drive cabin
node --import tsx next/tools/obstacle-audit.ts
node --import tsx next/tools/obstacle-audit.ts --jump
node next/tools/idle.mjs --check
node next/tools/bridge.mjs
node next/tools/approach.mjs
node next/tools/parked.mjs all
node next/tools/campus.mjs rear
node next/tools/anatomy.mjs taishan release rail step
node next/tools/record.mjs idle bridge planter drive rear ground rail taishan drop
node next/tools/record.mjs runAgain sideEast runThrough runCourt stairs stairsSide terraces
```

手持回归取校园实际握点和骨骼，物理层另验落地支撑。`item-poses.mjs` 默认在校园测 14 件物品，给出每只手距离物体表面最近的顶点间距和 5 毫米内的顶点数。单手物品只检查持物侧，换手后跟随新握持侧。它能发现悬空，不能单独证明手指没有穿入模型。另起一份原版校园服务后，设置 ORIGINAL 指向它的校园地址，运行 `node next/tools/item-poses.mjs camera camera+ bench bench+` 做同机位对照。`cargo.mjs` 仅在独立的调试页面把餐袋放到小蓝旁边，以重复装载和骑行。其他物品用地图里已有的位置和超市包裹。跑跳对照 `--arcs` 在同一起点、速度、方向和蓄力时间下先禁用抓沿，再用正常跳跃重跑。只有普通跳可以直线越过且落点能支撑双脚时，才要求自动判定也保留腾空。

[显示采样](src/presentation.ts) 在 90 Hz 世界时钟和 60 Hz 动作时钟之间保留两个快照，按显示时刻插值。[连续性检查](tools/cadence.mjs) 单独记录上车和起步期间的最长帧，然后检查稳定移动时人物、镜头的位移和帧间隔。用全新浏览器会话分别跑 `drive` 和 `cabin`，留意泳池首次入镜、经过成排小蓝小黄、教四站乘客淡出这三个时刻。若出现长帧，可用报告里的 `approach.where` 或 `slowestDraw` 复现，结合原始记录中的 `programs` 核对是否刚编译了新材质。

地图扫描只统计被实体挡住且有站位的采样点，六种接近方式分别计数。未选中路线的点包括不可攀登的物体。需要核查的是有合理支点却没有选中，或选中后没有安全到达的路线。
