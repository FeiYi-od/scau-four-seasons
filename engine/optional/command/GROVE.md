# 校园近景树木

本版在战区内重新生成了阔叶乔木、展冠榕树和浅粉花树。近距离向上看，树干和分枝有连续的锥度，叶簇沿枝条生长。叶片的明暗、花期、风动、树干刷白线、接触阴影和跟随镜头避让继续由原场景控制。原作的柏树、棕榈和手工修剪树冠保持原样。各树形是游戏造型，树位和尺度以游戏场景为准。

在原地址后加 `?trees=0` 可使用原版树木。如果地址已有查询参数，追加 `&trees=0`。两种模式使用相同的树木位置和碰撞数据，枝条和树叶的视觉轮廓会有变化。

## 如何接入

`createGrove(view,P)` 寻找原场景中三个树种的近景 InstancedMesh 对，逐对检查实例矩阵和材质特征。调用返回的 `update(rig,game,dt,reset)` 即可切换近景形态。原版每棵树的空间位置、树种编码、旋转、阴影材质和批次实例表都由宿主维护。近景批次仍使用原版相机距离分级，中远景批次保持原状。俯瞰拉远到 68 米时恢复原模型，拉回 56 米内再次启用。宿主缺少对应批次时保留其原表现。

`update.stats` 包含当前安装状态、已识别树种数、实例数、三角面量及几何缓冲区字节数。实例数按宿主可见批次计算，未扣除独立实例的屏幕外部分。调用 `update.dispose()` 会恢复原几何并释放新几何，重复调用安全。没有新建场景批次、纹理、渲染通道或用于物理、视野、寻路的对象。

## 制作与验证

模型用 [EZ-Tree 1.1.0](https://www.npmjs.com/package/@dgreenheck/ez-tree/v/1.1.0) 离线生成，项目源码见 [Daniel Greenheck / ez-tree](https://github.com/dgreenheck/ez-tree)。烘焙过程关闭图片加载，记录分支环、叶簇根部、朝向与尺寸，再按 0.4 毫米步长量化到 `groveData.js`。运行时将叶片折叠成带中脉的叶簇，复用《游历五山》的叶片图集与季节着色。中远层的叶簇外沿保留，根部重新接到新的枝干。试玩包无需安装 EZ-Tree，不携带库中的树皮或树叶贴图。

使用 Node.js 24，在 D 盘新建的隔离测试目录中将子进程 TEMP、TMP、npm 缓存设到该目录，并将 `$src` 指向本文件所在目录，`$engine` 指向安装好依赖的原版引擎副本。以下命令生成独立的重建文件并检查已交付的数据。

```powershell
npm install --prefix "$PWD" --no-save --ignore-scripts --no-audit --no-fund @dgreenheck/ez-tree@1.1.0 three@0.187.0
node "$src/bakeGroves.mjs" "$PWD/groveCheck.js"
(Get-FileHash "$PWD/groveCheck.js").Hash -eq (Get-FileHash "$src/groveData.js").Hash
node "$src/verifyGroves.cjs" "$engine"
```

离线验证使用原引擎 `tree()` 返回的两套精度，检查顶点、法线、索引、叶簇与枝干的距离、树冠半径和下沿、实例矩阵、分级切换、关闭参数以及卸载。两次独立烘焙的几何数据逐字节一致。

| 单株三角面 | 原标准 | 新标准 | 原紧凑 | 新紧凑 |
| --- | ---: | ---: | ---: | ---: |
| 阔叶乔木 | 1678 | 1792 | 1482 | 1452 |
| 展冠榕树 | 1664 | 1908 | 1532 | 1534 |
| 浅粉花树 | 1528 | 1636 | 1348 | 1330 |

三类树各 11 棵的离线样例中，标准模式近景三角面总数由 53,570 增至 58,696，紧凑模式由 47,982 降至 47,476。几何数组分别新增约 243 和 197 KiB，新增绘制批次为零。该检查只覆盖 CPU 几何及状态切换，实际帧率需在目标设备测量。

## EZ-Tree 许可


MIT License

Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

