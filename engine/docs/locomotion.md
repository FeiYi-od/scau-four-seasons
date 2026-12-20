# 从落脚点到镜头

第三人称空手移动时，键盘和触屏摇杆仍以镜头为准。短按后退让人退开一步，持续移动时视线先朝目标，身体跟着转，松开后留在停下的方向。第一人称、拿球和搬东西时保留退步与横移。C 切换视角。T 在慢走与小跑之间切换，按住 Shift 冲刺。触屏用推杆距离控制。转向不会给相机或车辆施加力。

## 面向作者

| 输入与结果 | 含义 |
|---|---|
| `{"type":"move","forward":-1,"right":0,"orient":"travel"}` | 以镜头为基准向后方走，持续按时人物掉头。 |
| `{"type":"move","forward":0,"right":1,"orient":"view"}` | 保留视线朝向向右侧移。省略 orient 仍用旧回放的视线模式。 |
| `{"type":"move","forward":0,"right":0,"orient":"travel"}` | 在行进方向收步。 |
| `actor.facing` | 保存骨盆参考朝向、转动速度、原地支撑脚步或自由转向的意图、持续拍数和视线提前量。存档内是弧度，正交局部前方为 −Z，右侧为 +X。 |
| `actor.stride` | 一个完整双步的相位，0 与 0.5 分别是左右脚承重交接。模拟以每秒 90 次推进，按角色实际移动距离与方向更新。 |
| `actor.footstep` | 脚、支撑实体、材料、位置、速度、纵向与横向分量、转速、潮湿度、水深以及涉水时所在水体。事件提供估计的落脚位置，精细鞋底和鞋尖的贴合由显示层完成。 |
| `actor.landed`、`body.impact` | 落地和物体接触独立于输入。活动可以按实体、材料、冲量和来源观察事实。 |

身体处于上下车、坐下起身时，由共同支撑物提供朝向。第一人称和第三人称复用同一具骨架。肩膀与髋部反向摆动，手臂在收步、横移、后退和急转时保留惯性。握把、物体握持点和扶手优先。肩臂、胸背与头腕使用[从 CMU 真人动作提取的周期曲线](motion-capture.md)，跑步时的脚踝轨迹与屈膝幅度也参考了同一批样本。双脚按实测位移、地面支撑和重心动态落位，极端转向和碰撞表面误差仍会影响贴合。

## 研究与取舍

- [Epic 的 Game Animation Sample](https://dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine) 和 [Pose Warping](https://dev.epicgames.com/documentation/unreal-engine/pose-warping-in-unreal-engine) 说明可以分离行进方向、瞄准、步幅与地面适配。这里采用独立转向状态和连续相位，在浏览器内按当前角色尺寸求姿势。
- [前进与后退的步态观测](https://pubmed.ncbi.nlm.nih.gov/37430586/) 和 [侧向步的左右肢体功率](https://pubmed.ncbi.nlm.nih.gov/28454909/) 支持区分退步幅度及侧步两侧的承重顺序。游戏速度、角度与过渡时长由实机试验决定。
- [转向时头部与躯干的协调](https://pubmed.ncbi.nlm.nih.gov/18688604/)、[臂摆对躯干的作用](https://pubmed.ncbi.nlm.nih.gov/19181900/) 和 [行走与跑步的肘部差异](https://pubmed.ncbi.nlm.nih.gov/31289110/) 用来检查眼、头、肩、髋是否在同一帧机械转向，以及加速时手臂是否仍然僵直。
- [Daniel Holden 的足部锁定](https://theorangeduck.com/page/inverse-kinematics-foot-locking) 提供了检查支撑脚滑移和松开时机的思路。测试另量取鞋底蒙皮的顶点，避免只检查骨骼中心。

## 回归

运行开发服务器后在另一终端设置 `WUSHAN_URL=http://127.0.0.1:4187/`。执行 `npm run test:locomotion`。桌面和模拟触屏都从场馆出发，走、短退、掉头、横移、斜冲、切换视角、走到球旁并拿球后退。触摸使用浏览器的触点与摇杆，离散输入全部写入 inputs.json。

加 `FILM=1` 通过 FFmpeg 输出 30 帧每秒的等时间步录像与同步立体声。加 `REVIEW=.8` 可在第三人称用近景检视角度。frames.json 含逐帧关节位置、头、胸、髋与脚的朝向。stats.json 汇总实际速度、角速度、手部移动与脚踝间距。录像按模拟时间合成，不能用于推算实时帧率。真实帧间隔由 `npm run test:render` 和常规网页的性能观测另行检查。

参见 [声音](acoustics.md)、[物件碰撞](loose-bodies.md) 和 [独立作者安装与事件追踪](event-author.md)。
