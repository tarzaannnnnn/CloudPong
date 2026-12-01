import { sanitizeUrl } from './sanitize.js';

function fnvBytes(name) {
  const clean = (name || 'CloudPong').trim().toLowerCase();
  const out = [];
  let h = 0x811c9dc5;
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i < clean.length; i++) {
      h = Math.imul(h ^ (clean.charCodeAt(i) + round * 31), 0x01000193) >>> 0;
    }
    out.push(h & 0xff, (h >>> 8) & 0xff, (h >>> 16) & 0xff);
  }
  return out;
}

export function generatePixelAvatarDataUri(name) {
  const bytes = fnvBytes(name);
  const hue = ((bytes[0] << 8) | bytes[1]) % 360;
  const hue2 = (hue + 40 + (bytes[2] % 50)) % 360;
  const fg = `hsl(${hue}, 78%, 60%)`;
  const accent = `hsl(${hue2}, 82%, 72%)`;
  const bg = '#09090b';

  const rects = [`<rect width="8" height="8" fill="${bg}"/>`];
  for (let row = 0; row < 6; row++) {
    const byteVal = bytes[3 + row];
    for (let col = 0; col < 3; col++) {
      const bitOn = (byteVal >> col) & 1;
      if (!bitOn) continue;
      const isAccent = ((byteVal >> (col + 3)) & 1) === 1;
      const color = isAccent ? accent : fg;
      const xL = 1 + col;
      const xR = 6 - col;
      const y = 1 + row;
      rects.push(`<rect x="${xL}" y="${y}" width="1" height="1" fill="${color}"/>`);
      if (xR !== xL) {
        rects.push(`<rect x="${xR}" y="${y}" width="1" height="1" fill="${color}"/>`);
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="128" height="128" shape-rendering="crispEdges">${rects.join('')}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getAvatarUrl(userOrName) {
  if (!userOrName) return generatePixelAvatarDataUri('CloudPong');
  if (typeof userOrName === 'string') return generatePixelAvatarDataUri(userOrName);

  const candidate = userOrName.profile_picture_url || userOrName.profile_picture || '';
  if (
    candidate &&
    !candidate.includes('default.jpg') &&
    !candidate.includes('default.png') &&
    !candidate.includes('placeholder.svg')
  ) {
    const safe = sanitizeUrl(candidate);
    if (safe) return safe;
  }

  const displayName =
    [userOrName.first_name, userOrName.last_name].filter(Boolean).join(' ').trim() ||
    userOrName.username ||
    'CloudPong';
  return generatePixelAvatarDataUri(displayName);
}
