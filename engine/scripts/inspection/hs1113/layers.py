# SPDX-License-Identifier: MIT
"""Translate live survey decisions back to native page addresses and sources."""
from collections import defaultdict
from copy import deepcopy
import gzip
from pathlib import Path

import numpy as np

from gzip_stamp import HS48_OS, pinned
from rebase import compact, digest, ref, unpack, zipped
from supports import pages
from survey import ENGINE, grid_rows, read, tree_rows

ATLAS = Path("content/campus/atlas.json")
PAINT = Path("src/view/roadSurfaces.json")
INDEX = Path("content/authoring/huashan/index.json")


def spans(ids):
    """Compact a set of zero-based ordinals into ordered first/count pairs."""
    v = np.array(sorted(ids), dtype=int)
    if not len(v):
        return []
    return [[int(part[0]), len(part)] for part in np.split(v, 1 + np.flatnonzero(np.diff(v) > 1))]


def expand(parts):
    return {j for start, count in parts for j in range(start, start + count)}


def union(row, name, indices):
    old = expand(row.get(name, []))
    if old & indices:
        raise ValueError("Already withdrawn source triangle")
    row[name] = spans(old | indices)


def page_key(row):
    x, z, kind = row[:3]
    return f"surface.{kind}.{x}.{z}"


def clip_pages(header, body, clips):
    """Keep original quantized bytes for every unaffected page and surviving corner."""
    kept, payload, at = [], [], 0
    for r in header["pages"]:
        size = r[3]
        block = body[at:at + size * 18]
        at += size * 18
        key = page_key(r)
        removed = clips.pop(key, set())
        if removed:
            indices = np.ones(size, dtype=bool)
            indices[sorted(removed)] = False
            if not indices.any():
                continue
            data = np.frombuffer(block, "u1").reshape(18, size)[:, indices].copy(order="C")
            p = data.T.copy().view("<i2").reshape(-1, 3, 3).astype("i4")
            p += [r[0]*3200, 0, r[1]*3200]
            lo = p.min(axis=(0, 1)) // 100
            hi = -((-p).min(axis=(0, 1)) // 100)
            r = r[:3] + [len(p), int(lo[0]), int(lo[2]), int(hi[0]), int(hi[2])]
            block = data.tobytes()
        kept.append(r)
        payload.append(block)
    if clips:
        raise ValueError("Unknown authored page " + repr(list(clips)))
    header["pages"] = kept
    kinds = {row[2] for row in kept}
    header["supports"] = [k for k in header["supports"] if k in kinds]
    if "materials" in header:
        header["materials"] = {k: v for k, v in header["materials"].items() if k in kinds}
    return b"".join(payload) + body[at:]


def active_to_raw(row, raw_ids, hd, preserve):
    """Invert the sitefit remap before appending a base-page retirement.

    SiteFit consumes already-filtered base triangles. If only one child of
    an existing divide is selected, return the other children as fresh floor
    contacts at the exact old centimetre coordinates.
    """
    wanted, total = row
    if hd is None:
        if total != len(raw_ids):
            raise ValueError("Unmapped source page")
        return {raw_ids[j] for j in wanted}, None
    n = hd["faces"]
    if n != len(raw_ids):
        raise ValueError("Stale sitefit physical page")
    if "omit" in hd:
        gone = expand(hd["omit"])
        active = [k for k in range(n) if k not in gone]
        if len(active) != total:
            raise ValueError("Invalid prior building cuts")
        return {raw_ids[k] for k in gone} | {raw_ids[active[k]] for k in wanted}, None
    if "retract" in hd:
        raise ValueError("Retraction requires retaining the original wall columns on " + hd["page"])
    remove = {k for k in wanted if k < n}
    first = n
    retained = []
    for start, src, pieces in hd.get("divide", []):
        count = len(pieces) // 9
        ids = [start, *range(first, first+count-1)]
        first += count - 1
        if set(ids) & wanted:
            remove.add(start)
            chunks = np.asarray(pieces).reshape(-1, 3, 3) / 100.
            preserve.extend(chunks[[i for i, k in enumerate(ids) if k not in wanted]])
        else:
            retained.append((start, src, pieces))
    if first != total:
        raise ValueError("Stale derived floor indices " + hd["page"])
    remap = {}
    for k in range(n):
        if k not in remove:
            remap[k] = len(remap)
    moved = [[remap[k // 9]*9 + k % 9, a, b] for k, a, b in hd.get("move", []) if k // 9 in remap]
    divided = [[remap[k], src, pieces] for k, src, pieces in retained]
    new = {"page": hd["page"], "faces": len(remap)}
    if moved:
        new["move"] = moved
    if divided:
        new["divide"] = divided
    return {raw_ids[k] for k in remove}, new if moved or divided else None


def get_layer(atlas, name):
    path = "campus/" + name + ".bin.gz"
    record = next(r for r in atlas["layers"] if r["path"] == path)
    blob = (ENGINE / "public" / path).read_bytes()
    if record != ref(path, blob):
        raise ValueError("Source digest changed " + path)
    head, payload = unpack(gzip.decompress(blob))
    if head["name"] != name:
        raise ValueError("Unexpected contact identity " + path)
    return head, payload


class Layers:
    def __init__(self, report):
        self.report = report
        self.atlas = read(ENGINE / ATLAS)
        self.layers = {}
        self.original = {}
        self.drops = defaultdict(set)
        self.occupied = defaultdict(set)
        self.clips = defaultdict(dict)
        self.protected = set()
        self.preserved = []
        self.new = defaultdict(list)
        for row in self.atlas["layers"]:
            name = Path(row["path"]).name.split(".")[0]
            head, body = get_layer(self.atlas, name)
            if name in ("hsreal", "hs17", "sitefit"):
                self.layers[name] = (head, body)
                self.original[name] = (deepcopy(head), body)
            placements = list(head.get("placements", []))
            if "renewal" in head:
                placements.append(head["renewal"])
            for placement in placements:
                for r in placement["physical"]:
                    self.drops[r["id"]].update(expand(r["drop"]))
                for r in placement["render"]:
                    key = (r["page"], r["chunk"])
                    self.occupied[key].update(i//3 for i, _, _ in r["lower"])
            for r in head.get("roadbed", {}).get("render", []):
                self.protected.add((r["page"], r["chunk"]))
        self.hs = self.layers["hsreal"][0]
        self.fit = self.layers["sitefit"][0]["fit"]
        self.placement = next(r for r in self.hs["placements"] if r["asset"] == "hsyard")
        self.masks = {(r["page"], r["chunk"]): r for r in self.fit["display"]}
        self.physical_fit = {r["page"]: r for r in self.fit["contact"]}
        self.index = {r["asset"]: r["id"] for r in read(ENGINE / INDEX)["sites"]}

    def cut_wsp(self, asset, key, attrs, ids):
        _, _, page, chunk = key.split(":")
        address = (page, int(chunk))
        record = dict(page=page, chunk=int(chunk), fragment=attrs["fragment"], faces=attrs["size"])
        # A lower or roadbed edit is applied before SiteFit. Use its existing
        # final transform, so two independent placements never claim a face.
        if address in self.masks or address in self.protected or ids & self.occupied[address]:
            if attrs["material"] != 0:
                raise ValueError("Textured face needs independent placement " + key)
            if address not in self.masks:
                self.fit["display"].append(record)
                self.masks[address] = record
            union(self.masks[address], "omit", ids)
            return
        owner = next((p for p in self.hs["placements"] if p["asset"] == asset), None)
        if owner is None:
            owner = dict(site=self.index[asset], asset=asset, sha256=self.hs["models"][asset],
                         grid=[], render=[], physical=[])
            self.hs["placements"].append(owner)
        row = next((r for r in owner["render"] if (r["page"], r["chunk"]) == address), None)
        if row is None:
            row = dict(record, lower=[], drop=[])
            owner["render"].append(row)
        if any(row[k] != v for k, v in record.items()):
            raise ValueError("Source mismatch " + key)
        union(row, "drop", ids)

    def shift_contact(self, p, key, ids, attrs, target, retired):
        """Refit the existing six northern bank pages without changing owner."""
        if target is None:
            return
        y = np.asarray(target, dtype=float)
        if y.shape != p.shape[:2] or np.isinf(y).any():
            raise ValueError("Expected one height per physical vertex: " + key)
        faces, corners = np.nonzero(~np.isnan(y))
        if not len(faces):
            return
        row = self.physical_fit.get(key)
        if (key not in {f"surface.{kind}.{x}.-13" for kind in ("land","retaining")
                        for x in (-35,-34,-33)} or not row or set(row) != {"page","faces","move"}
                or attrs["layer"] != "surface" or row["faces"] != attrs["active"]
                or retired.intersection(map(int, ids[faces]))):
            raise ValueError("Expected a surviving north bank corner in " + key)
        moves = {i: (a,b) for i,a,b in row["move"]}
        current = np.rint(p[faces,corners,1].astype(float)*100).astype(int)
        adjusted = np.rint(y[faces,corners]*100).astype(int)
        if np.max(np.abs(adjusted-current)) > 400 or np.max(np.abs(adjusted)) > 32767:
            raise ValueError("Unexpected north bank shift " + key)
        for face, corner, old, new in zip(ids[faces], corners, current, adjusted):
            k = int(face)*9 + int(corner)*3 + 1
            before, mounted = moves.get(k, (int(old), int(old)))
            if mounted != old:
                raise ValueError("Unexpected bank source " + key)
            if before == new:
                moves.pop(k, None)
            else:
                moves[k] = before, int(new)
        row["move"] = [[k, *moves[k]] for k in sorted(moves)]
        self.report.setdefault("banks", {})[key] = {
            "corners": int((current != adjusted).sum()), "wire": digest(compact(row["move"])),
        }

    def cut_physical(self, key, attrs, ids):
        layer = attrs["layer"]
        if layer in ("hsreal", "hs17", "sitefit"):
            if attrs["size"] != attrs["active"]:
                raise ValueError("Unexpected mounted transformation " + key)
            self.clips[layer][key] = ids
            return
        if layer not in ("surface", "architecture"):
            raise ValueError(f"Keep independent shared layer {layer} at {key}")
        raw_ids = [k for k in range(attrs["size"]) if k not in self.drops[key]]
        fit = self.physical_fit.get(key)
        raw, replacement = active_to_raw((ids, attrs["active"]), raw_ids, fit, self.preserved)
        if fit is not None:
            if replacement:
                fit.clear()
                fit.update(replacement)
            else:
                self.fit["contact"].remove(fit)
        row = next((q for q in self.placement["physical"] if q["id"] == key), None)
        if row is None:
            row = {"id": key, "faces": attrs["size"], "drop": []}
            self.placement["physical"].append(row)
        if row["faces"] != attrs["size"] or raw & self.drops[key]:
            raise ValueError("Stale contact owner " + key)
        union(row, "drop", raw)

    def shift_wsp(self, p, key, ids, attrs, targets, retired):
        """Quantise only the selected Y values after the existing SiteFit.

        The survey sees the mounted destination. A prior change therefore
        keeps its signed source coordinate, including when two adjustments
        exactly cancel. Retired faces have no second owner.
        """
        if targets is None:
            return
        y = np.asarray(targets, dtype=float)
        if y.shape != p.shape[:2] or np.isinf(y).any():
            raise ValueError("Expected one height per WSP vertex: " + key)
        faces, corners = np.nonzero(~np.isnan(y))
        if not len(faces):
            return
        _, _, page, chunk = key.split(":")
        address = (page, int(chunk))
        if attrs["material"] != 0 or retired.intersection(map(int, ids[faces])):
            raise ValueError("Only surviving native colour triangles may be relevelled: " + key)
        oy, q = attrs["oy"], attrs["q"]
        if not (q > 0 and np.isfinite([oy, q]).all()):
            raise ValueError("Unknown WSP height scale " + key)
        mounted = p[faces, corners, 1].astype(float)
        coord = (mounted-oy)/q
        current = np.rint(coord).astype(int)
        adjusted = np.rint((y[faces, corners]-oy)/q).astype(int)
        if (np.max(np.abs(current-coord)) > .01 or np.max(np.abs(adjusted)) > 32767
                or np.max(np.abs(adjusted-current))*q > 4):
            raise ValueError("Unexpected height change in " + key)
        signed = dict(page=page, chunk=int(chunk), fragment=attrs["fragment"], faces=attrs["size"])
        row = self.masks.get(address, signed)
        if any(row[k] != v for k,v in signed.items()):
            raise ValueError("Unexpected native display chunk " + key)
        moves = {i: (a,b) for i,a,b in row.get("move", [])}
        changed = set()
        for face, corner, old, new in zip(ids[faces], corners, current, adjusted):
            if old == new:
                continue
            offset = int(face)*9 + int(corner)*3 + 1
            initial, placed = moves.get(offset, (int(old), int(old)))
            if placed != old:
                raise ValueError("Stale placed vertex " + key + "/" + str(offset))
            if initial == new:
                del moves[offset]
            else:
                moves[offset] = initial, int(new)
            changed.add(int(face))
        if not changed:
            return
        if address not in self.masks:
            self.masks[address] = row
            self.fit["display"].append(row)
        if moves:
            row["move"] = [[i, *moves[i]] for i in sorted(moves)]
        else:
            row.pop("move", None)
        self.report.setdefault("relevel", {})[key] = {
            "faces": len(changed), "corners": int((current != adjusted).sum()),
            "wire": digest(compact(row.get("move", []))),
        }

    def _west_palm(self, terrain, diff):
        """Reuse the existing signed hslane transplant behind the kerb."""
        rows = next(p["trees"] for p in self.hs["placements"] if p["asset"] == "hslane")
        origin = [15976, -110330, -157, -38500, -110326, -248, -38005]
        i = rows.index(origin)
        if (rows[i-1][0] != 12076 or rows[i+1][0] != 16266 or
                any(r[0] == 15976 for r in self.fit["roots"])):
            raise ValueError("Recheck the hslane palm and its grading owner")
        # The original and regraded vertices share the same 2 m grid.
        # Use the actual mounted triangle under this precise transplant,
        # including shoulder changes in the current west recipe.
        x, z = -109878, -37782
        a, b = math_floor_even(x/100), math_floor_even(z/100)
        u, v = (x-100*a)/200, (z-100*b)/200
        def sample(key):
            return terrain[key][1] + diff.get(key, 0)
        d, e, f, g = map(sample, ((a,b), (a+2,b), (a,b+2), (a+2,b+2)))
        h = round(d + (e-d)*u + (f-d)*v + max(0, u+v-1)*(d-e-f+g))
        if h != -243:
            raise ValueError("Recheck the southwest palm terrain: " + str(h))
        row = [*origin[:4], x, h, z]
        rows[i] = row
        self.report["transplants"] = [row]

    def grade(self, edits):
        if not edits:
            return
        terrain = {(x, z): (int(k), round(y*100)) for x, y, z, k in grid_rows()}
        base = {k: (src, dst) for k, src, dst in self.fit["grid"]}
        diff = {}
        for key, y in sorted(edits.items()):
            k, current = terrain[key]
            if current == y:
                continue
            src, dst = base.get(k, (current, current))
            if current != dst:
                raise ValueError(f"Stale grade {key}")
            if y == src:
                del base[k]
            else:
                base[k] = (src, y)
            diff[key] = y - current
            self.report["grade"].append([*key, current, y])
        self.fit["grid"] = [[k, *base[k]] for k in sorted(base)]
        move_palm = "west" in self.report["parts"]
        if move_palm:
            self._west_palm(terrain, diff)
        roots = {i: (a, b) for i, a, b in self.fit["roots"]}
        for x, y, z, i, grade in tree_rows():
            # Its previous road position no longer owns a vertical refit.
            if move_palm and i == 15976:
                continue
            a, b = math_floor_even(x), math_floor_even(z)
            u, v = (x-a)/2, (z-b)/2
            d, e, f, g = [diff.get(key, 0) for key in ((a,b), (a+2,b), (a,b+2), (a+2,b+2))]
            delta = d + (e-d)*u + (f-d)*v + max(0, u+v-1)*(d-e-f+g)
            if abs(delta) < 1e-8:
                continue
            old = round(y*100)
            src, dst = roots.get(i, (old, old))
            new = round(grade*100 + delta)
            if old != dst or abs(grade-y) > .10:
                raise ValueError("Check affected tree root " + str(i))
            if new != old:
                self.report["roots"].append([i, old, new])
                if src == new:
                    del roots[i]
                else:
                    roots[i] = src, new
        self.fit["roots"] = [[i, *roots[i]] for i in sorted(roots)]

    def add_contacts(self, scenes):
        for tag, scene in scenes.items():
            for kind, values in scene.contacts.items():
                if values:
                    self.new[f"hsreal-1113-{tag}-{kind}"].extend(values)
        if self.preserved:
            self.new["hsreal-1113-prior-floor"].extend(self.preserved)
        for key, by_page in self.clips.items():
            header, data = self.layers[key]
            self.layers[key] = (header, clip_pages(header, data, dict(by_page)))
        chunks = []
        for kind, faces in self.new.items():
            p = np.array(faces, dtype=float)
            v = np.rint(p*100).astype("i8")
            cross = np.cross(v[:, 1]-v[:, 0], v[:, 2]-v[:, 0])
            live = np.any(cross != 0, axis=1)
            if kind.endswith("-floor"):
                live &= cross[:, 1] != 0
                reverse = cross[:, 1] < 0
                p[reverse] = p[reverse][:, [0, 2, 1]]
            if not live.any():
                raise ValueError("No physical face survives cm storage for " + kind)
            if kind.endswith("-floor"):
                self.hs["supports"].append(kind)
                self.hs["materials"][kind] = "stone"
            batch = list(pages(p[live], kind))
            count = sum(row[3] for row, _ in batch)
            if count != int(live.sum()):
                raise ValueError("Contact page count mismatch " + kind)
            self.report["contacts"][kind] = {"stored": count, "collapsedAtCentimetres": int((~live).sum())}
            chunks.extend(batch)
        if chunks:
            hs, body = self.layers["hsreal"]
            hs["pages"].extend(row for row, _ in chunks)
            self.layers["hsreal"] = hs, body + b"".join(data for _, data in chunks)

    def storey_changes(self):
        """Pair surveyed source supports with their signed replacement faces.

        Work in each layer's centimetre coordinates. Clipping and splitting
        may change face numbers. Never infer the next floor by proximity.
        """
        from relevel import mapping

        def triangles(layer):
            head, raw = layer
            used, at = {}, 0
            for row in head["pages"]:
                x, z, kind, n = row[:4]
                if kind in head["supports"]:
                    block = np.frombuffer(raw, "u1", n*18, at).reshape(18,n).T.copy()
                    q = block.view("<i2").reshape(n,3,3).astype(np.int64)
                    used[page_key(row)] = q + [3200*x,0,3200*z]
                at += n*18
            if at != len(raw):
                raise ValueError("Unexpected dormitory contact encoding")
            return used

        source = triangles(self.original["hs17"])
        target = triangles(self.layers["hs17"])
        result = {}
        for key, old in source.items():
            removed = self.clips["hs17"].get(key, set())
            keep = np.array([i for i in range(len(old)) if i not in removed], dtype=int)
            if not len(keep):
                continue
            x, z = map(int, key.split(".")[-2:])
            offset = np.array([3200*x, 0, 3200*z])
            before = (old[keep]-offset)*.01+offset*.01
            lifted, rows = mapping(before)
            cm = np.rint(lifted*100).astype(np.int64)
            if not np.array_equal(cm, target[key]):
                raise ValueError("Unpaired replacement storey in " + key)
            prev = old[keep[rows]]

            def area(t):
                return np.cross(t[:,1]-t[:,0], t[:,2]-t[:,0])[:,1]

            # Only the supporting plane matters. A seam cut through the
            # unchanged side of an original flat slab isn't a height edit.
            live = (area(prev) != 0) & (area(cm) != 0)
            live &= ((cm[:,:,1] != prev[:,:,1]).any(1) |
                     ((np.ptp(prev[:,:,1], axis=1) > 0) & (cm != prev).any((1,2))))
            if live.any():
                indices = np.flatnonzero(live)
                result[key] = [[int(keep[rows[i]]), int(i), *prev[i].reshape(-1).tolist()]
                               for i in indices]
        if not result:
            raise ValueError("Missing paired dormitory supports")
        self.report["storeys"] = result

    def save(self, out):
        # Retiring original surface faces also renumbers their surviving
        # vertex offsets. Sign the data actually mounted by the engine.
        for key, bank in self.report.get("banks", {}).items():
            row = self.physical_fit[key]
            if row not in self.fit["contact"] or not row.get("move"):
                raise ValueError("Missing adjusted north bank " + key)
            bank["wire"] = digest(compact(row["move"]))
        changes = {}
        for name, (head, body) in self.layers.items():
            if (head, body) == self.original[name]:
                continue
            path = "campus/" + name + ".bin.gz"
            record = next(q for q in self.atlas["layers"] if q["path"] == path)
            if name == "hs17":
                # The native dormitory serializer uses the level-7 wing profile.
                data = compact(head)
                data += b" "*(-len(data)%4)
                payload = len(data).to_bytes(4, "little")+data+body
                data = pinned(gzip.compress(payload, compresslevel=7, mtime=0))
            else:
                data = pinned(zipped(head, body), HS48_OS)
            out[Path("public") / path] = data
            changes[path] = record["sha256"], digest(data)
            record.update(ref(path, data))
        if changes:
            out[ATLAS] = compact(self.atlas) + b"\n"
            old = data = (ENGINE / PAINT).read_bytes()
            for old_hash, new_hash in changes.values():
                data = data.replace(old_hash.encode(), new_hash.encode())
            if data != old:
                out[PAINT] = data
        self.report["layers"] = changes
        return changes.get("campus/sitefit.bin.gz")


def math_floor_even(number):
    return int(number // 2) * 2
