# 五山东门 · 门禁、花列与停车场

[建模源码与实拍时段](https://github.com/FeiYi-od/scau-four-seasons/tree/4a6a8bbab27b1c0749dda802579e1faadd3e12f5/models/wushan_gates) · [独立入库演示源码](viewer/) · [入库几何检查](https://github.com/FeiYi-od/scau-four-seasons/blob/4a6a8bbab27b1c0749dda802579e1faadd3e12f5/models/wushan_gates/east_lot_test.py)

## 同机位核对

左列从[主仓底本](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/bc4a577b79631c6dba6203902abc7922bad4384a/models/wushan_gates)复建，只补齐相同相机和日间光照关键帧。右列按校内向校外步行的实拍修订。两列使用 Blender 5.2.2 LTS 及 Cycles OptiX 渲染。左列长边 1440 像素，右列由 3840 × 2160 原图缩至长边 1600 像素。表中均为独立模型。

| 机位 | 改动前 | 改动后 |
|---|---|---|
| 7 · 人行出口 | ![原人行闸](before/7.jpg) | ![人行摆翼与竖牌](views/East-Gate-02.jpg) |
| 8 · 非机动车 | ![原非机动车闸](before/8.jpg) | ![双抬杆与取餐区](views/East-Gate-03.jpg) |
| 10 · 林下停车场 | ![原车场](before/10.jpg) | ![两排车位和中央通道](views/East-Gate-05.jpg) |
| 11 · 路口 | ![原门前路口](before/11.jpg) | ![花列、盲道与岗亭](views/East-Gate-06.jpg) |

![校内出口与花列](views/East-Gate-01.jpg)

![林下展示车辆](views/East-Gate-04.jpg)

## 复现与展示边界

1. 在[模型分支](https://github.com/FeiYi-od/scau-four-seasons/tree/4a6a8bbab27b1c0749dda802579e1faadd3e12f5)的仓库根目录按下方命令生成车场。预览分支和模型分支请分别保留。中文标识依赖本地字库，详见模型说明。
2. 在预览分支的 `docs/asset-studies/test-track` 执行 `npm ci`，然后按[浏览页说明](viewer/)指定同版的 sedan 素材，打包整景 GLB。
3. 打开生成的网页，按 5 看停车场全景，点「演示入库」让一辆云起 S5 转入南排第 7 位。再次点击可移走演示车。按 V 切换另外 12 辆展示车。门禁可分组开关。

~~~sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P models/wushan_gates/build.py -- East Wushan-parts/east --glb --parked
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P models/wushan_gates/verify.py -- Wushan-parts/east East
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P models/wushan_gates/east_lot_test.py
~~~

两排各 13 位，尺寸和入口为实拍推估。六种车型复用[主仓车辆库](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/bc4a577b79631c6dba6203902abc7922bad4384a/engine/content/vehicles/identity.json)，保留原许可与署名。本目录仅收录模型渲染图和预览源码。回放沿一条预设路线行驶，未向整校注册车位、车辆或控制。原始视频、人物和真实车牌均未上传。
