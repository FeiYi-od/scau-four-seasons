# 东门交互浏览页

此页在本地读取完整东门 GLB，并把模型、六个机位与 Three.js 打包成一个离线 HTML。先按[校门生成说明](../../../models/wushan_gates/)使用 Blender 生成带门禁枢轴和道路的 East-Gate.glb。核心版没有道路，无法展示路面箭头。

进入本目录，使用 Node.js 22 和同级 test-track 的依赖锁文件构建。第二个参数可指定新的输出路径。

~~~sh
npm ci --prefix ../test-track
node build.mjs /path/to/East-Gate.glb East-Gate.html
~~~

在支持 WebGL 2 和 DecompressionStream 的浏览器里打开输出文件。点击门扇或在左上角「门禁控制」里分组开关，点名称切换近景。路面箭头以进校参考照片露出的箭头为依据，另一侧位置按道路方向估计。点击「外卖架」靠近取餐分区，点「铺地」检查砖缝和交叉口的红黄图案。按 R 还原视角、H 隐藏界面、1–6 切换机位。

可选回归测试使用 Playwright 和 Chromium。安装并配置后运行 `node access-test.cjs`。QA_BROWSER 可指定 Chromium 可执行文件，QA_HTML 可指定待测的浏览页。测试截图仅供本地复核。

第六张为同一东门工程的额外铺地近景。可在本目录运行以下命令，临时调整第一机位并输出到独立的 close 目录，工程文件保持不变。

~~~sh
blender --factory-startup -b --disable-autoexec /path/to/East-Gate.blend --python-exit-code 1 -P closeup.py -P ../render_hq.py -- close 1
~~~

本分支保留浏览页源码、4K 图与缩略图。生成的 HTML、GLB、依赖目录及测试截图请留在本机。
