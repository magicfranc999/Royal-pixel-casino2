export type UrlMode = 'dev' | 'pre' | 'custom';

export function getUrlMode(): UrlMode {
  if (typeof window === 'undefined') return 'dev';
  try {
    const saved = localStorage.getItem('royal_pixel_url_mode');
    if (saved === 'dev' || saved === 'pre' || saved === 'custom') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'dev';
}

export function setUrlMode(mode: UrlMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('royal_pixel_url_mode', mode);
  } catch {
    // ignore
  }
}

export function getCustomPublicUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem('royal_pixel_public_url') || '';
  } catch {
    return '';
  }
}

export function saveCustomPublicUrl(customUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (customUrl.trim()) {
      localStorage.setItem('royal_pixel_public_url', customUrl.trim().replace(/\/+$/, ''));
    } else {
      localStorage.removeItem('royal_pixel_public_url');
    }
  } catch {
    // ignore
  }
}

export function getShareBaseUrl(): string {
  if (typeof window === 'undefined') return '';

  const mode = getUrlMode();
  const origin = window.location.origin;
  const pathname = window.location.pathname;

  if (mode === 'custom') {
    const custom = getCustomPublicUrl();
    if (custom && custom.trim().length > 5) {
      return custom.trim().replace(/\/+$/, '');
    }
  }

  if (mode === 'pre') {
    if (origin.includes('ais-dev-')) {
      return `${origin.replace('ais-dev-', 'ais-pre-')}${pathname}`.replace(/\/+$/, '');
    }
    return `${origin}${pathname}`.replace(/\/+$/, '');
  }

  // Default 'dev' mode uses the exact active origin that is currently running and serving requests
  return `${origin}${pathname}`.replace(/\/+$/, '');
}

export function buildRoomInviteUrl(roomCode: string): string {
  const base = getShareBaseUrl();
  return `${base}?mode=play&room=${roomCode.toUpperCase()}`;
}
