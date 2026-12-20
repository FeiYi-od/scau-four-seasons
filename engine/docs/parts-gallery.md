# 零件核查的离线对照

双击导出的单文件 HTML。首项是华山 13 栋 B1 的静态单车。拖动分界线，或单看提取几何、交付几何、游戏实景。可以搜索实例、组内变体、站点、模板标签、集合、站位或自己的意见。左右方向键切换视点，滑杆获得焦点时调比例。标记意见后导出 JSON，换机器或改文件位置前先导出。

## 证据边界

- 左图只把被检查的一个实例换回提取预设的几何。隐藏物件、倒角和部分微面可能在提取时已被省掉。评价原始建模仍需回到 Blender。
- 原件提取与旧站之间的三角面变化可能涉及筛选、量化退化等环节。右图只显示签名 WSP 几何。两侧共用机位和着色，游戏实景才带光照和材质。按连通块统计缺失，整块缺失不等于整个物体消失。
- 原机位取自 `sight.py`。将镜头眼点降低 1.60 米得到脚底，在实际 World 的初始状态加载邻域，查询脚底 ±3 厘米的支撑与原地站立空间。另从脚底上方 3 厘米和眼点分别向下查到 80 米处，记录其他楼层。所有高度差为命中面减脚底。下层地面不补作脚下支撑。没有移动角色，也没有验证到达路线。
- 固定实景基线 `439fd5e` 共 145 个取景，合为 63 组。74 处通过原地站立检查，另有 21 处身体受阻、43 处缺支撑、7 处两者兼有。教三 26/26、西园 35/50、华山宿舍 13/69 通过。144 个实例的旧站保留面都在对应 WSP 找到。西园 `xy-55` 的 624 面归属不唯一，0 面与缺面记录冲突，保留实景和站位，隔离几何对照。

## 复现

从[提取与排序流程](detail-survival.md)得到 `rank/`、`source/` 和布局目录。使用与采集游戏实景相同的引擎和世界定义执行站位核查。旧批次把 `footing.ts` 复制到对应提交的同一路径执行。每批对照图放在 `replay/audit.json`、可选 `replay/quarantine.json` 和 `pairs/{visibility.json,<id>.png}`。每批游戏照包括 `report.json` 和 `<id>/0000.jpg`。可重复传入 `--pairs` 和 `--live`，顺序无需一一对应。

```sh
P=scripts/inspection/parts
node --import tsx "$P/footing.ts" "$OUT/rank/poses.json" "$OUT/footing.json"
node "$P/gallery.mjs" --rank "$OUT/rank" --footing "$OUT/footing.json" \
  --source "$OUT/source" --layouts "$TOOLS/layouts" \
  --pairs "$REVIEW" --pairs "$VARIANTS" --live "$LIVE" --live "$VARIANTS/live" \
  --output "$OUT/review.html"
node --import tsx --test tests/parts-gallery.test.ts
node "$P/gallery-check.mjs" "$OUT/review.html" "$OUT/offline-check"
```

输出必须为新文件。合并时校验实例表、布局、上游版本、世界版本、几何签名、相机姿态、每个分块签名及面数。变体可以实际拍摄三楼实例并共用一楼模板。可省略源表或布局目录，此时不会补造集合、矩阵或未认证实例名。最后一项是上述三站基线的离线浏览器测试，含触摸滑动、切换变体、来源隔离、两种导出和全部 289 张图的解码检查。

## 供协作者和 Agent 使用

导出 `wushan.parts.review` 版本 1，默认包含当前项和有意见的项，也可导出全部。静态 HTML 内的 `script#manifest` 是可直接解析的原始 JSON 数据，包含 `rows` 和完整分组，图片另行内嵌。无账号、请求或自动上报。意见仅在本地浏览器保存。

- `origin.table[object]` 定位零起算对象行，`origin.template` 和 `arrays` 对应 NPZ 数组，`matrix` 是原实例矩阵，`placement` 是站点放置。配合 `provenance` 的修订和摘要使用。
- `comparison.pages` 记录该实例通过认证的分块。地址为层级、X、Z、块号，另有页签名和面数。隔离项的 `comparison` 为 null。禁止将 `live.rayHits` 的首个命中直接归属给该实例，中心射线也可能打在前景。
- `view.pose` 为右手系 Y 向上世界米制眼点、目标和垂直视野角，`live.actor` 是游戏内角色的独立位置。`foot` 记录原地支撑、阻挡和下射读数。`opinion` 记录处理建议、原文和时间。
