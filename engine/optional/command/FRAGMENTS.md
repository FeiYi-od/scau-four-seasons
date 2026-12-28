# R4 局部破损与近景碎片

## 效果与限制

原版直射、弹道、视野和联机判定继续读取同一份损伤状态。视线穿过已经破开的外墙时，内侧墙面仍能截断射线。近景碎片只参与客户端绘制，不向服务器新增数据，也不改变楼内禁行格或视野。该演示处理局部墙面开口，不计算承重传递、整栋倒塌或每块碎石的刚体碰撞。

`bakeFragments.mjs` 用 [three-pinata](https://github.com/dgreenheck/three-pinata) 2.0.1 和 [Three.js](https://github.com/mrdoob/three.js) 0.187.0，分别对 4 × 3 × 0.28 和 4 × 3 × 0.62 的原创建模墙板执行 2.5D、3D Voronoi 离线切割。两次各用 24 个区域，种子 174。薄板选取第 7、15、20 号碎块，厚板选取第 7、16、21 号碎块，编号从零开始。最终 6 种形状共 440 个三角面。坐标归一化后以 16 位整数保存，顶点去重，每个索引占 1 字节。保留原表面和新断面分界，运行时以不同的顶点色区分旧饰面和断裂骨料。生成的 `precut.js` 随前端打包，玩家无需安装切割工具或额外下载模型。

`makeDemolition(view,P)` 返回原有逐帧函数。它根据近景距离选择最多两处可见损伤记录，每处最多 48 片使用预切模型。破口边缘的碎石由原始接触面探测定位，运动中的碎片按演习时钟飞散，落地时根据最低顶点调整高度。其余碎片沿用简化模型。默认切换范围约 43 米，软件绘制或流畅档约 26 米，退出范围多留 6 米以减少来回切换。从同一角度在链接追加 `?fragments=0` 可对照原来的碎石，已有查询参数时追加 `&fragments=0`。建筑开口、裂痕、钢筋和受阻效果在两种模式下都保留。

演习重置或损伤记录清空时隐藏所有碎片并恢复原深度材质，后续重新使用实例缓冲区。也可调用逐帧函数的 `.reset()`。离开玩法时调用 `.dispose()` 恢复材质挂钩并释放自有网格、实例、材质和几何体。重复释放安全。

## 离线复建及验证

已内置生成数据，只有复建或运行 Node 测试才需要工具依赖。使用 Node.js 24，在新的独立工具目录运行以下命令。`$src` 指向解压后的 source，`$site` 指向对应的 site 数据目录。本机按项目约定在 D 盘测试目录运行，临时和缓存路径只设置给测试进程。

```powershell
Set-Content -Encoding utf8 package.json '{"name":"wushan-fragment-bake","private":true}'
npm install --ignore-scripts --no-audit --no-fund --save-exact @dgreenheck/three-pinata@2.0.1 three@0.187.0
node "$src/bakeFragments.mjs" ./precut.js
Get-FileHash ./precut.js, "$src/precut.js"
node "$src/verifyFragments.cjs" "$site/physics.bin" ./node_modules
```

复建脚本只写新文件。核对哈希一致后，继续在原有构建流程中使用 `precut.js` 即可。测试脚本用 Node.js 24 的临时模块解析钩子从指定 node_modules 加载 Three.js，加载完成后注销。已有 Three.js 0.187.0 时可直接执行验证命令。

验证覆盖闭合边、三角面朝向、原版楼体三次受损、后墙继续拦截、远近切换、清空重放和重复释放。参考点中 333 个碎块有 48 个替换为预切形状。仅统计该模块可见实例组及主通道三角面，近景由 2 组、5728 面变为 8 组、8480 面，远景仍为 2 组。脚本的 oneMs 和 twelveMs 分别为单点和 12 条同位置损伤记录在动画更新阶段的 CPU 毫秒值，顺序为中位数与第 95 百分位。数值不含首次加载、绘制、阴影、显卡耗时和对局计算。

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
