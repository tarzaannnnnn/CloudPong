import hashlib


def get_avatar_colors(name: str) -> tuple[str, str, str]:
    """Deterministically derive background, primary pixel, and accent pixel colors from name."""
    clean = (name or "CloudPong").strip().lower()
    digest = hashlib.sha256(clean.encode("utf-8")).digest()
    hue = int.from_bytes(digest[0:2], "big") % 360
    hue2 = (hue + 40 + (digest[2] % 50)) % 360
    fg = f"hsl({hue}, 78%, 60%)"
    accent = f"hsl({hue2}, 82%, 72%)"
    bg = "#09090b"
    return bg, fg, accent


def generate_default_avatar_svg(name: str) -> str:
    """Return a deterministic 8x8 symmetric pixel-art SVG identicon based on name."""
    clean = (name or "CloudPong").strip().lower()
    digest = hashlib.sha256(clean.encode("utf-8")).digest()
    bg, fg, accent = get_avatar_colors(name)

    rects = [f'<rect width="8" height="8" fill="{bg}"/>']
    # 6x6 centered symmetric pixel grid (with 1px padding border on 8x8 canvas)
    for row in range(6):
        byte_val = digest[3 + row]
        for col in range(3):
            bit_on = (byte_val >> col) & 1
            if not bit_on:
                continue
            is_accent = ((byte_val >> (col + 3)) & 1) == 1
            color = accent if is_accent else fg
            x_left = 1 + col
            x_right = 6 - col
            y = 1 + row
            rects.append(f'<rect x="{x_left}" y="{y}" width="1" height="1" fill="{color}"/>')
            if x_right != x_left:
                rects.append(f'<rect x="{x_right}" y="{y}" width="1" height="1" fill="{color}"/>')

    body = "".join(rects)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="128" height="128" '
        f'shape-rendering="crispEdges">{body}</svg>'
    )


def generate_default_avatar_data_uri(name: str) -> str:
    from urllib.parse import quote
    return f"data:image/svg+xml;utf8,{quote(generate_default_avatar_svg(name))}"
