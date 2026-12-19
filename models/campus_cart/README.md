# 校园购物车

一个可单独放置的黑色钢丝网购物车道具。以一张夜间斜俯视照片为依据，保留宽后窄前的车篮、金属横握把、折弯侧架、下层平托网和四只脚轮。地砖、道路黄线和井盖用于复现拍摄氛围，未绑定学校中的具体点位。

## 依据与推断

参考照片由贡献者提供，未随代码发布，也未嵌入工程。照片中脚轮和连接件模糊。另参考 [Store Supply Warehouse 的小型黑色购物车](https://www.storesupply.com/pc-14024-510-mini-shopping-cart-26129.aspx) 同类产品的收窄篮筐、下层架和脚轮结构。未使用外部贴图、商标、第三方模型或原照片像素。

车长约 0.79 米、宽约 0.45 米、高约 0.94 米。尺寸、钢丝数量、轮架形状、铰接方式和表面材质均为估计，品牌及具体型号未确认。该模型供校园场景展示。

## 使用方法

- `Campus-Cart.blend` 含可编辑车身、材质、灯光、路面及四个机位。帧 1 为路灯下的斜俯视夜景，帧 2 为棚拍整车，帧 3 为上篮、后翻网与握把，帧 4 为万向轮近景。切帧会切换相机、布光和背景。
- `Campus-Cart.glb` 只含车体，使用基础 PBR 材质。程序微表面纹理和展示环境留在 Blender 工程中。适合近景，批量放置前建议使用网格实例。
- `Campus-Cart.json` 记录未应用倒角修改器的车体统计与包围盒。生成器内部用毫米描述零件，Blender 工程以米为单位，+X 向前，+Z 向上，地面 Z 为 0。GLB 导出遵循 glTF 的 Y 向上约定。
- 整车父节点为 `Campus-Cart`。在 Blender 中，`Basket.rear` 可绕本地 Y 轴翻起，`Swivel.FL` 等四个脚轮座绕本地 Z 轴转向，`Hub.FL` 等轮心绕本地 Y 轴转动。轮胎外径约 76 毫米。未制作运动动画或物理约束。

## 从源码复建

在本目录用 Blender 5.2.2 LTS 测试。以尚未生成同名成果的目录为目标。

~~~sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P build.py -- out --glb
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P verify.py -- out
blender -b --disable-autoexec out/Campus-Cart.blend --python-exit-code 1 -P preview.py -- proof 12 1024 01 02 03 04
~~~

验证脚本会回读工程与 GLB，检查车体网格、脚轮轴心、包围盒、外部资源和四帧设置。最后一条只生成低采样 CPU 预览，不影响工程中的成图参数。

建模代码按 GPL-3.0-only 提供。

## 出图与接入范围

在当前目录运行上面的命令，输出到新的空目录。小图用于快速检查构图。正式样张使用 Blender 5.2.2 LTS、Cycles 和 OptiX，长边 4096 像素，16 位 RGB PNG。自适应采样设为 32 至 4096 次，噪声阈值 0.009，最多反弹 12 次，使用 OpenImageDenoise。

本目录提供单独复建的模型，未覆盖校园母工程、地面、碰撞或线上站点。导入整校前仍需在同版本副本中复核位置、高差、遮挡与通行。请将生成的工程和导出文件留在本地。
