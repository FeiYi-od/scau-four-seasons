# 五山突围与共享物品

玩法、物资、界面、角色与载具接入、航拍远景、路线构建及测试来自
[yc5991 的 #55](https://github.com/KevinYoung-Kw/scau-wushan/pull/55)，
固定版本 `cb355389eae125edd6d132f42644a03191bd3499`。
库存、背包组件和旅行包渲染来自同一作者的
[#54](https://github.com/KevinYoung-Kw/scau-wushan/pull/54)，
固定版本 `2b91ba37b8a051cda75eb290ba2ada72be59c7c0`。
代码遵循本仓 MIT 许可，保留各源件原有声明。

本次适配将二者接入应用空间，复用校园引擎与同一个渲染器。
路线与远景按当前地图重新生成，活动结束后还原校园存档、操作记录和动作控制器。
航空器与金属材质见 [航机声明](../art/NOTICE.md)，旅行包模型和织物见
[物品声明](../carry/NOTICE.md)。场地、人物、武器道具、音效与动作沿用校园对应许可。
