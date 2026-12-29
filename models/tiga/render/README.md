# 宿舍取景与身高校验

在仓库根目录运行。使用 Blender 5.2.2。先按[模型说明](../model/README.md)生成复合型 GLB。以下命令以 blender 位于 PATH 为例。

## 先量高度

~~~sh
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/scale_check.py
~~~

脚本对蒙皮求值后的顶点作世界变换。以身体网格最低点为脚底，以面罩顶棱最高点为头顶。另行记录抬手后全身的最高点，避免把拳头算作身高。原始测量写入本目录的 height.json，直立高度容差 1 毫米。

| 镜头 | 脚底至头顶（米） |
| --- | ---: |
| 直立 | 53.00 |
| 燕山 8 栋 brace | 51.03 |
| 启林南 36 栋 distance | 53.02 |
| 天河档案馆 satin | 52.24 |
| 华山 12、13 栋 raised | 51.78 |
| 启林南阳台 fenster | 52.62 |
| 启林南院落 court | 52.86 |

姿势会改变垂直高度。distance 镜头离楼面约 44 米，离角色约 102 米，直接拿屏幕像素作比较会低估身高。为消除透视差，另用燕山 8 栋同一地平面作正交对照。视野宽 128 米，8192 像素宽时每米 64 像素。校验图中角色高 3392 像素，主屋面约 28.45 米，楼顶最高构件约 32.16 米。这些是场景模型尺寸，并非建筑测绘数据。

## 重建机位

以下出图脚本使用 NVIDIA OptiX。将[环境光文件](../NOTICE.md)放在本目录并命名为 sky.hdr。使用原仓分区源码生成建筑工程，不随角色包重复分发校园。

~~~sh
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/yan_build.py
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/qn_build.py
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/height_view.py -- 8192
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/location.py -- yan 16384 36 brace
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/location.py -- qn 16384 38 distance
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/balcony.py -- qn 16384 38 court fenster
~~~

另两个机位依赖原仓 src/districts/huashan/dorm_12_13 和 src/districts/yanshan/tianhe_archives 的建筑工程。按各自分区说明生成，保持原单位与原点，把副本分别存成本目录 huashan-12-13.blend 和 Tianhe.blend。

~~~sh
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/location.py -- hua 16384 36 raised
blender -b --factory-startup --python-exit-code 1 -P models/tiga/render/location.py -- th 16384 40 satin
~~~

合成时按已渲染的机位选取参数。大图由带相邻重叠区的原生分块拼回，同时导出缩略图及 1:1 局部。只需在本目录安装 sharp，不修改引擎的依赖。

~~~sh
npm install --prefix models/tiga/render --no-save --package-lock=false sharp
node models/tiga/render/plates.cjs brace-16384 distance-16384 court-16384 fenster-16384 raised-16384 satin-16384
~~~

[已渲染的原图和旧组留档](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/tiga-wushan-v1.0.0)可直接下载。以上脚本复现宿舍等六个机位和正交对照，旧组取景只作成片归档。
