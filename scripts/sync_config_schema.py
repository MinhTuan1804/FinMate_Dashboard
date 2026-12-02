"""Đồng bộ src/shared/systemConfigSchema.json với cấu hình hệ thống của backend (SystemConfigDocument.cs + SystemConfigDocumentValidator.cs).

Chỉ THÊM kiểu, trường và khóa còn thiếu; không sửa mục đã có (mục đã có có thể được chỉnh tay). Kiểu và mặc định đọc từ SystemConfigDocument.cs,
khoảng min/max đọc từ các luật `InclusiveBetween` của validator cùng tên thuộc tính. Trường không suy ra được thì chỉ có `type` (như các trường danh sách, từ điển sẵn có).

  python scripts/sync_config_schema.py --check     # chỉ liệt kê chỗ lệch, thoát mã 1 nếu có
  python scripts/sync_config_schema.py             # ghi bổ sung vào systemConfigSchema.json và liệt kê trường chưa có nhãn

Thư mục backend lấy từ biến môi trường FINMATE_BE (mặc định E:/Ki 9/Model AI/FinMate_BE). Sau khi chạy, thêm nhãn tiếng Việt cho các trường được báo "chưa có nhãn" ở src/shared/configEditor.ts.
"""
import json
import os
import re
import sys
from pathlib import Path

BE = Path(os.environ.get("FINMATE_BE", "E:/Ki 9/Model AI/FinMate_BE")) / "backend/FinMate.Application/Admin/SystemConfig"
ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "src/shared/systemConfigSchema.json"
LABELS = ROOT / "src/shared/configEditor.ts"
SIMPLE = {"int": "int", "long": "long", "bool": "bool", "string": "string", "double": "double"}


def camel(name: str) -> str:
    return name[0].lower() + name[1:]


def literal(text: str, kind: str):
    text = text.strip().rstrip(";").strip()
    try:
        if kind in ("int", "long"):
            return int(text.replace("_", ""))
        if kind == "double":
            return float(text.replace("_", "").rstrip("dD"))
        if kind == "bool":
            return {"true": True, "false": False}[text]
        if kind == "string" and re.fullmatch(r'"[^"\\]*"', text):
            return text[1:-1]
    except (ValueError, KeyError):
        pass
    return None


def parse_records(source: str) -> dict:
    records = {}
    for m in re.finditer(r"public sealed record (\w+)\s*\{(.*?)\n\}", source, re.S):
        fields = {}
        for p in re.finditer(r"public ([\w<>\[\], ?]+?) (\w+) \{ get; init; \}(?: = ([^;]*);)?", m.group(2), re.S):
            fields[p.group(2)] = (p.group(1).strip(), p.group(3))
        records[m.group(1)] = fields
    return records


def parse_ranges(source: str) -> dict:
    ranges = {}
    for cls in re.finditer(r"class (\w+)Validator : AbstractValidator<(\w+)>(.*?)(?=\n    private sealed class|\n    public sealed class|\Z)", source, re.S):
        for rule in re.finditer(r"RuleFor\(x => x\.(\w+)\)\.InclusiveBetween\(([^,]+), ([^)]+)\)", cls.group(3)):
            try:
                lo, hi = (float(v.strip().replace("_", "").rstrip("dDmM")) for v in (rule.group(2), rule.group(3)))
            except ValueError:
                continue  # cận là hằng số đặt tên (vd MaxMinutes): để trống, nhập tay nếu cần
            ranges[(cls.group(2), rule.group(1))] = (lo, hi)
    return ranges


def main() -> int:
    check = "--check" in sys.argv
    source = (BE / "SystemConfigDocument.cs").read_text(encoding="utf-8")
    ranges = parse_ranges((BE / "SystemConfigDocumentValidator.cs").read_text(encoding="utf-8"))
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    records = parse_records(source)
    added, new_fields = [], []
    for name, fields in records.items():
        if not (name.endswith("Settings") or name == "SystemConfigDocument"):
            continue
        entry = schema.setdefault(name, {})
        if name not in json.loads(SCHEMA.read_text(encoding="utf-8")):
            added.append(f"kiểu {name}")
        for prop, (ctype, default) in fields.items():
            key = camel(prop)
            if key in entry:
                continue
            kind = SIMPLE.get(ctype)
            spec: dict = {"type": kind or ctype}
            if kind and (value := literal(default or "", kind)) is not None and (kind == "bool" and value or kind != "bool"):
                spec["default"] = value
            if kind in ("int", "long", "double") and (name, prop) in ranges:
                spec["min"], spec["max"] = ranges[(name, prop)]
            entry[key] = spec
            added.append(f"{name}.{key}")
            if name != "SystemConfigDocument":
                new_fields.append(key)
    labels = LABELS.read_text(encoding="utf-8")
    unlabeled = sorted({k for k in new_fields if not re.search(rf"\b{re.escape(k)}\s*:", labels)})
    advanced = re.search(r"advancedGroups[^=]*=\{(.*?)\};", labels, re.S)
    missing_groups = [k for k in schema.get("SystemConfigDocument", {}) if advanced and not re.search(rf"\b{k}\s*:", advanced.group(1)) and k not in ("maintenance", "appVersion", "features", "limits", "sync", "theme", "qrTransfer", "financeMethods")]
    print(f"Chỗ lệch với backend ({len(added)}):" if added else "Schema đã khớp backend.")
    for item in added:
        print("  +", item)
    if unlabeled:
        print("Chưa có nhãn tiếng Việt ở configEditor.ts:", ", ".join(unlabeled))
    if missing_groups:
        print("Chưa có trong advancedGroups:", ", ".join(missing_groups))
    if added and not check:
        SCHEMA.write_text(json.dumps(schema, indent=2, ensure_ascii=False), encoding="utf-8")
        print("Đã ghi", SCHEMA.name)
    return 1 if (added or unlabeled or missing_groups) and check else 0


if __name__ == "__main__":
    sys.exit(main())
