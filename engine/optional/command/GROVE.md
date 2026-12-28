# 校园近景树木

近景树形由 Daniel Greenheck 的 [EZ-Tree 1.1.0](https://www.npmjs.com/package/@dgreenheck/ez-tree/v/1.1.0) 离线生成，项目源码见 [dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree)。选装包读取 [groveData.js](src/groveData.js) 中的枝干和叶簇数据，复用校园场景的叶片图集与季节着色。工具库和库内树皮、树叶贴图无需随游戏加载。

[生成脚本](tools/bakeGroves.mjs) 在离线进程中暂时以空纹理代替图片加载，导入完成后恢复加载函数。它记录分枝环、叶簇根部和方向，按 0.4 毫米步长量化坐标。树木是场景造型，位置和尺度以游戏为准。

| 树形 | 数据键 | 随机种子 |
| --- | --- | ---: |
| 阔叶乔木 | `broad` | 5241 |
| 展冠榕树 | `banyan` | 6189 |
| 浅粉花树 | `flower` | 2493 |

## 重建与核对

使用 PowerShell 7 和 Node.js 24。将 `$commandRoot` 设为 `engine/optional/command/` 的绝对路径，进入仓库外新建的空目录。脚本按当前工作目录查找依赖。

```powershell
npm install --prefix . --ignore-scripts --no-audit --no-fund --no-save @dgreenheck/ez-tree@1.1.0 three@0.187.0
if ($LASTEXITCODE) { throw '树形工具安装失败' }
node "$commandRoot/tools/bakeGroves.mjs" ./groveData.js
if ($LASTEXITCODE) { throw '近景树形生成失败' }
Get-FileHash ./groveData.js,"$commandRoot/src/groveData.js" -Algorithm SHA256
```

脚本检查分枝布局和量化范围，打印每种树的分枝、叶簇及数据大小，只新建输出文件。若摘要不同，先排除文本换行差异，再比较三个数据键的内容。

## 运行时检查

[近景树木模块](src/grove.js) 在原场景里匹配树干与树冠的实例批次。满足显示条件且镜头距离小于 56 米时切到新几何，拉远至 68 米时恢复原几何。页面参数 `trees=0` 可用于对照。原有实例位置、树种编码和碰撞数据保持不变。退出玩法时恢复原几何并释放替换资源。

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
