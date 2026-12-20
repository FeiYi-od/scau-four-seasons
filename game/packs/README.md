# 共建玩法包

在仓库根目录执行以下命令，先预览，再写入。

```sh
python3 -I tools/gamekit/new.py --list garden
python3 -I tools/gamekit/new.py --id my.walk --title 亭边小坐 --place garden.zone.pavilion --place garden.seat.1 --preview
python3 -I tools/gamekit/new.py --id my.walk --title 亭边小坐 --place garden.zone.pavilion --place garden.seat.1
python3 -I tools/gamekit/build.py --check
python3 -I tools/gamekit/build.py --serve
```

生成的 `my.walk.json` 包含区域、落座步骤、计数和手机入口。打开[本机试玩](http://127.0.0.1:4187/play.html)，按 **P** 查找「亭边小坐」。换成你自己的 ID，和其他包分开。文件可以按作者或地点分目录，脚本、截图、构建目录或模型放在包以外的适当位置。

[开发指南](../README.md) · [六个可选示例](../examples/) · [字段和事件](../../tools/gamekit/PACKS.md) · [引擎源码](../../engine/)

[共建校验器](../../tools/gamekit/packs.py)与[引擎加载器](../../engine/src/content/community.ts)都从这里读包。只在明确选择时加载 `game/examples/`。
