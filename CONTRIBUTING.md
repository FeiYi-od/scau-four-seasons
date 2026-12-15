# 一起建华农

[返回首页](README.md) · [十个片区的进度](README.md#建模进度) · [资料索引](REFERENCE.md)

## 完善校园模型

### 补一条校园线索

[打开校园纠错表单](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)。写清在哪儿、哪一年、站在哪里往哪边看，以及画面中哪一处和你看到的有差别。没有照片也可以写，记不清的地方请标出来。

比如要核对三角市的一家店，先看[现有的沿街记录](docs/progress/README.md#三角市与绿榕园)，再补上它的左右邻居或对面的建筑。不同年份的店面可以并存。附图请先去掉定位，遮住人脸、车牌和学号。

### 修改模型

1. [Fork 仓库](https://github.com/KevinYoung-Kw/scau-four-seasons/fork)，新建分支，每次集中改一个地点或一项功能。
2. 可以从[五号楼示例](README.md#五号楼)开始。附上依据、Blender 版本、运行命令和同机位前后对照图。再换一个角度检查遮挡，更新对应的[建模记录](docs/progress/README.md)。
3. [发起 Pull Request](https://github.com/KevinYoung-Kw/scau-four-seasons/compare)。写清改了什么、如何复现和哪些地方还需要别人核对。若已有对应的 Issue，附上链接。

## 用模型做点好玩的

[五号楼](README.md#五号楼)可以独立运行，[小黄和小蓝](models/)可以追加到自己的 Blender 场景。想做校园游戏或录一段骑行视频，也可以从[网页版源码](web/)开始。

### 试着加一段自己的上课路

给网页[加一个起点](web/README.md#加一个骑行起点)。运行 `python3 web/build.py`，打开生成的 HTML，试一下起步、转弯、刹车和复位。提交配置或源码即可，生成的 HTML 留在本地。

想把这个起点分享给所有人，可以[发起 Pull Request](https://github.com/KevinYoung-Kw/scau-four-seasons/compare)，附上起点截图和试骑结果。

### 五山作品展

希望保留独立玩法或单独维护 Fork，可以[直接参展](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=showcase.yml)。贴一张图或一个链接，说说你做了什么。后续在同一条 Issue 里更新，浏览者就能看到作品的变化。
