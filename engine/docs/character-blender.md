# 用 Blender 把外部角色带入五山

作者可以在本机把二进制 FBX 或 Wavefront OBJ 转成单文件 GLB。游戏仍走原有的角色加载器。转换器只写指定的新文件，不修改人物配置、资源清单或存档。

在装好项目依赖的 `engine/` 目录运行。以下命令用 Blender 5.2.2 LTS 验证过。macOS 默认使用 `/Applications/Blender.app/Contents/MacOS/Blender`，其他系统从 PATH 找 Blender。也可设置 `BLENDER` 或传 `--blender` 指定本机可信的 Blender 可执行文件绝对路径。

```sh
out=$(mktemp -d)
node --import tsx scripts/avatar/author/convert.ts ./artwork/runner.fbx \
  --out "$out/runner.glb" --report "$out/runner.json"
node --import tsx scripts/avatar/author/convert.ts ./artwork/figure.obj \
  --out "$out/figure.glb" --report "$out/figure.json"
```

成功时标准输出为 JSON，`--report` 另存同一份内容。输出目录要已存在，同名文件会被拒绝。失败时检查标准错误中的 `error` 和非零退出码。把通过检查的 GLB 交给游戏的本地角色导入入口即可。模型授权和署名请随作者源文件保存。

## 骨名不匹配时

先看 `rig.kind`。结果为 `skinned` 时，游戏会将权重重定向到动作骨架。结果为 `rigid` 时，外观只能整体跟随，OBJ 通常属于这一类。需要让手、脚、头部分别跟随动作时，用已蒙皮的 FBX。转换器不会根据外形自动生骨或绑权重。

如果 `armatures`、`weightedVertices` 都大于 0，却只得到 `rigid`，查看 `rig.sourceNames`。以下是测试样例的 `bones.json`。键要逐字匹配源骨名，值使用[游戏角色骨架](../src/view/avatar/model.ts)里的名称。只填需要更名的关节。

```json
{
  "bones": {
    "TorsoSocket": "hip",
    "FaceSocket": "head",
    "ReachR": "handR"
  }
}
```

```sh
node --import tsx scripts/avatar/author/convert.ts ./artwork/runner.fbx \
  --map ./artwork/bones.json --out "$out/runner-mapped.glb" --report "$out/mapped.json"
```

- 躯干常用 `hip`、`spine`、`thorax`、`neck`、`head`。手臂从肩到掌常用 `armL`、`sleeveL`、`handL`。腿部依次用 `thighL`、`shinL`、`footL`。右侧改用 `R`，左右按角色自身区分。
- 现有加载器识别常见 Blender 和 Mixamo 命名。带权网格需要髋与头，并至少有成对的上臂或大腿。达到这个门槛仍可能缺少腕、踝等部位的独立权重。查看 `rig.driven` 和 `rig.missingWeights`，再实测走动、持球与第一人称遮头。
- 映射在导出的蒙皮关节节点上进行，保留节点索引和绑定矩阵。名称不存在、同名骨无法区分、重复指向同一目标或与未改名的节点重名时会停止。辅助骨通常可保留原名，跟随最近的已识别祖先。
- 以静止绑定姿势导出，动作由游戏驱动，不打包 FBX 动画。保留可导出的形态键。`rig.shapeKeys` 列出输出键名，`nonzero-blink` 提示眨眼初值大于零。检查 Blender 里的静止表情，避免把闭眼当作常态。

## 朝向与尺度

`--forward` 和 `--up` 描述模型经 Blender 常规导入后的前向与上向。可选 `X`、`-X`、`Y`、`-Y`、`Z`、`-Z`，两者必须垂直。默认 `--forward=Y --up=Z` 不附加旋转，导出的 GLB 前方为 −Z、向上为 +Y。负值用等号连接。原点和骨架随整个角色一起变换。

`--scale` 是 Blender 完成原文件单位换算后再施加的正倍率，默认 1。先看 `heightMetres`。如果人物已经是 1.76 米就保留默认值。如果测成 176 米且脸朝 Blender 的 −Y，可这样修正。

```sh
node --import tsx scripts/avatar/author/convert.ts ./artwork/figure.obj \
  --forward=-Y --up=Z --scale=0.01 --out "$out/figure-metres.glb"
```

游戏对常规导入还会按自己的基准身高校正比例，已识别的人形朝向会参考双侧关节。静态模型的前向主要依赖导出设置。

## 贴图和文件边界

- FBX 可内嵌图片，或通过相对路径引用同一目录树中的图片。OBJ 和 MTL 用 UTF-8。每行 `mtllib` 指定一个材质文件，贴图相对于该 MTL。推荐把模型、材质和图片放在同一文件夹。支持 PNG、JPEG、WebP。带绝对路径的 FBX 元数据不会触发外部搜索。
- 只读取明确指定的源文件、映射和通过检查的相对引用。拒绝越级路径、符号链接、网络地址、脚本指令、ASCII FBX 和 .blend 输入。后台进程启用出厂设置、离线模式和禁用自动执行。工具使用本地解析器，处理不可信文件时仍应放在隔离的开发环境中。
- `missing-material`、`missing-mtl`、`missing-image` 请对照未赋材质的面数和 OBJ 资源名检查，OBJ 缺失的贴图引用会被略过。FBX 声明了图片却无法找到时转换失败。复杂程序材质请在作者工程中先烘焙。查看 `output.maps` 和 `output.images`。法线和金属粗糙度指向同一张图时会给出 `normal-used-as-metallic-roughness`，需检查原材质通道。
- 输出使用未压缩的三角网格，保留最多四个主要权重。单文件上限 64 MiB、最多 64 张内嵌图片，角色加载器还会检查顶点、绘制批次、节点和形态预算。请按需在原工程里优化，工具不会自行减面。
- CLI 用真实角色适配器验证几何和骨架。有纹理时只在校验副本中略去材质，原文件保留完整的内嵌图片。浏览器实际解码由下面的离线测试覆盖。

## 复验

```sh
node --import tsx --test tests/character-blender.test.ts
```

测试从项目原创 `sample('standard')` 生成临时角色。Blender 导出改名骨架、内嵌或相对路径图片的 FBX 和配套的 OBJ、MTL。再用游戏角色适配器验证形态键、跑动到持球的 64 帧、关节位置与视角切换。浏览器断网解码两种格式转换来的贴图，并复核朝向。缺少 Blender 或 Chromium 时相应项目会标记为跳过，完整验证需检查跳过数为零。可通过 `CHROME_PATH` 指定本机 Chromium。
