# SPDX-License-Identifier: MIT
"""汇总一次「五山共建」运行的作业结果，写入 GITHUB_STEP_SUMMARY。

被新运行取代的取消运行（draft→ready、连续 push 等）不应产出红色失败摘要：
只要没有真实 failure，取消只作为中性提示，并以最新一次运行为准。
"""
import json
import os
from pathlib import Path
import sys

STATUS = {"failure": "失败", "success": "通过", "skipped": "未运行", "cancelled": "已取消"}
TASKS = [("check", "源码"), ("rules", "共建规则"), ("districts", "分区建模"), ("web", "网页构建与入口")]


def cancelled_only(jobs, preview):
    """真正失败优先；只有存在取消且没有 failure 时，才按“被新运行取代”处理。"""
    keys = [key for key, _ in TASKS] + (["preview"] if preview else [])
    results = [jobs.get(key, {}).get("result") for key in keys]
    return any(result == "cancelled" for result in results) and not any(
        result == "failure" for result in results)


def render(jobs, *, draft, preview, event, author_sha="", note=None):
    """返回 (markdown, failed)。纯函数，便于测试取消/失败/草稿/跳过等组合。"""
    data = jobs.get("check", {}).get("outputs") or {}
    superseded = cancelled_only(jobs, preview)
    missing = []
    rows = []
    tasks = list(TASKS)
    if preview:
        tasks.append(("preview", "离线候选包"))
    for key, label in tasks:
        result = jobs.get(key, {}).get("result")
        text = STATUS.get(result, "未知")
        if superseded and result in ("cancelled", "skipped", None):
            text = "已取消（以最新运行为准）" if result == "cancelled" else "未运行（本次已取消）"
        elif key != "check" and result == "skipped":
            if jobs["check"]["result"] != "success" or (key == "preview" and missing):
                text = "前置检查未完成"
            elif data.get(key) == "false":
                text = "不涉及"
            elif draft:
                text = "草稿，转为待审后运行"
            else:
                missing.append(label)
        elif result != "success":
            missing.append(label)
        if key == "web" and result not in ("skipped", "cancelled", None):
            outputs = jobs["web"].get("outputs") or {}
            for part, name in (("static", "构建"), ("browser", "入口")):
                if outputs.get(part):
                    text += " · " + name + STATUS.get(outputs[part], "未知")
        rows.append(f"| {label} | {text} |")
    if superseded:
        title = "运行已取消，以最新运行为准"
    elif missing:
        title = "请处理检查异常"
    elif draft:
        title = "草稿，等待作者"
    else:
        title = "自动检查完成，待人工复核"
        if event != "pull_request":
            title = "复测完成"
    lines = ["## 五山共建 · " + title, ""]
    if author_sha:
        lines += ["投稿提交 `" + author_sha[:12] + "`，下方对比基线与合并预览。", ""]
    if event == "workflow_dispatch":
        lines += ["已请求完整分区、规则与网页复测。文件差异仅对比最新提交和第一父提交。", ""]
    if superseded:
        lines += ["这次运行被新的运行取代或取消，结果不完整；请以最新一次运行为准。", ""]
    lines += [data.get("note") or note or "范围读取失败，请看源码检查日志。", "",
              "### 本次运行", "", "| 检查 | 结果 |", "| --- | --- |", *rows, ""]
    if missing:
        lines.append("请先查看这些作业的失败步骤或缺失原因　" + "、".join(missing))
    lines.append("需人工核对效果、许可与复现步骤。此流程不会批准、合并、发布 Release 或部署网站。")
    return "\n".join(lines) + "\n", bool(missing) and not superseded


def main():
    jobs = json.loads(os.environ["RESULTS"])
    preview = os.environ.get("PREVIEW") == "true"
    text, failed = render(
        jobs,
        draft=os.environ.get("DRAFT") == "true",
        preview=preview,
        event=os.environ.get("GITHUB_EVENT_NAME", ""),
        author_sha=os.environ.get("AUTHOR_SHA", ""),
    )
    Path(os.environ["GITHUB_STEP_SUMMARY"]).write_text(text, encoding="utf-8")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
