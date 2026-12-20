# 把游戏里的捏脸角色带进 Blender

在 `engine/` 目录运行。需要已安装的项目依赖、本机 Chrome 或 Chromium 和 Blender 5.2。工具离线运行，不启动服务器。默认单独导出头部。加 `--body` 后可导出穿好衣服、能摆姿势的整个人。两种模式都使用游戏的头部网格、捏脸参数、发型和配色。输入只接受本地预设或参数 JSON，无需照片、外部纹理、账号或模型服务。

```sh
node scripts/inspection/atelier/export.mjs qiao local/portraits/qiao.glb --blend --json
node scripts/inspection/atelier/export.mjs lin local/portraits/lin.glb
```

预设还有 `ning` 和 `jun`。默认贴图为 2048 像素，`--size` 可选 512、1024、2048 或 4096。可通过 `--blender` 或 `BLENDER_PATH` 指定 Blender 可执行文件，通过 `CHROME_PATH` 指定浏览器。目标文件已存在时程序会停止，保留原文件。

- **GLB** 内嵌颜色贴图，单位米。脸和发型分别是 `Face`、`Hair` 两个物件。导入 Blender 后选中 Face，在物体数据属性的形态键面板调整 `Blink`、`Speak` 和 `Smile`。默认中性，三个值从 0 到 1，可混合。
- **加上 `--blend`** 可直接打开同名 Blender 工程继续雕刻。头部保留原始四边面与局部三角面，左右眼、眼睑、唇、颈有可选顶点组。展开纹理时，眉眼和唇部优先占用像素，两个眼球表面位于贴图下方。贴图随工程一起打包。
- **加上 `--json`** 会保存补齐所有预设参数的同名 JSON。两种模型的物件自定义属性 `wushanPortrait` 也保存同一份 JSON 字符串。改参数后用新的输出文件名重新生成。

## 带衣装和骨骼的全身

```sh
node scripts/inspection/atelier/export.mjs qiao local/portraits/qiao-body.glb --body --blend --json --demo
node scripts/inspection/atelier/export.mjs lin local/portraits/lin-body.glb --body --blend --json
node scripts/inspection/atelier/export.mjs local/portraits/qiao-body.json local/portraits/qiao-court.glb --body --outfit court --demo --blend --json
```

两种身形都可以穿全部 11 套衣装。用 `--outfit` 指定下表中的编号。该选择会写入导出的 JSON 和物件的 `wushanPortrait`，方便回到工坊继续编辑。原参数文件保持不变。

| 衣装编号 | 名称 | 独立配件 |
| --- | --- | --- |
| `pine` | 松青短袖 | 圆领随衣身 |
| `sprig` | 新叶棒球衫 | 领口与胸针 |
| `relay` | 藏青运动衫 | 立领 |
| `home` | 米白日常 | 领口随衣身 |
| `scholar` | 竹影书院 | 衬衫领与袖口 |
| `kapok` | 木棉晴日 | 开领与斜挎包 |
| `mist` | 湖雾连帽 | 帽兜与抓绒袖口 |
| `court` | 07 球衣 | 左右护腕 |
| `varsity` | 榕荫校队 | 针织领与左右袖口 |
| `trail` | 户外夹克 | 背包和腿袋 |
| `expedition` | 岭野远行 | 背包、围巾与卷袖 |

未传 `--outfit` 时沿用 `appearance.attire`。选择原装 `authored` 的校园角色按 JSON 中的 `id` 在 `campus.people.json` 中匹配，沿用游戏的人物穿搭，包括阿禾的蓝色夹克。没有对应人物时，身形 `bodyFrame` 大于 0.5 默认穿 `relay`，其余穿 `sprig`。骨架的 `wushanOutfit` 记录实际使用的衣装。

**在 Blender 里查看和摆姿势**

1. 直接打开 `.blend` 工程。默认正面材质预览，打包的贴图随文件移动。`Body` 包含衣身、鞋面和鞋底，`Face` 与 `Hair` 可单独编辑。独立领口名为 `Collar`，其余配件沿用游戏中的名称，物件属性 `wushanSlot` 标记原插槽。发型遮住的头饰按游戏和工坊规则隐藏。
2. 选中 `Rig`，在 3D 视图右上角开启叠加层，进入姿态模式。44 根骨骼按父子关系驱动，左右侧用 `.L` 和 `.R` 区分。转头用 `neck`、`head`，抬手用 `clavicle.R`、`upper_arm.R`、`forearm.R`、`hand.R`。手指可分别调整。要改表情，回到物体模式，选中 `Face` 调整形态键。
3. 加 `--demo` 时，两种文件均带约 3 秒的 `Turn and wave` 检查动作。Blender 时间轴第 1 帧为中性姿势，第 33 帧抬手，第 47 帧挥手，第 73 帧回到原位。切到静态编辑时可在骨架数据属性中切换休息位置和姿态位置。制作自己的动作建议从不带 `--demo` 的版本开始。
4. 跨角色复用动画时，在目标工程里用「文件 → 追加」选择源 `.blend` 中的 `Action`，在动作编辑器中将追加的动作分配给目标 `Rig`。所有衣装共用骨名。身高和体格变化后，请检查手指接触和脚底落点。示范动作只存放在 GLB 和 Blender 工程中。

## 自定义

把下面内容存成 `local/portraits/variation.json`。也可直接保存 `appearance` 中的裸对象。必须指定 `look`，其余字段沿用该造型的默认值。

```json
{
  "schema": 1,
  "id": "town.example",
  "appearance": {
    "look": "lin",
    "style": "sweep",
    "dye": "walnut",
    "hairColor": "#503451",
    "tipColor": "#cf8758",
    "rootShade": 0.65,
    "tint": 0.82,
    "sheen": 0.53,
    "browColor": "#423442",
    "irisColor": "#598d8f",
    "headSize": 1.03,
    "height": 178,
    "build": 0.98,
    "shoulders": 0.42,
    "shoulderSlope": -0.24,
    "scapula": 0.3,
    "neckLength": 0.18,
    "jaw": 0.32,
    "eyes": 0.24,
    "eyeWidth": 0.2,
    "browArch": 0.45,
    "browLength": 0.18,
    "earlobe": 0.36,
    "earTilt": 0.21,
    "freckles": 0.72,
    "patch": 0.35,
    "patchX": -0.66,
    "patchY": 0.14,
    "patchSize": -0.25,
    "mole": 0.6,
    "moleX": 0.74,
    "moleY": -0.12,
    "irisTint": 0.28,
    "warmth": -0.2
  }
}
```

```sh
node scripts/inspection/atelier/export.mjs local/portraits/variation.json local/portraits/v2.glb --blend --json
node scripts/inspection/atelier/export.mjs local/portraits/variation.json local/portraits/v2-body.glb --body --blend
```

导出器与游戏共用 [portrait.ts](../src/content/portrait.ts) 中的预设和参数校验。脸型滑杆及位置、大小偏移取 −1 至 1。`frame`、`bodyFrame`、`tone`、`blush`、`freckles`、`patch`、`mole`、`irisTint`、`rootShade`、`tint`、`sheen` 取 0 至 1。`headSize` 为 0.88 至 1.15。身高 `height` 为 145 至 205 的整数，体格 `build` 为 0.84 至 1.14。身高和体格在全身模式中应用，头部模式会把这两个值保存到参数里。

- 发色 `hairColor`、发梢色 `tipColor`、眉色 `browColor` 和虹膜色 `irisColor` 可填 `auto` 或六位十六进制色值。用 `tint` 调节发梢渐染强度，`rootShade` 控制发根深浅，`sheen` 控制头发的光泽。想恢复配色预设时把自定色设为 `auto`，按需要调整 `dye`。
- `--body` 会把肩宽 `shoulders`、背部厚度 `scapula`、肩斜度 `shoulderSlope` 写入穿衣后的静置网格。各值取 −1 至 1。正值分别让肩部更宽、肩胛更突出和肩线更向下倾斜。调整这些参数后重新导出即可，不会增加额外的动画通道。
- 调整 `browArch`、`browTilt`、`earTilt`、`earHeight`、`earlobe` 会改变眉弓和耳廓的实际几何。`browWidth`、`browLength` 控制眉毛的粗细与长度。
- `blush` 控制面颊红润程度，`freckles` 控制雀斑，`irisTint` 改变虹膜颜色。`patch` 控制红斑深浅，`patchX`、`patchY`、`patchSize` 分别控制横向位置、纵向位置和大小。痣使用 `mole`、`moleX`、`moleY`。正面观察时，横向正值向画面右侧移动，纵向正值向上移动。
- 眉毛和肤色细节都烘入 `Face` 的基础色贴图，随表情变形。想在 Blender 里单独改色，可复制该图像后使用纹理绘制。近距离检查雀斑和眉毛推荐 `--size 2048` 或更高，低分辨率下小斑点会变柔和。

## 验证与边界

工具使用游戏里的 `faceSurface` 和完整精细发型，保留眼睑、面颊与发束接缝处的平滑法线，按三角面实际对角线在 WebGL 中烘焙 `wsAlbedo`。色图以平视、睁眼状态记录，游戏内实时的视线偏移和眼睑压暗不会随形态键动态重绘。场景灯光和阴影由目标软件控制。头发保持不透明，双面可见。烘焙后会清理发顶和发束收尖处的零面积三角形。GLB 的 UV 接缝会拆分顶点，继续雕刻建议用同次导出的 Blender 工程。修改 Blender 顶点不会自动反算捏脸参数。

全身模式还会校验 [CC0 基础身体及离线来源](avatar.md) 的解压后 SHA-256。仅使用游戏领口以下的身体和现成衣装，按真实的顶点着色器位移烘焙中性衣形，重新展开局部 UV 并记录基础色。导出只携带最终贴图，不包含原人物头部、原始纹理图集、私有替换模型或外部文件引用。衣装烘焙需要 WebGL 2 的浮点颜色缓冲。近景推荐 2048 或更高分辨率。

全身使用可编辑的正向运动学骨架。游戏重合的弯曲辅助关节按权重分配给相邻骨骼，每点最多四个影响。左手原本共用的两指按右手对应顶点拆开，头发整体跟随头骨。动画师可在 Blender 继续添加约束。游戏的实时手脚求解、布料随动和视线逻辑不随模型导出。

每次导出在临时目录中由 Blender 重新读取成品，验证独立物件、面数、UV、内嵌贴图、初始表情和三个形态键的位移。可编辑工程还会核对自定义法线。全身还会实测转头、转胸、抬手、表情还原和领口 39 处连接，检查鞋面、头发跟随和衣装绑定。加入 `--demo` 后还会核对全部配件回到起始姿势。验证后才复制到目标位置。下列往返测试还会读取 GLB 顶点与贴图，分别检查肩背和五官形变、面部斑点、眉眼颜色与发色渐变。

```sh
ATELIER_REOPEN=1 node --import tsx --test --test-concurrency=1 tests/atelier-export.test.ts tests/atelier-body.test.ts
```

以下专项会顺序导出两种身形的 11 套衣装，逐件对照游戏网格的空间范围，重开 Blender 工程，再让游戏的本地导入器检查手臂、手腕和腿部骨骼。

```sh
ATELIER_KITS=1 node --import tsx --test --test-concurrency=1 tests/atelier-kits.test.ts
```
