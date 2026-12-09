// 2027 獨立版 Service Worker v10（與 2026 快取完全隔離｜支援多趟旅程紀錄簿、PDF/HTML 記事匯出、泰日韓港四國切換、匯率換算、自動更新與零延遲音效）
const CACHE_NAME = 'travel-app-2027-v10';
const FONT_CACHE_NAME = 'travel-app-2027-fonts-v10';

const CORE_ASSETS = [
    './',
    './index.html',
    './app.js',
    './manifest-2027.json'
];

const OPTIONAL_OFFLINE_ASSETS = [
    // PWA 桌面圖示與高解析度離線捷運圖
    './icon-192.png',
    './bangkok_mrt_2025.png',
    // 主畫面與開場背景底圖（含雙風格與 4 款主題專屬底圖）
    './背景圖.png',
    './pattern1.png',
    './bg_mag.png',
    './pattern1_mag.png',
    './bg_mag_green.png',
    './pattern1_mag_green.png',
    './bg_mag_milktea.png',
    './pattern1_mag_milktea.png',
    './bg_cute_soda.png',
    './pattern1_cute_soda.png',
    './bg_cute_pudding.png',
    './pattern1_cute_pudding.png',
    // 開場與頁首 Icon（含泰／日／韓／港雙風格國旗圖示與備用無空白檔名）
    './icon.png',
    './icon_mag.png',
    './airplane1.png',
    './airplane1_mag.png',
    './header_left.png',
    './header_left_mag.png',
    './TH flag.png',
    './th_flag.png',
    './th_flag_mag.png',
    './JP flag.png',
    './jp_flag.png',
    './jp_flag_mag.png',
    './KR flag.png',
    './kr_flag.png',
    './kr_flag_mag.png',
    './HK flag.png',
    './hk_flag.png',
    './hk_flag_mag.png',
    // 底部導航 13 頁雙風格 Icon
    './airplane.png',
    './airplane_mag.png',
    './hotel.png',
    './hotel_mag.png',
    './liti.png',
    './liti_mag.png',
    './train.png',
    './train_mag.png',
    './ticket.png',
    './ticket_mag.png',
    './man.png',
    './man_mag.png',
    './shoppingbag.png',
    './shoppingbag_mag.png',
    './note.png',
    './note_mag.png',
    './SOS.png',
    './sos_mag.png',
    './currency.png',
    './currency_mag.png',
    './trips.png',
    './trips_mag.png',
    './settings.png',
    './settings_mag.png',
    // 全部音效檔（離線＋零延遲播放）
    './opening.mp3',
    './bgm.mp3',
    './click.mp3',
    './flights.mp3',
    './hotel.mp3',
    './itinerary.mp3',
    './mrt.mp3',
    './tickets.mp3',
    './translate.mp3',
    './phrases.mp3',
    './shopping.mp3',
    './notes.mp3',
    './emergency.mp3',
    './currency.mp3',
    './trips.mp3',
    './settings.mp3'
];

async function cacheUrlsResilient(cache, urls, forceNetwork) {
    let okCount = 0;
    const seen = new Set();
    const tasks = urls.map(async (rawUrl) => {
        if (!rawUrl || typeof rawUrl !== 'string') return;
        const cleanUrl = rawUrl.trim();
        if (!cleanUrl || seen.has(cleanUrl)) return;
        seen.add(cleanUrl);
        try {
            const target = encodeURI(cleanUrl);
            const req = new Request(target, forceNetwork ? { cache: 'reload' } : {});
            const res = await fetch(req);
            if (res && res.ok) {
                await cache.put(target, res.clone());
                okCount += 1;
            }
        } catch (e) {}
    });
    await Promise.all(tasks);
    return okCount;
}

async function createRangeResponse(cachedRes, rangeHeader) {
    try {
        const buf = await cachedRes.arrayBuffer();
        const total = buf.byteLength;
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader || '');
        if (!match) return cachedRes;
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (isNaN(start) || isNaN(end) || start > end || start >= total) {
            return new Response(null, {
                status: 416,
                headers: { 'Content-Range': `bytes */${total}` }
            });
        }
        const slice = buf.slice(start, end + 1);
        const headers = new Headers(cachedRes.headers);
        headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
        headers.set('Content-Length', String(slice.byteLength));
        headers.set('Accept-Ranges', 'bytes');
        return new Response(slice, {
            status: 206,
            statusText: 'Partial Content',
            headers
        });
    } catch (e) {
        return cachedRes;
    }
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cacheUrlsResilient(cache, CORE_ASSETS.concat(OPTIONAL_OFFLINE_ASSETS), false))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((k) => k.startsWith('travel-app-2027-') && k !== CACHE_NAME && k !== FONT_CACHE_NAME)
                .map((k) => caches.delete(k))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'SKIP_WAITING') {
        self.skipWaiting();
        return;
    }
    if (data.type === 'PRECACHE_ALL') {
        const extraUrls = Array.isArray(data.urls) ? data.urls : [];
        const allUrls = CORE_ASSETS.concat(OPTIONAL_OFFLINE_ASSETS, extraUrls);
        event.waitUntil(
            caches.open(CACHE_NAME).then(async (cache) => {
                const count = await cacheUrlsResilient(cache, allUrls, Boolean(data.force));
                const keys = await cache.keys();
                if (event.ports && event.ports[0]) {
                    event.ports[0].postMessage({ ok: true, fetchedCount: count, totalCached: keys.length });
                }
            }).catch(() => {
                if (event.ports && event.ports[0]) {
                    event.ports[0].postMessage({ ok: false, fetchedCount: 0, totalCached: 0 });
                }
            })
        );
    }
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // 1. Google Fonts：離線快取字體（Stale-While-Revalidate）
    if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
        event.respondWith(
            caches.open(FONT_CACHE_NAME).then(async (cache) => {
                const cached = await cache.match(req);
                const networkPromise = fetch(req).then((res) => {
                    if (res && (res.ok || res.type === 'opaque')) {
                        cache.put(req, res.clone()).catch(() => {});
                    }
                    return res;
                }).catch(() => null);
                return cached || (await networkPromise) || new Response('', { status: 504 });
            })
        );
        return;
    }

    // 嚴格僅攔截目前 2027 資料夾範圍內的資源，絕不干擾同網域其他版本（如 2026 版）或外部匯率／語音服務
    if (url.origin !== self.location.origin) return;
    const scopeUrl = new URL(self.registration.scope);
    if (!url.pathname.startsWith(scopeUrl.pathname)) return;

    // 1.5 自動檢查更新用的查詢請求（帶 _vcheck 參數）：一律直連最新網路，絕不回傳舊快取
    if (url.searchParams.has('_vcheck')) {
        event.respondWith(fetch(req, { cache: 'no-store' }));
        return;
    }

    // 2. HTML 主頁面導航：快取秒開＋背景靜默更新（大幅縮短 Android 原生啟動白底圖示停留時間）
    if (req.mode === 'navigate' || req.destination === 'document' || url.pathname.endsWith('/index.html') || url.pathname === scopeUrl.pathname) {
        event.respondWith(
            caches.open(CACHE_NAME).then(async (cache) => {
                const cached =
                    (await cache.match(req, { ignoreSearch: true })) ||
                    (await cache.match('./index.html')) ||
                    (await cache.match('./'));

                const networkUpdate = fetch(req).then((netRes) => {
                    if (netRes && netRes.ok) {
                        cache.put('./index.html', netRes.clone()).catch(() => {});
                        cache.put('./', netRes.clone()).catch(() => {});
                    }
                    return netRes;
                }).catch(() => null);

                if (cached) {
                    event.waitUntil(networkUpdate);
                    return cached;
                }
                const live = await networkUpdate;
                return live || new Response('離線模式下找不到快取頁面，請先連網開啟一次並點擊「更新最新版並離線保存」。', {
                    status: 503,
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                });
            })
        );
        return;
    }

    // 3. 本地圖片、音效、設定檔：快取優先（離線與弱網秒開，並支援 iOS/Android 音訊 Range 206 請求）
    event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
            const rangeHeader = req.headers.get('range');
            const cached = await cache.match(req, { ignoreSearch: true });
            if (cached) {
                if (!rangeHeader) {
                    fetch(req).then((fresh) => {
                        if (fresh && fresh.ok && fresh.status === 200) {
                            cache.put(req, fresh.clone()).catch(() => {});
                        }
                    }).catch(() => {});
                }
                return rangeHeader ? createRangeResponse(cached.clone(), rangeHeader) : cached;
            }
            try {
                const netRes = await fetch(req);
                if (netRes && netRes.ok && netRes.status === 200) {
                    cache.put(req, netRes.clone()).catch(() => {});
                }
                return netRes;
            } catch (e) {
                return new Response('', { status: 404 });
            }
        })
    );
});
