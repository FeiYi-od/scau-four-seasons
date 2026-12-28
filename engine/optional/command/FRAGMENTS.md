# 墙面开口与近景碎片

[预切脚本](tools/bakeFragments.mjs) 使用 [three-pinata](https://github.com/dgreenheck/three-pinata) 2.0.1 和 [Three.js](https://github.com/mrdoob/three.js) 0.187.0，离线切割两块原创墙板。输入几何由脚本构造，无需下载墙面模型。两次 Voronoi 切割各使用 24 个区域，种子均为 174。

| 板材尺寸 | 切割模式 | 保留的碎块编号，从零开始 | 三角面 |
| --- | --- | --- | ---: |
| 4 × 3 × 0.28 | 2.5D | 7、15、20 | 230 |
| 4 × 3 × 0.62 | 3D | 7、16、21 | 210 |

[预切数据](src/precut.js) 保存六个形状。归一化坐标使用 16 位整数，索引使用 8 位整数。原表面与断面各有一组索引，以便分别着色。

## 重建与核对

使用 PowerShell 7 和 Node.js 24。将 `$commandRoot` 设为 `engine/optional/command/` 的绝对路径，进入仓库外新建的空目录。烘焙程序从当前目录的 `node_modules/` 加载两项依赖，并检查版本。

```powershell
npm install --prefix . --ignore-scripts --no-audit --no-fund --no-save @dgreenheck/three-pinata@2.0.1 three@0.187.0
if ($LASTEXITCODE) { throw '碎片工具安装失败' }
node "$commandRoot/tools/bakeFragments.mjs" ./precut.js
if ($LASTEXITCODE) { throw '墙板切割失败' }
Get-FileHash ./precut.js,"$commandRoot/src/precut.js" -Algorithm SHA256
```

脚本检查每块墙板的切割数量、保留碎块的边方向、表面分组以及索引范围，只新建输出文件。比较文本时注意 Git 换行转换。若摘要不同，先统一为 LF 再比对六组形状数据。

## 在选装包中的用途

[破损绘制](src/demolition.js) 在近景最多选两处损伤，每处最多使用 48 片预切碎块。普通画质的进入距离为 43 米，流畅档或软件绘制为 26 米，退出距离多 6 米。用页面参数 `fragments=0` 可检查简化效果。预切碎片只改变客户端绘制，碰撞和视线仍按演习中的墙面开口判定。这里没有整栋倒塌或单块碎石的刚体模拟。

## 许可

仅将离线生成的几何数据加入玩法，不分发 three-pinata 运行库。以下为所用版本附带的 MIT 许可。

### @dgreenheck/three-pinata 2.0.1

MIT License

Copyright (c) 2023 Daniel Greenheck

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

### Three.js 0.187.0

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
