# 离线人体动作片段

## 播放与分层

`src/systems/clips/samples` 提供四段重定向后的动作。人物自己的左右手决定通道方向。播放之前先让基础姿态、视线和步行更新，再叠加手势。每个角色各建一次播放器，动画时钟由调用方提供。

```ts
import {createClipPlayer} from './systems/clips/drive'
import welcome from './systems/clips/samples/welcome.json'
import {anatomy} from './view/avatar/identity'

const wave=createClipPlayer(welcome,avatar.rig,anatomy)

function frame(t:number){
  // 本帧先执行 avatar.update(f)。t 从手势触发时的世界时钟开始计秒。
  const u=Math.max(0,Math.min(1,t/.13,(wave.clip.duration-t)/.21))
  const w=u*u*(3-2*u)
  wave.apply(t,{right:w,torso:.18*w,head:.42*w})
}
```

| 片段 | 时长 | 建议叠加权重 | 用法 |
| --- | ---: | --- | --- |
| welcome | 2.16 s | right 1 / torso .18 / head .42 | 右手挥动，保留另一臂和原来的步伐 |
| guide | 2.35 s | left .83 / torso .33 / head .45 | 左手向侧前方示意，约第 1.2 秒展开 |
| conversation | 2.29 s | left .74 / right .77 / torso .52 / head .68 | 讲解时抬手、微侧头，句尾交还控制 |
| relaxed | 2.50 s | left .42 / right .42 / torso .55 / head .35 | 轻微呼吸和自然垂臂，可循环 |

对象权重未给出的部位为 0。数字权重作用于全身，第三参数为 true 时循环。用 `legs` 控制骨盆及双腿。场景内的挥手、指路和交谈建议保留现有腿部、足底和障碍约束。握持物品时跳过被占用的手。手势与视线同时出现时可减小 head 权重。播放器只写显示骨架，原始骨盆位移、偏航、行进建议和足底接触随采样返回。不会移动玩家、改变物理或发出事件。

## 从本地文件导入

在已装好项目依赖的 `engine/` 目录运行。以下命令假定已把有权使用的动作放到 `local/takes`。脚本不联网，不加载外部模型和贴图，输出路径已存在时会退出。

```sh
node --import tsx scripts/avatar/clips/import.ts local/takes/wave.fbx --list
node --import tsx scripts/avatar/clips/import.ts local/takes/wave.fbx local/baked/wave.json \
  --animation 0 --name wave --smooth .028 --report local/baked/wave.audit.json

node --import tsx scripts/avatar/clips/import.ts local/takes/idle.glb local/baked/idle.json \
  --fps 30 --start .2 --end 2.1 --head first
node --import tsx scripts/avatar/clips/import.ts local/takes/squat.bvh local/baked/squat.json \
  --ground planted --report local/baked/squat.audit.json
```

- 只读单个本地 FBX、GLB 2.0 或 BVH 文件，最大 64 MiB。适合可信作者提供的单人骨架，GLB 只取节点变换与动画，不接受外部 URI 或需要专用解码器的压缩轨道。FBX 用 Three.js 读取，不渲染网格。建议导出时只选骨架，烘焙约束，移除无关道具和摄像机。BVH 需单根、每帧一行。
- `--list` 列出片段、秒数及轨道数。`--animation` 取从 0 开始的编号或完整名称。`--start`、`--end` 以秒为单位，默认全段。两端都采样，保持真实时长。`--fps` 为目标频率，默认 30，允许 1 至 120。单段最长 300 秒、最多 18001 帧。
- 输出统一为向上 +Y、面朝 −Z 的角色局部坐标，初始左右方向来自双髋。源文件经解析后若仍是 Z 向上，指定 `--up z`。也可用 `--up=-y` 或 `--up=-z`。长度按腿长推测，已知单位时用 `--metres .01` 明确每单位为一厘米。导入后先核对报告里的 `metres`、`resize` 和关节名。
- 支持混元 SMPL 系列、Hips、Mixamo 和 CC_Base 常用命名。混元的 `L_Ankle` 是踝关节，`L_Foot` 接近脚尖。Mixamo 的 `LeftFoot` 是踝关节，`LeftShoulder` 是锁骨。缺少关键骨骼、同名歧义或上下肢层级不符都会中止。可用 `--map local/takes/rig.json` 覆盖部分映射，例如 `{"shoulderL":"L_Shoulder","elbowL":"L_Elbow","wristL":"L_Wrist"}`。值需与解析后的节点名完全相符。角色有多余扭转骨时保留父子变换。
- `--head bind` 默认以骨架静止姿势还原视线。首帧已经转头、低头或从动作中间截取时保留原来的朝向。`--head first` 将开头的视线对齐胸廓，适合原始静止姿势缺失，或需要从正视位置开始的问候。`--smooth .028` 给上身旋转施加标准差 28 毫秒的对称平滑，默认关闭，范围 0 至 .15 秒。足底和位移不参与平滑。
- `--ground measured` 默认按踝、趾高度和速度估计接触。踝作为后掌代理，缺少趾骨时用踝代替前掌。对固定站位、平地双脚着地的片段才使用 `--ground planted`。它以两脚各自的中位落点为目标，对膝和髋做双骨逆解，脚底距地约 3 毫米，行进建议清零，保留原始骨盆位移。行走、踮脚、跳跃或地形起伏时不要锁定双脚。
- `--report` 输出源文件 SHA-256、实际骨骼映射、单位、时长、净位移，以及估测的 `measured` 和最终采用的 `contact` 状态变化。该结果是从轨迹推断的接触，未使用测力台。使用 `--license`、`--credit`、`--url` 记录许可、归属与来源，许可缺省为 `UNVERIFIED`。命令行不核发授权，公开分发前需另核原始条款。
- [腾讯混元说明](https://github.com/Tencent-Hunyuan/HY-Motion-1.0/blob/master/README_zh_cn.md) 和 [SMPL-H 导出脚本](https://github.com/Tencent-Hunyuan/HY-Motion-1.0/blob/c71ea6c694d8f221c742ff435d9447fa88f91707/hymotion/utils/smplh2woodfbx.py) 可用于核对关节定义。已用六份混元 FBX 的实际骨架验证。云端输出只在本地验收，未作为随附素材分发。[开源仓库的许可](https://github.com/Tencent-Hunyuan/HY-Motion-1.0/blob/c71ea6c694d8f221c742ff435d9447fa88f91707/License.txt) 与云服务的输出授权需分别核对。

### 读取与检查

`readClip(value)` 在读取 JSON 时校验版本、帧数、四元数和位移。给定已校验片段，`sampleClip(clip, seconds, loop, out)` 可以直接在离线工具或 Agent 中查询。可传入 `clipSample()` 创建的缓冲区反复使用。播放器的 `apply` 返回值也会重复使用，需要保存时复制。

| 采样字段 | 含义 |
| --- | --- |
| root / yaw | 从截取起点起算的骨盆位移，单位米。朝向使用展开的弧度。循环时累计整段增量 |
| travel / hip | 换算骨长后的平面行进建议 [x,z] 与剔除行进后的角色局部骨盆位置 [x,y,z] |
| q / curl | 17 个驱动关节的角色空间 XYZW 四元数，左右手各一个弯曲量。JSON 旋转按 `joints` 顺序、32767 比例量化 |
| contact | 左后掌 1、左前掌 2、右后掌 4、右前掌 8，按位组合。0 表示悬空，15 表示双脚完全着地 |

若使用 `travel`，应把前后两个采样点的差值交给现有物理控制器，再根据碰撞和地形反馈修正步伐。首次接入建议只叠加需要的肢体，避免把同一段移动重复施加到骨盆和世界坐标上。语义仍需人工检查，例如带路动作可能只有转身，没有伸手示意。

### 验证与复现

```sh
node --import tsx --test tests/import-clips.test.ts
node --import tsx scripts/avatar/clips/compare.ts local/takes/walk.fbx local/takes/walk.glb
node --import tsx scripts/avatar/clips/examples.ts local/takes local/rebuilt
```

测试用自制骨架现场生成三种格式，覆盖不同命名、裁切首尾、半帧时钟、脚尖越过垂直方向、接触修正、恶意引用和实机骨架分层。`compare.ts` 可连续传入多组文件对，也能读转换后的 JSON。它按相同比例进度对齐，保留两边帧数和时长，报告最大根位移差、髋部位置差、关节角差、各自最大相邻采样旋转和接触不同的帧数。原始文件按导入默认值处理。比较同一表演的不同导出版本前先确认两者的片段与时长一致。

实测 KinemIQ v1.0 的 35 对 FBX / GLB 共 1542 帧，根位移与足底时序一致，最大关节角差小于 0.004°。另取 [G1 Moves](https://huggingface.co/datasets/exptech/g1-moves/tree/9ed267dcd6d1938e31eb4068dfead483b76f817c) 的 B_HandsUp、B_BowKarate、J_Dance0_StepTouch 三组 BVH / Blender FBX，共 2325 帧，接触判定一致，最大根位移差约 2.32 毫米，最大关节角差约 3.31°。该组由 Mitch Chaiet 发布，表演者为 Mitch Chaiet 与 Jasmine Coro，采用 MOVIN TRACIN 捕捉，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，只做本地重采样对照。不同导出版本间的一致性无法证明动作本身符合玩法。

如需重建内置四段，按下方来源把 `141_16.bvh`、`19_08.bvh` 和 `Idle_relaxed.fbx` 放入同一输入目录。`examples.ts` 校验三个原文件的 SHA-256 后，对所选区间应用首帧视线校准，写入指定的新目录。项目不附原始动捕文件。

## 来源与许可

[CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) 的 [使用说明](https://mocap.cs.cmu.edu/faqs.php) 允许复制、修改和再分发。主页明确允许作为产品的一部分使用，禁止把动作数据本身直接转售，转换格式后同样适用。请保留以下鸣谢。

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

- welcome 取自 [141_16 · Wave Hello](https://mocap.cs.cmu.edu/search.php?subjectnumber=141&trinum=16)。从 Bruce Hahne 的 [141_16.bvh](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/data/141/141_16.bvh) 选取 0.01 至 2.17 秒。
- guide 和 conversation 取自 [19_08 · 交谈时解释的手势](https://mocap.cs.cmu.edu/search.php?subjectnumber=19&trinum=8)。从 [19_08.bvh](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/data/019/19_08.bvh) 单独提取第二位演员的 13.63 至 15.98 秒与 0.04 至 2.33 秒。前一段侧向伸手用作引导。
- [Bruce Hahne 的转换说明](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt) 写明该转换不加额外限制。上述节选跳过首帧校准姿势，做了上肢去抖、手腕活动范围约束、骨长适配和接触估计。原动捕无可靠独立指骨，手指弯曲来自游戏握姿适配。
- relaxed 取自 Quaternius 的 Universal Animation Library，经 [KinemIQ v1.0](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0) 重定向、清理并导出。其 FBX 压缩包 README.txt 将动作列为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。此处重新采样了 FBX/Idle_relaxed.fbx。

每段 JSON 内均有明确的来源、原文件 SHA-256 与署名。许可只随相应动作，不改变引擎代码的 MIT 许可。上述样本不包含原始文件、第三方人物或材质。
