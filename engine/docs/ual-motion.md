# 人物工坊 · Quaternius 动作

工坊从 `src/systems/clips/ual.generated.json` 读取六段 `wushan.motion.v1`。每段保留作者、许可、源文件 SHA-256、版本链接和原始动作名。运行时无需请求素材站，也无需分发整套人偶、贴图或 GLB。

## 来源

作者为 **Quaternius**。本次使用 [Universal Animation Library](https://github.com/tilakpatell/tilakverse-assets/tree/85064399bbdacc0e8cc50807179490314bc4ff1c/quaternius/universal-animation-library) 和 [Universal Animation Library 2](https://github.com/tilakpatell/tilakverse-assets/tree/85064399bbdacc0e8cc50807179490314bc4ff1c/quaternius/universal-animation-library-2) 的 `Unreal-Godot` 根运动版本。两份随包许可均标明 [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)，可核对 [UAL1 许可](https://github.com/tilakpatell/tilakverse-assets/blob/85064399bbdacc0e8cc50807179490314bc4ff1c/quaternius/universal-animation-library/License.txt) 和 [UAL2 许可](https://github.com/tilakpatell/tilakverse-assets/blob/85064399bbdacc0e8cc50807179490314bc4ff1c/quaternius/universal-animation-library-2/License.txt)。此清单只覆盖本文件中的六段动作。

| 本地输入 | SHA-256 |
| --- | --- |
| UAL1_RM.glb | `9caacb49bc1bf22457d9152288f2e5c37ff52e6546706bdf7755102108c55a53` |
| UAL2_RM.glb | `a295ddb1fe171ed225517e88aa1baeaa3939cd00c775b39c75745c3e6a57060d` |
| UAL1-License.txt、UAL2-License.txt（内容相同） | `d77329b05c4c206e76c83285ecdd1e5f2b3df2350ec80657ebdb5a706a0fc0de` |

## 片段

工坊的[移动动作注册表](../scripts/atelier/sources.ts)使用其中五段。`crouchIdle` 是备用的原地蹲姿，仅保存在生成文件中。当前工坊的 `crouch.deep` 使用 `crouch` 蹲走片段。

采样率为 30 Hz，索引从 0 开始，含首尾两帧。表中距离为目标骨架每个完整周期双脚合计前进的距离。两个转身各自裁去了 2 秒原片中的尾部停顿。

| 键 | 库 | 源动作 | 帧范围 | 时长（秒） | 前进（米） | 末帧相对转角 |
| --- | --- | --- | --- | ---: | ---: | ---: |
| walk | UAL2 | Walk_Fwd_Loop | 0–40 | 1.33333 | 1.31618 | 0° |
| run | UAL1 | Jog_Fwd_Loop | 0–28 | 0.93333 | 4.87473 | 0° |
| crouch | UAL1 | Crouch_Fwd_Loop | 0–60 | 2 | 1.46242 | 0° |
| crouchIdle | UAL1 | Crouch_Idle_Loop | 0–88 | 2.93333 | 0 | 0° |
| turnL | UAL1 | Turn90_L | 0–34 | 1.13333 | 0 | +90° |
| turnR | UAL1 | Turn90_R | 0–30 | 1 | 0 | −90° |

- 角色局部坐标采用 +Y 向上、−Z 向前。直行按完整周期的位移定向，消除了首帧左右髋扭角导致的侧漂。原地蹲姿与蹲走的首帧视线对齐。
- `root` 记录源骨盆位移，`travel` 表示重定向后的平面路径，`hip` 是角色局部骨盆位置。保留 `yaw` 的自然超调。旋转已经写入关节，叠加下一次转身时只继承上一次落点及末帧角度。
- 跑步保留原片的迈步节奏和腾空阶段，压缩骨盆起伏到约 11.8 厘米。按源脚踝、前脚掌的相对高度重算刚性鞋底的俯仰，再以双段腿长修正膝弯。调整头部俯仰并保留转头与侧倾。
- `contact` 的低四位依次为左跟、左前掌、右跟、右前掌。支撑窗口按这六段动作的实际帧号标注。着地点的世界坐标由运行时控制，插值检查使用标准骨架和水平地面。

## 复现

以下命令会覆盖 `ual.generated.json`，不支持只读的 `--check`。仅做复现比对时，在独立工作副本中运行并与原文件比较。已有四个输入时，可将 `assets` 设为所在目录并跳过下载。在装好锁定依赖的项目根目录执行。

```sh
set -eu
assets="$(mktemp -d)"
base=https://raw.githubusercontent.com/tilakpatell/tilakverse-assets/85064399bbdacc0e8cc50807179490314bc4ff1c/quaternius/universal-animation-library
for n in 1 2; do
  suffix=""
  if [ "$n" = 2 ]; then suffix=-2; fi
  curl --fail --location --retry 3 "$base$suffix/License.txt" -o "$assets/UAL$n-License.txt"
  curl --fail --location --retry 3 "$base$suffix/Unreal-Godot/UAL${n}_RM.glb" -o "$assets/UAL${n}_RM.glb"
done
node --import tsx scripts/avatar/clips/workshop.ts "$assets"
shasum -a 256 src/systems/clips/ual.generated.json
```

编译器校验输入指纹，经 `loadTake`、`bakeClip` 和 `readClip` 处理，再用 `sampleClip` 对每个帧间隔做 16 等分插值，检查方向、转角、接地标记和鞋跟、鞋尖的最低点。全部通过后才写出 JSON。

本版 JSON 为 150,372 字节，SHA-256 为 `22722c978e09c4d41a63e592a589117776737e2e93399a629b4be980e7371b54`。另用实际角色骨架驱动器按每帧间隔 64 等分抽查，共 17,926 个时点。最低鞋底标记高于地面 0.226 毫米。按左右两种顺序交替转身，每个衔接点前后的鞋跟、鞋尖位差均小于 0.05 毫米。
