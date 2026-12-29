# 迪迦 · 模型、动作与三形态材质

从仓库根目录运行以下命令。建议使用 Node.js 24 或更新版本。生成器从引擎的锁定依赖加载 Three.js，用 Node 内置的 zlib 处理贴图，运行时无需 Blender、GPU、浏览器、远程素材或参考照片。

~~~sh
npm --prefix engine ci
node models/tiga/model/build.mjs
~~~

默认输出到仓库根目录的 `Wushan-parts/tiga/`。重复构建会替换同名文件，可用 `--out <目录>` 另存。相对输出路径以调用命令的目录为起点。检查全部通过后有四个文件。

| 文件 | 用途 |
| --- | --- |
| `new.glb` | 约 1.819 米的绑定姿势，含骨架、网格和基础材质。实时控制器用它计算 53 米缩放和动作。 |
| `迪迦复合型-53米.glb` | 静立身高 53 米，含 41 段烘焙动作，Y 轴向上、正面朝 −Z。 |
| `迪迦三形态-53米.glb` | 同一套骨骼和动作，附带复合型、空中型、强力型材质，以及金属度和粗糙度贴图。 |
| `迪迦复合型-53米.json` | 每段动作的时长、轨道数量、关键时刻包围盒和矩阵误差，以及步行接地记录。 |

只想浏览时，打开三形态文件，在支持 `KHR_materials_variants` 的查看器中切换材质，选择 `Transform` 看举臂出场，`ZeperionBeam` 看手臂交叉。未支持扩展的查看器默认显示复合型。换形动作在 0.70 秒标记切色时刻，实际换色、光线、命中、音效和能量消耗由[玩法程序](../play/src/)控制。接入实时程序应使用 `new.glb`，避免再次缩放烘焙成品。

## 复建步骤

[build.mjs](build.mjs) 依次启动三个进程，每一步完成后释放内存。各阶段也能用 `node` 单独运行，指定输出目录时三步需保持相同的 `--out`。

1. [buildNew.mjs](buildNew.mjs) 从 [头部](newHead.mjs)、[胸甲](newChest.mjs)、[躯干与腿](newBody.mjs)和[袖套与手](newArms.mjs)的截面生成曲面。它建立关节、绑定权重、颜料和发光罩图案，并回读检查身高。
2. [bake-tiga.mjs](bake-tiga.mjs) 读取 `new.glb`，与玩法共用 [骨架控制器](../play/src/tiga.mjs)、[形态参数](../play/src/forms.mjs)、[技能表](../play/src/skillList.mjs)和[光线时间轴](../play/src/beamTiming.mjs)。按 30 Hz 采样，并保留起跳、落地和招式触发等额外时刻。写出前重新解码每个动作，逐关键帧比较各关节和附属物的世界矩阵。
3. [variants.cjs](variants.cjs) 读取复合型文件，生成三套 4096 × 4096 的皮套配色和一张材质参数图。校验原始二进制数据、骨骼、动作与贴图像素。PNG 编解码仅供本生成器产生的无滤波 RGB8 贴图使用。

## 复测

在仓库根目录可用第二个目录重建，核对两个输出目录里的三个 GLB。比对脚本检查模型元数据、所有非图像数据和解码后的 RGB 像素，允许 PNG 的压缩体积与后续数据偏移不同。

~~~sh
node models/tiga/model/build.mjs --out Wushan-parts/tiga/rebuild-check
node models/tiga/model/compare.mjs Wushan-parts/tiga Wushan-parts/tiga/rebuild-check
~~~

在 Windows、Node.js 26.14.0、Three.js 0.187.0 上，从仓库根目录和 `engine/` 各生成一次，三个 GLB 和 JSON 的 SHA-256 逐文件相同。与此前的模型对照，三个 GLB 分别核对 55、2119、2123 个数据区，贴图像素和非图像数据均一致。

- 1,842,738 个三角面，111 个关节，3 个蒙皮网格，待机身高 53 米。
- 41 段动作合计 3,921 个采样时刻，世界矩阵元素最大绝对误差约 0.00000588。
- 步行周期检查 121 个地面采样点，模型最低点为 −0.00839 至 0.00089 米。这是平地脚底测试，校园的坡地、建筑碰撞和触控另行验收。

## 来源

FeiYi-od 根据提供的正面、侧面和斜侧面图校准截面，程序生成网格、颜料、灯罩与动作。骨骼比例和关节命名参考 Extrazhang 的 [BlendSwap 26877](https://blendswap.com/blend/26877)，沿用原工程记录的 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 署名和非商业限制。GLB 在 `asset.extras` 保留来源。参考照片和原始 Blender 模型未随源码提供。角色形象相关权利归原权利人，发布和再利用时须单独核对相关授权。
