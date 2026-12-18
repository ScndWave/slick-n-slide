#!/usr/bin/env python3
"""
Fetch unified Joensuu OpenStreetMap sectors (1800m x 1800m each) centered on
Joensuu Tori (62.6010, 29.7636) into data/sectors/s_<gx>_<gy>.json.

Every sector uses the SAME global meter coordinate system (+X East, +Y South),
so the game seamlessly streams sectors as you drive across all of Joensuu
(Marjala <-> Noljakka <-> Mehtimäki <-> Keskusta <-> Niinivaara <-> Rantakylä <-> Penttilä)!

Also extracts:
- Real OSM maxspeed tags (with Finnish defaults)
- Automatic Finnish traffic signs (Speed Limit, STOP, Yield/Kärkikolmio)
- Centroid-shrunk building footprints (scale 0.66) so streets can be extra wide
  while every building stays in its authentic geographic position!
- Real building height/levels for 3D vector extrusion.
"""

import json
import math
import os
import sys
import time
import urllib.request
import urllib.parse

ORIGIN_LAT = 62.6010
ORIGIN_LON = 29.7636
SECTOR_SIZE = 1800.0  # meters per sector
METERS_PER_DEG_LAT = 111450.0
METERS_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))

BUILDING_SHRINK = 0.66  # Shrinks buildings toward their true center for wider arcade streets!

# Core connected Joensuu sectors (Marjala <-> Noljakka <-> Keskusta <-> Niinivaara <-> Rantakylä <-> Penttilä)
CORE_SECTORS = [
    (0, 0),    # Keskusta, Tori, Ilosaari, Pielisjoki
    (-1, 0),   # Mehtimäki, Linnunlahti
    (-1, -1),  # Kanervala, Noljakka itä
    (-2, -1),  # Noljakka, Marjalantie itä
    (-2, -2),  # Pilkko (Citymarket!), Marjala itä, Onttolantie
    (-3, -2),  # Marjala (Aurinkokatu, ABC, Marjalan kanava)
    (-3, -3),  # Lentoasemantie pohjoinen / Onttola etelä
    (-4, -3),  # Onttola / Lentoasemantie
    (-4, -4),  # Joensuun Lentoasema (Terminaali, portti, asemataso & kiitotie itä)
    (-5, -4),  # Joensuun Lentoasema (Kiitotie länsi)
    (0, -1),   # Siihtala, Mutala länsi
    (1, -1),   # Mutala, Rantakylä länsi
    (2, -1),   # Rantakylä
    (1, 0),    # Niinivaara, Sirkkala, Karsikko
    (0, 1),    # Penttilä, Hukanhauta
]

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

DRIVABLE_HIGHWAYS = {
    "trunk": (14.0, 80, 5),
    "trunk_link": (11.0, 60, 4),
    "primary": (13.0, 60, 4),
    "primary_link": (10.5, 50, 3),
    "secondary": (12.0, 50, 3),
    "secondary_link": (10.0, 50, 2),
    "tertiary": (11.0, 50, 2),
    "tertiary_link": (9.5, 40, 2),
    "residential": (10.0, 40, 1),
    "unclassified": (10.0, 40, 1),
    "living_street": (9.0, 30, 1),
    "service": (8.5, 30, 1),
}


def project(lat, lon):
    x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON
    y = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT
    return round(x, 2), round(y, 2)


def unproject(x, y):
    lat = ORIGIN_LAT - y / METERS_PER_DEG_LAT
    lon = ORIGIN_LON + x / METERS_PER_DEG_LON
    return lat, lon


def sector_bounds(gx, gy):
    half = SECTOR_SIZE * 0.5
    min_x = gx * SECTOR_SIZE - half
    max_x = gx * SECTOR_SIZE + half
    min_y = gy * SECTOR_SIZE - half
    max_y = gy * SECTOR_SIZE + half
    south, west = unproject(min_x, max_y)
    north, east = unproject(max_x, min_y)
    return {
        "minX": round(min_x, 1),
        "maxX": round(max_x, 1),
        "minY": round(min_y, 1),
        "maxY": round(max_y, 1),
        "south": round(south, 5),
        "west": round(west, 5),
        "north": round(north, 5),
        "east": round(east, 5),
    }


def build_query(sb):
    # Tiny overlap margin so roads connect cleanly across sector edges
    pad_lat = 0.0005
    pad_lon = 0.0010
    b = f"{sb['south']-pad_lat:.5f},{sb['west']-pad_lon:.5f},{sb['north']+pad_lat:.5f},{sb['east']+pad_lon:.5f}"
    return f"""
[out:json][timeout:45];
(
  way["highway"~"^(trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|unclassified|living_street|pedestrian|service)$"]({b});
  way["aeroway"~"^(runway|taxiway|apron)$"]({b});
  way["building"]({b});
  way["natural"="water"]({b});
  relation["natural"="water"]({b});
  way["waterway"~"^(riverbank|canal)$"]({b});
  relation["waterway"="riverbank"]({b});
  way["leisure"~"^(park|pitch|playground|garden)$"]({b});
  way["landuse"~"^(grass|forest|meadow|recreation_ground|village_green)$"]({b});
  node["highway"~"^(stop|give_way|traffic_signals)$"]({b});
);
out body;
>;
out skel qt;
"""


def fetch_overpass(query, label):
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    last_err = None
    for attempt in range(2):
        for url in OVERPASS_URLS:
            print(f"[{label}] Querying {url} ...", flush=True)
            req = urllib.request.Request(
                url,
                data=data,
                headers={"User-Agent": "SlickNSlideJoensuu/2.0 (local game dev)"},
            )
            try:
                with urllib.request.urlopen(req, timeout=55) as resp:
                    raw = resp.read().decode("utf-8")
                    parsed = json.loads(raw)
                    print(f"[{label}] OK: {len(parsed.get('elements', []))} elements", flush=True)
                    return parsed
            except Exception as e:
                print(f"[{label}] Err {url}: {e}", file=sys.stderr, flush=True)
                last_err = e
                time.sleep(1.2)
    raise RuntimeError(f"Failed fetching {label}: {last_err}")


def simplify_polyline(pts, tol=1.0):
    if len(pts) <= 2:
        return pts

    def perp_dist(p, a, b):
        dx = b[0] - a[0]
        dy = b[1] - a[1]
        if dx == 0 and dy == 0:
            return math.hypot(p[0] - a[0], p[1] - a[1])
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))

    max_d = -1.0
    idx = 0
    for i in range(1, len(pts) - 1):
        d = perp_dist(pts[i], pts[0], pts[-1])
        if d > max_d:
            max_d = d
            idx = i
    if max_d > tol:
        return simplify_polyline(pts[: idx + 1], tol)[:-1] + simplify_polyline(pts[idx:], tol)
    return [pts[0], pts[-1]]


def polygon_area(pts):
    if len(pts) < 3:
        return 0.0
    area = 0.0
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
    return abs(area) * 0.5


def clip_ring_to_bbox(pts, min_x, max_x, min_y, max_y):
    def clip_edge(poly, inside_fn, intersect_fn):
        if not poly:
            return []
        out = []
        s = poly[-1]
        s_in = inside_fn(s)
        for e in poly:
            e_in = inside_fn(e)
            if e_in:
                if not s_in:
                    out.append(intersect_fn(s, e))
                out.append(e)
            elif s_in:
                out.append(intersect_fn(s, e))
            s, s_in = e, e_in
        return out

    poly = pts
    poly = clip_edge(poly, lambda p: p[0] >= min_x, lambda a, b: [min_x, round(a[1] + (b[1] - a[1]) * (min_x - a[0]) / (b[0] - a[0] + 1e-12), 2)])
    poly = clip_edge(poly, lambda p: p[0] <= max_x, lambda a, b: [max_x, round(a[1] + (b[1] - a[1]) * (max_x - a[0]) / (b[0] - a[0] + 1e-12), 2)])
    poly = clip_edge(poly, lambda p: p[1] >= min_y, lambda a, b: [round(a[0] + (b[0] - a[0]) * (min_y - a[1]) / (b[1] - a[1] + 1e-12), 2), min_y])
    poly = clip_edge(poly, lambda p: p[1] <= max_y, lambda a, b: [round(a[0] + (b[0] - a[0]) * (max_y - a[1]) / (b[1] - a[1] + 1e-12), 2), max_y])
    clean = []
    for p in poly:
        if not clean or abs(p[0] - clean[-1][0]) > 0.4 or abs(p[1] - clean[-1][1]) > 0.4:
            clean.append([round(p[0], 1), round(p[1], 1)])
    return clean


def shrink_polygon(pts, scale):
    if len(pts) < 3:
        return pts
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    return [[round(cx + (p[0] - cx) * scale, 1), round(cy + (p[1] - cy) * scale, 1)] for p in pts]


def assemble_rings(way_node_lists):
    segments = [list(w) for w in way_node_lists if len(w) >= 2]
    rings = []
    while segments:
        curr = segments.pop(0)
        if curr[0] == curr[-1]:
            rings.append(curr)
            continue
        changed = True
        while changed and curr[0] != curr[-1]:
            changed = False
            for i, seg in enumerate(segments):
                if seg[0] == curr[-1]:
                    curr.extend(seg[1:])
                    segments.pop(i)
                    changed = True
                    break
                elif seg[-1] == curr[-1]:
                    curr.extend(reversed(seg[:-1]))
                    segments.pop(i)
                    changed = True
                    break
                elif seg[-1] == curr[0]:
                    curr = seg[:-1] + curr
                    segments.pop(i)
                    changed = True
                    break
                elif seg[0] == curr[0]:
                    curr = list(reversed(seg[1:])) + curr
                    segments.pop(i)
                    changed = True
                    break
        if len(curr) >= 3:
            if curr[0] != curr[-1]:
                curr.append(curr[0])
            rings.append(curr)
    return rings


def parse_maxspeed(tags, default_spd):
    ms = tags.get("maxspeed", "")
    if ms:
        digits = "".join(ch for ch in ms if ch.isdigit())
        if digits:
            val = int(digits)
            if 20 <= val <= 120:
                return val
    return default_spd


def estimate_levels(tags, area):
    if "height" in tags:
        try:
            v = float(tags["height"].replace("m", "").strip().split()[0])
            return max(1, min(10, round(v / 3.4)))
        except ValueError:
            pass
    if "building:levels" in tags:
        try:
            return max(1, min(10, int(float(tags["building:levels"]))))
        except ValueError:
            pass
    bt = tags.get("building", "yes")
    if tags.get("amenity") == "place_of_worship" or bt == "church":
        return 7
    if bt in ("apartments", "hotel", "office", "university"):
        return 5 if area > 400 else 4
    if bt in ("commercial", "retail", "school", "public", "civic"):
        return 3
    if bt in ("garage", "shed", "carport", "outbuilding", "roof"):
        return 1
    if area > 800:
        return 4
    if area > 340:
        return 3
    if area > 130:
        return 2
    return 1


def process_sector(osm_data, gx, gy, sb):
    nodes = {}
    ways = {}
    relations = []
    osm_sign_nodes = []

    for el in osm_data.get("elements", []):
        t = el.get("type")
        if t == "node":
            nodes[el["id"]] = el
            tags = el.get("tags")
            if tags and tags.get("highway") in ("stop", "give_way"):
                osm_sign_nodes.append(el)
        elif t == "way":
            ways[el["id"]] = el
        elif t == "relation":
            relations.append(el)

    def way_to_pts(nids):
        return [project(nodes[nid]["lat"], nodes[nid]["lon"]) for nid in nids if nid in nodes]

    roads = []
    plazas = []
    buildings = []
    waters = []
    canals = []
    parks = []
    signs = []
    relation_way_ids = set()

    pad = 90.0
    c_min_x, c_max_x = sb["minX"] - pad, sb["maxX"] + pad
    c_min_y, c_max_y = sb["minY"] - pad, sb["maxY"] + pad

    for rel in relations:
        tags = rel.get("tags", {})
        is_water = tags.get("natural") == "water" or tags.get("waterway") == "riverbank"
        if not is_water:
            continue
        outer_lists, inner_lists = [], []
        for m in rel.get("members", []):
            if m.get("type") == "way" and m["ref"] in ways:
                relation_way_ids.add(m["ref"])
                nids = ways[m["ref"]].get("nodes", [])
                if m.get("role") == "inner":
                    inner_lists.append(nids)
                else:
                    outer_lists.append(nids)
        inners_pts = []
        for r in assemble_rings(inner_lists):
            pts = clip_ring_to_bbox(simplify_polyline(way_to_pts(r), 1.8), c_min_x, c_max_x, c_min_y, c_max_y)
            if len(pts) >= 3 and polygon_area(pts) > 35:
                inners_pts.append(pts)
        for r in assemble_rings(outer_lists):
            pts = clip_ring_to_bbox(simplify_polyline(way_to_pts(r), 1.8), c_min_x, c_max_x, c_min_y, c_max_y)
            if len(pts) >= 3 and polygon_area(pts) > 50:
                waters.append({"outer": pts, "inners": inners_pts})

    road_way_ids = []
    for wid, w in ways.items():
        tags = w.get("tags", {})
        hw = tags.get("highway")
        nids = w.get("nodes", [])
        if len(nids) < 2:
            continue

        if hw in DRIVABLE_HIGHWAYS:
            if tags.get("access") in ("private", "no"):
                continue
            # Keep service roads only near airport/terminals/parking lots (skip tiny driveways elsewhere)
            if hw == "service" and tags.get("service") in ("driveway", "parking_aisle"):
                continue
            road_way_ids.append(wid)
            continue

        # Airport runways, taxiways & aprons as extra-wide drivable airport tarmac!
        aw = tags.get("aeroway")
        if aw in ("runway", "taxiway"):
            pts = simplify_polyline(way_to_pts(nids), 1.0)
            if len(pts) >= 2:
                roads.append({
                    "pts": pts,
                    "w": 24.0 if aw == "runway" else 13.0,
                    "t": aw,
                    "n": "Joensuun Lentoasema (Kiitotie 10/28)" if aw == "runway" else "Rullaustie (EFJO)",
                    "ms": 120,
                    "br": 0,
                })
            continue
        if aw == "apron" and nids[0] == nids[-1]:
            pts = simplify_polyline(way_to_pts(nids), 1.2)
            if len(pts) >= 4:
                plazas.append({"pts": pts, "apron": True})
            continue

        if hw == "pedestrian":
            pts = simplify_polyline(way_to_pts(nids), 1.2)
            if tags.get("area") == "yes" or nids[0] == nids[-1]:
                if len(pts) >= 4 and polygon_area(pts) > 40:
                    plazas.append({"pts": pts})
            elif len(pts) >= 2:
                plazas.append({"pts": pts, "line": True})
            continue

        if "building" in tags and nids[0] == nids[-1]:
            pts = simplify_polyline(way_to_pts(nids), 0.9)
            area = polygon_area(pts)
            if len(pts) >= 4 and area > 28:
                if pts[0] == pts[-1]:
                    pts = pts[:-1]
                # Keep building inside this sector's primary bounds to avoid duplicates across sectors
                cx = sum(p[0] for p in pts) / len(pts)
                cy = sum(p[1] for p in pts) / len(pts)
                if not (sb["minX"] <= cx < sb["maxX"] and sb["minY"] <= cy < sb["maxY"]):
                    continue
                levels = estimate_levels(tags, area)
                btype = tags.get("building", "yes")
                if tags.get("amenity") == "place_of_worship" or btype == "church":
                    btype = "church"
                elif tags.get("amenity") == "townhall":
                    btype = "landmark"
                # Shrink footprint toward true center so wide roads never collide awkwardly!
                shrunk = shrink_polygon(pts, BUILDING_SHRINK)
                buildings.append({"pts": shrunk, "h": levels, "t": btype})
            continue

        if wid in relation_way_ids:
            continue

        if (tags.get("natural") == "water" or tags.get("waterway") == "riverbank") and nids[0] == nids[-1]:
            pts = clip_ring_to_bbox(simplify_polyline(way_to_pts(nids), 1.8), c_min_x, c_max_x, c_min_y, c_max_y)
            if len(pts) >= 3 and polygon_area(pts) > 50:
                waters.append({"outer": pts, "inners": []})
            continue

        if tags.get("waterway") == "canal" and len(nids) >= 2:
            pts = simplify_polyline(way_to_pts(nids), 1.5)
            if len(pts) >= 2:
                canals.append({"pts": pts, "w": 16.0})
            continue

        if (
            tags.get("leisure") in ("park", "pitch", "playground", "garden")
            or tags.get("landuse") in ("grass", "forest", "meadow", "recreation_ground", "village_green")
        ) and nids[0] == nids[-1]:
            pts = clip_ring_to_bbox(simplify_polyline(way_to_pts(nids), 1.8), c_min_x, c_max_x, c_min_y, c_max_y)
            if len(pts) >= 3 and polygon_area(pts) > 50:
                parks.append({"outer": pts, "inners": []})
            continue

    # Road graph & automatic Finnish traffic sign generation!
    node_way_info = {}  # osm_nid -> list of (prio, maxspeed, wid)
    for wid in road_way_ids:
        w = ways[wid]
        tags = w.get("tags", {})
        hw = tags.get("highway")
        width, def_spd, prio = DRIVABLE_HIGHWAYS[hw]
        spd = parse_maxspeed(tags, def_spd)
        for nid in set(w["nodes"]):
            node_way_info.setdefault(nid, []).append((prio, spd, wid))

    graph_nodes = {}
    graph_node_list = []
    graph_edges = []

    def get_gnode(nid):
        if nid not in graph_nodes:
            n = nodes[nid]
            x, y = project(n["lat"], n["lon"])
            graph_nodes[nid] = len(graph_node_list)
            graph_node_list.append([x, y])
        return graph_nodes[nid]

    seen_sign_spots = []

    def try_add_sign(x, y, kind, val=0, ang=0.0):
        if not (sb["minX"] <= x < sb["maxX"] and sb["minY"] <= y < sb["maxY"]):
            return
        for sx, sy in seen_sign_spots:
            if (sx - x) ** 2 + (sy - y) ** 2 < 28 ** 2:
                return
        seen_sign_spots.append((x, y))
        signs.append({"x": round(x, 1), "y": round(y, 1), "k": kind, "v": val, "a": round(ang, 2)})

    # Explicit OSM stop / give_way nodes
    for sn in osm_sign_nodes:
        sx, sy = project(sn["lat"], sn["lon"])
        k = "stop" if sn["tags"].get("highway") == "stop" else "yield"
        try_add_sign(sx, sy, k, 0, 0)

    for wid in road_way_ids:
        w = ways[wid]
        tags = w.get("tags", {})
        hw = tags.get("highway")
        width, def_spd, prio = DRIVABLE_HIGHWAYS[hw]
        spd = parse_maxspeed(tags, def_spd)
        name = tags.get("name", "")
        is_bridge = (
            tags.get("bridge") in ("yes", "viaduct", "movable")
            or int(tags.get("layer", "0") or "0") > 0
        )

        nids = [nid for nid in w["nodes"] if nid in nodes]
        if len(nids) < 2:
            continue

        full_pts = simplify_polyline(way_to_pts(nids), 0.9)
        roads.append({
            "pts": full_pts,
            "w": width,
            "t": hw,
            "n": name,
            "ms": spd,
            "br": 1 if is_bridge else 0,
        })

        # Split into graph edges
        split_indices = [0]
        for i in range(1, len(nids) - 1):
            if len(node_way_info.get(nids[i], [])) > 1:
                split_indices.append(i)
        split_indices.append(len(nids) - 1)

        for si in range(len(split_indices) - 1):
            i0, i1 = split_indices[si], split_indices[si + 1]
            sub_nids = nids[i0 : i1 + 1]
            if len(sub_nids) < 2:
                continue
            a = get_gnode(sub_nids[0])
            b = get_gnode(sub_nids[-1])
            if a == b and len(sub_nids) <= 2:
                continue
            seg_pts = simplify_polyline(way_to_pts(sub_nids), 1.0)
            length = 0.0
            for k in range(len(seg_pts) - 1):
                length += math.hypot(seg_pts[k + 1][0] - seg_pts[k][0], seg_pts[k + 1][1] - seg_pts[k][1])
            graph_edges.append({
                "a": a,
                "b": b,
                "pts": seg_pts,
                "len": round(length, 1),
                "w": width,
                "n": name,
                "ms": spd,
                "t": hw,
                "br": 1 if is_bridge else 0,
            })

            # Place authentic Finnish roadside Speed Limit & STOP / Yield signs!
            if length >= 55 and not is_bridge:
                p0, p1 = seg_pts[0], seg_pts[1]
                ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
                # Place speed limit sign along right shoulder ~24m into street
                d_along = min(26.0, length * 0.35)
                off_r = 12.5
                sx = p0[0] + math.cos(ang) * d_along - math.sin(ang) * off_r
                sy = p0[1] + math.sin(ang) * d_along + math.cos(ang) * off_r
                try_add_sign(sx, sy, "speed", spd, ang)

            # Minor street joining a higher-priority street -> STOP or Yield sign!
            end_nid = sub_nids[-1]
            end_infos = node_way_info.get(end_nid, [])
            max_prio_here = max((p for p, _, _ in end_infos), default=prio)
            if max_prio_here >= prio + 1 and length >= 22 and not is_bridge:
                p_last = seg_pts[-1]
                p_prev = seg_pts[-2]
                ang = math.atan2(p_last[1] - p_prev[1], p_last[0] - p_prev[0])
                sx = p_last[0] - math.cos(ang) * 14.0 - math.sin(ang) * 11.5
                sy = p_last[1] - math.sin(ang) * 14.0 + math.cos(ang) * 11.5
                sign_kind = "stop" if max_prio_here >= prio + 2 else "yield"
                try_add_sign(sx, sy, sign_kind, 0, ang)

    return {
        "gx": gx,
        "gy": gy,
        "bounds": {
            "minX": sb["minX"],
            "maxX": sb["maxX"],
            "minY": sb["minY"],
            "maxY": sb["maxY"],
        },
        "roads": roads,
        "plazas": plazas,
        "buildings": buildings,
        "waters": waters,
        "canals": canals,
        "parks": parks,
        "signs": signs,
        "graph": {
            "nodes": graph_node_list,
            "edges": graph_edges,
        },
    }


def main():
    out_dir = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "data",
        "sectors",
    )
    os.makedirs(out_dir, exist_ok=True)

    # Optional CLI filter: python3 fetch_joensuu_sectors.py 0,0 -3,-2
    if len(sys.argv) > 1:
        targets = [tuple(int(x) for x in arg.split(",")) for arg in sys.argv[1:]]
    else:
        targets = CORE_SECTORS

    saved = []
    for gx, gy in targets:
        key = f"s_{gx}_{gy}"
        out_path = os.path.join(out_dir, f"{key}.json")
        if os.path.exists(out_path) and os.path.getsize(out_path) > 5000 and "--force" not in sys.argv:
            print(f"[{key}] Already cached ({os.path.getsize(out_path)/1024:.1f} KB), skipping.")
            saved.append([gx, gy])
            continue
        sb = sector_bounds(gx, gy)
        osm = fetch_overpass(build_query(sb), key)
        sec = process_sector(osm, gx, gy, sb)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(sec, f, ensure_ascii=False, separators=(",", ":"))
        kb = os.path.getsize(out_path) / 1024.0
        print(
            f"[{key}] Saved {kb:.1f} KB — {len(sec['roads'])} roads, {len(sec['buildings'])} bldgs, {len(sec['signs'])} signs",
            flush=True,
        )
        saved.append([gx, gy])
        time.sleep(0.8)

    # Scan all existing sector files in data/sectors/ to build manifest.json
    all_sectors = []
    for fn in sorted(os.listdir(out_dir)):
        if fn.startswith("s_") and fn.endswith(".json"):
            parts = fn[2:-5].split("_")
            if len(parts) == 2:
                all_sectors.append([int(parts[0]), int(parts[1])])

    landmarks = [
        {"name": "Joensuun Tori", "lat": 62.6010, "lon": 29.7636, "kind": "plaza"},
        {"name": "Ilosaari", "lat": 62.5992, "lon": 29.7695, "kind": "island"},
        {"name": "Pielisjoki", "lat": 62.6032, "lon": 29.7720, "kind": "river"},
        {"name": "Rautatieasema", "lat": 62.5996, "lon": 29.7768, "kind": "station"},
        {"name": "Mehtimäki", "lat": 62.6032, "lon": 29.7350, "kind": "landmark"},
        {"name": "Noljakka", "lat": 62.6170, "lon": 29.7080, "kind": "plaza"},
        {"name": "Marjala", "lat": 62.6320, "lon": 29.6650, "kind": "plaza"},
        {"name": "Pilkon Citymarket", "lat": 62.6281, "lon": 29.7063, "kind": "plaza"},
        {"name": "ABC Marjala", "lat": 62.6362, "lon": 29.6710, "kind": "landmark"},
        {"name": "Joensuun Lentoasema", "lat": 62.6582, "lon": 29.6225, "kind": "plaza"},
        {"name": "Onttola", "lat": 62.6480, "lon": 29.6400, "kind": "landmark"},
        {"name": "Kanervala", "lat": 62.6140, "lon": 29.7400, "kind": "landmark"},
        {"name": "Siihtala", "lat": 62.6155, "lon": 29.7660, "kind": "landmark"},
        {"name": "Mutala", "lat": 62.6145, "lon": 29.7860, "kind": "landmark"},
        {"name": "Rantakylä", "lat": 62.6200, "lon": 29.8180, "kind": "plaza"},
        {"name": "Niinivaara", "lat": 62.5960, "lon": 29.7950, "kind": "plaza"},
        {"name": "Karsikko", "lat": 62.6030, "lon": 29.8120, "kind": "landmark"},
        {"name": "Penttilä", "lat": 62.5920, "lon": 29.7720, "kind": "plaza"},
    ]
    lm_proj = []
    for lm in landmarks:
        x, y = project(lm["lat"], lm["lon"])
        lm_proj.append({"name": lm["name"], "x": x, "y": y, "kind": lm["kind"]})

    manifest = {
        "city": "Joensuu",
        "origin": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON},
        "sectorSize": SECTOR_SIZE,
        "prebaked": all_sectors,
        "landmarks": lm_proj,
    }
    manifest_path = os.path.join(out_dir, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"Manifest written: {len(all_sectors)} pre-baked Joensuu sectors!")


if __name__ == "__main__":
    main()
