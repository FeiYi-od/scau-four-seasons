# 五山 · 竹园宾馆南门

在整校工程的场景列表选择「00 · R80 五山 · 竹园南门」。第 1 帧从鄱阳路看台阶。第 49 帧是接待台。第 288 至 291 帧依次看东侧门廊、候客茶几、走廊门锁和玻璃挑棚。对比时切回「00 · R79 五山四区合景」。

原有西园饭堂餐厅、档口在第 125、201 帧。综合体育馆的竞赛馆、羽毛球、网球和游泳池分别从第 212、216、218、224 帧查看。

## 复建与核验

使用 Blender 5.2.2。以包含 287 个机位标记的 R79 整校合景文件为输入。将 base 改为原文件所在的绝对路径，out 改为一个尚不存在的文件路径。在源码根目录执行下列命令。

    base="/path/to/华农五山 · R79 整校合景.blend"
    out="/path/to/华农五山 · 竹园宾馆南门校正.blend"
    python3 -B src/districts/center/test_model.py
    python3 -B src/districts/scene.py center
    blender --factory-startup -b "$base" -noaudio --python-exit-code 1 -P src/districts/integration80/zhuyuan.py -- "$out"
    blender --factory-startup -b "$out" -noaudio --python-exit-code 1 -P src/districts/integration80/zhuyuan.py -- verify

脚本新建一个整校场景，保留原始分支。更换竹园南排，校正 22 个视角，增加 4 个细部视角。第二次启动 Blender 会检查相机朝向、保留的机位、树位和场景引用。装配记录也保存在工程的文本数据块中。

## 范围

[定位资料与实拍](../center/evidence.md)列出了门向和外观依据。门前高程与台阶尺寸按坡面和照片拟合。北院、湖畔翼和客房没有逐间复测。预览图使用整校复开后的局部取景，未在独立四季场景、网页和公开下载包中替换。
