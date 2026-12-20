# 手持道具的握点

作者在包中的实体上指定 `grip.tool`，就能沿用 `racket`、`camera`、`blaster` 三套默认手势。模型可以用同名程序化外观，也可以绑定自己制作的 GLB 节点。物理体是带质量的动态盒。引擎会根据盒尺寸调整内置握点。

需要调整食指位置、交换握柄或托住镜头时，给 `grip.sockets` 写完整握点。以下相机的右手按快门，左手托镜头。

```json
{
  "id": "demo.camera",
  "name": "随身相机",
  "p": [0, 0.3, -0.9],
  "body": {
    "mode": "dynamic",
    "shape": "box",
    "size": [0.186, 0.116, 0.194],
    "mass": 0.45
  },
  "view": { "kind": "camera" },
  "grip": {
    "reach": 0.46,
    "tool": "camera",
    "sockets": {
      "right": {
        "shape": "shutter",
        "p": [0.07, 0, 0.026],
        "fingers": [0, 0, -1],
        "back": [1, 0, 0],
        "radius": 0.023,
        "button": [0.067, 0.051, 0.025]
      },
      "left": {
        "shape": "support",
        "p": [-0.026, -0.038, -0.044],
        "fingers": [0.82, 0, -0.57],
        "back": [0, -1, 0]
      }
    }
  }
}
```

## 在建模工具里量取

1. 以刚体盒中心为原点，按导出后的坐标记录米制位置。相机与发射器前方为 −Z，右侧为 +X，上方为 +Y。球拍的 +Y 沿拍柄指向拍头。单独设置物件的初始旋转，不要把旋转重复烘进握点。
2. `p` 放在握柄截面中心或承托面的实际接触点。`fingers` 从手腕指向根指节。`back` 指向手背外侧。两向量不必等长，不能为零或近乎平行。
3. 手掌包住圆柄时使用 `wrap`，`radius` 写半径。允许手腕绕圆柄转动时启用 `swivel`。左手托底可用 `support`。省略 `left` 即可让左手自由活动。
4. 右手快门用 `shutter`，右手发射按钮用 `trigger`。两者都要写 `button`，它标记按到底时食指指腹接触的点。
5. 自定义位置用最终米制数值。改变模型尺寸后应重新核对自定义握点。编译器会对越出盒体的握点、手指够不到的按钮和重叠的双手给出 `tool-sockets` 错误。

## 复验

`tests/palm-sockets.test.ts` 检查配置、异常输入和偏置握柄下的实际击球点。`tests/avatar-tools.test.ts` 按蒙皮顶点检查包握、托举和食指接触。`tests/racket.test.ts` 使用独立场地验证翻面、遮挡、室外双击球、单打、存档与回放。

在已构建的本地实例上运行以下命令，可以用桌面和触屏操作复核从大厅拾拍、练球、重拿、单打到退场的全过程。

```sh
WUSHAN_URL=http://127.0.0.1:4187/ QA_OUT=local/racket node scripts/qa/racket.mjs
```

场外使用高远球键起球，随后按实际位置再挥拍。无球时的轻吊和扣杀可用于空挥练习。Agent 可用 `swing` 命令发出相同动作，`racket.swung` 记录开始，`racket.hit`、`racket.missed` 与 `racket.landed` 记录命中、挥空与落点。进入单打后沿用 `badminton.*` 计分事件。
