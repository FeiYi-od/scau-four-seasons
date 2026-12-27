# SPDX-License-Identifier: MIT
"""Compose declarative game packs over a published map or its small check index."""

from __future__ import annotations

from copy import deepcopy
import hashlib
import json
import math
import re


_ID = re.compile(r"[a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*")
_PATH = re.compile(r"(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.json")
_RESERVED = {"player", "world", "navigation.pin"}
_SECTIONS = {"entities": 128, "actions": 32, "rules": 64, "apps": 8, "milestones": 32}
_PHONE_ICONS = "bench compass pin route flag map bookmark bell box ride ball timer hand sun"
_STAMP_ICONS = (_PHONE_ICONS + " medal walk bike bus car garage cart up target ring picture heart check "
                "game camera light moon day evening rain cloud fog")
_RIDES = {"ride", "carrier"}
_ITEMS = {"item", "ball"}
_ITEM_EVENTS = {
    "grip.thrown": {"charge": "ratio"},
    "body.impact": {"speed": "number", "normalSpeed": "number", "energy": "number", "impulse": "number"},
}
_PLACES = {"seat", "anchor", "travel", "zone"} | _RIDES | _ITEMS

# Only first-level scalar data from player facts. A hit position is a vector;
# target and transferred.from are runtime colliders, not stable pack references.
_HAND = {"hand": ("left", "right")}
_FAULTS = ("range", "arrived", "obstructed")
_PLAYER_EVENTS = {
    "tether.fired": {**_HAND, "distance": "number", "ticks": "count"},
    "tether.attached": {**_HAND, "length": "number"},
    "tether.transferred": {**_HAND, "speed": "number"},
    "tether.released": {**_HAND, "speed": "number", "tension": "number",
                        "reason": _FAULTS + ("release", "stowed", "cancelled", "relocated", "travel",
                                             "grip", "transfer", "righting", "handoff", "recovery")},
    "tether.missed": {**_HAND, "reason": _FAULTS + ("no-surface",)},
    "actor.apex": {"height": "signed", "speed": "number"},
    "actor.landed": {"speed": "number", "surface": (
        "solid", "stone", "wood", "metal", "glass", "rubber", "soil", "grass", "cloth")},
    "flight.landed": {"distance": "number", "rise": "number", "seconds": "number",
                      "relays": "count", "paired": "bool"},
}


def _check(ok, message):
    if not ok:
        raise ValueError(message)


def _fields(obj, required, optional=""):
    _check(type(obj) is dict, "应为 JSON 对象")
    missing = set(required.split()) - obj.keys()
    extra = obj.keys() - set((required + " " + optional).split())
    _check(not missing, "缺少字段 " + ", ".join(sorted(missing)))
    _check(not extra, "不支持的字段 " + ", ".join(sorted(map(str, extra))))


def _rows(value, limit, minimum=1):
    _check(type(value) is list and minimum <= len(value) <= limit,
           f"应为含 {minimum}–{limit} 项的数组")
    return value


def _id(value):
    _check(isinstance(value, str) and len(value) <= 100 and _ID.fullmatch(value)
           and not {"__proto__", "constructor", "prototype"}.intersection(value.split(".")),
           "ID 应为最多 100 位的安全英文标识符")
    return value


def _label(value):
    _check(isinstance(value, str) and value == value.strip() and 1 <= len(value) <= 80
           and len(value.encode("utf-16-le", errors="replace")) <= 160
           and all(c.isalnum() or c in " .,-_!?·，。！？、—“”（）" for c in value)
           and not re.search(r"[a-z0-9]\.[a-z]", value, re.I),
           "名称与说明限 1–80 字的普通文本，不能含网址、代码或标记")


def _num(value, low=-100000, high=100000):
    _check(type(value) in (int, float) and low <= value <= high,
           f"需要 {low} 到 {high} 之间的有限数字")
    return value


def _filters(event, fields):
    if "where" not in event:
        return
    where = event["where"]
    _fields(where, "", " ".join(fields))
    _check(where, "where 不可为空")
    for key, value in where.items():
        kind = fields[key]
        if isinstance(kind, tuple):
            _check(value in kind, f"{key} 应为 " + "/".join(kind))
        elif kind == "bool":
            _check(type(value) is bool, f"{key} 应为布尔值")
        else:
            # Numeric comparisons have the same inclusive bounds as kernel.matches.
            bounds = value if type(value) is dict else {"gte": value}
            _fields(bounds, "", "gte lte")
            _check(bounds, f"{key} 需要数值或区间")
            for number in bounds.values():
                _num(number, -100000 if kind == "signed" else 0, 1 if kind == "ratio" else 100000)
                _check(kind != "count" or int(number) == number, f"{key} 需要整数")
            _check(bounds.get("gte", -100000) <= bounds.get("lte", 100000), f"{key} 区间反向")


def _vec(value, low=-100000, high=100000):
    return tuple(_num(x, low, high) for x in _rows(value, 3, 3))


def _icon(value, choices=_PHONE_ICONS):
    _check(value in choices.split(), "不支持的图标")


def _place(e):
    if "seat" in e:
        return "seat"
    if "zone" in e:
        return "zone"
    if "anchor" in e:
        return "travel" if e["anchor"].get("travel") else "anchor"
    if "ride" in e:
        return "carrier" if e["ride"].get("basket") else "ride"
    if "grip" in e:
        body = e.get("body", {})
        return "ball" if body.get("mode") == "dynamic" and body.get("shape") == "ball" else "item"
    return "reserved"


def preview_index(world: dict) -> dict:
    """Extract just the names, capabilities and level box tops needed by --check."""
    try:
        out = {key: world[key] for key in ("schema", "id", "version", "packs")}
        _check(type(out["schema"]) is int and out["schema"] == 1, "地图 schema 必须是 1")
        _id(out["id"])
        _check(isinstance(out["version"], str) and out["version"], "地图缺少版本")
        _check(type(out["packs"]) is list, "地图缺少包列表")
        _check(all(type(world.get(key, [])) is list for key in _SECTIONS)
               and type(world["index"]) is dict and type(world.get("refs", {})) is dict
               and all(type(v) is list for v in world.get("refs", {}).values()),
               "地图内容或引用索引格式不正确")
        names = {_id(pack): {} for pack in out["packs"]}
        _check(len(names) == len(out["packs"]), "地图的包名重复")
        kinds = {e["id"]: _place(e) for e in world["entities"]}
        kinds.update({a["id"]: "action" for a in world["actions"]})
        kinds.update({r["id"]: "reserved" for r in world["rules"]})
        kinds.update({m["id"]: "reserved" for m in world.get("milestones", [])})
        kinds.update({app["id"]: "reserved" for app in world.get("apps", [])})
        _check(kinds.keys() <= world["index"].keys(), "地图 index 不完整")
        files = set()
        for name, location in sorted(world["index"].items()):
            files.add(location["file"])
            kind = kinds.get(name, "reserved")
            names[location["pack"]].setdefault(kind, []).append(name)
        taken = set(world.get("models", {}))
        for rule in world["rules"]:
            taken.add(rule["on"]["type"])
            for effect in rule["do"]:
                if "key" in effect:
                    taken.add(effect["key"])
                if effect["op"] == "signal":
                    taken.add(effect["type"])

        # A content pack cannot supply its own collision survey. Keep horizontal
        # supports from the trusted base, without scenery, meshes or textures.
        tops = []
        for e in world["entities"]:
            b = e.get("body", {})
            if (b.get("mode") == "fixed" and b.get("shape") == "box"
                    and not b.get("rotation") and "seat" not in e):
                w, h, d = b["size"]
                if min(w, d) >= .75:
                    x, y, z = e["p"]
                    tops.append([e["id"], x, y + h / 2, z, w / 2, d / 2, e.get("yaw", 0)])
        # Inspection data comes entirely from the locked base. A contributor
        # may observe an existing basket but cannot declare its own capacity.
        radii = {e["id"]: e["body"]["radius"] for e in world["entities"] if kinds[e["id"]] == "ball"}
        rims = {e["id"]: e["ride"]["basket"]["rim"] for e in world["entities"] if kinds[e["id"]] == "carrier"}
        out["gamekit"] = {"format": 1, "names": names, "tops": sorted(tops), "radii": radii, "rims": rims,
                          "taken": sorted(taken), "files": sorted(files)}
        return deepcopy(out)
    except (TypeError, KeyError, AttributeError, IndexError) as exc:
        raise ValueError("无法从地图提取有效的内容索引") from exc


def _local(x, z, angle):
    c, s = math.cos(angle), math.sin(angle)
    return x * c - z * s, x * s + z * c


def _supported(box, support):
    x, y, z, width, depth, yaw, _ = box
    _, cx, top, cz, hw, hd, angle = support
    if abs(y - top) > .002:
        return False
    u, v = _local(x - cx, z - cz, angle)
    for dx in (-width / 2, width / 2):
        for dz in (-depth / 2, depth / 2):
            a, b = _local(dx, dz, angle - yaw)
            if abs(u + a) > hw or abs(v + b) > hd:
                return False
    return True


def _overlap(a, b, *, tolerance=0):
    """Upright envelopes. Layout is x, bottom, z, width, depth, yaw, height."""
    if min(a[1] + a[6], b[1] + b[6]) - max(a[1], b[1]) <= tolerance:
        return False
    for p, q in ((a, b), (b, a)):
        x, z = _local(p[0] - q[0], p[2] - q[2], p[5])
        c, s = abs(math.cos(p[5] - q[5])), abs(math.sin(p[5] - q[5]))
        if (2 * abs(x) >= p[3] + c * q[3] + s * q[4]
                or 2 * abs(z) >= p[4] + s * q[3] + c * q[4]):
            return False
    return True


def _bench(entity):
    _fields(entity, "id name p body view seat", "yaw")
    x, y, z = _vec(entity["p"])
    yaw = _num(entity.get("yaw", 0), -math.pi, math.pi)
    b, v = entity["body"], entity["view"]
    _fields(b, "mode shape size", "friction")
    _check((b["mode"], b["shape"]) == ("fixed", "box"), "座椅须有固定的 box 碰撞体")
    _num(b.get("friction", .7), 0, 3)
    w, h, d = _vec(b["size"])
    _check(.75 <= w <= 4 and .35 <= h <= .55 and .32 <= d <= .7, "长椅尺寸超出范围")
    _fields(v, "kind", "color")
    _check(v["kind"] == "bench" and re.fullmatch(r"#[0-9a-fA-F]{6}", v.get("color", "#000000")),
           "外观须为 bench，可选颜色格式为 #rrggbb")
    _fields(entity["seat"], "slots")
    places = []
    for slot in _rows(entity["seat"]["slots"], 8):
        _fields(slot, "id at height depth")
        sx, sy, sz = _vec(slot["at"])
        _check(abs(2 * sy - h) < .0001 and sz == 0 and abs(sx) <= w / 2 - .22
               and _num(slot["height"]) == h and _num(slot["depth"]) == d,
               "坐点应在长椅上表面，离两端至少 22 厘米，高度与深度须匹配")
        _check(all(abs(sx - px) >= .46 for px in places), "相邻坐点间距不足 46 厘米")
        places.append(sx)
    # Keep the existing 55 cm clearance across seats of different heights.
    return (x, y - h / 2, z, w, d, yaw, .55)


def _item(entity):
    _fields(entity, "id name p body view grip", "yaw")
    x, y, z = _vec(entity["p"])
    body, view = entity["body"], entity["view"]
    _fields(view, "kind", "color")
    _check(re.fullmatch(r"#[0-9a-fA-F]{6}", view.get("color", "#000000")), "颜色应为 #rrggbb")
    _fields(entity["grip"], "reach")
    if body["shape"] == "ball":
        _fields(body, "mode shape radius mass", "friction restitution surface")
        _check(view["kind"] == "sphere" and "yaw" not in entity, "球需要 sphere 外观，不设 yaw")
        w = h = d = 2 * _num(body["radius"], .07, .16)
        _num(entity["grip"]["reach"], .38, .6)
        yaw = 0
    else:
        _fields(body, "mode shape size mass", "friction restitution surface")
        _check(body["shape"] == "box" and view["kind"] in ("crate", "box"), "箱子需要 box 碰撞体和 crate 或 box 外观")
        w, h, d = _vec(body["size"], .18, .48)
        _check(h <= .4 and d <= .42, "箱子最高 40 厘米、最深 42 厘米")
        _check(view["kind"] != "crate" or w >= .25, "木箱至少宽 25 厘米")
        _num(entity["grip"]["reach"], .45, .65)
        yaw = _num(entity.get("yaw", 0), -math.pi, math.pi)
    _check(body["mode"] == "dynamic", "可拿道具需要 dynamic 碰撞体")
    if "surface" in body:
        _check(body["surface"] in ("rubber", "wood"), "道具材质仅支持 rubber 或 wood")
    _num(body["mass"], .15, 3)
    _num(body.get("friction", .7), .1, 2)
    _num(body.get("restitution", 0), 0, .85)
    return (x, y - h / 2, z, w, d, yaw, h)


def _seat_clearance(box):
    """Include the 1.22 m approach used by the seat check."""
    x, y, z, w, d, yaw, h = box
    extra = max(0, 1.22 - d / 2)
    dx, dz = _local(0, -extra / 2, -yaw)
    return (x + dx, y, z + dz, w, d + extra, yaw, h)


def _obstacles(world):
    """Additional checks at build time. Only the release has the full layout."""
    for e in world["entities"]:
        x, y, z = e["p"]
        if e["id"] == world.get("spawn") or e.get("anchor", {}).get("travel"):
            yield e["id"], (x, y, z, 1, 1, 0, 1.8)
        body = e.get("body")
        if not body:
            continue
        yaw = e.get("yaw", 0)
        if body["shape"] == "ball":
            w = h = d = body["radius"] * 2
        elif body["shape"] == "lathe":
            profile = body["profile"]
            w = d = 2 * max(radius for _, radius in profile)
            h = 2 * max(abs(level) for level, _ in profile)
        else:
            w, h, d = body["size"]
            if body.get("rotation") or e.get("ride", {}).get("parkPitch"):
                # Reserve a conservative envelope around tilted bodies.
                w = h = d = math.hypot(w, h, d)
                yaw = 0
        box = (x, y - h / 2, z, w, d, yaw, h)
        yield e["id"], _seat_clearance(box) if "seat" in e else box


class _Builder:
    def __init__(self, base):
        data = base["gamekit"]
        _check(type(base["schema"]) is int and base["schema"] == 1
               and type(data["format"]) is int and data["format"] == 1
               and type(base["packs"]) is list and sorted(data["names"]) == sorted(base["packs"]),
               "地图索引格式或包清单不一致")
        self.map = base["id"]
        self.base_packs = set(base["packs"])
        self.tops = data["tops"]
        self.radii, self.rims = dict(data.get("radii", {})), data.get("rims", {})
        self.files = {path.casefold() for path in data["files"]}
        self.taken = set(data["taken"]) | _RESERVED | set(base["packs"])
        self.catalog = {name: (owner, kind)
                        for owner, groups in data["names"].items()
                        for kind, names in groups.items() for name in names}
        self.taken.update(self.catalog)
        self.deps, self.index, self.refs = {}, {}, {}
        self.publishers = {}
        self.records = {}
        self.benches = []
        self.items = []
        self.location = ""

    def reserve(self, name):
        _check(_id(name) not in self.taken, f"重复或保留的 ID {name}")
        self.taken.add(name)

    def headers(self, sources):
        packs = {}
        for path in sorted(sources):
            _check(len(path) <= 180 and _PATH.fullmatch(path) and path.casefold() not in self.files,
                   "请使用唯一、仓库内相对的 JSON 文件路径")
            self.location = path
            self.files.add(path.casefold())
            pack = sources[path]
            _fields(pack, "id schema map title entities", "requires apps actions rules milestones")
            _check(type(pack["schema"]) is int and pack["schema"] == 1 and pack["map"] == self.map,
                   f"需要 schema 1，地图 {self.map}")
            _label(pack["title"])
            name = pack["id"]
            _check(name != "campus.convoy", "校园联机玩法保留了 campus.convoy，请为 JSON 包另选 ID")
            self.reserve(name)
            packs[name] = (path, pack)
            for key, limit in _SECTIONS.items():
                _rows(pack.get(key, []), limit, 0)
            _check(any(pack.get(k) for k in _SECTIONS), "包内没有内容")
            deps = [_id(k) for k in _rows(pack.get("requires", []), 64, 0)]
            _check(len(deps) == len(set(deps)), "requires 重复")
            self.deps[name] = set(deps)

        # Only a validated dependency can provide another pack's object.
        waiting = set(packs)
        while waiting:
            ready = set()
            for name in sorted(waiting):
                self.location = packs[name][0]
                missing = self.deps[name] - self.base_packs - packs.keys()
                _check(not missing, "找不到依赖包 " + ", ".join(sorted(missing)))
                if not (self.deps[name] & waiting):
                    ready.add(name)
            _check(ready, "包依赖形成环 " + ", ".join(sorted(waiting)))
            waiting -= ready
        return [packs[name] for name in sorted(packs)]

    def owned(self, name):
        # A pack named "wrist" cannot claim "wrist.left.*" when both exist.
        prefix = self.owner + "."
        _check(_id(name).startswith(prefix), "ID 须以 " + prefix + " 开头")
        for pack in self.base_packs | self.deps.keys():
            if pack.startswith(prefix) and (name == pack or name.startswith(pack + ".")):
                raise ValueError(f"{name} 属于另一个包 {pack}")

    def add(self, name, pointer, kind="reserved"):
        self.location = self.file + "#" + pointer
        self.owned(name)
        self.reserve(name)
        self.catalog[name] = (self.owner, kind)
        self.index[name] = {"file": self.file, "pointer": pointer, "pack": self.owner}
        _check(len(self.index) <= 2048, "新增 ID 超过 2048 个")

    def children(self, parent, pointer, children):
        for i, child in enumerate(children):
            key = _id(child["id"])
            _check("." not in key, "局部 ID 不能含点号")
            self.add(parent + "." + key, pointer + "/" + str(i))

    def register(self, file, pack):
        self.file, self.owner = file, pack["id"]
        for section in _SECTIONS:
            for i, item in enumerate(pack.get(section, [])):
                pointer = f"/{section}/{i}"
                self.location = file + "#" + pointer
                name = item["id"]
                if section == "entities":
                    kind = _place(item)
                    self.add(name, pointer, kind)
                    _label(item["name"])
                    p = _vec(item["p"])
                    if kind == "seat":
                        bench = _bench(item)
                        landing = _seat_clearance(bench)
                        _check(len(self.benches) < 256, "长椅数量超过 256 张")
                        _check(any(self.catalog[s[0]][0] in self.deps[self.owner]
                                   and _supported(landing, s) for s in self.tops),
                               "长椅及前方落脚处未贴合已声明依赖的固定平面，请检查 requires、p 与 yaw")
                        for other, box in self.benches:
                            _check(not _overlap(bench, box), f"长椅与 {other} 重叠")
                        self.benches.append((name, bench))
                        self.children(name, pointer + "/seat/slots", item["seat"]["slots"])
                    elif kind in _ITEMS:
                        box = _item(item)
                        _check(len(self.items) < 16, "新增可拿道具合计超过 16 件")
                        floor = next((s[0] for s in self.tops if self.catalog[s[0]][0] in self.deps[self.owner]
                                      and _supported(box, s)), None)
                        _check(floor, "道具底部未完全贴合已声明依赖的固定平面，请检查 requires、p 和尺寸")
                        self.refs.setdefault(floor, []).append(name)
                        self.items.append((name, box))
                        if kind == "ball":
                            self.radii[name] = item["body"]["radius"]
                    elif kind == "zone":
                        _fields(item, "id name p zone")
                        _fields(item["zone"], "size")
                        _vec(item["zone"]["size"], .1, 50)
                    elif "body" in item:
                        raise ValueError("可拿道具须声明 grip.reach，且不能混用其他实体能力")
                    else:
                        _fields(item, "id name p anchor")
                        _fields(item["anchor"], "target")
                        _check(p != _vec(item["anchor"]["target"]), "地点的观察目标须与位置不同")
                elif section == "rules":
                    self.add(name, pointer, "rule")
                    self.register_rule(item, pointer)
                else:
                    self.add(name, pointer, "action" if section == "actions" else "reserved")
                    if section == "apps":
                        self.children(name, pointer + "/entries", _rows(item["entries"], 32))

    def ref(self, source, target, allowed):
        _id(target)
        _check(target in self.catalog, f"找不到引用 {target}")
        provider, kind = self.catalog[target]
        owner = self.catalog[source][0]
        _check(provider == owner or provider in self.deps[owner], f"requires 缺少 {provider}")
        _check(kind in allowed, f"{target} 不具备所需能力 " + "/".join(sorted(allowed)))
        users = self.refs.setdefault(target, [])
        if source not in users:
            users.append(source)

    def load_pair(self, owner, vehicle, item):
        self.ref(owner, vehicle, {"carrier"})
        self.ref(owner, item, {"ball"})
        radius, rim = self.radii[item], self.rims[vehicle]
        _check(max(rim) >= 2 * radius and min(rim) > 1.55 * radius,
               f"{item} 与 {vehicle} 的筐口尺寸不匹配")

    def listen(self, name, event, *, rule=False):
        typ = _id(event["type"])
        if typ in ("seat.occupied", "seat.vacated"):
            _fields(event, "type where")
            _fields(event["where"], "host")
            self.ref(name, event["where"]["host"], {"seat"})
        elif typ in ("zone.entered", "zone.exited", "zone.settled"):
            _fields(event, "type subject target")
            # World.sensors also tracks movable bodies. Resolve them as
            # dependencies, including props contributed by another pack.
            subject = event["subject"]
            if typ == "zone.settled":
                self.ref(name, subject, _ITEMS)
            elif subject != "player":
                self.ref(name, subject, _ITEMS | _RIDES)
            self.ref(name, event["target"], {"zone"})
        elif typ in ("basket.entered", "basket.left"):
            _fields(event, "type subject target")
            self.load_pair(name, event["subject"], event["target"])
        elif typ in ("vehicle.mounted", "vehicle.dismounted", "vehicle.righted"):
            _fields(event, "type subject target")
            _check(event["subject"] == "player", "车辆仅监听玩家")
            self.ref(name, event["target"], _RIDES)
        elif typ in ("vehicle.summoned", "vehicle.parked"):
            _fields(event, "type subject target")
            _check(event["target"] == "player", "车辆目标应为玩家")
            self.ref(name, event["subject"], _RIDES)
        elif typ in ("grip.taken", "grip.released", "grip.lost"):
            _fields(event, "type subject target")
            _check(event["subject"] == "player", "手持只监听玩家")
            self.ref(name, event["target"], _ITEMS)
        elif typ in _ITEM_EVENTS:
            _fields(event, "type subject", "where")
            self.ref(name, event["subject"], _ITEMS)
            _filters(event, _ITEM_EVENTS[typ])
        elif rule and typ == "activity.completed":
            _fields(event, "type subject")
            self.ref(name, event["subject"], {"action"})
        elif typ in _PLAYER_EVENTS:
            _fields(event, "type subject", "where")
            _check(event["subject"] == "player", "只允许监听 player")
            _filters(event, _PLAYER_EVENTS[typ])
        elif typ.startswith("custom."):
            _fields(event, "type subject", "where")
            _check(event["subject"] == "player", "信号仅支持 player")
            publisher = self.publishers.get(typ)
            _check(publisher, f"没有内容包发布 {typ}")
            _check(self.catalog[publisher][0] != self.owner, "只能订阅其他依赖包发布的信号")
            if "where" in event:
                _fields(event["where"], "rule")
                _check(event["where"]["rule"] == publisher, f"{typ} 来自规则 {publisher}")
            self.ref(name, publisher, {"rule"})
        else:
            raise ValueError("不支持的事件类型")

    def link_milestone(self, item):
        # Use the same event whitelist, cross-pack references and filters as
        # activities. Engine-only proofs and executable expressions stay out.
        _fields(item, "id title group hint on", "goal icon rarity secret art guide")
        if "guide" in item:
            self.ref(item["id"], item["guide"], {"anchor", "travel"})
        for key, size in (("group", 12), ("title", 24), ("hint", 80), ("secret", 80)):
            if key in item:
                _label(item[key])
                _check(len(item[key].encode("utf-16-le", errors="replace")) <= size * 2, f"{key} 最多 {size} 字")
        goal = item.get("goal", 1)
        _check(type(goal) is int and 1 <= goal <= 10000, "足迹目标次数应为 1–10000 的整数")
        _icon(item.get("icon", "medal"), _STAMP_ICONS)
        if "art" in item:
            _icon(item["art"], "badminton lake pavilion golden goal pass")
        _check(item.get("rarity", "normal") in ("normal", "rare", "legendary"), "足迹稀有度无效")
        self.location += "/on"
        self.listen(item["id"], item["on"], rule=True)

    def link_app(self, app):
        _fields(app, "id title description icon entries", "zone")
        _label(app["title"])
        _label(app["description"])
        _icon(app["icon"])
        if "zone" in app:
            self.ref(app["id"], app["zone"], {"zone"})
        commands = {"mark": _PLACES, "travel": {"travel"}, "action": {"action"}}
        for entry in app["entries"]:
            name = app["id"] + "." + entry["id"]
            self.location = self.file + "#" + self.index[name]["pointer"]
            _fields(entry, "id title icon cmd", "description")
            _label(entry["title"])
            if "description" in entry:
                _label(entry["description"])
            _icon(entry["icon"])
            cmd = entry["cmd"]
            _fields(cmd, "type id")
            _check(cmd["type"] in commands, "手机仅支持 mark、travel、action")
            self.ref(name, cmd["id"], commands[cmd["type"]])

    def link_action(self, action):
        _fields(action, "id title description icon steps", "result")
        if "result" in action:
            self.location += "/result"
            result = action["result"]
            _fields(result, "key label unit")
            _label(result["label"])
            _check(len(result["label"].encode("utf-16-le")) <= 28, "成绩标签最多 14 字")
            record = self.records.get(_id(result["key"]))
            _check(record is not None, "找不到记录此成绩的规则")
            writer, units = record
            _check(result["unit"] in units, "成绩单位应为 " + " 或 ".join(units))
            self.ref(action["id"], writer, {"rule"})
            self.location = self.location[:-len("/result")]
        _label(action["title"])
        _label(action["description"])
        _icon(action["icon"], "flag bell box ball ride")
        pointer = self.location
        for i, step in enumerate(_rows(action["steps"], 32)):
            self.location = f"{pointer}/steps/{i}"
            _fields(step, "label on", "guide inside riding holding inBasket")
            if "inside" in step:
                self.ref(action["id"], step["inside"], {"zone"})
            if "riding" in step:
                _check(type(step["riding"]) is bool, "riding 需要布尔值")
            if "holding" in step:
                self.ref(action["id"], step["holding"], _ITEMS)
            if "inBasket" in step:
                load = step["inBasket"]
                _fields(load, "vehicle item")
                self.load_pair(action["id"], load["vehicle"], load["item"])
                _check(step.get("holding") != load["item"], "同一物件不能既在手中又在筐中")
            _label(step["label"])
            self.listen(action["id"], step["on"])
            if "guide" in step:
                self.ref(action["id"], step["guide"], _PLACES)

    def register_rule(self, rule, pointer):
        _fields(rule, "id on do", "cooldown")
        _num(rule.get("cooldown", 0), 0, 3600)
        for i, effect in enumerate(_rows(rule["do"], 8)):
            self.location = f"{self.file}#{pointer}/do/{i}"
            op = effect["op"]
            if op == "notice":
                _fields(effect, "op text")
                _label(effect["text"])
            elif op == "increment":
                _fields(effect, "op key amount")
                key = _id(effect["key"])
                self.owned(key)
                self.reserve(key)
                _num(effect["amount"], 1, 1000)
                self.records[key] = rule["id"], ("count", "points")
            elif op == "measure":
                _fields(effect, "op key field keep")
                key = _id(effect["key"])
                self.owned(key)
                self.reserve(key)
                _check(effect["keep"] in ("max", "min", "last"), "keep 应为 max、min 或 last")
                field, typ = _id(effect["field"]), _id(rule["on"]["type"])
                kind = _PLAYER_EVENTS.get(typ, {}).get(field)
                units = {"distance": "m", "length": "m", "rise": "m", "height": "m",
                         "seconds": "s", "relays": "count", "ticks": "count"}
                _check(kind in ("number", "count", "signed") and field in units,
                       f"无法记录 {typ} 的 {field}")
                self.records[key] = rule["id"], (units[field],)
            elif op == "signal":
                _fields(effect, "op type subject")
                signal = _id(effect["type"])
                _check(effect["subject"] == "player" and signal.startswith("custom." + self.owner + "."),
                       "信号应以 custom.包名. 开头，subject 应为 player")
                self.owned(signal[len("custom."):])
                self.reserve(signal)
                self.publishers[signal] = rule["id"]
            else:
                raise ValueError("规则仅支持 notice、increment、measure、signal")

    def link_rule(self, rule):
        self.location += "/on"
        self.listen(rule["id"], rule["on"], rule=True)

    def validate(self, sources, world=None):
        packs = self.headers(sources)
        # Index every definition before resolving forward or cross-pack links.
        for file, pack in packs:
            self.register(file, pack)
        # Check after registration so a later pack's seats get the same protection.
        if self.items:
            blocked = [(name, _seat_clearance(box)) for name, box in self.benches]
            base = list(_obstacles(world)) if world is not None else []
            for name, box in self.items:
                loc = self.index[name]
                self.location = loc["file"] + "#" + loc["pointer"]
                for other, obstacle in blocked:
                    _check(not _overlap(box, obstacle), f"道具与 {other} 或其落脚区重叠")
                for other, obstacle in base:
                    _check(not _overlap(box, obstacle, tolerance=.002), f"道具占用了底图 {other} 的空间")
                blocked.append((name, box))
        for key, link in (("apps", self.link_app), ("actions", self.link_action), ("rules", self.link_rule),
                          ("milestones", self.link_milestone)):
            for file, pack in packs:
                self.file, self.owner = file, pack["id"]
                for i, item in enumerate(pack.get(key, [])):
                    self.location = f"{file}#/{key}/{i}"
                    link(item)
        return packs


def _digest(domain, base, sources):
    payload = json.dumps([domain, base["id"], base["version"], sources],
                         sort_keys=True, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def compose(world: dict, sources: dict[str, dict]) -> dict:
    """Check, link and append packs. Inputs are never edited or read from disk."""
    _check(type(world) is dict and type(sources) is dict, "地图和包清单必须是对象")
    if not sources:
        return world
    _check(len(sources) <= 32 and all(type(path) is str for path in sources),
           "每次至多组合 32 个 JSON 文件")
    preview = "gamekit" in world
    base = world if preview else preview_index(world)
    builder = None
    try:
        builder = _Builder(base)
        packs = builder.validate(sources, None if preview else world)
    except (AttributeError, KeyError, IndexError, TypeError, ValueError, OverflowError) as exc:
        where = builder.location if builder else "地图索引"
        reason = str(exc) if isinstance(exc, ValueError) else "缺少必需字段或字段类型不正确"
        raise ValueError(f"{where} — {reason}") from exc

    result = deepcopy(world)
    for _, pack in packs:
        result["packs"].append(pack["id"])
        for section in _SECTIONS:
            if pack.get(section):
                result.setdefault(section, []).extend(deepcopy(pack[section]))
    result.setdefault("index", {}).update(builder.index)
    refs = result.setdefault("refs", {})
    for key, users in builder.refs.items():
        refs.setdefault(key, []).extend(users)

    # A changed site must neither restore nor auto-upgrade a different save.
    result["version"] = _digest("gamekit/1/map", base, sources)
    # Footprints are read-only observers stored outside checkpoints. Adding
    # a collection must not strand saves made before it, including other packs.
    simulation = {path: {k: v for k, v in pack.items() if k != "milestones"}
                  for path, pack in sources.items()
                  if any(pack.get(k) for k in _SECTIONS if k != "milestones")}
    if simulation:
        result["compatibility"] = _digest("gamekit/1/save", base, simulation)
        result.pop("upgrades", None)
    return result
