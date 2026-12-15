# 华农四季数字校园 · 共建手册

[返回首页](README.md) · [贡献指南](CONTRIBUTING.md) · [编辑本页](https://github.com/KevinYoung-Kw/scau-four-seasons/edit/main/REFERENCE.md)

这份手册随代码一起维护。地点记错了、路口少了一排树，或者你有一份新教程，都可以直接点「编辑本页」，预览后提交 PR。想先讨论，欢迎[开一个 Issue](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new)。

## 建模进度

先在[十区核查表](docs/progress/districts/README.md)找负责人，按[主体清单](docs/progress/districts/buildings.csv)的编号更新，保留前后证据。新增楼名先查[校舍索引](docs/progress/districts/catalog.csv)、旧称、楼号和[轮廓](docs/progress/districts/footprints.csv)，防止同栋重复。未配名轮廓补上身份后须同步移出未配名列。附房、场地和存疑别名另记。

有独立主体、能在整校版本定位且能与楼名对应，才能记入专项。只有通用楼体、单个内景或尚未合入的试装分别备注。每次按栋数重新汇总十区和全校，核对责任页、分区状态、首页数字与资料日期。竣工或验收另附实景和复核记录。旧版 40 项里程碑只保留作历史记录。

## 完善校园模型

[用代码导出五个独立模型](src/campus/terrain74/README.md#只用代码打开第一个模型) · [只建地形与校道](src/campus/terrain74/README.md#只建地形校道和桥隧) · [重建整校 R74](src/campus/terrain74/README.md#重建整校-r74) · [对照基准检查结果](src/campus/terrain74/README.md#怎么确认建对了)

[发来照片或线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml) · [模型和代码提交步骤](CONTRIBUTING.md)

遇到建模难题，用中文和英文分别搜索所用的 Blender 版本和具体问题，对照[官方手册](https://docs.blender.org/manual/zh-hans/latest/)、[Blender 中国社区](https://www.blendercn.org/)和 [Blender Stack Exchange](https://blender.stackexchange.com/) 的做法。向国内外社区请教时，附最小示例和报错信息。

## 五号楼

[运行示例、分层拆解和机位校准](README.md#五号楼)

## 用模型做点好玩的

| 想做什么 | 从哪里开始 |
| --- | --- |
| 骑过牌坊、选一条上课路 | [试玩和操作说明](web/README.md) |
| 下载独立车模、查看车身尺寸 | [小黄与小蓝](models/README.md) · [小蓝的轻量骑行网格](models/xiaolan/README.md) |
| 改骑行起点或渲染 | [网页源码与构建](web/README.md#自己动手) |
| 了解过减速带与戴头盔的动画 | [骑行建模](src/campus/ride69/README.md) |
| 展示自己的作品 | [五山作品展](docs/showcase/README.md) |

[浏览社区投稿](https://github.com/KevinYoung-Kw/scau-four-seasons/issues?q=is%3Aissue%20label%3Ashowcase%20sort%3Acreated-desc) · [作品展指南](docs/showcase/README.md)

发布后可以直接在同一条 Issue 里更新作品，不需要先合并代码。

## 复刻自己的校园

[重建提示词模板](README.md#复刻自己的校园) · [华农项目的完整提示词](PROMPT.md)

## 使用与商用

[项目许可和商用说明](README.md#使用与商用) · [网页素材与署名](web/README.md#资料与署名) · [车模来源](models/)
