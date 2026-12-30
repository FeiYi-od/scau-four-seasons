# SPDX-License-Identifier: GPL-3.0-only
"""Fit the lawn newly exposed when removing the LS-013 and QN-006 shells.

The source addresses are the intersections of the twelve paired-release
witnesses with live stone and upward grass. Recompute with the half-mm
corners from an unseated capture. Keep each old pad, step and tree in place.
"""
import numpy as np

from parcel_lawns import _ids, _stamp, _stone, _up
from west_walks import need, ticks

# WSP address, parent pavement faces, parent soil faces, signature, copies.
BEDS = (
    (('63af8dde86fdf726', 5, 0, 4354), [294, 296, 305, 315, 318],
     [854, 856, 857, 858, 859, 860, 861, 862, 863, 864, 865, 866, 867, 868, 869, 870, 871, 872, 873,
      874, 1017, 1019, 1020, 1021, 1022, 1023, 1024, 1025, 1026, 1027, 1028, 1030, 1049, 1050, 1051,
      1052, 1053, 1054, 1055, 1056, 1057, 1058, 1059, 1060, 1061, 1062, 1063, 1064, 1065, 1066,
      1067, 1070, 1073, 1074, 1075, 1076, 1077, 1078, 1079, 1080, 1081, 1082, 1083, 1084, 1085,
      1086, 1087, 1088, 1089, 1090, 1091, 1092, 1093, 1094, 1095, 1096, 1097, 1107, 1108, 1110,
      1111, 1112, 1113, 1114, 1115, 1116, 1117, 1118, 1119, 1120, 1121, 1122, 1123, 1124, 1125,
      1126, 1127, 1128, 1134, 1136, 1137, 1138, 1139, 1140, 1141, 1142, 1143, 1144, 1145, 1146,
      1147, 1148, 1149, 1150, 1151, 1152, 1153, 1154, 1155, 1156, 1157, 1158, 1159, 1160, 1161,
      1162, 1163, 1164, 1165, 1166, 1167, 1168, 1169, 1170, 1171, 1172, 1173, 1174, 1175, 1176,
      1177, 1178, 1179, 1185, 1204, 1211, 1233, 1240, 1378, 1379, 1380, 1381, 1382, 1383, 1384,
      1385, 1386, 1387, 1388, 1402, 1403, 1404, 1405, 1406, 1407, 1419, 1420, 1421, 1422, 1423,
      1424, 1425, 1426, 1427, 1428, 1429, 1430, 1431, 1432, 1433, 1434, 1435, 1437, 1452, 1453,
      1454, 1455, 1456, 1457, 1458, 1459, 1460, 1465, 1466, 1865, 1867, 1868, 1869, 1870, 1871,
      1872, 1873, 1874, 1875, 1876, 1877, 1878, 1879, 1880, 1886, 1888, 1889, 1890, 1891, 1892,
      1893, 1894, 1895, 1896, 1897, 1898, 1899, 1900, 1901, 1902, 1903, 1904, 1905, 1906],
     'a12ca64c5ed80009387d37a14c51fe9ff9ac6a83d33005d9f660a8fdc8f7deae', 625),
    (('63af8dde86fdf726', 3, 0, 2637), [292, 294, 296, 299, 304],
     [853, 854, 855, 856, 857, 859, 862, 868, 869, 870, 873, 875, 1034, 1037, 1040, 1043, 1046,
      1049, 1061, 1062, 1063, 1064, 1065, 1066, 1067, 1068, 1070, 1072, 1073, 1074, 1075, 1076,
      1077, 1078, 1079, 1080, 1081, 1082, 1083, 1084, 1085, 1086, 1087, 1088, 1089, 1090, 1091,
      1093, 1095, 1096, 1212, 1233, 1234, 1235, 1236, 1237, 1238, 1239],
     'c9b86a5dd1e33177362c54b52315dc85cce0f5facdf62a3c73dc8de83cdd3d70', 190),
    (('73e8664357098cde', 10, 0, 7896), [174, 175, 178, 179],
     [699, 711, 712, 713, 740, 756, 757, 758, 783, 799, 800, 843, 866, 882, 883, 1001, 1020, 1036,
      1038, 1039, 1060, 1072, 1074, 1075, 1098, 1110, 1112, 1113, 1133, 1429, 1430, 1431, 1451,
      1463, 1464],
     '6ce64f383b4875c3a63e90b44520a42548a862d6b3cf6d53a437d32d89f2c38c', 150),
    (('ee361a7a7d8d44b5', 7, 0, 1415), [414],
     [968, 1304, 1305, 1306],
     '17efed738b49a43878b81cf3cc18f42d681a88f1778b97579e06ee5a0731bba6', 6),
)


def append(scene, result, packet, sweep):
    if "campus/five.bin.gz" not in {row["path"] for row in scene.meta["layers"]}:
        return
    changes, fans = {}, {}
    occupied = {(row["page"], row["chunk"]) for row in result["rows"]}
    for key, surface, soil, expected, copies in BEDS:
        need(key[:2] not in occupied, "Duplicate paving owner")
        stone = _ids(scene, key, surface)
        # The southern path crosses from a different WSP page and band.
        # Solve its walk faces and the local pad together, keeping both
        # source heights fixed even where the two overlap.
        if key == ("63af8dde86fdf726", 5, 0, 4354):
            walk = _ids(scene, ("f833b550e06de966", 19, 1, 759), [3, 5, 12, 13])
            stone = np.concatenate((stone, walk))
        turf = _ids(scene, key, soil)
        # Stop at the stone side of the original blended edge.
        deck = np.array([t for i in stone for t in _stone(ticks(scene.v["p"][i]), scene.colours[i])]) / 2000
        raw = ticks(scene.v["p"][turf])
        need(np.all(_up(deck) > 0) and np.all(_up(raw) > 0), "Reversed paving or lawn")
        fitted = ticks(sweep(deck, raw / 2000, {tuple(v): .18 for v in raw.reshape(-1, 3)}))
        targets = {tuple(a): int(b[1]) for a, b in zip(raw.reshape(-1, 3), fitted.reshape(-1, 3), strict=True)
                   if a[1] != b[1]}
        block = _ids(scene, key)
        edits = {int(block[i // 3] * 3 + i % 3): targets[tuple(q)]
                 for i, q in enumerate(ticks(scene.v["p"][block]).reshape(-1, 3)) if tuple(q) in targets}
        moved = {k // 3 for k in edits}
        scope = moved | set(stone) | set(turf)
        need(len(edits) == copies and _stamp(scene, scope) == expected and
             all(scene.order[i] == scene.v["face"][i] for i in scope) and
             all(bytes(scene.v["ink"][i]) == bytes.fromhex("99b76104") for i in moved | set(turf)),
             "Changed relief, walk or lawn at " + str(key))
        changes.update(edits)

    # At the back of QN-006 a sloped pad crosses the 2 mm lawn lattice.
    # Seat both copies of its shared corner under the same existing stone.
    key = ("ee361a7a7d8d44b5", 7, 0, 1415)
    controls = _ids(scene, key, [39, 681, 1532, 1533])
    need(_stamp(scene, controls) == "4a2d954f6b86521a6f7460ec531be7f70351007472f6fd9943c97803c368bcb5",
         "Changed QN-006 return edge")
    for i, k in zip(controls[2:], (2, 1), strict=True):
        triangle = ticks(scene.v["p"][i])
        need(all(3 * i + j not in changes for j in range(3)) and
             np.array_equal(triangle[k], [1834568, -34872, -794000]), "Conflicting QN-006 corner")
        triangle[k, 0] += 4
        need(_up(triangle[None])[0] > 0, "Reversed lawn edge")
        fans[int(i)] = triangle[None]
    result["rows"].extend(packet(scene, changes, fans)["rows"])
