"""Small procedural GLB template for reviewed, approximate supplier buildings.

Photos are review references; no dimensions or facade details are inferred from
pixels. The supplied dimensions are estimates and never presented as surveys.
"""

import json
import struct

GENERATOR_VERSION = "procedural-building-v2"
ACCENTS = {
    "orange": (.95, .34, .04, 1),
    "blue": (.10, .35, .72, 1),
    "green": (.13, .51, .31, 1),
    "red": (.72, .15, .13, 1),
    "neutral": (.48, .49, .50, 1),
}


COLORS = {
    "wall": (0.82, 0.84, 0.85, 1),
    "roof": (0.28, 0.30, 0.32, 1),
    "fascia": (0.06, 0.08, 0.12, 1),
    "orange": (0.95, 0.34, 0.04, 1),
    "glass": (0.13, 0.23, 0.30, 1),
    "frame": (0.12, 0.13, 0.15, 1),
    "concrete": (0.58, 0.59, 0.58, 1),
    "door": (0.63, 0.65, 0.65, 1),
}


def _cube_geometry() -> tuple[bytes, bytes, bytes]:
    # Each face gets its own normal so the box keeps crisp edges.
    faces = [
        ((0, 0, 1), [(-.5, -.5, .5), (.5, -.5, .5), (.5, .5, .5), (-.5, .5, .5)]),
        ((0, 0, -1), [(.5, -.5, -.5), (-.5, -.5, -.5), (-.5, .5, -.5), (.5, .5, -.5)]),
        ((1, 0, 0), [(.5, -.5, .5), (.5, -.5, -.5), (.5, .5, -.5), (.5, .5, .5)]),
        ((-1, 0, 0), [(-.5, -.5, -.5), (-.5, -.5, .5), (-.5, .5, .5), (-.5, .5, -.5)]),
        ((0, 1, 0), [(-.5, .5, .5), (.5, .5, .5), (.5, .5, -.5), (-.5, .5, -.5)]),
        ((0, -1, 0), [(-.5, -.5, -.5), (.5, -.5, -.5), (.5, -.5, .5), (-.5, -.5, .5)]),
    ]
    positions, normals, indices = [], [], []
    for normal, corners in faces:
        base = len(positions) // 3
        for corner in corners:
            positions.extend(corner)
            normals.extend(normal)
        indices.extend((base, base + 1, base + 2, base, base + 2, base + 3))
    return (struct.pack(f"<{len(positions)}f", *positions),
            struct.pack(f"<{len(normals)}f", *normals),
            struct.pack(f"<{len(indices)}H", *indices))


def build_glb(spec: dict) -> bytes:
    width = float(spec["width_m"])
    depth = float(spec["depth_m"])
    height = float(spec["height_m"])
    if not (5 <= width <= 100 and 5 <= depth <= 150 and 3 <= height <= 30):
        raise ValueError("Building dimensions outside supported range")
    accent = ACCENTS[spec["accent"]]
    front_style = spec.get("front_style", "storefront")
    if front_style not in ("storefront", "warehouse"):
        raise ValueError("Unsupported front style")
    ratios = (width / 18, height / 6.5, depth / 24)
    palette = {**COLORS, "orange": accent}
    position, normal, index = _cube_geometry()
    binary = position + normal + index
    views = []
    offset = 0
    for chunk, target in ((position, 34962), (normal, 34962), (index, 34963)):
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(chunk), "target": target})
        offset += len(chunk)
    accessors = [
        {"bufferView": 0, "componentType": 5126, "count": 24, "type": "VEC3", "min": [-.5] * 3, "max": [.5] * 3},
        {"bufferView": 1, "componentType": 5126, "count": 24, "type": "VEC3"},
        {"bufferView": 2, "componentType": 5123, "count": 36, "type": "SCALAR", "min": [0], "max": [23]},
    ]
    materials = [{"name": name, "pbrMetallicRoughness": {
        "baseColorFactor": color, "metallicFactor": 0, "roughnessFactor": .9}}
        for name, color in palette.items()]
    meshes = [{"name": f"box_{name}", "primitives": [{
        "attributes": {"POSITION": 0, "NORMAL": 1}, "indices": 2, "material": i,
        "mode": 4}]} for i, name in enumerate(palette)]
    material_ids = {name: i for i, name in enumerate(palette)}
    nodes = []

    def box(name, material, center, size):
        nodes.append({"name": name, "mesh": material_ids[material],
                      "translation": [v * ratios[i] for i, v in enumerate(center)],
                      "scale": [v * ratios[i] for i, v in enumerate(size)]})

    # Coordinate convention: front +Z, back -Z, right +X. Shape proportions
    # follow the reviewed storefront template, not automatic photo geometry.
    box("foundation", "concrete", (0, .12, 0), (18.5, .24, 24.5))
    box("main_shell", "wall", (0, 3.2, 0), (18, 6.1, 24))
    box("flat_roof", "roof", (0, 6.35, 0), (18.3, .28, 24.3))
    box("front_fascia", "fascia", (0, 5.15, 12.15), (18.2, 2.25, .36))
    box("fascia_orange_rule", "orange", (0, 3.98, 12.36), (18.0, .12, .08))
    for side, x in (("left", -8.42), ("right", 8.42)):
        box(f"{side}_orange_corner", "orange", (x, 2.07, 12.22), (1.12, 4.14, .34))
    if front_style == "storefront":
        box("front_glazing", "glass", (0, 2.12, 12.21), (15.55, 3.6, .15))
        for i in range(8):
            box(f"front_mullion_{i}", "frame", (-7.6 + i * 2.17, 2.12, 12.34), (.10, 3.65, .12))
        box("front_door_header", "frame", (0, 3.92, 12.35), (15.7, .13, .13))
        box("front_door_pair", "frame", (0, 1.62, 12.39), (.12, 2.64, .13))
    else:
        box("front_loading_shutter_left", "door", (-3.75, 2.08, 12.22), (5.3, 3.9, .12))
        box("front_loading_shutter_right", "door", (3.75, 2.08, 12.22), (5.3, 3.9, .12))
        box("front_loading_divider", "frame", (0, 2.08, 12.33), (.16, 4.0, .14))
        box("front_loading_header", "frame", (0, 4.08, 12.33), (13.2, .16, .14))
    for side, x in (("left", -9.1), ("right", 9.1)):
        for i, z in enumerate((6, -1, -8)):
            box(f"{side}_upper_window_{i}", "glass", (x, 4.45, z), (.08, .92, 2.8))
            box(f"{side}_window_frame_{i}", "frame", (x + (.045 if x > 0 else -.045), 4.45, z), (.05, 1.08, 3.02))
    box("rear_service_door", "door", (-4.7, 1.38, -12.13), (1.12, 2.6, .1))
    box("rear_loading_shutter", "door", (2.3, 2.18, -12.15), (4.0, 4.15, .12))
    box("rear_shutter_frame", "frame", (2.3, 4.32, -12.2), (4.2, .13, .13))
    gltf = {
        "asset": {"version": "2.0", "generator": GENERATOR_VERSION},
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
        "meshes": meshes, "materials": materials, "buffers": [{"byteLength": len(binary)}],
        "bufferViews": views, "accessors": accessors,
        "extras": {"representation": "illustrative", "source": "reviewed supplier estimates and private photo references",
                   "dimensions_are_measured": False, "not_a_survey": True},
    }
    encoded = json.dumps(gltf, ensure_ascii=True, separators=(",", ":")).encode("utf-8")
    json_chunk = encoded + b" " * ((-len(encoded)) % 4)
    binary_chunk = binary + b"\0" * ((-len(binary)) % 4)
    total = 12 + 8 + len(json_chunk) + 8 + len(binary_chunk)
    return (struct.pack("<III", 0x46546C67, 2, total)
            + struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
            + struct.pack("<II", len(binary_chunk), 0x004E4942) + binary_chunk)
