import 'fake-indexeddb/auto';

process.env.NODE_ENV = 'production';

const REVISION_PARAM = '__WB_REVISION__';

function normalizeRequestUrl(request) {
  const url = typeof request === 'string' ? request : request.url;
  const parsed = new URL(url);
  parsed.searchParams.delete(REVISION_PARAM);
  return parsed.href;
}

export class FakeCache {
  constructor(name) {
    this.name = name;
    this.entries = new Map();
  }

  async match(request, options = {}) {
    const key = normalizeRequestUrl(request);
    const candidates = options.ignoreSearch ? [key, key.split('?')[0]] : [key];
    for (const candidate of candidates) {
      const response = this.entries.get(candidate);
      if (response) return response.clone();
    }
    return undefined;
  }

  async put(request, response) {
    this.entries.set(normalizeRequestUrl(request), response.clone());
  }

  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }

  async delete(request) {
    return this.entries.delete(normalizeRequestUrl(request));
  }
}

export class FakeCacheStorage {
  constructor() {
    this.caches = new Map();
  }

  async open(name) {
    if (!this.caches.has(name)) this.caches.set(name, new FakeCache(name));
    return this.caches.get(name);
  }

  async match(request, options = {}) {
    for (const cache of options.cacheName
      ? [await this.open(options.cacheName)]
      : this.caches.values()) {
      const response = await cache.match(request, options);
      if (response) return response;
    }
    return undefined;
  }

  async keys() {
    return [...this.caches.keys()];
  }

  async delete(name) {
    return this.caches.delete(name);
  }

  async has(name) {
    return this.caches.has(name);
  }

  async entryUrls(name) {
    const cache = this.caches.get(name);
    return cache ? [...cache.entries.keys()] : [];
  }
}

export function installFetchSpy(initialImpl) {
  const calls = [];
  let impl = initialImpl;
  globalThis.fetch = async (...args) => {
    calls.push(args[0] instanceof Request ? args[0].url : args[0]);
    return impl(...args);
  };
  return {
    calls,
    setImpl(nextImpl) {
      impl = nextImpl;
    },
  };
}

export async function createWorkerEnv({
  manifest = [],
  fetchImpl = async (request) =>
    new Response(`contenido de ${typeof request === 'string' ? request : request.url}`, {
      status: 200,
      headers: { 'content-type': 'text/html' },
    }),
} = {}) {
  const listeners = new Map();
  const cacheStorage = new FakeCacheStorage();
  const fetchSpy = installFetchSpy(fetchImpl);

  class ExtendableEvent extends Event {
    constructor(type) {
      super(type);
      this.pending = [];
    }

    waitUntil(promise) {
      this.pending.push(Promise.resolve(promise));
    }
  }

  class FetchEvent extends ExtendableEvent {
    constructor(type, init) {
      super(type);
      this.request = init.request;
    }
  }

  globalThis.ExtendableEvent = ExtendableEvent;
  globalThis.FetchEvent = FetchEvent;
  globalThis.location = new URL('https://expo.test/');
  globalThis.caches = cacheStorage;
  globalThis.self = {
    location: globalThis.location,
    caches: cacheStorage,
    skipWaiting() {},
    clients: { claim() {}, matchAll: async () => [] },
    registration: { showNotification: async () => {} },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
  };

  const moduleUrl = new URL(
    '../../../client/src/modules/cache-rules/registerRoutes.js',
    import.meta.url,
  ).href;
  const { registerCacheRoutes } = await import(moduleUrl);
  registerCacheRoutes(manifest);

  for (const handler of listeners.get('install') || []) {
    const event = new ExtendableEvent('install');
    await handler(event);
    await Promise.all(event.pending);
  }

  async function dispatchFetch(url, options = {}) {
    const request = new Request(url, { method: options.method || 'GET' });
    if (options.mode) Object.defineProperty(request, 'mode', { value: options.mode });
    if (options.destination) {
      Object.defineProperty(request, 'destination', { value: options.destination });
    }

    const event = new FetchEvent('fetch', { request });
    let responsePromise = null;
    event.respondWith = (promise) => {
      responsePromise = promise;
    };

    for (const handler of listeners.get('fetch') || []) {
      await handler(event);
      if (responsePromise) break;
    }

    if (!responsePromise) return null;
    const response = await responsePromise;
    await Promise.all(event.pending);
    return response;
  }

  return { cacheStorage, fetchSpy, dispatchFetch, listeners, worker: globalThis.self };
}
