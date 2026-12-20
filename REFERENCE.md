# 华农四季数字校园 · 共建手册

[返回首页](README.md) · [贡献指南](CONTRIBUTING.md) · [编辑本页](https://github.com/KevinYoung-Kw/scau-four-seasons/edit/main/REFERENCE.md)

这份手册随代码一起维护。地点记错了、路口少了一排树，或者你有一份新教程，都可以直接点「编辑本页」，预览后提交 PR。想先讨论，欢迎[开一个 Issue](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new)。

## 建模进度

目前的整校工作版见 [R79 记录](docs/progress/r79/README.md)。原调查保留 R74.4 时的状态。更新楼栋时在 [check.py](src/districts/integration79/check.py) 登记编号和整校对象，核实后用 `python3 -B src/districts/integration79/check.py --write` 复算，按复开结果更新记录。

1. **找到要改的楼。** 打开[分区地图](docs/progress/districts/README.md)，核对片区和[楼栋编号](docs/progress/districts/buildings.csv)。[按地点提 PR](CONTRIBUTING.md#修改模型) 即可，无需认领。新增楼名时，先查[校舍索引](docs/progress/districts/catalog.csv)和[建筑轮廓](docs/progress/districts/footprints.csv)，看旧楼名、楼号和地址是否指向同一栋楼。
2. **说明改了什么。** 保留参考资料和前后对照图。只有在整校工程里找到为这栋楼单独建的模型，且位置和楼名都能确认，才在表里记为“专项”（独立模型）。只有通用模型、单间内景或试装图时，请分别写明。整栋验收还需要实拍和复核记录。
3. **更新统计。** 确认楼名后，从“未配名”一栏移出相应轮廓。附房、场地和存疑的别名[另列](docs/progress/districts/additional.csv)。按[统计方法](docs/progress/districts/README.md#怎么算)重算各区与全校栋数，同步更新片区记录、进度表、首页数字和日期。

## 完善校园模型

[用代码导出五个独立模型](src/campus/terrain74/README.md#只用代码打开第一个模型) · [只建地形与校道](src/campus/terrain74/README.md#只建地形校道和桥隧) · [重建整校 R74](src/campus/terrain74/README.md#重建整校-r74) · [对照基准检查结果](src/campus/terrain74/README.md#怎么确认建对了)

[发来照片或线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml) · [模型和代码提交步骤](CONTRIBUTING.md)

遇到建模难题，用中文和英文分别搜索所用的 Blender 版本和具体问题，对照[官方手册](https://docs.blender.org/manual/zh-hans/latest/)、[Blender 中国社区](https://www.blendercn.org/)和 [Blender Stack Exchange](https://blender.stackexchange.com/) 的做法。向国内外社区请教时，附最小示例和报错信息。

## 五号楼

[运行示例、分层拆解和机位校准](README.md#五号楼)

## 用模型做点好玩的

| 想做什么 | 从哪里开始 |
| --- | --- |
| 骑过牌坊、选一条上课路 | [游戏操作](engine/README.md#完整构建与回归) · [写一段路线](game/README.md#写自己的包) |
| 下载独立车模、查看车身尺寸 | [小黄与小蓝](models/README.md) · [小蓝的轻量骑行网格](models/xiaolan/README.md) |
| 改骑行起点或渲染 | [起点目录](tools/landing/) · [渲染源码](engine/src/view/) |
| 复测网页改动 | [浏览器复测](tools/landing/README.md#浏览器复测) · [引擎测试](engine/tests/) |
| 了解过减速带与戴头盔的动画 | [骑行建模](src/campus/ride69/README.md) |
| 展示自己的作品 | [五山作品展](docs/showcase/README.md) |

[浏览社区投稿](https://github.com/KevinYoung-Kw/scau-four-seasons/issues?q=is%3Aissue%20label%3Ashowcase%20sort%3Acreated-desc) · [作品展指南](docs/showcase/README.md)

发布后可以直接在同一条 Issue 里更新作品，不需要先合并代码。

## 复刻自己的校园

[重建提示词模板](README.md#复刻自己的校园) · [华农项目的完整提示词](PROMPT.md)

## 使用与商用

[商用许可与署名要求](README.md#使用与商用) · [引擎素材与署名](engine/LICENSING.md) · [旧作归档](docs/archive/letters.md) · [车模来源](models/)
