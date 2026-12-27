# 游历五山 · 近身动作与对练

## 试玩

校园网址加 `?combat=1` 后从车棚旁开始自由行动。旧链接 `?combat=2`、`?combat=3`、`?combat=4` 分别从篮球、垃圾桶和单车旁开始。进度使用独立的 `.practice` 槽。普通校园从 `?roam=1#campus` 进入。

| 设备 | 移动 | 空手动作 |
| --- | --- | --- |
| 电脑 | WASD 走动，Shift 冲刺，Ctrl 蹲下或起身 | 左键出拳，连点接招，轻点右键踢腿。按住右键锁定，A 或 D 绕行，S 后撤，空格闪避。 |
| 触屏 | 左手摇杆移动，右侧滑动环顾 | 点按画面出拳，长按松开踢腿。 |
| 手柄 | 左摇杆移动，右摇杆环顾 | 右扳机出拳，左扳机踢腿。 |

持物、驾驶和球类沿用各自的操作。低处的物件可以直接踢，停放单车被踢倒后，等车身静止再走近按 E 扶起。

首次点击画面进入环顾，按 L 可释放鼠标。重新捕获鼠标的那一次点击不会出拳。靠近车门按 E 驾驶或离开驾驶位，按 F 选择乘客位。购物车保留原有的乘坐和推行操作。

锁定期间手脚仍需碰到目标。闪避是受墙和场景约束的快步，没有无敌时间。离开锁定后空格恢复跳跃。

自由走动时，A 和 D 让人物转向行进方向。靠近行人时直接按 S 可以保持朝向后退。按住右键时，A 和 D 改为绕着对方移动。刚出招或闪避时会短暂保留格斗朝向。

## 动作与骨骼

第三人称空手移动时，`locomotion.ts` 按实际速度混合步行、慢跑和冲刺，横移与后退各有独立步态。`standingMotion.ts` 读取起步、停步、变速和抬手收手的单次动作。起停和变速时比较上一姿态的双臂和双腿，选择原录制方向或左右镜像，让正在迈出的脚接着走。途中反向输入可以直接打断动作，短暂保留上一姿态参与混合。角色位移与障碍检测仍由移动控制器负责。

`recordedMotion.ts` 采样转身和蹲姿片段的 17 关节旋转和髋部轨迹。转身按角色实际转角或原地换脚进度播放，方向相反时交换左右骨骼和足底接触。途中反打方向会保留切换前的姿态，转角加大时从转弯过渡到掉头。

直走由 `measuredStride.ts` 将同一段表演里的抬脚、鞋面角度和膝关节弯曲量配到实际步幅。支撑期的落点由角色速度和步频确定，摆腿期按同一姿态的大小腿夹角计算脚踝高度。鞋尖经过竖直方向时，用鞋的横轴计算朝向，避免前轴的水平投影翻向。

`footPlant.ts` 根据上一帧实际着地的脚跟或前掌计算支撑点。转向时让另一只脚接住重心，再让原来的支撑脚跟上。先考察脚底与地面的接触，再用旋转后的髋关节和实际足底位置计算双腿的可达范围，保持大腿和小腿的长度。

`strideFilter.ts` 在采样地形前同步平滑骨盆、脚踝和膝盖目标。转身时把前一次足迹换算到当前朝向，走路时保持至少一只脚承重，跑步时保留腾空。停步时先收回腾空的脚，再移动支撑脚。镜头输入、地面行进距离和脚步声使用原有的模拟时钟。

`trouserSkin.ts` 在模型加载时根据实际膝关节位置重新分配大腿、膝和小腿的权重。膝前跟随膝盖外轮廓，膝后用更长的一段裤腿分摊弯曲。默认角色和校园换装共用这一处理，复用现有膝骨。

Ctrl 切换蹲姿。前进、快步、后退和横移各有实录片段，共用控制器的步相和脚步声。空地允许人物抬起髋部走动，遇到低梁时先探测前进方向的净空，逐步收身。额外空间只供第三人称姿态使用。碰撞高度、第一人称视点和存档中的蹲姿进度保留原有定义。

### 转身和蹲姿

Ian Mason 的 [The 100STYLE Dataset](https://zenodo.org/records/8127870)（Mason、Starke、Komura，2022），按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。下表为 60 Hz BVH 原始帧号，从 0 开始，包含首尾。循环片段在对侧落脚处校正相位并缝合首尾。转身片段保留转角和单次动作的起止姿势。

| 原录制文件 | 导出片段 | 原始帧 | 用途 |
| --- | --- | --- | --- |
| Crouched_ID.bvh | low-rest | 811–991 | 蹲姿停留 |
| Crouched_FW.bvh | low-walk | 1688–1760 | 蹲走 |
| Crouched_TR1.bvh | low-stride | 1206–1284 | 蹲走长步 |
| Crouched_TR1.bvh | low-fast | 708–760 | 快速蹲走 |
| Crouched_BW.bvh | low-back | 1209–1282 | 后撤 |
| Crouched_SW.bvh | low-side | 910–988 | 横移 |
| Neutral_FW.bvh | pivot | 6308–6362 | 原地转身 |
| Neutral_FW.bvh | cut | 1074–1166 | 行走转弯 |
| Neutral_FR.bvh | reverse | 1828–1892 | 掉头 |
| Crouched_TR1.bvh | low-pivot | 3743–3795 | 蹲姿原地转身 |
| Crouched_FW.bvh | low-cut | 6074–6145 | 蹲走转弯 |
| Crouched_FR.bvh | low-reverse | 1807–1873 | 蹲姿掉头 |

### 站立移动、衔接与拳脚

下表前 3 段出自 100STYLE 的 Neutral 录制，采样率为 60 Hz。其余 18 段出自 ACCAD/The Ohio State University 的 [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data)，按 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 使用。Male 2 的 BVH 原件为 30 Hz，导出时统一采样到 60 Hz。下表仍用原始帧号。拳脚的括号内为伸展参考帧，实际接触取决于目标位置和运动。

| 原录制文件 | 导出片段 | 原始帧 | 用途 |
| --- | --- | --- | --- |
| Neutral_ID.bvh | rest | 744–924 | 静立 |
| Neutral_FR.bvh | jog | 500–547 | 慢跑 |
| Neutral_SW.bvh | side | 1511–1582 | 横移，反向镜像并错开半个周期 |
| Male2_B3_Walk.bvh | walk | 49–79 | 步行 |
| Male2_B5_WalkBackwards.bvh | backstep | 72–103 | 后退 |
| Male2_C3_Run.bvh | run | 30–54 | 冲刺 |
| Male2_D1_StandToReady.bvh | guard | 53–85 | 格斗架势 |
| Male2_B1_StandToWalk.bvh | walk-start | 20–60 | 起步 |
| Male2_B2_WalkToStand.bvh | walk-stop | 61–102 | 步行停下 |
| Male2_C1_StandToRun.bvh | run-start | 43–90 | 起跑 |
| Male2_C2_RunToStand.bvh | run-stop | 12–56 | 跑步急停 |
| Male2_C4_RunToWalk.bvh | slow | 7–52 | 跑转走 |
| Male2_C5_WalkToRun.bvh | accelerate | 25–68 | 走转跑 |
| Male2_D1_StandToReady.bvh | guard-up | 14–55 | 抬手 |
| Male2_D4_ReadyToRelax.bvh | guard-down | 34–106 | 放松 |
| Male2_E1_JabLeft.bvh | jab | 24–54（35） | 左刺拳 |
| Male2_E4_CrossRight.bvh | cross | 8–48（21） | 右直拳 |
| Male2_E16_BodyJabLeft.bvh | jab-body | 10–43（21） | 低位左刺拳 |
| Male2_E14_BodyCrossRight.bvh | cross-body | 19–58（31） | 低位右直拳 |
| Male2_G2_FrontKick.bvh | front | 8–44（22） | 正踢 |
| Male2_G18_PushKickRight.bvh | push | 3–45（28） | 连招蹬踢 |

`strikeTrack.ts` 根据左右侧、目标高度和连招选择片段。每个片段的 `sweep` 保存重定向后的拳面或鞋头轨迹、肘膝位置和脚部角度。模拟与角色使用同一段动作的采样时间。提前命中时沿接触位置收势，挥空时继续伸展。左右闪避和后闪沿用 Mesh2Motion 的三段 CC0 动作。

### 受力与平衡恢复

Thomas Chatagnon（2024）的 [DeCIMo 数据集](https://zenodo.org/records/10512652) 按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。实验记录真人肩部受推时的重心变化和补步。游戏把这些反应用于轻击和踉跄，正面来力通过前后镜像适配。实验没有采集拳脚击打或击倒动作。倒地由 Rapier 布娃娃处理。

| 导出名称 | 受试者与试次 | 原始样本区间（200 Hz） | 测力峰值样本 | 游戏用途 |
| --- | --- | --- | --- | --- |
| touch | S12_NI/PL90_1 | 666–1074 | 718 | 轻击收身 |
| side-touch | S11_NI/PL0_1 | 941–1277 | 997 | 侧向轻击 |
| stagger | S11_NI/PH90_1 | 769–1177 | 853 | 前后踉跄 |
| glance | S11_NI/PH135_1 | 575–983 | 660 | 斜向踉跄 |
| lateral | S11_NI/PH0_1 | 899–1343 | 991 | 侧向踉跄 |

样本号从同步数据首行的 0 开始。以测力峰值前 150 个样本内首次超过峰值 7.5% 的位置作为起点。标记点补齐并滤波后，按每 4 帧取 1 帧导出至 50 Hz。`recoilSample.ts` 按冲击方向与反应等级选择试次，`reaction.ts` 在当前姿态上叠加躯干、头部、双臂与步态变化。实际位移由碰撞与可站立范围约束。

### 复建动捕数据

在 `engine` 的独立副本中安装项目依赖，另为 Python 准备 `ezc3d`、`numpy`、`scipy`。保留原文件名、大小写和换行。原始文件无需随网页分发。

1. 从 [100STYLE.zip](https://zenodo.org/records/8127870) 的 Neutral 与 Crouched 目录取出表中的 BVH，平铺到同一目录。
2. 从 [Male2_bvh.zip](https://accad.osu.edu/sites/accad.osu.edu/files/Male2_bvh.zip) 取出表中的 17 个 BVH，平铺到另一目录。原压缩包 SHA-256 为 `f30dc56f8557d4b9f1bd6b8b0c4218c076471de0a9c1a20f3bc4a8b776cc14b1`。
3. 从 [Push-Recovery-OpenSource.7z](https://zenodo.org/records/10512652) 保留上述五个试次的目录结构。各试次读取同名 `.c3d` 和 `CSV_export/ForceSensor.csv`。

在已有工作目录下为两组 BVH 各指定一个尚未创建的输出目录。第三条命令将五次试验写入第二条命令生成的目录中。

```text
node --import tsx scripts/avatar/clips/style100.ts <100STYLE目录> <新目录A>
node --import tsx scripts/avatar/clips/performances.ts <Male2目录> <100STYLE目录> <新目录B>
python -B scripts/avatar/clips/perturbations.py <Push-Recovery-OpenSource目录> <新目录B>/reactions.json
```

脚本逐项校验输入 SHA-256。将 A 中的 12 份 JSON 与 `src/systems/clips/100style` 逐文件比对，将 B 中的 22 份 JSON 与 `src/systems/clips/performance` 比对。各自保留原始文件摘要、署名和许可。分发时保留 `src/vendor/LICENSES.txt` 与 `art/NOTICE.md`。

### 控制与场景适配

贴着车辆或墙角转身时，先在肩部和头顶分别检测障碍，区分侧面的车身和可以从下方通过的横梁。沿墙滑动遇到第二面墙时，按剩余间距收短脚步，并记录挡住去路的墙。若移动被挡住而身体仍在转向，脚步跟随实际转角换脚。停步时从刚刚踩实的位置收腿，后脚直接落到蹲姿的支撑点。

- [LEONIDA](https://github.com/bridge-mind/leonida/tree/c09af18f0a19145930cfb7654498c3ae5e9cba91/src) 的键盘、加速度、近身选人和第三人称相机代码在 `src/vendor/leonida`。只在右键按住时搜索站立且可见的目标。倒地和遮挡会解除跟踪。
- [Kinema](https://github.com/2600th/Kinema/tree/eddcd29d7a0605803a6c26b76871b255e284f076/src) 的控制器与 IK 在 `src/vendor/kinema`。动画控制器使用 Three.js AnimationMixer，增加固定步长取样和脚步相位对齐，移除上游专用梯子与绳索模块。肘膝使用原始 `ik.ts` 的 `solveElbow`。
- `src/view/avatar/motionSkeleton.ts` 将角色坐标中的旋转转换成父关节局部轨道。在 17 关节的 Three.js 骨架上混合，再把结果传给现有的衣物、身体和手指。移动与出招按不同的时钟采样。近身碰撞帧和地面约束由校园模拟提供。
- 对练默认启用轻量画质，可用 `?combat=1&quality=clear` 选择高画质。动态分辨率只跟踪实际显示帧。
- `tests/avatar-weight.test.ts`、`tests/avatar-cut.test.ts`、`tests/motion-skeleton.test.ts` 和 `tests/crouch-room.test.ts` 检查转身、支撑脚、摆腿速度、腿长、蹲走和低梁。`tests/side-slide.test.ts` 检查沿墙走动、蹲姿进出墙角和阻挡事件。锁定、闪避、相机和动态分辨率见 `tests/third-person.test.ts`。

## 接触时序

1. `src/app/input.ts` 区分轻点、长按和转向拖动。空手连点最多排入三招，每一招都单独执行，只有实际碰到目标才有受击反馈。
2. `src/systems/strike.ts` 定义出拳和出脚期间拳面或鞋头内的点、半径、跨步和回收曲线。起手时决定方向和落点，之后目标移出路径就会打空。
3. `src/systems/melee.ts` 每秒计算 90 次，扫描前后两个时刻之间的运动，按最早接触结算。人物用头部、胸腹和分开的腿部截面，移动篮球用相对速度。墙或更近物体会拦截后方目标。
4. `src/systems/strikeProps.ts` 在普通碰撞查询返回车辆或桶时细查实体部件。车把宽度只在相应高度生效。转向柱到车座之间允许挥空。车辆驾驶、停放和拖运的原有包围盒保持不变。
5. `src/view/avatar/combatMotion.ts` 按实际收势衔接下一招，先混合手足目标再求关节。`strikeContact.ts` 只为已确认的人物接触校正最后几厘米。`contactSurface.ts` 复用体型和服装形变，每个顶点只蒙皮一次。命中后肩胸先卸力，脚下重心延后四个模拟步移动，篮球等刚体直接受力。
6. `src/systems/community/impact.ts` 根据同一人仍在恢复中的受击情况决定后仰、踉跄或倒地。移动前核对墙、站立空间和地面。单次站立正蹬通常只造成踉跄，连续有效命中或冲刺重击才可能击倒。
7. `src/view/ragdoll.ts` 为一次倒地创建一个独立的 Rapier 世界。11 个刚体按固定步长推进，画面在相邻两次计算结果之间插值。渲染时的临时状态副本不会触发重建。躯干撞地声来自接触冲量，每次倒地最多触发一次。存档只保存动作时间、冲量或受击位移。
8. 向后倒时，肩膀打开，靠地的一只手撑住地面。起身时根据脚掌落点计算髋膝位置，再把身体重量移到脚上。关节在接近 180 度时沿用上一次的旋转方向。`src/view/avatar/fallShadows.ts` 复用布娃娃的地面信息，把阴影放在实际靠近地面的手掌、鞋底和躯干下方。

动作文件的许可、来源和版本见 [美术来源说明](../art/NOTICE.md)。碰撞思路参考了 [MeleeTrace 的跨帧扫描](https://github.com/rlewicki/MeleeTrace/blob/master/README.md) 和 [TIFAN 的近战实现](https://github.com/khubaibip/tifan/blob/main/src/combat/Hit.ts)。项目不依赖 GTA 游戏文件或逆向工程源码。

## 旧档

原网页和新网页的端口不同，浏览器会分开保存本地进度。先在旧网页按 P 打开手机，进入「进度」。如果要转移已保存的档，先恢复该档，再选「导出当前世界状态」。在新网页打开 `?roam=1#campus`，按 P 进入「进度」，选「导入状态文件」。保留原文件，等新进度确认无误再保存。

- 同版本直接读取。迁移入口是 `World.resume`，`World.load` 继续执行严格的同版本检查。
- 未登记版本、缺少旧物件或非法受击状态仍然拒绝。不会把任意存档改写成当前版本。换装、借车、导航、任务等进度沿用原迁移流程。

## 回归检查

从 `engine` 在独立测试副本内运行。

```powershell
npm run typecheck
node --import tsx --test tests/performance-motion.test.ts tests/recorded-motion.test.ts
node --import tsx --test --test-concurrency=3 tests/strike.test.ts tests/melee.test.ts tests/combat-motion.test.ts tests/combat-campus.test.ts tests/avatar-crouch.test.ts tests/avatar-low-step.test.ts tests/avatar-weight.test.ts tests/avatar-stride.test.ts tests/crouch-motion.test.ts tests/gamepad.test.ts
```

实机复核时，先用左摇杆由轻推到推满，再以键盘切换冲刺、急停和反向。正面与侧面检查支撑脚、摆臂和收步。检查斜向走动、蹲走和中途转向。`tests/recorded-motion.test.ts` 可单独核对转身与蹲姿的关节采样、左右镜像、衔接和头顶净空。

在对练起点连续点击三次，观察拳脚与衣物接触后才发生受击。另试出拳后等双手放下再点一次、单独正蹬、踉跄、倒地和起身。走远一步，检查挥空时没有受击反应和撞击声。切到普通校园，检查旧档导入、未知版本拒绝和手机操作。

`tests/combat-motion.test.ts` 在同一物理步内采样两次，检查单次倒地只创建一个实例，落地声只响一次。另一项测试固定起身位置，分别模拟默认前扑和 12 个方向的冲量，检查头、髋、手肘、手腕、膝盖和脚踝有没有突然跳动。读档和跳过多个渲染帧的情况单独测试。

当前人物判定是分区近似，衣物修正依赖可见蒙皮。特殊服装、极端身高、斜向擦碰与坡面仍需各自验收。布娃娃与游戏世界共享附近地面和静态障碍的近似信息，不参与周围动态物体的双向求解。
