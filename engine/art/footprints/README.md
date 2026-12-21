# 五山足迹的图标与封面

图标按游戏手机已有的[应用图集](../handset/README.md)配色。用 Gemini Nano Banana 3 辅助生成两张透明底图，逐枚分离后在方形透明画布上对齐。图标以 160 × 160 的 WebP 保存。小尺寸先看轮廓是否清楚，避免把小字、底板、稀有光效或外投影画死在图上。

| 图版 | 文件名（按行从左到右） |
| --- | --- |
| 校园活动 | `garage car walk ball` · `timer badminton bike bus` · `hand up ride goal` · `golden box pavilion pass` |
| 湖边与收藏 | `lake secret` · `medal app` |

首页石桥和八张详情封面取自游戏画面。封面按横向 2:1 构图，右侧要容得下计数，主体避开右下角图标。未经解锁的隐藏项目只用通用图案和通用背景，详情的场景与个人留影均在获得后揭晓。

更新同名 WebP 后从源码重建。只有手机入口 `app.webp` 随客户端打包，其余资源由[构建器](../../scripts/build.mjs)登记为一个校验过的压缩图集。网页在世界可玩后加载，单文件 HTML 自带同一份数据。添加新文件名还须同步构建清单、[玩法校验](../../../tools/gamekit/packs.py)与[引擎字段](../../src/ui/stampArt.ts)，并测试缺图时的备用符号。

在 `engine/` 下设置 `WUSHAN_URL` 为本地游戏地址或单文件的绝对 `file://` 地址，再运行 `node scripts/qa/footprints.mjs`。脚本用独立浏览器环境验证桌面与窄屏，保存的检查图默认在 `local/footprints/`。

图集与场景素材的使用范围见[美术说明](../NOTICE.md)。
