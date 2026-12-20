# 游戏声场和复验

本文记录程序音效和复测方法。游戏还会按事件调用[音效切片](../content/audio/index.json)，运行时无需生成服务密钥。再利用请先核对[资源说明](../LICENSING.md)。

游戏只在按键或触摸后初始化 Web Audio，不需麦克风。当前版本在本地混合程序音效和采样。浏览器录制收集物理事件和环境参数，按同一模拟时钟离线重混为 44.1 kHz 立体声 WAV。静音、切到后台、手机动画或试听都不会触发世界动作。

## 接入

* `Hearing.read(world)` 从耳部向水平方向做八次短距离扫掠，另读屋顶与周边水面。普通移动每秒最多六组，静止每秒一组。跨区、存档恢复、换乘、遮蔽变化和季节变更会提前更新。只读已加载的物理对象和本地空间索引。原地转头时把已有方向投到当前听者的左右轴，不重新扫掠。
* `ambience(world,field)` 给出潮湿、车轮转速、动力负荷、滑行、岸边方位和环境明暗。室内使用四条固定延时的早反射路径和平滑切换的立体声衰减尾声。合成参数是设计值，未做场馆混响实测。自定义地图可用同一套空间数据。无树、无水时没有林间鸣声。雨、季节和太阳高度影响户外层。
* `cueFor(world,fact)` 取真实声源位置、距离、遮挡和材质。运球的压力冲击归真实 `body.impact`，离手、回手另有弱声。后一拍的 `dribble.bounced` 只表示状态变化。普通车铃单响。遥控定位事件 `vehicle.bell` 需含 `data={remote:true,at:[x,y,z]}`，两响间隔 0.367 秒。39 米外沿用一般声源的距离裁剪。
* 在更新手持模型后调用 `AudioBus.handset(progress)`，暂停时也调用。进度 0 表示收起，1 表示展开。靠近口袋时触发布料声，稳住不重复触发。该动画走渲染进度。若游戏时间完全停止，离线物理录制无法表达此段现实等待时间。
* 车辆与水体音源按需创建，退出后平滑释放。混响尾声第一次进入相应空间时才创建。无输入的锁定状态与普通静音状态不会持续探测。开发者开启离线录制时仍采集所需环境参数。

## 复验

先在 `engine/` 目录构建并单独运行本机服务。

```sh
node scripts/build.mjs --dev
PORT=4361 HOST=127.0.0.1 node scripts/serve.mjs
```

另开终端，指向刚启动的服务。先做游戏实测，再做同一声源的受控对比。

```sh
export WUSHAN_URL=http://127.0.0.1:4361/
export QA_OUT=local/runs/hearing-session
node_modules/.bin/tsx --test tests/acoustics.test.ts tests/hearing.test.ts tests/dribble.test.ts
node scripts/qa/acoustics.mjs
node scripts/qa/soundscape.mjs
node_modules/.bin/tsx scripts/qa/listener.ts
node scripts/qa/room-response.mjs
```

`AUDIO_REFERENCE` 可选，指向本机另一份基线源码目录。最后一条命令会用两个版本的混音器分别渲染相同的四秒、十八次球碰撞，预热后取七次耗时的中位数。

| 文件 | 听什么 |
|---|---|
| plaza.wav、hall.wav、touch.wav | 广场与场馆的普通脚步，触屏模拟移动 |
| dribble.wav | 真实运球、手掌和地面接触 |
| scooter.wav | 骑行加速、松开动力、刹车、车铃 |
| inlet.wav、day.wav、night.wav | 入水、游泳、湖边昼夜 |
| outside.wav、court.wav | 同一次落地在两个已测声场中的尾声，静音其他环境层 |
| near.wav、far.wav | 原小蓝停车位置的遥控事件样例，在广场和西廊两个位置接听 |
| pocket.wav | 按渲染动画时长单独复验掏出和放回 |

前八段来自运行中的 Chromium 游戏，使用键盘和浏览器触屏模拟。后五段为独立受控试听，未覆盖手机页面到世界事件的接线。各段的事件、环境和测量分别在同名 JSON、`listener.json` 与 `room-response.json`。无需启用系统声音或调整设备音量。

在 `ef64fd0` 上合入 `7203ea3` 的一次本地验证中，六次运球有六次离手、落地和接住。两处遥控声源距离约 5.2、32.4 米，首响 RMS 约为 0.0258、0.00408。十个地点的冷查询 p95 最大约 0.082 毫秒，缓存查询 p95 最大约 0.00054 毫秒。存档及碰撞页统计前后相同。房间离线重混耗时中位数为 84.8 毫秒，原版 54.4 毫秒。这个增量是离线重混成本，实时成本还取决于设备的音频线程。
