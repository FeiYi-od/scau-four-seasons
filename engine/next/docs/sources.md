<!-- SPDX-License-Identifier: MIT -->
# 动作与车辆复用记录

## 直接使用

| 组件 | 在本项目中的职责 | 对照入口 |
| --- | --- | --- |
| 原校园人物与车库 | 人物工坊、身体蒙皮、服饰、原车几何和声音素材。车辆重新测量轴心、轮胎、座位与门把 | [人物映射](../src/body.ts)、[车辆烘焙](../tools/bake.mjs)、[音效清单](../tools/foley.mjs) |
| 校园持物与水域 | 原版握点、手指接触、取景、球类、装载、水位和浮力。按角色缩放修正局部坐标，交接沿用正在进行的动作 | [活动切换](../src/activities.ts)、[人物](../../src/view/avatar.ts)、[世界模拟](../../src/kernel/world.ts) |
| Three.js | 动画轨道采样、混合、骨骼和渲染 | [performance.ts](../src/performance.ts) |
| Rapier 3D | 流式地面、角色胶囊、车身扫掠与车门查询 | [ground.ts](../src/ground.ts)、[doors.ts](../src/doors.ts) |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Constraints/ConstraintPart/SwingTwistConstraintPart.h) | 将摆动与扭转限位编译成 WASM。在膝部方向和颈部做约束，保留已确认的足端位置 | [C++ 调用](../tools/jolt/joints.cpp)、[TS 应用](../src/anatomy.ts)、[原生对照](../tools/jolt/native.cpp) |
| 动作数据 | 从 CMU 获取步态、转身、起停、蹲跳等节奏，CC0 动作用于混合，攀越按真实接触面重新定时 | [数据和授权](../data/README.md) |
| Recast Navigation / Detour | 仅供隔离的人群避障回归。校园实际居民继续走原引擎社会系统 | [导航](../src/navigation.ts)、[测试](../tests/navigation.test.ts) |

## 校园碰撞

[Rapier 0.19.3](https://www.npmjs.com/package/@dimforge/rapier3d-compat/v/0.19.3) 在浏览器里执行形状扫掠和刚体求解，沿用 Apache-2.0 许可。Jolt 关节限位继续由已有的 WASM 模块执行。下表中的 Jolt C++ 代码用作设计参考，版本固定为 `cf16769b`，[许可为 MIT](../licenses/Jolt.txt)。校园只有一个物理世界负责刚体和存档，步行与驾驶共用查询层。

| 对照的 Jolt 实现 | 五山中的处理 | 回归重点 |
| --- | --- | --- |
| [CastCharacter](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Character/CharacterVirtual.cpp#L75) | [附近活动实体](../src/liveContacts.ts)使用实际投影的角色胶囊、车辆外壳和本帧位移。人物不会被当成台阶 | 迎面、擦肩、上下楼、退场和撤步 |
| [接触恢复和切向位移](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Character/CharacterVirtual.cpp#L702) | [胶囊移动](../src/ground.ts)比较最近的墙与活动物体，修正重叠时再次扫墙。车身转弯复查车角 | 墙后道具、近身恢复、沿墙倒车 |
| [HandleContact](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Character/CharacterVirtual.cpp#L744) | 在真实接触点按相对速度、质量、力臂和逆惯量计算推力，限制单步冲量。手持、收纳与已停用的物体退出投影 | 器材箱移动与转动，放下后恢复实体 |
| [接触点速度与摩擦](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Constraints/ContactConstraintManager.cpp#L40) | [驾驶](../src/drive.ts)按接近速度约束切向损失。[原校园车辆响应](../../src/systems/vehicleImpact.ts)接收动量并计算滑移、偏转和两轮车倾倒 | 轻车、重车、偏心碰撞、贴地倒车、受阻和中途存取 |

[联动测试](../tests/live-contacts.test.ts)同时推进校园 90 Hz、角色 60 Hz 与驾驶 120 Hz。倒车与扶车用东区实验楼实机停放姿态复测。车辆参数按游戏手感标定。居民接触采取避让、让行和分离，未模拟人体伤害。扶车必须保留行走路径、手把转动空间和最终停车空间。

## 设计对照

- [O3DE 足部 IK](https://github.com/o3de/o3de/blob/development/Gems/EMotionFX/Code/EMotionFX/Source/BlendTreeFootIKNode.cpp) 与 [Game Animation Sample](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-animation-sample-project-in-unreal-engine) 用于对照脚底接触、动作过渡和根运动。这里按真实移动距离驱动步幅，接触点随脚底从脚跟向脚尖转移。
- [Jolt 的接触约束](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Character/CharacterVirtual.cpp#L703) 展示了按穿入深度和表面法线分离接触的方法。五山的 [侧面碰撞](../src/ground.ts) 用 Rapier 实测靠近曲面的胶囊，沿水平方向退出并检查另一侧，避免贴墙下落后卡住。起跳、重力和落脚高度由 [行走控制器](../src/sim.ts) 决定。
- [支撑面和实体](../tools/solid-props.ts) 读取五山项目已经安装的模型和部件名录，检查文件哈希及宿主位置。构建采用仓库内的原始几何，[地图署名](../../content/campus/CREDITS.md) 与场景原有授权继续适用。新增几何随动作入口按 gzip 分发。
- Jolt 的 [CharacterVirtualTest](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Samples/Tests/Character/CharacterVirtualTest.cpp#L181) 在变更角色形状前验证空间。[校园控制器](../src/sim.ts) 用 Rapier 测试站立胶囊。碰到低梁时保留下蹲，只重试明确的起身请求。再次按蹲取消，跳跃请求独立过期。
- [Jolt 轮胎与接触材质](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Vehicle/WheeledVehicleController.cpp#L117-L133)在计算摩擦时区分轮胎和本轮接触到的子形状。校园沿用球形胎面扫掠与轮心射线，取实际支撑层的材质来选抓地力和滚阻。草地的低速阻力和随速度增加的阻力是校园调校值。寻路成本只在缺失材质的地面上兜底。
- [Jolt 接触约束](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Constraints/ContactConstraintManager.cpp#L39-L90)的接触点相对速度、回弹速度门槛和持续接触处理用于设计车辆回应。Jolt 为 MIT 许可。这里由 Rapier 进行形状扫掠，校园自己的平面冲量计算处理两车偏航，保留 90 Hz 校园和 60 Hz 驾驶两套时钟。车身接触没有运行 Jolt 刚体求解器。
- 检查 [VehicleCollisionTester](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Vehicle/VehicleCollisionTester.cpp) 和 [VehicleConstraint](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Vehicle/VehicleConstraint.cpp#L508) 的扫掠与法线。五山[轮胎](../src/tyres.ts)采用竖向悬挂，用轮心射线和胎面扫掠核对同一斜面，再把沿坡的高度变化从阻尼速度扣除。不同面交界仍保留路坎冲击。轿车和[其他载具](../src/fleet/gear.ts)共用接触计算。[上下坡测试](../tests/driving.test.ts)覆盖直行、斜行、反向和横坡。
- [Jolt CharacterVirtual](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Character/CharacterVirtual.cpp) 用于对照上台阶、支撑面和离地状态。[Jolt 车辆约束](https://github.com/jrouwe/JoltPhysics/blob/cf16769bb0ede9c45d57d06068ff0689e9702f5c/Jolt/Physics/Vehicle/VehicleConstraint.cpp) 用于对照轮胎接触。网页车辆的受力、悬挂和转向由本项目求解。
- [Sketchbook](https://github.com/swift502/Sketchbook/blob/master/src/ts/characters/character_states/vehicles/ExitingStateBase.ts) 用于对照上下车状态，[SuperTuxKart](https://github.com/supertuxkart/stk-code/blob/master/src/karts/kart_model.cpp) 用于对照车体和独立轮组。这里手脚接触跟随当前车门、方向盘、车座与脚踏，撤销时沿相同轨迹返回。
- [OpenMW](https://github.com/OpenMW/openmw/blob/master/apps/openmw/mwmechanics/aisequence.cpp) 用于研究动作中断和恢复。未引入逆向游戏的代码、人物、动画或声音。

各车型与原作者的许可边界见 [LICENSE 说明](../../LICENSING.md) 及构建输出的 fleet/licenses。MIT 的接入代码不改变其他资源原有的许可。
