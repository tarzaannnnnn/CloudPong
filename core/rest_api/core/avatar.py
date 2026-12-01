import hashlib
import html
from urllib.parse import quote


def get_avatar_colors(name: str) -> tuple[str, str]:
    """Deterministically derive two harmonious HSL colors from a user's name."""
    clean = (name or "CloudPong").strip().lower()
    digest = hashlib.sha256(clean.encode("utf-8")).digest()
    hue1 = int.from_bytes(digest[0:2], "big") % 360
    hue2 = (hue1 + 35 + (digest[2] % 45)) % 360
    sat1 = 62 + (digest[3] % 20)
    sat2 = 68 + (digest[4] % 20)
    light1 = 38 + (digest[5] % 14)
    light2 = 24 + (digest[6] % 14)
    return f"hsl({hue1}, {sat1}%, {light1}%)", f"hsl({hue2}, {sat2}%, {light2}%)"


def get_initials(name: str) -> str:
    """Extract 1-2 uppercase initials from a name or username."""
    parts = [p for p in (name or "CP").strip().replace("_", " ").replace("-", " ").split() if p]
    if len(parts) >= 2:
        return (parts[0][0] + parts[1][0]).upper()
    word = parts[0] if parts else "CP"
    return word[:2].upper()


def generate_default_avatar_svg(name: str) -> str:
    """Return a deterministic SVG avatar with gradient colors derived from name."""
    c1, c2 = get_avatar_colors(name)
    initials = html.escape(get_initials(name))
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">'
        "<defs>"
        '<linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">'
        f'<stop offset="0%" stop-color="{c1}"/>'
        f'<stop offset="100%" stop-color="{c2}"/>'
        "</linearGradient>"
        "</defs>"
        '<rect width="128" height="128" rx="64" fill="url(#g)"/>'
        '<circle cx="64" cy="64" r="60" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>'
        f'<text x="64" y="64" dy="0.35em" text-anchor="middle" fill="#ffffff" '
        'font-family="system-ui, -apple-system, sans-serif" font-size="48" font-weight="700" '
        f'letter-spacing="1">{initials}</text>'
        "</svg>"
    )


def generate_default_avatar_data_uri(name: str) -> str:
    """Return a data:image/svg+xml URI for use in serializers when no custom image is set."""
    svg = generate_default_avatar_svg(name)
    return f"data:image/svg+xml;utf8,{quote(svg)}"
