# SPDX-License-Identifier: MIT
"""从导出的逐帧接触记录计算前后轮的相位差。仅依赖 Python 标准库。"""

import csv
import math
from pathlib import Path

FPS = 24
STEPS = 8


def first_crossing(rows, wheel, mm):
    """上坡段第一次通过指定高度的帧号，取相邻采样线性插值。"""
    column = wheel + "_raise_mm"
    for a, b in zip(rows, rows[1:]):
        if a[column] < mm <= b[column]:
            u = (mm - a[column]) / (b[column] - a[column])
            return a["frame"] + u * (b["frame"] - a["frame"])
    raise ValueError(f"{wheel} 没有从下方到达 {mm} mm")


def summarize(path):
    with path.open(encoding="utf-8", newline="") as f:
        rows = [{key: float(v) for key, v in r.items()} for r in csv.DictReader(f)]
    if len(rows) != 81 * STEPS + 1:
        raise ValueError("第 1 到 82 帧的采样不完整")
    for i, r in enumerate(rows):
        if r["frame"] != 1 + i / STEPS or not all(map(math.isfinite, r.values())):
            raise ValueError(f"第 {i + 1} 个样本无效")
    start = {}
    for wheel, label in (("front", "前轮"), ("rear", "后轮")):
        start[wheel] = first_crossing(rows, wheel, 5)
        duration = (first_crossing(rows, wheel, 55) - start[wheel]) / FPS
        gap = max(abs(r[wheel + "_gap_mm"]) for r in rows)
        print(f"{label}从 5 到 55 毫米用时 {duration:.4f} 秒，最大绝对竖向间隙 {gap:.3f} 毫米")
    lag = (start["rear"] - start["front"]) / FPS
    print(f"双轮到达 5 毫米的时间差为 {lag:.4f} 秒，共 {len(rows)} 个时刻")


if __name__ == "__main__":
    summarize(Path(__file__).with_name("contact.csv"))
