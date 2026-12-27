# 主角模型与动作

当前校园人物可在手机设置中选择。岑阳、林澈、乔一的头部、手部、服装、动作和来源见[人物工坊](art-workshop.md)和[美术来源](../art/NOTICE.md)。下文记录共用控制器的基础网格，其授权只适用于对应原件。

## 基础网格来源和交付

原版学生模型取自校园项目人物库中 Mint 的 [Young Man in White T-Shirt](https://mint.gg/free-3d-models/young-man-in-white-t-shirt)。本地清单 `scau_studio/assets/people/manifest.json` 记载该条目的授权为 [CC0](https://creativecommons.org/publicdomain/zero/1.0/)，并提供了[原始 GLB 文件](https://cdn.mint.gg/owned-artifacts/6674ae105fcc61c0e7c6941df7af3c535951db8888dcde382f528804502b9ef9)及校验值。转换前已对照清单校验本地源文件。游戏运行时直接加载打包数据，无需连接 Mint。

| 文件 | SHA-256 |
| --- | --- |
| 原始 `young-man-in-white-t-shirt.glb` | `16d70d284caac5c4f64e0f9023e13d72687ecdf1d4a3fb5bf167cf1c744d45ae` |
| 解压后的 `player.bin` | `9192bb77a1bfc3b369709e4c9930bab1934cbd3185d32b739f634c916e98bf87` |
| 当前交付的 `public/models/player.bin.gz` | `6d283b1226907d6d57b759bf949799173237ee973e5eb110bf72b7e8528a2cfd` |

原始资源为静态青年的几何与材质。本项目保留其网格、UV 和基础色 JPEG，另行开发关节、蒙皮、程序化动作、衣服配色、球衣印花、头盔和手机。项目代码沿用各源文件的许可证标记。

## 可复现打包

脚本仅依赖 Python 3.9 及以上版本的标准库。在 `engine/` 目录运行下面的命令，第一行可单独验证随包模型，后两行分别用于验证本地 GLB 和重新生成压缩文件。

```sh
python3 scripts/avatar/pack.py --check
python3 scripts/avatar/pack.py /path/to/young-man-in-white-t-shirt.glb --check
python3 scripts/avatar/pack.py /path/to/young-man-in-white-t-shirt.glb --output /tmp/player.bin.gz
```

不指定输出路径时，重新生成的文件会写入 `public/models/player.bin.gz`。仓库中这份压缩文件为 404,859 字节，解压后为 488,017 字节。跨平台复现时以解压后的 SHA-256 为准，压缩库版本会影响 gzip 字节流。

紧凑格式沿用校园体育馆角色的布局。所有整数均为小端序。起始两个 uint32 分别是顶点数和索引数，随后依次是三通道 int16 位置、三通道 int8 法线、双通道 uint16 UV 和 uint16 索引。各通道量化倍率分别为 32767、127、65535。其余字节是原始 JPEG。当前包含 12,624 个顶点、19,018 个三角形。

## 驱动和扩展

- `createAvatar(playerData)` 读取解压后的 ArrayBuffer。首帧渲染前等待 `await avatar.ready`，确保 JPEG 贴图已加载。主角在局部坐标中面向 −Z，+Y 向上，+X 向右，直立身高 1.76 米。场景控制 `root` 的世界位置、偏航角及第一人称下的显隐。卸载地图时调用 `dispose()`。
- `update(frame)` 使用秒、米、弧度。动作分为自由、搬运、手机、骑乘四种。手脚只依赖物体位置、尺寸、旋转与载具挂点，不读取具体场馆、车型或活动名称。
- 搬运时传物体的实际局部中心 `carry`。圆形物件使用 `held.halfWidth` 作半径。箱型使用旋转前的三个半尺寸，另传相对偏航 `held.turn`。物体受阻时，手臂可达距离和人体关节角度限制优先。手指与表面的接触是视觉近似，避免用骨骼反推物理状态。
- 双手持球时，先根据上臂、前臂长度和预期屈肘角求出腕部可达距离，再让腕部和手掌的两个切向轴绕球心一起转。低位持球时髋部后移，躯干前倾。运球、蓄力和远处取物时会逐步交还控制权。
- 骑乘时根节点移动到载具原点。座垫顶面、已转向的左右握把和左右脚踏都采用载具局部坐标。头盔随本次骑乘显隐。手机与头盔各有独立网格，只在对应动作显示。
- `setOutfit('campus')` 切换米色常服，`setOutfit('sport')` 切换深绿 07 球衣。切换只更新着色器参数。两套服装共享一张 512 × 512 印花图与人物原始材质，人物本体在颜色通道只需一次绘制。
- 更换人物需同步调整 `scripts/avatar/pack.py` 中的内容校验值、`src/view/avatar/human.ts` 中的静止姿态和权重范围，以及 `src/view/avatar/outfit.ts` 的衣料区域。当前绑定专用于上述网格，不支持任意 GLB 自动套用。

## 膝部形变

[裤腿蒙皮](../src/view/avatar/trouserSkin.ts)在绑定姿态下分配大腿、膝盖和小腿的权重。屈膝时，膝窝的布料受三段骨骼牵拉，纵向的网格边即使没有反折，裤腿也可能变薄。[膝部修正](../src/view/avatar/trouserVolume.ts)为两腿各生成一组相对形变，按大腿和小腿骨轴的夹角分别混合。原地转向时绕腿轴的扭转不计入屈膝。上车时按每侧膝盖到方向盘轮缘的距离减弱修正，脚底接触点和关节轨迹保持不变。

蹲下和蹲走时，髋部形变由左右大腿相对骨盆的前屈角分别驱动。裤腰和上衣下摆按相同绑定坐标计算，避免换装后接缝分离。坐下和骑乘时关闭这项修正，保留座椅间隙。

量取裤腿厚度或座舱间隙时，用 `SkinnedMesh.getVertexPosition` 读取已应用形变和骨骼的顶点。直接对绑定坐标调用 `applyBoneTransform` 会跳过形变。[截面测试](../tests/trouser-volume.test.ts)在膝盖中心及上下多个位置切取三角网格，分别检查前后厚度和左右宽度。[折痕测试](../tests/trouser-skin.test.ts)检查膝窝的顶点顺序及贴图接缝。

## 动作回归

安装项目依赖后执行 `./node_modules/.bin/tsx scripts/avatar/check.ts`。检查会解压当前交付人物，在 CPU 上读取变形后的顶点，覆盖步行、跑步、横移、跳跃与落地、手机显隐、低位与举高持球、出手转腕、转动箱体和长凳，并对照车辆配置校验不同转角下的握把、脚踏和头盔。该检查不需要打开浏览器。调整材质后仍需在引擎中检视正面、背面与侧面。
