# 工坊动作 · HOLD

`src/systems/clips/hold.generated.json` 收录四个 `wushan.motion.v1` 片段，采用角色坐标，+Y 向上、−Z 向前。每秒 30 次采样，帧数包含首尾两个采样点。

| 键 | 动作 | 源区间（秒） | 时长（秒） | 帧数 | 行进或转角 |
| --- | --- | --- | --- | --- | --- |
| `turnL` | 原地左转 | 22.56667 – 23.86667 | 1.3 | 40 | +90° |
| `turnR` | 原地右转，镜像左转 | 同上 | 1.3 | 40 | −90° |
| `walk` | 步行一周期 | 6.9 – 7.96667 | 1.06667 | 33 | 1.31138 米 |
| `run` | 快跑一周期 | 2.2 – 2.83333 | 0.63333 | 20 | 2.11336 米 |

## 署名与许可

[HOLD: Humanoid Omniskill Loco-manipulation Dataset](https://github.com/rai-opensource/hold)（2026），RAI Institute 与 Boston Dynamics 联合发布。表演者 Jonathan Foster。原始数据采用 [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) 授权，发布方已对光学动捕进行运动学清理。五山引擎将所选片段裁切、降采样、重定向、对齐和量化，并对转向和循环做了下述调整。四段衍生动作保留 CC BY 4.0 署名和许可信息，编译脚本采用 MIT 许可。

- 步行和转身取自 [Walk_Random_Speed_Transitions_Take_001.bvh](https://github.com/rai-opensource/hold/blob/f80b04d384d4ec8922c88deada878c88597a3cf9/data/bvh/100_percent_scale/Walk_Random_Speed_Transitions_Take_001.bvh)。
- 快跑取自 [S0_sprint_0.bvh](https://github.com/rai-opensource/hold/blob/f80b04d384d4ec8922c88deada878c88597a3cf9/data/bvh/100_percent_scale/S0_sprint_0.bvh)。

## 重建与播放

从上述 GitHub 文件页下载原始文件，保留文件名并放在同一目录。两份 BVH 的首行应为 `HIERARCHY`。若拿到 HTML 页面或 Git LFS 指针，请重新取得文件内容。

以下命令会覆盖 `hold.generated.json`，不支持只读的 `--check`。仅做复现比对时，在独立工作副本中运行并与原文件比较。安装项目依赖后，在仓库根目录执行，参数指向本地源文件目录。

```sh
node --import tsx scripts/avatar/clips/hold.ts /path/to/100_percent_scale
```

脚本校验两份文件的 SHA-256，使用 `loadTake` 和 `bakeClip` 将 Z 向上的源姿态转换为 17 个角色空间关节，检查输出结构、行进轴、足底参考点和拼接误差，然后重建 JSON。每个片段的 `source` 都保留原文件的固定版本链接、哈希、截取起点、署名和修改说明。项目不需在运行时读取原始 BVH。

**转身**取自一次自然的两步换向。先转头、移重，左脚换位后右脚跟上。脚步较低，源接触推断有时把正在移动的脚也判为支撑脚。左转在第 11–22 帧释放左脚，第 28–37 帧释放右脚，按 0 起算。收尾姿态由起点和它的镜像平均得到，末帧套用四分之一圈旋转，消除骨盆水平净漂移。右转在矢状面镜像，同时互换关节、接触位与手指弯曲通道。

`q` 已包含全部转角。`yaw` 记录骨盆相对首帧的偏航。单段播放时保持角色根朝向不动，接续下一段时将上一段净偏航加入根朝向一次。先左转再右转的接缝，按 17 个关节逐一比较，最大误差约 0.00492°。转身时 `travel` 为零，`root` 仅供查看源轨迹。

**步行和快跑**各取一次同脚再次支撑的周期。以骨盆起止连线将行进方向转到 −Z，按目标腿长换算距离。读取两端各四个额外采样，跨缝混合相邻周期并重算髋高，保留快跑腾空高度。最终帧与起点具有相同的姿态、局部髋位和支撑标记，`travel` 累计行进距离。循环时只播放半开区间 `[0, duration)`，避免把首尾相同的姿态显示两次。

接触位来自运动轨迹估计。鞋底高度使用踝下前后两个参考点，实际网格的鞋跟和鞋头形状会影响接地效果。地面适配和变速由调用方处理，详见[片段播放器与采样定义](clip-import.md)。
