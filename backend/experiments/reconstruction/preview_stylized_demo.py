"""Render a simple inspection preview of the local GLB without modifying source images."""

import json
import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).parent


def preview(glb_path: Path, output_path: Path) -> None:
    blob = glb_path.read_bytes()
    length, kind = struct.unpack_from("<II", blob, 12)
    if blob[:4] != b"glTF" or kind != 0x4E4F534A:
        raise ValueError("Expected a GLB with a JSON first chunk")
    gltf = json.loads(blob[20:20 + length])
    colors = [tuple(round(value * 255) for value in material["pbrMetallicRoughness"]["baseColorFactor"][:3])
              for material in gltf["materials"]]
    camera = (1, .68, 1.25)
    right = (camera[2], 0, -camera[0])
    right_norm = math.hypot(*right[::2])
    right = tuple(value / right_norm for value in right)
    forward_norm = math.sqrt(sum(value * value for value in camera))
    forward = tuple(value / forward_norm for value in camera)
    up = (-forward[1] * right[2], forward[2] * right[0] - forward[0] * right[2], forward[1] * right[0])
    image = Image.new("RGB", (1100, 780), (247, 248, 250))
    draw = ImageDraw.Draw(image)
    faces = []
    quads = [
        ((1, 0, 0), (1, 2, 6, 5), .94),
        ((-1, 0, 0), (0, 4, 7, 3), .80),
        ((0, 1, 0), (3, 7, 6, 2), 1.10),
        ((0, -1, 0), (0, 1, 5, 4), .65),
        ((0, 0, 1), (4, 5, 6, 7), 1.0),
        ((0, 0, -1), (1, 0, 3, 2), .85),
    ]
    for node in gltf["nodes"]:
        cx, cy, cz = node["translation"]
        sx, sy, sz = (value / 2 for value in node["scale"])
        corners = [(cx + dx * sx, cy + dy * sy, cz + dz * sz)
                   for dx, dy, dz in ((-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
                                      (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1))]
        material = gltf["meshes"][node["mesh"]]["primitives"][0]["material"]
        base = colors[material]
        for normal, quad, shade in quads:
            if sum(normal[i] * forward[i] for i in range(3)) <= 0:
                continue
            points = [corners[i] for i in quad]
            depth = sum(sum(point[i] * forward[i] for i in range(3)) for point in points) / 4
            screen = [(550 + 27 * sum(point[i] * right[i] for i in range(3)),
                       520 - 27 * sum(point[i] * up[i] for i in range(3))) for point in points]
            color = tuple(min(255, round(channel * shade)) for channel in base)
            layer = 0 if node["name"] in {"foundation", "main_shell", "flat_roof"} else 1
            faces.append((layer, depth, screen, color))
    for _, _, polygon, color in sorted(faces, key=lambda item: (item[0], item[1])):
        draw.polygon(polygon, fill=color)
        draw.line(polygon + polygon[:1], fill=(72, 76, 82), width=1)
    draw.text((32, 30), "BatiMatch illustrative building | dimensions are not measured", fill=(29, 32, 38))
    draw.text((32, 56), "Local GLB geometry preview; not a photo reconstruction", fill=(95, 100, 107))
    image.save(output_path)


if __name__ == "__main__":
    preview(ROOT / "batimatch-store-demo.glb", ROOT / "batimatch-store-demo-preview.png")
