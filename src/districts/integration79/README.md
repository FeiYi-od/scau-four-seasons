# R79 · 四区合入五山整校

[机位和同角度对照图](../../../docs/progress/r79/README.md) · [十区统计](../../../docs/progress/r79/areas.csv) · [R78 构建入口](../facade78/README.md)

使用 Blender 5.2.2 LTS。装配器读取已打开的 R78，另存一个工程。打开新文件时默认显示 **00 · R79 五山四区合景**。大纲视图展开「R79 · 四区新增与替换」，可逐区编辑模型和灯具。时间轴每帧切换一个独立检查机位，请用左右方向键逐帧查看。

## 底本和命令

本次检查使用已经合入西园、教三、华山 12/13 栋和综合体育馆的 R78 工作版，输入场景为「00 · 五山全校 · 三座新楼与综合体育馆」。其 SHA-256 见[复开记录](../../../docs/progress/r79/verify.json)。文件约 4 GB，未随源码提交。

装配器也识别 [R78 脚本](../facade78/README.md)生成的「00 · R78 四区现场巡看」。这个底本没有后加的西园等现场内容，巡看帧号从 119 起，不能套用含西园的 41 栋统计。本次只对含西园的工作版执行了完整装配和复开。不要直接输入 R74.4、单体工程或已生成的 R79。

在仓库根目录运行，将第一行改为输入文件的实际位置。输出文件名必须未被使用。

```sh
base="Wushan/r78/Campus.blend"
kit="src/districts/integration79"
out="Wushan/r79/Campus.blend"
blender --factory-startup -b "$base" --python-exit-code 1 -P "$kit/assemble.py" -- "$out"
blender --factory-startup -b "$out" --python-exit-code 1 -P "$kit/audit.py"
blender --factory-startup -b "$out" --python-exit-code 1 -P "$kit/compare.py" -- Wushan/r79/pairs
```

- `assemble.py` 按底本的最后一个机位顺延帧号，另存同名 JSON，并把装配记录写进 Blender 文本「R79 · 装配记录.json」。旧壳仅在新场景移出。需要修改网格的步桥、台阶、树木点云采用副本，原场景保留原对象。启林南复用底本中的泰九网格。单体预览里用的临时地面、灯光世界和车模不会追加。
- `audit.py` 从磁盘重开后独立检查旧场景对象、可见性和机位清单，检查新增集合、旧壳、植栽点、贴图及 R57 车辆的母版、引用和摆位。每区实际切换一个机位。日志 `PRIOR_MODELS` 列出上版有可见网格的主体标识和数量。
- `compare.py` 只用后台进程做几何比较。可在输出目录后追加一个或多个[机位标识](../../../docs/progress/r79/cameras.csv)。两版使用同一摄影机、曝光、天空和采样设置，省去远处物体及植栽点云。不会写回工程。
- `python3 -B src/districts/integration79/check.py` 校验进度表与四区登记。变更统计时用 `--write` 重新生成 areas.csv 和 changes.csv。脚本只检查登记数据，不能替代 Blender 复开或现场实测。

## 边界

既有四季、旧版巡看和 R79 分开保存。此入口没有重做全校地形或向网页、旧季节场景发布修改。桥面纵坡、楼间高差和大部分室内仍需现场资料。各地点的照片、地图依据和估算见[分区记录](../../../docs/progress/r79/README.md)。地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，字体授权随各模块附上。
