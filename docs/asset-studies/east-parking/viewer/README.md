# 东门与停车场交互浏览页

从完整的东门 GLB 和 6 张同机位渲染图生成离线 HTML。请使用带周边场景与 12 个 `Parked.01` 至 `Parked.12` 根对象的整景文件。仅含门区的精简文件缺少广场、植被和停车场。

## 车辆演示

选择「演示入库」会另外载入一辆云起 S5，使用车库原件的轮胎枢轴，按 `east_lot_test.py` 相同路线驶入南排第 7 位。控制只作用在此离线预览。按 V 可切换十二辆展示车，隐藏时重置演示。需要重新打包时，将环境变量 `WUSHAN_SEDAN` 指向同版模型源码中的 `engine/public/models/sedan.glb.gz`，也可以把该文件复制到此文件夹。浏览器打开打包好的 HTML 即可，无需安装 Node。

## 构建

将 6 张 JPEG 按 `views.mjs` 中的次序放在本目录的上一级 `views/`，命名为 `East-Gate-01.jpg` 至 `East-Gate-06.jpg`。每张图仅嵌入一次，图集和缩略图共用文件。支持不同尺寸，建议统一画幅。

在本目录使用 Node.js 22 或更新版本。脚本依次检查环境变量 `WUSHAN_DEPS`、`../../test-track`。任一项目目录的 node_modules 里须同时包含 three 0.180.0 和 esbuild 0.25.10。

~~~sh
node build.mjs /path/to/East-Gate.glb East-Gate.html
~~~

输出文件名须尚未占用，以保留以前的浏览页。请将原视频、生成物和测试截图留在本机。

## 查看

用支持 WebGL 2 和 DecompressionStream 的浏览器打开 HTML。点击门扇、摆翼或抬杆，也可以在「门禁控制」里分别开关 9 组设备。非机动车使用横向抬杆，两个轴承总成和两根杆件绕局部 X 轴转动。

- 1–6 分别切换校内全景、人行出口、非机动车、林下车位、停车场全景和路口鸟瞰。
- 按 V 或点车辆按钮切换 12 辆展示车。树木、广场、背景建筑和其他车辆单独保留。只看建筑时暂停此功能，切换到停车场机位即可重新显示周边。
- R 还原视角，H 隐藏界面。图集支持双击放大和拖动查看。
- 提供 Playwright 和 Chromium 后运行 `node access-test.cjs`。通过 `QA_BROWSER` 指定 Chromium 可执行文件，`QA_HTML` 指向浏览页。测试将检查车组、门禁、近景和移动布局。
