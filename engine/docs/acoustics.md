# 世界里的声音

本文记录程序音效和复测方法。游戏还会按事件调用[音效切片](../content/audio/index.json)，运行时无需生成服务密钥。再利用请先核对[资源说明](../LICENSING.md)。

实体可声明 `body.surface`。支持 solid、stone、wood、metal、glass、rubber、soil、grass 和 cloth。Blender 中相应的自定义属性是 `ws_surface`。没有标签的物体继续使用 solid，原有 GLB 的视觉材质保持原样。作者明确设置的摩擦和反弹参数优先。材料表是可调的设计值。材质名不会被用作可通行性开关。

## 从事实发声

1. 固定步进产生脚步、落地、碰撞、抓握、落座、铃声、开启、入水、下潜等事实。走不动时，按键本身不会继续产生足音。
2. `src/systems/acoustics.ts` 将事实、当前听者和空间关系转换成可序列化的声音参数。耳朵跟随主角，左右跟随观察方向。按距离衰减，检查直达路径，障碍物会降低强度并滤掉一部分高频。
3. 主动操作后才启动 Web Audio。程序合成器将鞋跟、前掌、摩擦和细小颗粒的激励送入多组衰减振动。落脚速度与方向决定次序，表面决定音色。音色缓存最多 40 条。现场同时发声的事件最多 20 个，给附近的动作留四个空位。短延迟模拟室内早期反射，入水和出水时连续改变滤波。暂未模拟完整空间混响和绕射。
4. `V` 或手机设置可静音。浏览器后台会静音。离线 HTML 已内嵌音频资源，播放时无需外部服务。固定时间步录制只保存引擎的合成指令，不读取麦克风或系统输出。

## 无声环境也能验收

`npm run test:acoustics` 先在游戏中验证首次操作、关声音、恢复与天气，再将同一混音器送入浏览器离线上下文，测左右声道、远近、遮挡、浸没滤波和 128 个同时触发的声源。检查 mix.json 与 footsteps.wav。

`?capture` 模式额外提供 `window.wushan.audio.inspect()`、`begin()` 和异步 `finish()`。从 begin 到 finish 最多 90 秒模拟时间、3072 个音效事件，跨读档会拒绝混合两条时间线。结果带有 PCM 立体声 WAV、事件清单、波峰、均方根、声部峰值和跳过的事件数。`FILM=1 npm run test:locomotion` 在同一条回放上把声音和画面合在一起。

方法参考 [DAFx 的物理脚步声研究](https://www.dafx.de/paper-archive/details/CTwGKXA4Ut1eRnrvxWlCmQ)、[Epic 的声音衰减与遮挡](https://dev.epicgames.com/documentation/en-us/unreal-engine/sound-attenuation-in-unreal-engine) 和 [MDN 的离线混音接口](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)。

## 车身、轮胎与障碍物

原来擦碰直接从底盘中心回放同一组噪声。现在静态障碍上的车身和轮胎接触，优先用 Rapier 提供的接触点与表面法线。车辆预测不发声。真实碰撞发生后，事件的坐标也用于耳边方向、距离与遮挡，玩家已经下车时声源随无人车的实际接触点变化。

- `vehicle.scraped` 的 `normalSpeed` 取自碰撞解算。四轮车在轮胎和车壳处还计入转动。速度沿表面的分量改变刮擦噪声的亮度和持续时间。
- `vehicle.impact` 的 `speed` 是有符号的接触前车速，`normalSpeed` 是有接触证据时沿法线的纵向接近速度投影。缺少见证点的支撑中断继续保留基础低频声，不添加假坐标。这里的数值不足以推算冲击损伤。
- `surface` 与 `otherSurface` 分别是车辆接触部位和对侧材料。`wheel` 可选，四轮车按左前、右前、左后、右后从零编号。树干碰撞页对应木质，石球和花钵用石材。作者可以直接在内容的 `body.surface` 指定。标量可在规则的 `where` 里筛选，`at` 和 `normal` 向量供事件订阅者读取。
- 声音为程序合成。设计参考 [Agarwal 等关于刮擦和滚动声音的研究](https://arxiv.org/abs/2112.08984) 里分开处理摩擦激励与材料响应的做法。这里用短脉冲和滤波噪声近似瞬间接触，仍未重建整段持续摩擦的微观表面。

```sh
node --import tsx --test tests/cabin-glancing.test.ts
node --import tsx scripts/qa/cabin-glancing.ts
node scripts/qa/cabin-glancing-web.mjs
MOBILE=1 node scripts/qa/cabin-glancing-web.mjs
```

最后两项需要匹配的浏览器构建。测试把车辆和人物置于可重复的树前站位，再用键盘或模拟触屏上车、给油、倒车。输出场景截图、接触事件、波形和速度。所有声音来自同一套游戏混音器的离线重放。
