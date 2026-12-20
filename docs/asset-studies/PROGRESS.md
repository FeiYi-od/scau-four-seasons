# 五山校区 · 投稿进度

最近复核的上游为 [3146823](https://github.com/KevinYoung-Kw/scau-four-seasons/commit/3146823)。同步时对照 [补建任务书](../../docs/progress/districts/missing-only.md) 和 [逐栋表](../../docs/progress/districts/exteriors.csv) 查重。下表记录源码接受情况，整校安装与线上发布须单独验收。

| 范围 | 投稿 | 当前情况 |
|---|---|---|
| 洪泽湖北岸 12、13 号楼 | [#25](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/25) 已合并 | 可分别导出。整校替换前请核对其他本地稿件和临湖地坪。 |
| 黑色网篮购物车 | [#26](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/26) 已合并 | 四个脚轮可独立旋转，乘坐演示只在本分支。 |
| 东门、西门 | [#27](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/27) 已合并 | 共用生成器和验证脚本。门区位置仍待道路对齐。 |
| 东门修订 | [#32](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/32) 已合并 | 9 组门禁控制、四层外卖架、圆弧减速带、白色直行箭头及每格 20×20 砖的拼花铺地，可用[离线浏览页](east-viewer/)复查。 |
| 紫荆小巴和泰山九栋站 | [#29](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/29) 已合并 | 初版可动车体、历史站牌和道路场景。新座位布局见下一行。 |
| 紫荆小巴实拍修订 | [模型分支](https://github.com/FeiYi-od/scau-four-seasons/tree/models/zijing-cabin/models/zijing_shuttle) | 司机旁仅 01 号，后五排各三人，合计 16 个乘客位。细化驾驶舱、扫码贴、收费表与分段雨帘。17 套腰带独立切换，试驾全员系带才能发车，手咪可按键对讲。试驾沿途可上下客，两端可离车停放。 |
| 历史区十四号楼 LS-012 | [#30](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/30) 草稿，待地脚和旧门阶复核 | 轮廓 383469182，单体候选，实拍与底本有高差。 |
| 泰山游泳馆、室外泳池 | 已有主体 | 跳过，未重复建模。 |

已核对 [#33 的 11 款载具](../../game/rides/README.md)。[公开引擎的紫荆小巴](../../engine/art/vehicles/zijing-shuttle.json)来自 #29，现有 17 个乘客位。16 座修订在独立试驾中验证，未覆盖整校车队。这里没有修改整校统计。试驾仅供检查运动、乘坐视角和上下客功能，场地为虚构环线，试驾复用引擎的基础学生角色担任司机，乘客由座位图表示，示意码不支持真实支付。

[渲染图集](README.md) · [离线演示与复建方法](test-track/)
