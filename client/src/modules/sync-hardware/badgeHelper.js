/**
 * Módulo 6 (Integrante 6) — Badging API.
 * Mantiene el contador de envíos pendientes sobre el icono de la app instalada.
 * En navegadores sin soporte (Safari/Firefox) las funciones degradan de forma segura.
 */

export function isBadgingSupported() {
  return typeof navigator !== 'undefined' && typeof navigator.setAppBadge === 'function';
}

export function getBadgingCapabilities() {
  return {
    supported: isBadgingSupported(),
    canSet: typeof navigator !== 'undefined' && typeof navigator.setAppBadge === 'function',
    canClear: typeof navigator !== 'undefined' && typeof navigator.clearAppBadge === 'function',
  };
}

export async function setAppBadgeCount(count) {
  if (!isBadgingSupported()) return false;

  const total = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;

  try {
    if (total > 0) {
      await navigator.setAppBadge(total);
    } else if (typeof navigator.clearAppBadge === 'function') {
      await navigator.clearAppBadge();
    } else {
      await navigator.setAppBadge(0);
    }
    return true;
  } catch {
    return false;
  }
}

export async function clearAppBadge() {
  if (typeof navigator === 'undefined') return false;

  try {
    if (typeof navigator.clearAppBadge === 'function') {
      await navigator.clearAppBadge();
      return true;
    }
    if (typeof navigator.setAppBadge === 'function') {
      await navigator.setAppBadge(0);
      return true;
    }
  } catch {
    return false;
  }

  return false;
}
