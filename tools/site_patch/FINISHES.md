# 在 Blender 给校道、步道和地坪标明用途

在仓库根目录运行，使用 Blender 5.2.2 LTS 自带的 Python。每次指定新的输出目录，无需打开整校母工程。

```sh
JOB="$PWD/.wushan-parts/finish-01"
finish_blender() {
  script="$1"
  shift
  blender --background --factory-startup --offline-mode --disable-autoexec \
    --python-exit-code 1 --python "$script" -- "$@"
}
finish_blender tools/site_patch/finishes.py --out "$JOB/materials"
```

默认读[统一图册](../../engine/src/content/landscape-kit.json)和已安装的 `sitefit.bin.gz`。离线精简源仓缺纹理包时加 `--solid`，只省略缩略图里的砖纹。与另一版图册联调时可加 `--kit /path/to/landscape-kit.json`。核对 `metadata.json` 的图册、材质库、纹理包 SHA-256，确保与接收方版本一致。

1. 将 `$JOB/materials` 加入 Blender 的资产库，在「五山 / 地面材质」选择材质。也可用「文件 → 追加」，进入 `五山地面材质.blend` 的 `Material` 目录。
2. 在编辑模式选中铺装顶面，指定独立材质槽。库内材质已带字符串自定义属性 `wushanFinish`。自配纯色时填下表的完整 ID。手绘纹理、标线、侧壁和底面使用各自的原材质，留空该属性。多个用途共用材质时先复制再分配。
3. 选中待交付模型导出 GLB，启用「材质 → 导出」「自定义属性」「+Y 向上」和「仅选中对象」。用米制核对，Blender 的 `(X, Y, Z)` 导出为 `(X, Z, -Y)`。保留既有工程锚点。

| 用途 | 材质 ID |
| --- | --- |
| 校道沥青 | `path.asphalt` |
| 错缝庭院石 | `path.stone` |
| 陶红透水砖 | `path.clay` |
| 路缘压顶石 | `path.edge` |
| 小方砖 | `floor.plaza` |
| 室内浅釉砖 | `floor.porcelain` |
| 浅灰花岗岩 | `floor.granite` |

图册的 `tone` 是显示 sRGB，工具按线性值写入基础色。三种 `floor.*` 没有指定底色，使用线性灰 0.5 作中性参考。缩略图从现役地表的 RGB 三个独立通道取样，GLB 不依赖这些贴图。旧色号、`walk` 色表与材质名都不作用途声明。

检查导出件时，沿每个 `primitive.material` 读取 `materials[i].extras.wushanFinish`。同一件模型可以含多种铺装。该标记只说明作者意图，碰撞、地形支撑、路网与通行仍需独立核验。可运行以下命令，在独立工程追加整套材质，核对各面导出的标记、底色、尺寸和轴向。若制作时用了 `--kit`，这里也传同一份图册。

```sh
finish_blender tools/site_patch/tests/finish_export.py --out "$JOB/test.glb" --library "$JOB/materials"
```

## 交给引擎之前

在仓库根目录，把第一条命令的输入换成自己导出的自含 GLB。检查程序只读，不执行工程脚本，报告写到新路径。

~~~sh
python3 -IB tools/site_patch/finish_tags.py "$JOB/test.glb" --out "$JOB/finishes.json"
~~~

- 查 `summary.tagged`、`eligible` 和各图元的 `reasons`。无标记的原材质保留。已标记但不能接管的图元会列出原因并返回非零。
- 顶面使用独立、静态、带索引的三角网格。按完整父级变换检查，每张三角面的单位法线向上分量至少为 0.8。混入立面或底面时拆分材质槽。烘焙负缩放后复核面朝向。
- 使用不透明的标准材质，显式金属度 0、无发光、无贴图和顶点色。实例、骨骼、动画、自定义混合等特殊材质或网格保留原作。标线、手绘纹理、场馆图案继续使用独立材质。
- `path.*` 沿用统一图册的色调和尺度。`floor.*` 用原作底色与公共砖纹。灯光、雨水和树影仍随现场变化。
- 重导后用[实装核对命令](../../.agents/skills/wushan-terrain/references/shared-roads.md#检查安装后的铺装)核对实际安装的 GLB 指纹、外部变换和既有面表。已按原面签名的资产优先沿用旧方案。用[分区接入检查](../../.agents/skills/wushan-terrain/references/shared-roads.md#在投稿前试烘焙)验证安装、地面与路网。
