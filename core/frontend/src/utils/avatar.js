import { sanitizeUrl } from './sanitize.js';

function hashName(name) {
    const clean = (name || 'CloudPong').trim().toLowerCase();
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < clean.length; i++) {
        const ch = clean.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
        h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
    return [h1, h2];
}

export function getInitials(name) {
    const parts = (name || 'CP')
        .trim()
        .replace(/[_-]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return (parts[0] || 'CP').slice(0, 2).toUpperCase();
}

export function generateInitialsSvgDataUri(name) {
    const [h1, h2] = hashName(name);
    const hue1 = h1 % 360;
    const hue2 = (hue1 + 35 + (h2 % 45)) % 360;
    const sat1 = 62 + ((h1 >>> 8) % 20);
    const sat2 = 68 + ((h2 >>> 8) % 20);
    const light1 = 38 + ((h1 >>> 16) % 14);
    const light2 = 24 + ((h2 >>> 16) % 14);
    const c1 = `hsl(${hue1}, ${sat1}%, ${light1}%)`;
    const c2 = `hsl(${hue2}, ${sat2}%, ${light2}%)`;
    const initials = getInitials(name).replace(/[<>&"']/g, '');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="128" height="128" rx="64" fill="url(#g)"/><circle cx="64" cy="64" r="60" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/><text x="64" y="64" dy="0.35em" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="48" font-weight="700" letter-spacing="1">${initials}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getAvatarUrl(userOrName) {
    if (!userOrName) return generateInitialsSvgDataUri('CloudPong');
    if (typeof userOrName === 'string') return generateInitialsSvgDataUri(userOrName);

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
    return generateInitialsSvgDataUri(displayName);
}
