# SPDX-License-Identifier: MIT
"""Turn an immutable site_patch audit into a reviewable project record."""
import argparse
import hashlib
import html
import json
import math
import re
import sys
from pathlib import Path

STATES = {"pending": "待查", "intentional": "有意调整", "rejected": "已退回", "fixed": "已复测"}
LABELS = {"position": "原点", "elevation": "底标高", "boundary": "外接边界", "axis": "轴向",
          "size": "尺寸", "scale": "逐轴比例", "units": "场景单位", "geometry": "网格",
          "name": "名称", "reference_changed": "参照", "duplicate_id": "对象重复"}
FIELDS = ("id", "name", "code", "severity", "expected", "actual", "value", "unit", "cause", "evidence")
DEFAULT = Path("docs/model-deviations")


def require(test, message):
    if not test:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def fingerprint(value):
    require(isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value), "无效 SHA-256")
    return value


def clean(text):
    require(isinstance(text, str) and text.strip() and len(text) <= 600, "填写简短、非空的文字")
    require(not re.search(r"[\x00-\x1f\x7f]|/Users/|/home/|/private/|/var/|/tmp/|file:|[A-Za-z]:[\\/]|"
                          r"gh[pousr]_[a-zA-Z0-9]{25,}|github_pat_|://[^/ ]+@", text),
            "去掉本机路径、访问凭据和控制字符再登记")
    return text.strip()


def valid_site(value):
    require(re.fullmatch(r"[\w-][\w.-]{0,95}", clean(value)) and not value.endswith("."),
            "站点使用稳定编号，例如 LS-029 或 campus.xy")
    return value


def finite(value):
    if isinstance(value, (int, float)):
        require(math.isfinite(value), "数值必须有限")
    elif isinstance(value, str):
        clean(value)
    elif isinstance(value, list):
        for item in value:
            finite(item)
    elif isinstance(value, dict):
        for key, item in value.items():
            clean(key)
            finite(item)


def no_duplicates(pairs):
    obj = dict(pairs)
    require(len(pairs) == len(obj), "出现重复 JSON 字段")
    return obj


def load(path):
    data = path.read_bytes()
    doc = json.loads(data, object_pairs_hook=no_duplicates)
    require(isinstance(doc, dict) and type(doc.get("schema")) is int and doc["schema"] == 1, "不支持的报告版本")
    return doc, sha(data)


def read_audit(path):
    a, digest = load(path)
    issues = a["issues"]
    require(isinstance(issues, list), "缺少问题清单")
    for row in issues:
        require(isinstance(row, dict) and all(k in row for k in FIELDS), "缺少原始观测字段")
        for key in ("id", "name", "code", "cause", "evidence"):
            clean(row[key])
        require(row["severity"] in ("info", "warning", "error"), "未知的告警级别")
        if row["value"] is not None:
            require(type(row["value"]) in (int, float) and clean(row["unit"]), "偏差需写明数值和单位")
    for level in ("info", "warning", "error"):
        require(a["summary"][level] == sum(i["severity"] == level for i in issues), "问题计数不一致")
    require(a["ok"] is (a["summary"]["error"] == 0), "审计结论不一致")
    source = {key: fingerprint(a[key]["sha256"]) for key in ("source", "edited")}
    return {"site": valid_site(a["site"]), **source, "manifest": fingerprint(a["manifestSha256"]),
            "audit": digest, "observations": [{k: i[k] for k in FIELDS} for i in issues if i["severity"] != "info"]}


def build(audit, review, recheck=None):
    result = read_audit(audit)
    findings = result["observations"]
    require(findings, "未测到警告或错误，无需建偏差记录")
    state = review["status"]
    require(state in STATES, "未知状态")
    cause, proof = clean(review["cause"]), clean(review["proof"])
    if state == "pending":
        require(cause == "待查", "根因未确认，请将线索写入 proof，保留待查")
    else:
        require(cause not in ("待查", "未知", "不详") and proof != "待查", "需要已核实的原因和证据")
    if state == "intentional":
        require(not any(i["severity"] == "error" for i in findings), "阻断项不能用说明放行")
    require((state == "fixed") == (recheck is not None), "只有已复测状态需要同一提取清单的 --recheck")
    if recheck:
        second = read_audit(recheck)
        require(all(result[k] == second[k] for k in ("site", "source", "manifest")), "复测底本或清单不一致")
        require(second["edited"] != result["edited"] and not second["observations"], "复测须使用修正后的干净版本")
        result["recheck"] = {"audit": second["audit"], "edited": second["edited"]}
    record = {"schema": 1, "review": {"where": clean(review["where"]), "status": state,
              "cause": cause, "proof": proof}, **result}
    finite(record)
    return record


def fmt(value):
    if isinstance(value, str):
        raw = value
    else:
        raw = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(", ", ": "))
    raw = html.escape(raw).replace("|", "&#124;")
    for char in ('*', '_', '[', ']', '~', '\x60', '\\'):
        raw = raw.replace(char, '&#'+str(ord(char))+';')
    return raw


def human(row):
    r = row["review"]
    lines = ["# "+row["site"]+" · "+fmt(r["where"]), "", "**"+STATES[r["status"]]+"**", "",
             "原因　"+fmt(r["cause"]), "", "证据　"+fmt(r["proof"]), "",
             "| 构件 | 检查 | 底本 | 编辑后 | 实测偏差 | 测量依据 |",
             "| --- | --- | --- | --- | --- | --- |"]
    for item in row["observations"]:
        before, after, value = item["expected"], item["actual"], item["value"]
        unit = {"ratio": "×", "deg": "°", "m": " m"}.get(item["unit"], " "+(item["unit"] or ""))
        measure = "—" if value is None else str(value)+unit
        if item["code"] == "position" and isinstance(before, list) and isinstance(after, list):
            delta = " / ".join(f"{b-a:+.6f}" for a, b in zip(before, after))
            measure += "，ΔXYZ "+delta+" m"
        if item["code"] == "elevation" and value is not None:
            measure = f"{after-before:+.6f} m"
        title = LABELS.get(item["code"], item["code"])+(" · 阻断" if item["severity"] == "error" else "")
        cells = [fmt(item["name"])+"<br>"+fmt(item["id"]), fmt(title), fmt(before), fmt(after), fmt(measure),
                 fmt(item["evidence"])]
        lines.append("| "+" | ".join(cells)+" |")
    lines.extend(["", "坐标按底本 X、Y、Z 排列，距离用米。比例为编辑后与底本的比值。", "",
                  "[原始观测与 SHA-256](record.json) · [登记办法](../../README.md)", ""])
    return "\n".join(lines)


def render(record):
    data = json.dumps(record, indent=2, ensure_ascii=False, allow_nan=False, sort_keys=True)+"\n"
    return {"record.json": data.encode(), "README.md": human(record).encode()}


def store(record, root, check=None):
    files = render(record)
    path = root / record["site"] / sha(files["record.json"])[:16]
    if check:
        require(check.name == path.name and check.parent.name == record["site"], "目录与记录不一致")
        path = check
    if check or path.exists():
        for name, data in files.items():
            require((path/name).read_bytes() == data, "记录不匹配 "+name)
    else:
        require(not path.parent.is_symlink(), "不能把记录写入链接站点")
        path.mkdir(parents=True, exist_ok=False)
        for name, data in files.items():
            with (path/name).open("xb") as stream:
                stream.write(data)
    return path


def main():
    parser = argparse.ArgumentParser(description="把一次 site_patch 审计中的偏差标记在项目内")
    parser.add_argument("--audit", required=True, type=Path)
    parser.add_argument("--where", help="楼栋、朝向和构件")
    parser.add_argument("--status", choices=list(STATES))
    parser.add_argument("--cause", help="经验证的原因，默认待查")
    parser.add_argument("--proof", help="测量、照片编号或复现命令")
    parser.add_argument("--recheck", type=Path, help="修正后重新运行 audit 的报告")
    parser.add_argument("--out", default=DEFAULT, type=Path)
    parser.add_argument("--check", type=Path, help="只核对已有记录目录和原审计，不写文件")
    args = parser.parse_args()
    if args.check:
        require(not any((args.where, args.status, args.cause, args.proof)), "核对时请勿改动登记字段")
        review = load(args.check/"record.json")[0]["review"]
    else:
        review = {"status": args.status or "pending", "where": args.where,
                  "cause": args.cause or "待查", "proof": args.proof}
    print(store(build(args.audit, review, args.recheck), args.out, args.check))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, OverflowError, RecursionError) as ex:
        print("登记失败", ex, file=sys.stderr)
        sys.exit(1)
