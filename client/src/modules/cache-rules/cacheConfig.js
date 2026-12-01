// Módulo 4: configuración de cachés de ejecución, independiente de SW_VERSION.
export const CACHE_NAMES = Object.freeze({
  images: 'expostand-images-v1',
  catalog: 'expostand-catalog-v1',
  ranking: 'expostand-ranking-v1',
  navigation: 'expostand-navigation-v1',
});

export const IMAGE_EXPIRATION = Object.freeze({
  maxEntries: 30,
  maxAgeSeconds: 7 * 24 * 60 * 60,
});

export const NETWORK_TIMEOUT_SECONDS = 3;
export const OFFLINE_URL = '/offline.html';
