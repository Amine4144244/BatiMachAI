"""Small procedural GLB template for reviewed, approximate supplier buildings.

Photos are review references; no dimensions or facade details are inferred from
pixels. The supplied dimensions are estimates and never presented as surveys.
"""

import json
import math
import struct
from io import BytesIO

from PIL import Image, ImageDraw, ImageFont

GENERATOR_VERSION = "procedural-building-v5"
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
    "cladding": (0.55, 0.58, 0.60, 1),
    "cladding_seam": (0.43, 0.46, 0.48, 1),
    "sign": (0.77, 0.76, 0.71, 1),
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


def _warehouse_showroom(box, ratios: tuple[float, float, float]) -> None:
    """Warehouse with a pitched roof, metal facade and recessed glass showroom."""
    box("foundation", "concrete", (0, .12, 0), (18.5, .24, 24.5))
    box("concrete_shell", "concrete", (0, 2.9, 0), (18, 5.5, 24))
    run, rise = 9.15 * ratios[0], .85 * ratios[1]
    slope = math.atan2(rise, run)
    roof_width = math.hypot(run, rise) / ratios[0]
    for side, x, direction in (("left", -4.575, 1), ("right", 4.575, -1)):
        angle = direction * slope
        box(f"{side}_gable_roof_plane", "roof", (x, 6.075, 0),
            (roof_width, .20, 24.3),
            rotation=[0, 0, math.sin(angle / 2), math.cos(angle / 2)])
    box("front_metal_cladding", "cladding", (0, 4.52, 12.14), (18, 2.25, .16))
    box("front_concrete_base", "concrete", (0, 1.56, 12.17), (18, 3.05, .18))
    box("sign_panel", "sign", (0, 5.05, 12.29), (10.5, 1.55, .10))
    box("sign_top_trim", "frame", (0, 5.85, 12.35), (10.7, .06, .09))
    box("entrance_canopy", "roof", (0, 3.38, 12.56), (12.0, .18, 1.0))
    box("glass_showroom", "glass", (0, 1.73, 12.30), (11.7, 2.85, .12))
    for i in range(9):
        x = -5.85 + i * 1.4625
        box(f"showroom_mullion_{i}", "frame", (x, 1.73, 12.38), (.075, 2.88, .08))
    box("showroom_header", "frame", (0, 3.16, 12.38), (11.8, .09, .09))
    box("entrance_door_pair", "frame", (0, 1.42, 12.40), (.09, 2.24, .08))
    box("entrance_door_header", "frame", (0, 2.55, 12.40), (2.85, .08, .08))
    # Vertical seams suggest corrugated sheet without publishing photo pixels.
    for i in range(25):
        x = -8.64 + i * .72
        if abs(x) < 5.5:
            continue  # keep the sign panel visually clean
        box(f"front_cladding_seam_{i}", "cladding_seam", (x, 4.52, 12.25), (.025, 2.24, .035))
    for side, x in (("left", -9.10), ("right", 9.10)):
        box(f"{side}_upper_cladding", "cladding", (x, 4.52, 0), (.16, 2.25, 24))
        for i in range(17):
            box(f"{side}_cladding_seam_{i}", "cladding_seam", (x + (.09 if x > 0 else -.09), 4.52, -11.3 + i * 1.4), (.025, 2.24, .025))
    box("right_rear_loading_shutter", "door", (9.21, 1.65, -8.0), (.10, 3.0, 4.2))
    box("right_rear_loading_header", "frame", (9.27, 3.19, -8.0), (.10, .10, 4.35))


def _add_gable_ends(binary, views, accessors, meshes, material_ids, nodes, ratios) -> bytes:
    positions = struct.pack("<18f",
        -9, 5.65, 12.18, 9, 5.65, 12.18, 0, 6.5, 12.18,
        9, 5.65, -12.18, -9, 5.65, -12.18, 0, 6.5, -12.18)
    normals = struct.pack("<18f", *(0, 0, 1) * 3, *(0, 0, -1) * 3)
    indices = struct.pack("<6H", 0, 1, 2, 3, 4, 5)
    view_start, accessor_start = len(views), len(accessors)
    for chunk, target in ((positions, 34962), (normals, 34962), (indices, 34963)):
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(chunk), "target": target})
        binary += chunk
    accessors.extend([
        {"bufferView": view_start, "componentType": 5126, "count": 6, "type": "VEC3",
         "min": [-9, 5.65, -12.18], "max": [9, 6.5, 12.18]},
        {"bufferView": view_start + 1, "componentType": 5126, "count": 6, "type": "VEC3"},
        {"bufferView": view_start + 2, "componentType": 5123, "count": 6, "type": "SCALAR",
         "min": [0], "max": [5]},
    ])
    meshes.append({"name": "triangular_gable_ends", "primitives": [{
        "attributes": {"POSITION": accessor_start, "NORMAL": accessor_start + 1},
        "indices": accessor_start + 2, "material": material_ids["cladding"], "mode": 4}]})
    nodes.append({"name": "triangular_gable_ends", "mesh": len(meshes) - 1,
                  "scale": list(ratios)})
    return binary


def _sign_image(text: str) -> bytes:
    image = Image.new("RGB", (1024, 256), (197, 194, 181))
    draw = ImageDraw.Draw(image)
    lines = [part.strip() for part in text.split("&", 1)]
    if len(lines) == 2:
        lines[1] = "& " + lines[1]
    else:
        lines = [text]
    slots = [(16, 122)] if len(lines) == 1 else [(4, 104), (130, 96)]
    for line, (top, max_height) in zip(lines, slots):
        size = 100 if len(lines) == 1 else 90
        while size > 20:
            font = ImageFont.load_default(size=size)
            bounds = draw.textbbox((0, 0), line, font=font)
            if bounds[2] - bounds[0] <= 920 and bounds[3] - bounds[1] <= max_height:
                break
            size -= 2
        width = bounds[2] - bounds[0]
        draw.text(((1024 - width) / 2 - bounds[0], top - bounds[1]), line,
                  fill=(37, 37, 37), font=font)
    output = BytesIO()
    image.save(output, format="PNG", optimize=True)
    return output.getvalue()


def build_glb(spec: dict) -> bytes:
    width = float(spec["width_m"])
    depth = float(spec["depth_m"])
    height = float(spec["height_m"])
    if not (5 <= width <= 100 and 5 <= depth <= 150 and 3 <= height <= 30):
        raise ValueError("Building dimensions outside supported range")
    accent = ACCENTS[spec["accent"]]
    front_style = spec.get("front_style", "storefront")
    if front_style not in ("storefront", "warehouse", "warehouse_showroom"):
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

    def box(name, material, center, size, rotation=None):
        node = {"name": name, "mesh": material_ids[material],
                      "translation": [v * ratios[i] for i, v in enumerate(center)],
                      "scale": [v * ratios[i] for i, v in enumerate(size)]}
        if rotation is not None:
            node["rotation"] = rotation
        nodes.append(node)

    if front_style == "warehouse_showroom":
        _warehouse_showroom(box, ratios)
        binary = _add_gable_ends(binary, views, accessors, meshes, material_ids, nodes, ratios)
    else:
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
    sign_text = spec.get("sign_text", "").strip()
    if front_style == "warehouse_showroom" and sign_text:
        # Self-contained texture from user-provided text; source photos stay private.
        sign_view_start, sign_accessor_start = len(views), len(accessors)
        quad_parts = (
            (struct.pack("<12f", -.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0), 34962),
            (struct.pack("<12f", *(0, 0, 1) * 4), 34962),
            (struct.pack("<8f", 0, 1, 1, 1, 1, 0, 0, 0), 34962),
            (struct.pack("<6H", 0, 1, 2, 0, 2, 3), 34963),
        )
        for chunk, target in quad_parts:
            views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(chunk), "target": target})
            binary += chunk
        image_bytes = _sign_image(sign_text)
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(image_bytes)})
        binary += image_bytes + b"\0" * ((-len(image_bytes)) % 4)
        accessors.extend([
            {"bufferView": sign_view_start, "componentType": 5126, "count": 4, "type": "VEC3", "min": [-.5, -.5, 0], "max": [.5, .5, 0]},
            {"bufferView": sign_view_start + 1, "componentType": 5126, "count": 4, "type": "VEC3"},
            {"bufferView": sign_view_start + 2, "componentType": 5126, "count": 4, "type": "VEC2"},
            {"bufferView": sign_view_start + 3, "componentType": 5123, "count": 6, "type": "SCALAR", "min": [0], "max": [3]},
        ])
        materials.append({"name": "sign_text", "pbrMetallicRoughness": {
            "baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": .9},
            "doubleSided": True})
        meshes.append({"name": "sign_text", "primitives": [{"attributes": {
            "POSITION": sign_accessor_start, "NORMAL": sign_accessor_start + 1,
            "TEXCOORD_0": sign_accessor_start + 2}, "indices": sign_accessor_start + 3,
            "material": len(materials) - 1, "mode": 4}]})
        nodes.append({"name": "sign_text", "mesh": len(meshes) - 1,
                      "translation": [0, 5.05 * ratios[1], 12.355 * ratios[2]],
                      "scale": [10.3 * ratios[0], 1.48 * ratios[1], 1]})
    gltf = {
        "asset": {"version": "2.0", "generator": GENERATOR_VERSION},
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
        "meshes": meshes, "materials": materials, "buffers": [{"byteLength": len(binary)}],
        "bufferViews": views, "accessors": accessors,
        "extras": {"representation": "illustrative", "source": "reviewed supplier estimates and private photo references",
                   "dimensions_are_measured": False, "not_a_survey": True},
    }
    if front_style == "warehouse_showroom" and sign_text:
        gltf["images"] = [{"bufferView": sign_view_start + 4, "mimeType": "image/png"}]
        gltf["textures"] = [{"source": 0}]
    encoded = json.dumps(gltf, ensure_ascii=True, separators=(",", ":")).encode("utf-8")
    json_chunk = encoded + b" " * ((-len(encoded)) % 4)
    binary_chunk = binary + b"\0" * ((-len(binary)) % 4)
    total = 12 + 8 + len(json_chunk) + 8 + len(binary_chunk)
    return (struct.pack("<III", 0x46546C67, 2, total)
            + struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
            + struct.pack("<II", len(binary_chunk), 0x004E4942) + binary_chunk)
