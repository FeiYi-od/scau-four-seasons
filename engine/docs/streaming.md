# 分区加载与性能验收

## 运行时边界

- `src/app/regions.ts` 按包围盒查询相机和预取点周围的候选。目的地突然变化时，已不需要的下载、解压或组装会取消，仍有使用方的请求保留。并行加载最多 4 个任务，软件渲染最多 2 个。距离、可见性、层次和总量仍由视图决定。
- `src/app/work.ts` 将同一批解码作业交错执行。分区几何按每 4096 个三角形一次的粒度交还控制。单次预算为桌面 3 毫秒、紧凑视口 2 毫秒、软件渲染 1.7 毫秒。单步不可抢占，实际超时可查。视图只分摊远处可选细节的首次上传，`warm()` 等待当前负载，允许下一帧完整提交。
- 文件读取方可传入独立的 `AbortSignal`。校验失败、404 和 410 先重试并绕开缓存，持续失败的可选文件会在当前会话停用。暂时性故障退避重试。可选标签失败时保留底层几何。必需的世界数据和校验错误仍会上报。
- 加载器只管理显示资源。分区状态和测量数据均不参与模拟、存档与回放，不改写地形和碰撞。

## 读数

通过 `window.wushan.metrics()` 查看。无流式图层时只读 `resources` 即可。

| 属性 | 口径 |
| --- | --- |
| `resources` | 读取、复用、取消、校验、解压、失败与活跃数。读取量包括缓存，异步阶段用时有重叠 |
| `campus.stream.queue` 和 `decode` | 排队、并行、取消、完成、解码时间片与超时 |
| `campus.stream.residentBytes` | 常驻分区顶点属性字节，未计 JS 对象和共享贴图 |
| `campus.stream.stagedBytes` | 正在组装的原始解压页，不含部分组装的顶点数组 |
| `campus.stream.uploadedBytes` | 通过 Three.js 回调确认已提交、仍常驻的属性字节。驱动和着色器占用另计 |
| `campus.stream.failures` | 故障文件、禁用状态或下次尝试信息 |

## 复验

启动本地服务后，以下命令可重测首屏、单点或一组快速传送。逗号分隔的目的地之间不等分区加载完成。换地图只需换 URL 和合法入口 ID。
数字样本保存在各自输出目录，`PROFILE=1` 额外导出浏览器 CPU 采样。

```sh
export WUSHAN_URL=http://127.0.0.1:4271/
set -- - campus.js.sixth campus.hs.yard campus.xy.dining campus.avenue campus.gate campus.hs.lobby,campus.library,campus.xy.fan,campus.js.sixth,arena.point.plaza
PROFILE=1 QA_OUT=local/desktop node scripts/qa/regions.mjs "$@"
PROFILE=1 MOBILE=1 QA_OUT=local/mobile node scripts/qa/regions.mjs "$@"
QA_OUT=local/missing node scripts/qa/regions-failure.mjs campus.js.sixth campus.xy.dining
SOFTWARE=1 QA_OUT=local/software node scripts/qa/regions-failure.mjs
WUSHAN_URL="${WUSHAN_URL}?map=workshop" QA_OUT=local/workshop node scripts/qa/regions.mjs -
node_modules/.bin/tsx --test tests/regions.test.ts tests/bundles.test.ts
```

在 Apple M5 Max、Chromium ANGLE Metal、本地开发服务与同一批入口上各取一轮。基线为 `683e02d`，紧凑视口为桌面 Chromium 触控模拟。每侧七组稳定后的总三角数和可见分区面数逐组相同。单位均为毫秒。

| 指标 | 桌面 1080×620 基线 → 当前 | 紧凑 844×390 基线 → 当前 |
| --- | --- | --- |
| 七次等待资源就绪合计 | 857.6 → 613.1 | 638.8 → 469.2 |
| 4 毫秒定时器最大间隔 | 42.1 → 17.7 | 42.6 → 21.2 |
| 首次完整提交最大 CPU 用时 | 38.8 → 15.2 | 29.2 → 14.3 |
| 各点 14 帧静态绘制 CPU P95 的最大值 | 14.6 → 13.9 | 11.7 → 10.7 |
| 提交后等待图形队列排空最大值 | 12.8 → 18.4 | 8.1 → 10.0 |

图形队列读数包含先前工作和非阻塞轮询等待，本轮峰值上升。定时器间隔用于发现主线程停顿。上述结果受资源读取和调度抖动影响，不能推算为帧率或纯 GPU 计时。

隔离浏览器拦截 3 个可选资源，各请求两次后停止，剩余可见 379701 个分区面。SwiftShader 测试拦截 1 个资源，仍可见 14017 个分区面。两次均无剩余任务、脚本或 WebGL 错误。独立工坊无分区页，启动与绘制通过。
