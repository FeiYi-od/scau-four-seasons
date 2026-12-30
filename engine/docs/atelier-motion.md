# 五山人物工坊 07.1 · 动作接入

校园版打开 `#atelier`，选人物，再点「动作」。首次打开时才读取独立动作包。离线工坊也能直接选动作。预览仅驱动工坊中的角色，校园里的玩家控制、碰撞、NPC 和存档保持原样。

网页进校后可调用 `const motion = await window.wushan.motion()` 打开工坊并取得接口，再用 `motion.list()`、`motion.play('crouch.deep')` 或 `motion.read()`。关闭工坊后需重新调用。下文的动作直达地址和同步接口适用于独立工坊。

## 两档蹲走

入口默认播放浅蹲。选「左侧」或「右侧」，点暂停，再切换深度。两段录制的步频不同，工坊按同一只脚在一步中的进度选帧。比如浅蹲画面上的第 037 帧对应深蹲第 055 帧。两档都保留暂停状态。播放中切换会平滑过渡，开启减少动态效果时直接切换。工坊在本次使用期间记住选择。

| 调用名称 | 当前来源 | 预览入口 |
| --- | --- | --- |
| `crouch.shallow` | 100STYLE | `#crouch.shallow` |
| `crouch.deep` | Quaternius | `#crouch.deep` |

客户端按调用名称选择蹲姿，素材署名和来源由动作库返回。其它动作有 `walk`、`run`、`pivot`。步行和跑步有三套素材，转身有 HOLD 和 Quaternius 两套。旧版步行和跑步保留在界面中用于对照。

## 浏览器与 Agent

页面初始化完成后，在工坊页面中调用 `window.wushan.motion`。预览操作只改本页的播放状态。用下面的例子在相同的支撑阶段比较两档蹲姿。

```js
const motion = window.wushan.motion
const crouches = motion.list().filter(row => row.key === 'crouch')
motion.play('crouch.shallow', { frame: 36, rate: 0.5 })
motion.play('crouch.deep')
motion.pause()
console.log(motion.read())
```

- `list()` 返回可序列化的动作清单。每项包括 action、key、source、label 和 assets。每段素材保留作者、链接、许可、SHA-256 和时长。调整返回对象不会改动原始数据。
- `play(action, options?)` 启动预览。传入整数 `frame` 时定位并暂停，范围为 0 到 239，界面显示 001 到 240。四秒预览时钟每秒 60 格。动作素材每秒采样 30 次，播放时插值。可选 `rate` 为 0.25、0.5、1、1.5。
- 需要固定来源时可以用 `motion.play('walk', { source: 'hold' })`。来源标识为 `hold`、`style`、`ual`。不兼容的来源、越界帧、未知动作和不支持的倍率会在切换前抛错，原状态保留。
- `read()` 返回当前角色、动作、来源、播放状态、帧号、倍率和转身方向等信息。`pause()` 可重复调用。`window.wushan.credits()` 返回随包署名。

## 添加或替换动作

1. 将动作转换为 `wushan.motion.v1`。使用米制、Y 轴朝上、前进方向为负 Z。循环蹲走从左脚落地附近开始，一圈包含左右两步，保留最后的衔接帧。参照 `scripts/avatar/clips/` 的三个转换器和 `docs/ual-motion.md`、`docs/style100-motion.md`、`docs/hold-motion.md`。
2. 在 `scripts/atelier/sources.ts` 登记素材包。用独立的 `id` 标识来源，以 `stance` 绑定 `shallow` 或 `deep`，动作放在 `clips.crouch`。替换浅蹲时移除原来源的浅蹲绑定和对应的 `crouch` 片段，保留它的步行和跑步，再登记新来源。重复档位、缺失档位和单边转身都会被拒绝。同步更新 `scripts/atelier/build.mjs` 内的署名和修改说明。
3. 其它模块可从 `src/systems/clips/locomotion.ts` 导入 `stepLibrary`、`motionCatalogue`、`matchStepPhase` 和 `locomotionPlayer`。目录与采样器均可脱离浏览器界面使用。每个角色创建一个采样器，不同角色可共享同一份动作库。

```ts
// steps 是已校验的库，rig 和 sizes 分别来自当前角色的骨架与尺寸。
const player = locomotionPlayer(steps, rig, sizes)
const deep = motionCatalogue(steps).find(row => row.action === 'crouch.deep')!
const sample = player.sample(deep.source, deep.key, 54 / 240, 4)
const { contact, speed, travel } = sample
```

采样会给骨架写入姿态，返回的进度对象会在下一次采样时复用。需要记录历史时复制数值。支撑位掩码 1、2、4、8 依次代表左脚跟、左脚尖、右脚跟、右脚尖。脚底校正依据内置鞋底接触点，外部模型的鞋底厚度和骨骼比例仍需单独检查。

## 构建与验证

在仓库根目录安装锁定依赖后执行。构建脚本要求使用新的文件名，避免覆盖历史交付。

```sh
WUSHAN_PREVIEW=crouch.shallow node scripts/atelier/build.mjs local/atelier/stance-preview.html
node --import tsx --test tests/atelier-steps.test.ts
node scripts/atelier/check-steps.mjs local/atelier/stance-preview.html
```

## 动作署名

- [100STYLE](https://www.ianxmason.com/100style/) 由 Ian Mason、Sebastian Starke、Taku Komura 创作，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- [HOLD](https://github.com/rai-opensource/hold) 由 RAI Institute 与 Boston Dynamics 发布，表演者为 Jonathan Foster，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- Quaternius 的 [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 和 [第二辑](https://quaternius.com/packs/universalanimationlibrary2.html) 采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。

五山引擎对选段做了重采样、骨架重定向、方向校正、循环衔接和足底接触调整，部分转身经过镜像处理。再次分发时请保留来源、作者、许可与修改说明。
