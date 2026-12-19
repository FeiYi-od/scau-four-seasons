# 给五山来信加点新东西

> 本指南适用于存档和独立衍生作品。当前线上《游历五山》单独构建。开发新玩法请看[五山引擎开发与 Fork 预览](../game/README.md)。要改建筑，先看[单楼取出与回填](../tools/site_patch/README.md)。

[网页源码地图](README.md#自己动手) · [看正在做的改动](https://github.com/KevinYoung-Kw/scau-four-seasons/pulls) · [提 PR](https://github.com/KevinYoung-Kw/scau-four-seasons/compare) · [五山作品展](../docs/showcase/README.md)

你可以只改一个起点，也可以做一整套新玩法。**不用认领，也不用提前开 Issue。** 想和大家共用的功能，直接向 `main` 提 PR。想把校园做成自己的游戏，可以独立维护 Fork，在作品展贴图和试玩链接。

**先选一个入口。** 楼的位置、路面或车模不对，去[补校园线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)。打不开、卡住或操作异常，去[反馈网页问题](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=bug.yml)。想加一个起点，[骑过去，分享此刻](README.md#加一个骑行起点)，让别人也能找到它。

## 第一次改网页

1. [Fork](https://github.com/KevinYoung-Kw/scau-four-seasons/fork) 后从最新的 `main` 建分支，一次做一件事。已有工作可以先开草稿 PR。需要接在别人尚未合并的改动上时，写明依赖的 PR 编号。
2. 打开 [customize.json](source/web/customize.json)，试着把 `start` 从 `hall` 改成 `library`。这一步只改默认出发地，用不到 Blender。试完把默认值改回去。新增起点可用网址里的 `#地名ID` 单独进入。
3. 用 Python 3.13 在仓库根目录运行下面三行，在浏览器打开 [本地校园](http://127.0.0.1:8000/)，点「骑行漫游」。改完文件后重新打包、刷新。检查默认地点时清掉网址里的 `#地点`。

```sh
python3 web/pack.py
python3 web/qa/check_build.py
python3 -m http.server 8000 --bind 127.0.0.1 -d web/source/web/dist/static
```

只改说明文字，检查链接和预览即可。只想用现成组件，可以直接取[渲染工具](../tools/wushan-render/USAGE.md)或 [HTML 打包器](../tools/html-pack/USAGE.md)。

## 这次改哪里，就测哪里

| 想做什么 | 从哪里动手 | PR 里给大家看什么 |
| --- | --- | --- |
| 加一段上课路 | [添加起点](README.md#加一个骑行起点) | 写明地点、朝向和 `#起点`，试起步、转向、刹车、复位。旧链接还能用吗？ |
| 改封面、影集或操作 | [页面与控制](README.md#自己动手) | 从同一入口录一段操作或贴前后图。涉及触控时看窄屏和横屏，别挡住地图、铃铛与复位。 |
| 加骑行玩法 | [骑行](source/web/src/ride.js) · [上下车](source/web/src/saddle.js) | 写一条别人能照着走的路线，试一次中途退出或切换模式。说明键盘和触屏怎么用。 |
| 调光影、加载或性能 | [WebGL](source/web/src/gl.js) · [加载](source/web/src/direct.js) | 固定地点、季节、时刻和画质再比较。优化速度请附设备、浏览器及改动前后的实测数据。 |
| 补建筑、校道或车辆 | [建模源码](../docs/REBUILD.md#按模块共建) · [重导网格](复建.md#分区模型与动态渲染) | 对照 Blender 和网页的同一位置，检查接地、遮挡和双向通行。标明哪些细节只在 Blender 中保留。 |

**PR 示例**　`五山 · 骑行 · 分享当前起点`

> 从图书馆出发，切到冬天，点里程旁的分享按钮。把链接贴到新标签页，进入骑行，核对地点、朝向、季节和时间。再试一次无效链接，应该能回到默认起点。

附上自己用过的设备和浏览器、实际看到的结果。测试命令见[按模块复测](README.md#复测)。暂时没有设备或资料就写明待测项，欢迎别人补测。

## 遇到问题

打不开或画面异常时，可以先[排查常见问题](../CONTRIBUTING.md#遇到问题)，或直接[反馈网页问题](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=bug.yml)。写下设备、浏览器、从哪里出发、做了什么。若页面能「复制诊断信息」，检查后再贴到表单。复制只在本机进行，链接和分享坐标由你决定是否另附。

## 如何让下一位同学接着改

- 标题沿用「片区 · 地点 · 改动」，如「泰山 · 七栋穿堂 · 增加夜骑起点」。全校功能用「五山 · 骑行 · 改进转向」。正文写清怎么进入、预期效果、实测结果和还缺什么。
- 改 `web/source/web/` 里的源码。加脚本时检查 [页面组装顺序](source/web/build_online.py) 和[源码包清单](pack.py)。新素材写清来源、许可和体积变化。不要把密钥、私人路径、网站统计或新的网络请求悄悄带入页面。
- 新玩法尽量给一个独立入口，保留原有浏览路线和离线玩法。依赖网络的功能要说明断网时如何处理。改公共配置、网格格式或已有链接时，附上兼容旧内容的做法。
- 提交可复建的代码、配置、必要数据和测试。贴图或前后截图可附在 PR 中。生成的 `dist/`、`publish/`、`delivery/` 和整包 HTML 留在本地，手工工程见[发布办法](../tools/release/USAGE.md)。

自动检查能发现漏打包、部分几何变化和入口故障。维护者还会看实际操作和画面，决定是否合并。这里的修改不会自动发布到《游历五山》。
