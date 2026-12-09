    // --- 2027 獨立 LocalStorage Key（避免與 2026 資料衝突） ---
    const STORAGE_KEY = 'TravelApp_2027_V1';
    const LAST_STYLE_STORAGE_KEY = 'TravelApp_2027_LastStyle';
    const LAST_STYLE_IDB_KEY = '__LAST_STYLE_SETTINGS__';

    // --- 高解析度素材（捷運圖＋各主題／風格背景圖）專用離線儲存 (IndexedDB + LocalStorage 智慧雙層) ---
    const MRT_IDB_NAME = 'TravelApp_2027_HDAssets';
    const MRT_IDB_STORE = 'assets';
    const MRT_IDB_KEY = 'mrtImage';
    const MRT_IDB_MARKER = '__IDB_MRT__';
    const IDB_ASSET_PREFIX = '__IDB_ASSET__:';
    const TRIP_IDB_PREFIX = 'trip_snapshot:';
    const TRIP_LS_FALLBACK_KEY = 'TravelApp_2027_TripFallback';
    let hdMrtImageCache = '';
    let hdMrtNaturalMeta = { width: 0, height: 0 };
    const hdAssetCache = {};

    function openHdAssetDB() {
        return new Promise((resolve, reject) => {
            if (!('indexedDB' in window)) { reject(new Error('No IndexedDB')); return; }
            const req = indexedDB.open(MRT_IDB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(MRT_IDB_STORE)) db.createObjectStore(MRT_IDB_STORE);
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    function saveHdAssetToIDB(assetKey, dataUrl) {
        return openHdAssetDB().then(db => new Promise((resolve, reject) => {
            const tx = db.transaction(MRT_IDB_STORE, 'readwrite');
            tx.objectStore(MRT_IDB_STORE).put(dataUrl, assetKey);
            tx.oncomplete = () => { db.close(); resolve(true); };
            tx.onerror = () => { db.close(); reject(tx.error); };
        }));
    }

    function deleteHdAssetFromIDB(assetKey) {
        if (assetKey && Object.prototype.hasOwnProperty.call(hdAssetCache, assetKey)) {
            delete hdAssetCache[assetKey];
        }
        return openHdAssetDB().then(db => new Promise((resolve) => {
            const tx = db.transaction(MRT_IDB_STORE, 'readwrite');
            tx.objectStore(MRT_IDB_STORE).delete(assetKey);
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onerror = () => { db.close(); resolve(); };
        })).catch(() => {});
    }

    function clearAllHdAssetsFromIDB() {
        Object.keys(hdAssetCache).forEach(k => delete hdAssetCache[k]);
        hdMrtImageCache = '';
        return openHdAssetDB().then(db => new Promise((resolve) => {
            const tx = db.transaction(MRT_IDB_STORE, 'readwrite');
            tx.objectStore(MRT_IDB_STORE).clear();
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onerror = () => { db.close(); resolve(); };
        })).catch(() => {});
    }


    function saveTripSnapshotToIDB(tripId, snapshotObj) {
        const key = TRIP_IDB_PREFIX + tripId;
        return saveHdAssetToIDB(key, snapshotObj).catch(() => {
            try {
                const map = JSON.parse(localStorage.getItem(TRIP_LS_FALLBACK_KEY) || '{}');
                map[tripId] = snapshotObj;
                localStorage.setItem(TRIP_LS_FALLBACK_KEY, JSON.stringify(map));
                return true;
            } catch (e) {
                return false;
            }
        });
    }

    function loadTripSnapshotFromIDB(tripId) {
        const key = TRIP_IDB_PREFIX + tripId;
        return openHdAssetDB().then(db => new Promise((resolve) => {
            const tx = db.transaction(MRT_IDB_STORE, 'readonly');
            const req = tx.objectStore(MRT_IDB_STORE).get(key);
            req.onsuccess = () => { db.close(); resolve(req.result || null); };
            req.onerror = () => { db.close(); resolve(null); };
        })).catch(() => null).then(res => {
            if (res) return res;
            try {
                const map = JSON.parse(localStorage.getItem(TRIP_LS_FALLBACK_KEY) || '{}');
                return map[tripId] || null;
            } catch (e) {
                return null;
            }
        });
    }

    function deleteTripSnapshotFromIDB(tripId) {
        try {
            const map = JSON.parse(localStorage.getItem(TRIP_LS_FALLBACK_KEY) || '{}');
            if (map[tripId]) {
                delete map[tripId];
                localStorage.setItem(TRIP_LS_FALLBACK_KEY, JSON.stringify(map));
            }
        } catch (e) {}
        return deleteHdAssetFromIDB(TRIP_IDB_PREFIX + tripId);
    }

    function clearImageHdAssetsOnlyFromIDB() {
        Object.keys(hdAssetCache).forEach(k => delete hdAssetCache[k]);
        hdMrtImageCache = '';
        return openHdAssetDB().then(db => new Promise((resolve) => {
            const tx = db.transaction(MRT_IDB_STORE, 'readwrite');
            const store = tx.objectStore(MRT_IDB_STORE);
            const req = store.openCursor();
            req.onsuccess = (e) => {
                const cursor = e.target.result;
                if (cursor) {
                    if (!String(cursor.key).startsWith(TRIP_IDB_PREFIX) && cursor.key !== LAST_STYLE_IDB_KEY) {
                        cursor.delete();
                    }
                    cursor.continue();
                }
            };
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onerror = () => { db.close(); resolve(); };
        })).catch(() => {});
    }

    function loadAllHdAssetsFromIDB() {
        return openHdAssetDB().then(db => new Promise((resolve) => {
            const result = {};
            const tx = db.transaction(MRT_IDB_STORE, 'readonly');
            const req = tx.objectStore(MRT_IDB_STORE).openCursor();
            req.onsuccess = (e) => {
                const cursor = e.target.result;
                if (cursor) {
                    result[cursor.key] = cursor.value;
                    cursor.continue();
                } else {
                    db.close();
                    resolve(result);
                }
            };
            req.onerror = () => { db.close(); resolve(result); };
        })).catch(() => ({}));
    }

    function saveHdMrtToIDB(dataUrl) {
        hdAssetCache[MRT_IDB_KEY] = dataUrl;
        return saveHdAssetToIDB(MRT_IDB_KEY, dataUrl);
    }

    function loadHdMrtFromIDB() {
        return openHdAssetDB().then(db => new Promise((resolve, reject) => {
            const tx = db.transaction(MRT_IDB_STORE, 'readonly');
            const req = tx.objectStore(MRT_IDB_STORE).get(MRT_IDB_KEY);
            req.onsuccess = () => { db.close(); resolve(req.result || ''); };
            req.onerror = () => { db.close(); reject(req.error); };
        })).catch(() => '');
    }

    function deleteHdMrtFromIDB() {
        hdMrtImageCache = '';
        return deleteHdAssetFromIDB(MRT_IDB_KEY);
    }

    function isIdbAssetRef(val) {
        const s = safeStr(val).trim();
        return s === MRT_IDB_MARKER || s.startsWith(IDB_ASSET_PREFIX);
    }

    function isUploadedImageRef(val) {
        const s = safeStr(val).trim();
        return s.startsWith('data:image/') || isIdbAssetRef(s);
    }

    function resolveAssetValue(val) {
        const s = safeStr(val).trim();
        if (!s) return '';
        if (s === MRT_IDB_MARKER) return hdMrtImageCache || hdAssetCache[MRT_IDB_KEY] || '';
        if (s.startsWith(IDB_ASSET_PREFIX)) {
            const k = s.slice(IDB_ASSET_PREFIX.length);
            return hdAssetCache[k] || '';
        }
        return s;
    }

    function cleanupReplacedIdbRef(oldRef) {
        const s = safeStr(oldRef).trim();
        if (s.startsWith(IDB_ASSET_PREFIX)) {
            deleteHdAssetFromIDB(s.slice(IDB_ASSET_PREFIX.length));
        }
    }

    // --- 🏳️ 國家國旗內建向量 SVG 備援（確保在 Windows / Android / iOS 與缺檔時皆 100% 顯示清晰國旗） ---
    const COUNTRY_SVG_FLAGS = {
        th: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect width="90" height="60" fill="#A51931"/><rect y="10" width="90" height="40" fill="#F4F5F8"/><rect y="20" width="90" height="20" fill="#2D2A4A"/></svg>'),
        jp: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect width="90" height="60" fill="#FFFFFF"/><circle cx="45" cy="30" r="17" fill="#BC002D"/></svg>'),
        kr: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect width="90" height="60" fill="#FFFFFF"/><circle cx="45" cy="30" r="14" fill="#CD2E3A"/><path d="M31 30a14 14 0 0 0 28 0a7 7 0 0 1-14 0a7 7 0 0 0-14 0z" fill="#0047A0"/><g stroke="#111" stroke-width="2.4"><line x1="16" y1="14" x2="26" y2="8"/><line x1="18" y1="18" x2="28" y2="12"/><line x1="20" y1="22" x2="30" y2="16"/><line x1="64" y1="8" x2="74" y2="14"/><line x1="62" y1="12" x2="72" y2="18"/><line x1="60" y1="16" x2="70" y2="22"/><line x1="16" y1="46" x2="26" y2="52"/><line x1="18" y1="42" x2="28" y2="48"/><line x1="20" y1="38" x2="30" y2="44"/><line x1="64" y1="52" x2="74" y2="46"/><line x1="62" y1="48" x2="72" y2="42"/><line x1="60" y1="44" x2="70" y2="38"/></g></svg>'),
        hk: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect width="90" height="60" fill="#DE2910"/><g fill="#FFFFFF" transform="translate(45,30)"><ellipse rx="4.5" ry="12" transform="rotate(0) translate(0,-10)"/><ellipse rx="4.5" ry="12" transform="rotate(72) translate(0,-10)"/><ellipse rx="4.5" ry="12" transform="rotate(144) translate(0,-10)"/><ellipse rx="4.5" ry="12" transform="rotate(216) translate(0,-10)"/><ellipse rx="4.5" ry="12" transform="rotate(288) translate(0,-10)"/></g></svg>')
    };

    function applyCountrySvgFlag(imgEl, countryCode) {
        if (!imgEl) return;
        const c = safeStr(countryCode).toLowerCase();
        const preset = COUNTRY_PRESETS[c];
        const step = Number(imgEl.dataset.flagStep || '0');
        if (step === 0 && preset && preset.flagIconAlt && imgEl.getAttribute('src') !== preset.flagIconAlt) {
            imgEl.dataset.flagStep = '1';
            imgEl.src = preset.flagIconAlt;
            return;
        }
        imgEl.onerror = null;
        imgEl.src = COUNTRY_SVG_FLAGS[c] || COUNTRY_SVG_FLAGS.th;
    }

    // --- 🚇 多國家、多張高解析度捷運／地鐵路線圖引擎 ---
    function ensureMrtMapsByCountry() {
        if (!appData || !appData.settings) return;
        if (!appData.settings.mrtMapsByCountry || typeof appData.settings.mrtMapsByCountry !== 'object') {
            appData.settings.mrtMapsByCountry = clone(defaultSettings.mrtMapsByCountry);
            const legacyMrt = safeStr(appData.settings.mrtImage).trim();
            if (legacyMrt && legacyMrt !== defaultSettings.mrtImage) {
                appData.settings.mrtMapsByCountry.th = [{ id: 'mrt_th_1', title: '曼谷捷運圖 (BTS/MRT)', image: legacyMrt }];
            }
        }
        Object.keys(COUNTRY_PRESETS).forEach(code => {
            if (!Array.isArray(appData.settings.mrtMapsByCountry[code]) || !appData.settings.mrtMapsByCountry[code].length) {
                appData.settings.mrtMapsByCountry[code] = clone(defaultSettings.mrtMapsByCountry[code] || [
                    { id: `mrt_${code}_1`, title: `${COUNTRY_PRESETS[code].name}地鐵圖`, image: `mrt_${code}_1.png` }
                ]);
            }
        });
    }

    function getCountryMrtMaps(countryCode) {
        ensureMrtMapsByCountry();
        const c = COUNTRY_PRESETS[countryCode] ? countryCode : getActiveCountryCode();
        return appData.settings.mrtMapsByCountry[c];
    }

    function switchActiveMrtMap(idx) {
        const list = getCountryMrtMaps(getActiveCountryCode());
        currentMrtMapIndex = Math.max(0, Math.min(idx, list.length - 1));
        mapScale = 100;
        renderMrtPage();
    }

    function renderMrtPage() {
        const cCode = getActiveCountryCode();
        const list = getCountryMrtMaps(cCode);
        if (currentMrtMapIndex >= list.length) currentMrtMapIndex = 0;
        const activeMap = list[currentMrtMapIndex] || { title: '捷運圖', image: defaultSettings.mrtImage };

        const tabsEl = document.getElementById('mrt-map-tabs');
        if (tabsEl) {
            if (list.length > 1) {
                tabsEl.style.display = 'flex';
                tabsEl.innerHTML = list.map((m, idx) => `
                    <div class="date-tab ${idx === currentMrtMapIndex ? 'active' : ''}" onclick="switchActiveMrtMap(${idx})">🗺️ ${escapeHtml(m.title || `路線圖 ${idx + 1}`)}</div>
                `).join('');
            } else {
                tabsEl.style.display = 'none';
                tabsEl.innerHTML = '';
            }
        }

        const resolvedSrc = resolveAssetValue(activeMap.image) || defaultSettings.mrtImage;
        const mrtImg = document.getElementById('mrt-img');
        if (mrtImg && mrtImg.getAttribute('src') !== resolvedSrc) {
            mrtImg.src = resolvedSrc;
        }
        const mrtLbImg = document.getElementById('mrt-lightbox-img');
        if (mrtLbImg && mrtLbImg.getAttribute('src') !== resolvedSrc) {
            mrtLbImg.src = resolvedSrc;
        }
        updateMrtMetaUI();
    }

    function addCountryMrtMap(countryCode) {
        const c = COUNTRY_PRESETS[countryCode] ? countryCode : getActiveCountryCode();
        const list = getCountryMrtMaps(c);
        const nextNum = list.length + 1;
        list.push({
            id: `mrt_${c}_${Date.now()}`,
            title: `${COUNTRY_PRESETS[c].name}路線圖 ${nextNum}`,
            image: `mrt_${c}_${nextNum}.png`
        });
        if (saveToLocal()) {
            renderDevMode();
            renderMrtPage();
            showToast(`➕ 已新增「${COUNTRY_PRESETS[c].name}」第 ${nextNum} 張路線圖欄位`);
        }
    }

    function updateCountryMrtField(countryCode, idx, field, val) {
        const list = getCountryMrtMaps(countryCode);
        if (!list[idx]) return;
        if (field === 'image') {
            cleanupReplacedIdbRef(list[idx].image);
        }
        list[idx][field] = safeStr(val).trim();
        if (saveToLocal()) {
            renderMrtPage();
            if (field === 'image') renderDevMode();
        }
    }

    async function handleCountryMrtUpload(inputEl) {
        const files = Array.from(inputEl.files || []).filter(f => f && (!f.type || f.type.startsWith('image/')));
        const c = inputEl.dataset.country || getActiveCountryCode();
        const idx = Number(inputEl.dataset.mrtIdx);
        if (!files.length) return;
        const list = getCountryMrtMaps(c);

        const compressMapAsync = (file) => new Promise((resolve) => {
            compressMapImage(file, (hdDataUrl, meta) => resolve({ hdDataUrl, meta }));
        });

        for (let i = 0; i < files.length; i++) {
            const { hdDataUrl, meta } = await compressMapAsync(files[i]);
            if (!hdDataUrl) continue;
            const targetIdx = (i === 0 && list[idx]) ? idx : list.length;
            if (!list[targetIdx]) {
                list.push({
                    id: `mrt_${c}_${Date.now()}_${i}`,
                    title: files[i].name.replace(/\.[^.]+$/, '') || `${COUNTRY_PRESETS[c].name}路線圖 ${targetIdx + 1}`,
                    image: ''
                });
            }
            const assetKey = `mrt_${c}_${list[targetIdx].id || targetIdx}`;
            await new Promise((resolve) => {
                storeHdBgAsset(assetKey, hdDataUrl, (refVal) => {
                    list[targetIdx].image = refVal;
                    if (c === 'th' && targetIdx === 0) appData.settings.mrtImage = refVal;
                }, () => resolve());
            });
            if (meta && meta.width && meta.height) {
                hdMrtNaturalMeta = { width: meta.width, height: meta.height };
            }
        }
        inputEl.value = '';
        renderMrtPage();
        renderDevMode();
        showToast(files.length > 1
            ? `🚇 已一次上傳 ${files.length} 張「${COUNTRY_PRESETS[c].name}」高解析度路線圖！`
            : `🚇 已儲存「${COUNTRY_PRESETS[c].name}」高解析度路線圖！`);
    }

    function removeCountryMrtMap(countryCode, idx) {
        const list = getCountryMrtMaps(countryCode);
        if (list.length <= 1) {
            showToast('⚠️ 每個國家至少需保留 1 張路線圖欄位');
            return;
        }
        if (!confirm(`確定刪除「${list[idx].title || '此路線圖'}」嗎？`)) return;
        cleanupReplacedIdbRef(list[idx].image);
        list.splice(idx, 1);
        if (currentMrtMapIndex >= list.length) currentMrtMapIndex = 0;
        if (saveToLocal()) {
            renderMrtPage();
            renderDevMode();
            showToast('🗑️ 已刪除此張路線圖');
        }
    }

    // --- 🎨 各風格主題 3 組內建背景底圖與中央 Icon 預設表 ---
    function getBuiltInBgPresets(themeId, isSplash) {
        const prefix = isSplash ? 'pattern1' : 'bg';
        const baseMap = {
            'morandi-green': `${prefix}_mag_green`,
            'milk-tea': `${prefix}_mag_milktea`,
            'cute-soda-pop': `${prefix}_cute_soda`,
            'cute-honey-pudding': `${prefix}_cute_pudding`
        };
        const base = baseMap[themeId];
        if (base) {
            return [
                { label: '內建組 1', file: `${base}.png` },
                { label: '內建組 2', file: `${base}_2.png` },
                { label: '內建組 3', file: `${base}_3.png` }
            ];
        }
        return [
            { label: '內建組 1', file: `${prefix}_${themeId}_1.png` },
            { label: '內建組 2', file: `${prefix}_${themeId}_2.png` },
            { label: '內建組 3', file: `${prefix}_${themeId}_3.png` }
        ];
    }

    function getBuiltInSplashIconPresets(styleKey) {
        if (styleKey === 'magazine') {
            return [
                { label: '雜誌組 1', file: 'icon_mag.png' },
                { label: '雜誌組 2', file: 'icon_mag_2.png' },
                { label: '雜誌組 3', file: 'icon_mag_3.png' }
            ];
        }
        return [
            { label: '可愛組 1', file: 'icon.png' },
            { label: '可愛組 2', file: 'icon_2.png' },
            { label: '可愛組 3', file: 'icon_3.png' }
        ];
    }

    function selectBuiltInThemeBg(themeId, bgKey, filename) {
        ensureThemeBgAssetsObj();
        if (!appData.settings.themeBgAssets[themeId]) return;
        cleanupReplacedIdbRef(appData.settings.themeBgAssets[themeId][bgKey]);
        appData.settings.themeBgAssets[themeId][bgKey] = filename;
        if (bgKey === 'bgImage') {
            appData.settings.themeBgAssets[themeId].bgType = 'image';
            if (themeId === getActiveThemeId()) appData.settings.bgType = 'image';
        } else if (bgKey === 'splashBgImage') {
            appData.settings.themeBgAssets[themeId].splashBgType = 'image';
            if (themeId === getActiveThemeId()) appData.settings.splashBgType = 'image';
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`✨ 已套用內建圖片：${filename}`);
        }
    }

    function selectBuiltInSplashIcon(styleKey, filename) {
        ensureStyleAssetsObj();
        cleanupReplacedIdbRef(appData.settings.styleAssets[styleKey].splashIcon);
        appData.settings.styleAssets[styleKey].splashIcon = filename;
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`🌟 已套用內建中央 Icon：${filename}`);
        }
    }

    function getResolvedMrtImageSrc() {
        const list = getCountryMrtMaps(getActiveCountryCode());
        const activeMap = list[currentMrtMapIndex] || list[0];
        if (activeMap && activeMap.image) {
            const r = resolveAssetValue(activeMap.image);
            if (r) return r;
        }
        const raw = safeStr(appData && appData.settings && appData.settings.mrtImage).trim();
        if (raw === MRT_IDB_MARKER) {
            return hdMrtImageCache || hdAssetCache[MRT_IDB_KEY] || defaultSettings.mrtImage;
        }
        return resolveAssetValue(raw) || defaultSettings.mrtImage;
    }



    // --- 音效檔案設定（保留全部既有設定） ---
    const AUDIO_FILES = {
        opening: 'opening.mp3',
        bgm: 'bgm.mp3',
        click: 'click.mp3',
        pages: {
            flights: 'flights.mp3',
            hotel: 'hotel.mp3',
            itinerary: 'itinerary.mp3',
            mrt: 'mrt.mp3',
            tickets: 'tickets.mp3',
            translate: 'translate.mp3',
            phrases: 'phrases.mp3',
            shopping: 'shopping.mp3',
            notes: 'notes.mp3',
            emergency: 'emergency.mp3',
            currency: 'currency.mp3',
            trips: 'trips.mp3',
            settings: 'settings.mp3'
        }
    };

    // --- 2027 獨立 PWA 註冊、自動檢查新版、白話離線燈號與單鍵更新離線保存引擎 ---
    const APP_BUILD_TAG = '2027-v37';
    const PWA_2027_DEFAULT_ID = 'travel-app-2027-thailand';
    const OFFLINE_CACHE_NAME = 'travel-app-2027-v10';
    const OFFLINE_META_KEY = 'TravelApp_2027_OfflineMeta';
    const JUST_UPDATED_FLAG = 'TravelApp_2027_JustUpdated';
    let deferredInstallPrompt = null;
    let pwaManifestStatus = 'checking';
    let updateBannerDismissed = false;
    let updateAvailableDetected = false;
    let lastAutoUpdateCheckTs = 0;
    let pwaDiagState = {
        manifestOk: false,
        manifestScopeIssue: false,
        iconOk: false,
        sameFolderLegacySw: [],
        rootScopeConflictSw: []
    };

    const DEFAULT_OFFLINE_ASSET_PATHS = [
        './',
        './index.html',
        './app.js',
        './manifest-2027.json',
        './icon-192.png',
        './bangkok_mrt_2025.png',
        './mrt_th_1.png', './mrt_th_2.png',
        './mrt_jp_1.png', './mrt_jp_2.png',
        './mrt_kr_1.png', './mrt_kr_2.png',
        './mrt_hk_1.png', './mrt_hk_2.png',
        './bg_mag_green_2.png', './bg_mag_green_3.png',
        './pattern1_mag_green_2.png', './pattern1_mag_green_3.png',
        './bg_mag_milktea_2.png', './bg_mag_milktea_3.png',
        './pattern1_mag_milktea_2.png', './pattern1_mag_milktea_3.png',
        './bg_cute_soda_2.png', './bg_cute_soda_3.png',
        './pattern1_cute_soda_2.png', './pattern1_cute_soda_3.png',
        './bg_cute_pudding_2.png', './bg_cute_pudding_3.png',
        './pattern1_cute_pudding_2.png', './pattern1_cute_pudding_3.png',
        './icon_mag_2.png', './icon_mag_3.png',
        './icon_2.png', './icon_3.png',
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

    function computeTextFingerprint(str) {
        const s = safeStr(str);
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return `${s.length}_${(h >>> 0).toString(16)}`;
    }

    function loadOfflineMeta() {
        try {
            const raw = localStorage.getItem(OFFLINE_META_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    function saveOfflineMeta(patch) {
        const merged = Object.assign({}, loadOfflineMeta(), patch || {});
        try { localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(merged)); } catch (e) {}
        return merged;
    }

    function formatFriendlyTime(ts) {
        if (!ts) return '';
        const d = new Date(ts);
        if (isNaN(d.getTime())) return '';
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function showUpdateAvailableBanner() {
        updateAvailableDetected = true;
        if (!updateBannerDismissed) {
            const bar = document.getElementById('update-available-banner');
            if (bar) bar.classList.add('show');
        }
        const checkText = document.getElementById('auto-update-check-text');
        if (checkText) checkText.innerHTML = '<b style="color:#D84315;">✨ 發現新版本！請點上方按鈕立即更新</b>';
        refreshOfflineCacheStatus();
    }

    function dismissUpdateBanner() {
        updateBannerDismissed = true;
        const bar = document.getElementById('update-available-banner');
        if (bar) bar.classList.remove('show');
    }

    async function checkForAppUpdates(manualTrigger) {
        const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        const checkText = document.getElementById('auto-update-check-text');
        if (!isHttp) {
            if (manualTrigger) showToast('ℹ️ 本機檔案模式無需連網檢查更新');
            return;
        }
        if (navigator.onLine === false) {
            if (manualTrigger) showToast('✈️ 目前為離線模式，待連網時將自動檢查新版');
            return;
        }
        lastAutoUpdateCheckTs = Date.now();
        if (manualTrigger && checkText) {
            checkText.textContent = '⏳ 正在向 GitHub 檢查最新版本...';
        }

        let foundNew = false;
        try {
            // 1. 檢查 Service Worker 是否有新版
            if ('serviceWorker' in navigator) {
                const reg = await navigator.serviceWorker.getRegistration('./');
                if (reg) {
                    await reg.update().catch(() => {});
                    if (reg.waiting) foundNew = true;
                }
            }

            // 2. 向 GitHub 直接比對最新 index.html 內容指紋（帶 _vcheck 避開任何快取）
            const res = await fetch(`./index.html?_vcheck=${Date.now()}`, { cache: 'no-store' });
            if (res && res.ok) {
                const liveHtml = await res.text();
                const liveSig = computeTextFingerprint(liveHtml);
                const meta = loadOfflineMeta();
                let baselineSig = safeStr(meta.versionSig).trim();

                // 若尚未建立基準指紋，改比對快取中的 index.html；若都無則以目前網頁作為基準
                if (!baselineSig && 'caches' in window) {
                    try {
                        const cache = await caches.open(OFFLINE_CACHE_NAME);
                        const cachedDoc = await cache.match('./index.html');
                        if (cachedDoc) {
                            const cachedText = await cachedDoc.text();
                            baselineSig = computeTextFingerprint(cachedText);
                        }
                    } catch (e) {}
                }

                if (!baselineSig) {
                    saveOfflineMeta({ versionSig: liveSig, buildTag: APP_BUILD_TAG });
                } else if (baselineSig !== liveSig) {
                    foundNew = true;
                }
            }
        } catch (e) {
            if (manualTrigger) showToast('⚠️ 檢查更新失敗，請稍後再試');
            return;
        }

        if (foundNew) {
            updateBannerDismissed = false;
            showUpdateAvailableBanner();
            if (manualTrigger) showToast('✨ 發現新版本！請點「✈️ 更新最新版並離線保存」');
        } else {
            const nowStr = formatFriendlyTime(Date.now());
            if (checkText) checkText.textContent = `✅ 目前已是最新版本（剛剛檢查：${nowStr}）`;
            if (manualTrigger) showToast('✅ 目前已是最新版本！');
        }
    }

    function getPwaAppId() {
        const raw = (typeof appData !== 'undefined' && appData && appData.settings && appData.settings.pwaAppId)
            ? safeStr(appData.settings.pwaAppId).trim()
            : PWA_2027_DEFAULT_ID;
        return raw.replace(/[^a-zA-Z0-9_-]/g, '') || PWA_2027_DEFAULT_ID;
    }

    function getPwaShortName() {
        const s = (typeof appData !== 'undefined' && appData && appData.settings) ? appData.settings : defaultSettings;
        const custom = safeStr(s && s.pwaShortName).trim();
        if (custom) return custom;
        const title = safeStr(s && s.appTitle).trim() || '2027泰國任務';
        return title.length > 10 ? '2027泰國任務' : title;
    }

    function savePwaIdentityFields() {
        const idEl = document.getElementById('pwa-custom-id-input');
        const snEl = document.getElementById('pwa-custom-shortname-input');
        if (idEl) {
            const cleanId = safeStr(idEl.value).trim().replace(/[^a-zA-Z0-9_-]/g, '') || PWA_2027_DEFAULT_ID;
            idEl.value = cleanId;
            appData.settings.pwaAppId = cleanId;
        }
        if (snEl) {
            appData.settings.pwaShortName = safeStr(snEl.value).trim() || '2027泰國任務';
        }
        if (saveToLocal()) {
            applySettings();
            showToast('🆔 已更新獨立 App 識別碼（請重新下載 manifest-2027.json 上傳套用）');
        }
    }

    function syncPwaIdentityInputs() {
        const idEl = document.getElementById('pwa-custom-id-input');
        const snEl = document.getElementById('pwa-custom-shortname-input');
        if (idEl && document.activeElement !== idEl) idEl.value = getPwaAppId();
        if (snEl && document.activeElement !== snEl) snEl.value = getPwaShortName();
    }

    function buildManifest2027Object(useAbsoluteUrls) {
        const s = (typeof appData !== 'undefined' && appData && appData.settings) ? appData.settings : defaultSettings;
        const baseDir = useAbsoluteUrls ? new URL('./', window.location.href).href : './';
        const joinPath = (p) => useAbsoluteUrls ? new URL(p, baseDir).href : p;
        const title = (s && s.appTitle) ? s.appTitle : '2027 宸宸星星泰國出任務';
        const shortName = getPwaShortName();
        const appId = getPwaAppId();
        const themeCol = (s && s.primaryColor) ? s.primaryColor : '#7A9684';
        const bgCol = (s && s.bgColor) ? s.bgColor : '#EFF3EF';
        const uniqueStart = joinPath('./?app=' + appId);
        return {
            id: uniqueStart,
            name: title,
            short_name: shortName,
            description: (s && s.appSubtitle) ? s.appSubtitle : '2027/03/06 ～ 2027/03/14 ｜ 芭堤雅・曼谷',
            start_url: uniqueStart,
            scope: baseDir,
            display: 'standalone',
            orientation: 'portrait',
            background_color: bgCol,
            theme_color: themeCol,
            icons: [
                { src: joinPath('./icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
                { src: joinPath('./icon.png'), sizes: '512x512', type: 'image/png', purpose: 'any' }
            ]
        };
    }

    function buildSw2027Source() {
        return `// 2027 獨立版 Service Worker v10（與 2026 快取完全隔離｜支援多趟旅程紀錄簿、PDF/HTML 記事匯出、泰日韓港四國切換、匯率換算、自動更新與零延遲音效）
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
        const match = /bytes=(\\d*)-(\\d*)/.exec(rangeHeader || '');
        if (!match) return cachedRes;
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (isNaN(start) || isNaN(end) || start > end || start >= total) {
            return new Response(null, {
                status: 416,
                headers: { 'Content-Range': \`bytes */\${total}\` }
            });
        }
        const slice = buf.slice(start, end + 1);
        const headers = new Headers(cachedRes.headers);
        headers.set('Content-Range', \`bytes \${start}-\${end}/\${total}\`);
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
`;
    }

    function downloadTextFile(filename, content, mime) {
        const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function downloadManifest2027() {
        savePwaIdentityFields();
        const obj = buildManifest2027Object(false);
        downloadTextFile('manifest-2027.json', JSON.stringify(obj, null, 2), 'application/json;charset=utf-8');
        showToast('⬇️ 已下載 manifest-2027.json（請上傳至 2027 儲存庫同一層資料夾）');
    }

    function downloadSw2027() {
        downloadTextFile('sw-2027.js', buildSw2027Source(), 'application/javascript;charset=utf-8');
        showToast('⬇️ 已下載 sw-2027.js（請上傳至 2027 儲存庫同一層資料夾）');
    }

    function downloadManifest2026Fix() {
        const fixObj = {
            id: './?app=travel-app-2026-bangkok',
            name: '2026 宸宸星星曼谷大冒險',
            short_name: '2026曼谷冒險',
            start_url: './?app=travel-app-2026-bangkok',
            scope: './',
            display: 'standalone',
            orientation: 'portrait',
            background_color: '#E0F7FA',
            theme_color: '#4AA3DF',
            icons: [
                { src: './icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                { src: './icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
            ]
        };
        downloadTextFile('manifest.json', JSON.stringify(fixObj, null, 2), 'application/json;charset=utf-8');
        showToast('🔧 已下載 2026 修正版 manifest.json（請覆蓋上傳到 2026 舊儲存庫，即可解除網域鎖定）');
    }

    function collectLocalOfflineAssetUrls() {
        const urls = new Set(DEFAULT_OFFLINE_ASSET_PATHS);
        const addIfLocalFile = (val) => {
            const s = safeStr(val).trim();
            if (!s || s === '__NONE__' || s === '__EMOJI__' || s.startsWith('data:') || /^https?:\/\//i.test(s) || isIdbAssetRef(s)) return;
            urls.add(s.startsWith('./') || s.startsWith('/') ? s : './' + s);
        };
        if (typeof appData !== 'undefined' && appData && appData.settings) {
            const s = appData.settings;
            ['bgImage', 'splashBgImage', 'splashIcon', 'splashPlaneImage', 'headerLeftIcon', 'headerFlagImage', 'mrtImage'].forEach(k => addIfLocalFile(s[k]));
            if (s.styleAssets) {
                ['magazine', 'classic'].forEach(sk => {
                    const sa = s.styleAssets[sk];
                    if (sa) Object.keys(sa).forEach(k => addIfLocalFile(sa[k]));
                });
            }
            if (s.themeBgAssets) {
                Object.keys(s.themeBgAssets).forEach(tid => {
                    const tba = s.themeBgAssets[tid];
                    if (tba) {
                        addIfLocalFile(tba.bgImage);
                        addIfLocalFile(tba.splashBgImage);
                    }
                });
            }
        }
        if (typeof appData !== 'undefined' && appData && Array.isArray(appData.navConfig)) {
            appData.navConfig.forEach(n => {
                addIfLocalFile(n.icon);
                if (n.styleIcons) {
                    addIfLocalFile(n.styleIcons.magazine);
                    addIfLocalFile(n.styleIcons.classic);
                }
            });
        }
        return Array.from(urls);
    }

    function updateOnlineOfflineUI(showChangeToast) {
        const online = navigator.onLine !== false;
        const banner = document.getElementById('offline-status-banner');
        if (banner) banner.classList.toggle('show', !online);
        if (showChangeToast) {
            showToast(online ? '🌐 網路已恢復連線' : '✈️ 已切換為離線模式（行程、圖片與音效皆可正常瀏覽）');
        }
        refreshOfflineCacheStatus();
        if (online && showChangeToast) {
            setTimeout(() => checkForAppUpdates(false), 1200);
        }
    }

    // 白話離線燈號：一眼看懂能不能安心搭機離線用＋最後更新時間
    async function refreshOfflineCacheStatus() {
        const statusEl = document.getElementById('offline-cache-status');
        if (!statusEl) return;
        const online = navigator.onLine !== false;
        const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        const meta = loadOfflineMeta();
        const timeStr = formatFriendlyTime(meta.updatedAt);

        if (!isHttp) {
            statusEl.className = 'offline-light-box ready';
            statusEl.innerHTML = '<div class="offline-light-main">🟢 本機檔案模式（可直接離線瀏覽）</div><div class="offline-light-sub">所有行程、照片與高畫質圖片皆已存於裝置中</div>';
            updateSettingsHeroPills('🟢 本機離線');
            return;
        }

        let totalFiles = 0;
        let swActive = false;
        if ('caches' in window) {
            try {
                const cacheNames = await caches.keys();
                const myCaches = cacheNames.filter(n => n.startsWith('travel-app-2027-'));
                for (const cn of myCaches) {
                    const c = await caches.open(cn);
                    const keys = await c.keys();
                    totalFiles += keys.length;
                }
            } catch (e) {}
        }
        swActive = Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);

        if (!online) {
            if (totalFiles > 0) {
                statusEl.className = 'offline-light-box offline-ok';
                statusEl.innerHTML = `<div class="offline-light-main">✈️ 離線瀏覽中（搭機安心）${timeStr ? '｜最後更新：' + timeStr : ''}</div><div class="offline-light-sub">行程、飯店、票券、高畫質捷運圖、常用語、必買、筆記與音效皆正常可用</div>`;
                updateSettingsHeroPills('✈️ 離線瀏覽中');
            } else {
                statusEl.className = 'offline-light-box offline-err';
                statusEl.innerHTML = '<div class="offline-light-main">🔴 目前離線且尚未保存離線資料</div><div class="offline-light-sub">個人編輯資料仍可檢視，待連網後請點下方按鈕完整保存圖片與音效</div>';
                updateSettingsHeroPills('🔴 未保存離線');
            }
            return;
        }

        if (updateAvailableDetected) {
            statusEl.className = 'offline-light-box warn';
            statusEl.innerHTML = `<div class="offline-light-main">🟡 發現新版本可更新${timeStr ? '｜上次更新：' + timeStr : ''}</div><div class="offline-light-sub">點下方按鈕就會自動下載最新版並離線保存，完成後自動生效</div>`;
            updateSettingsHeroPills('🟡 有新版本');
            return;
        }

        if (swActive && totalFiles >= 3 && timeStr) {
            statusEl.className = 'offline-light-box ready';
            statusEl.innerHTML = `<div class="offline-light-main">🟢 可離線瀏覽（搭機安心）｜最後更新：${timeStr}</div><div class="offline-light-sub">已保存最新網頁、圖片、高畫質捷運圖與音效（共 ${totalFiles} 個離線檔）</div>`;
            updateSettingsHeroPills('🟢 離線就緒');
        } else if (swActive && totalFiles >= 3) {
            statusEl.className = 'offline-light-box ready';
            statusEl.innerHTML = `<div class="offline-light-main">🟢 可離線瀏覽（背景已自動備妥）</div><div class="offline-light-sub">已自動保存 ${totalFiles} 個離線檔；出發搭機前可再點一次下方按鈕確認為最新版</div>`;
            updateSettingsHeroPills('🟢 離線就緒');
        } else {
            statusEl.className = 'offline-light-box warn';
            statusEl.innerHTML = '<div class="offline-light-main">🟡 尚未更新離線資料｜有網路時請點下方按鈕</div><div class="offline-light-sub">按一次即可同時更新最新版並打包全部圖片、捷運圖與音效供搭機離線使用</div>';
            updateSettingsHeroPills('🟡 待保存離線');
        }
    }

    // 單一萬用按鈕：強制從 GitHub 抓最新版＋完整保存離線資料＋自動套用生效（保留所有個人行程與筆記）
    async function runOneClickUpdateAndOffline() {
        const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        if (!isHttp) {
            showToast('ℹ️ 本機檔案模式已可直接離線瀏覽');
            return;
        }
        if (navigator.onLine === false) {
            showToast('✈️ 目前為離線狀態，請待有網路時再點此更新');
            return;
        }
        if (!('caches' in window)) {
            showToast('⚠️ 此瀏覽器不支援離線保存功能');
            return;
        }

        const btn = document.getElementById('btn-update-and-offline');
        const statusEl = document.getElementById('offline-cache-status');
        const updateBar = document.getElementById('update-available-banner');
        if (updateBar) updateBar.classList.remove('show');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 正在更新最新版並離線保存...'; }
        if (statusEl) {
            statusEl.className = 'offline-light-box warn';
            statusEl.innerHTML = '<div class="offline-light-main">⏳ 正在下載最新版檔案並離線保存...</div><div class="offline-light-sub">請稍候幾秒鐘，完成後會自動套用（你的行程與筆記完全不會遺失）</div>';
        }

        const urls = collectLocalOfflineAssetUrls();
        let cachedNow = 0;
        let latestHtmlSig = '';
        try {
            // 1. 檢查並更新 Service Worker
            if ('serviceWorker' in navigator) {
                try {
                    const reg = await navigator.serviceWorker.register('./sw-2027.js', { scope: './' });
                    await reg.update().catch(() => {});
                    if (reg.waiting) {
                        try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
                    }
                } catch (e) {}
            }

            // 2. 強制從 GitHub 重新下載並存入離線空間
            const cache = await caches.open(OFFLINE_CACHE_NAME);
            for (let i = 0; i < urls.length; i++) {
                const rawPath = urls[i];
                const target = encodeURI(rawPath);
                try {
                    const res = await fetch(target, { cache: 'reload' });
                    if (res && res.ok) {
                        if (rawPath === './index.html') {
                            try {
                                const htmlText = await res.clone().text();
                                latestHtmlSig = computeTextFingerprint(htmlText);
                            } catch (e) {}
                        }
                        await cache.put(target, res.clone());
                        cachedNow += 1;
                        if (btn && (i % 6 === 0 || i === urls.length - 1)) {
                            btn.textContent = `⏳ 更新並保存離線資料中 (${i + 1}/${urls.length})...`;
                        }
                    }
                } catch (e) {}
            }

            // 3. 記錄最新更新時間與版本指紋，設定自動重整提示
            saveOfflineMeta({
                updatedAt: Date.now(),
                count: cachedNow,
                versionSig: latestHtmlSig || loadOfflineMeta().versionSig || '',
                buildTag: APP_BUILD_TAG
            });
            try { sessionStorage.setItem(JUST_UPDATED_FLAG, String(cachedNow)); } catch (e) {}

            updateAvailableDetected = false;
            if (btn) btn.textContent = '✅ 更新完成！正在自動套用...';
            showToast(`✅ 已更新最新版並離線保存 ${cachedNow} 個檔案，即將自動套用...`);
            setTimeout(() => {
                window.location.reload();
            }, 650);
        } catch (e) {
            if (btn) { btn.disabled = false; btn.textContent = '✈️ 更新最新版並離線保存'; }
            showToast('⚠️ 更新過程中發生網路異常，請稍後再試');
            refreshOfflineCacheStatus();
        }
    }

    function isStandalonePwa() {
        return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function isInAppBrowser() {
        return /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent || '');
    }

    async function runPwaConflictDiagnostics(showDoneToast) {
        const diagEl = document.getElementById('pwa-conflict-diag');
        const fixWrap = document.getElementById('pwa-legacy-sw-fix-wrap');
        const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        if (!isHttp) {
            if (diagEl) diagEl.innerHTML = '<div class="pwa-diag-item warn">📁 本機檔案模式（file://）：請上傳至 GitHub Pages 後再安裝至手機桌面。</div>';
            if (fixWrap) fixWrap.style.display = 'none';
            return;
        }

        const items = [];
        const currentDirHref = new URL('./', window.location.href).href;
        const rootHref = window.location.origin + '/';
        const inSubfolder = currentDirHref !== rootHref;

        pwaDiagState.manifestOk = false;
        pwaDiagState.manifestScopeIssue = false;
        try {
            const mRes = await fetch('./manifest-2027.json', { cache: 'no-store' });
            if (mRes && mRes.ok) {
                const mJson = await mRes.json();
                const sc = safeStr(mJson.scope).trim();
                const mid = safeStr(mJson.id || mJson.start_url).trim();
                pwaDiagState.manifestOk = true;
                pwaManifestStatus = 'ok';
                if (inSubfolder && sc === '/') {
                    pwaDiagState.manifestScopeIssue = true;
                    items.push('<div class="pwa-diag-item err">❌ <code>manifest-2027.json</code> 的 <code>scope</code> 為根目錄 <code>"/"</code>，會與同網域其他版本衝突！請改為 <code>"./"</code>。</div>');
                } else {
                    items.push(`<div class="pwa-diag-item ok">✅ 獨立設定檔 <code>manifest-2027.json</code> 正常（範圍鎖定本資料夾，ID：<code>${escapeHtml(mid || './')}</code>）</div>`);
                }
            } else {
                throw new Error('404');
            }
        } catch (e) {
            pwaManifestStatus = 'missing';
            items.push('<div class="pwa-diag-item warn">⚠️ 尚未在此資料夾找到 <code>manifest-2027.json</code>（請點下方下載後上傳至 GitHub 同層資料夾）。</div>');
        }

        pwaDiagState.iconOk = false;
        try {
            const iRes = await fetch('./icon-192.png', { method: 'HEAD', cache: 'no-store' });
            if (iRes && iRes.ok) {
                pwaDiagState.iconOk = true;
                items.push('<div class="pwa-diag-item ok">✅ 獨立桌面圖示 <code>icon-192.png</code> 存在，符合獨立 App 安裝資格</div>');
            } else {
                items.push('<div class="pwa-diag-item warn">⚠️ 找不到 <code>icon-192.png</code>，建議補上傳一張 192×192 PNG 圖示。</div>');
            }
        } catch (e) {
            items.push('<div class="pwa-diag-item">ℹ️ 離線中略過圖示連線檢查</div>');
        }

        pwaDiagState.sameFolderLegacySw = [];
        pwaDiagState.rootScopeConflictSw = [];
        if ('serviceWorker' in navigator) {
            try {
                const regs = await navigator.serviceWorker.getRegistrations();
                let has2027Sw = false;
                regs.forEach(reg => {
                    const scriptUrl = (reg.active && reg.active.scriptURL) || (reg.waiting && reg.waiting.scriptURL) || (reg.installing && reg.installing.scriptURL) || '';
                    if (reg.scope === currentDirHref) {
                        if (scriptUrl.includes('sw-2027.js')) {
                            has2027Sw = true;
                        } else {
                            pwaDiagState.sameFolderLegacySw.push(reg);
                        }
                    } else if (inSubfolder && reg.scope === rootHref) {
                        pwaDiagState.rootScopeConflictSw.push(reg);
                    }
                });

                if (has2027Sw) {
                    items.push('<div class="pwa-diag-item ok">✅ 2027 專屬離線引擎 <code>sw-2027.js</code> 運作中（不影響其他年份快取）</div>');
                } else {
                    items.push('<div class="pwa-diag-item warn">⚠️ 尚未偵測到 <code>sw-2027.js</code>，請確認已上傳至本資料夾並重新整理。</div>');
                }

                if (pwaDiagState.sameFolderLegacySw.length) {
                    items.push('<div class="pwa-diag-item err">⚠️ 本資料夾殘留舊版 Service Worker（如 <code>sw.js</code>），建議點下方按鈕清除！</div>');
                }
                if (pwaDiagState.rootScopeConflictSw.length) {
                    items.push('<div class="pwa-diag-item err">⚠️ 偵測到網域根目錄（<code>/</code>）有舊版 Service Worker 覆蓋整個網域！請點下方清除或更新 2026 舊儲存庫的 <code>manifest.json</code>。</div>');
                } else if (!pwaDiagState.sameFolderLegacySw.length) {
                    items.push('<div class="pwa-diag-item ok">✅ 未偵測到同網域根目錄 Service Worker 衝突</div>');
                }
            } catch (e) {}
        }

        if (diagEl) diagEl.innerHTML = items.join('');
        if (fixWrap) {
            const hasConflict = pwaDiagState.sameFolderLegacySw.length > 0 || pwaDiagState.rootScopeConflictSw.length > 0;
            fixWrap.style.display = hasConflict ? 'block' : 'none';
        }
        updatePwaInstallUI();
        if (showDoneToast) showToast('🔍 版本共存與離線診斷完成');
    }

    async function cleanupLegacyServiceWorkers() {
        if (!('serviceWorker' in navigator)) return;
        const targets = pwaDiagState.sameFolderLegacySw.concat(pwaDiagState.rootScopeConflictSw);
        if (!targets.length) {
            showToast('✅ 目前沒有衝突的舊版 Service Worker');
            return;
        }
        if (!confirm('確定要移除偵測到的衝突舊版 Service Worker 並重新啟用 2027 獨立引擎嗎？（不會刪除你的行程與旅遊資料）')) return;
        for (const reg of targets) {
            try { await reg.unregister(); } catch (e) {}
        }
        try {
            await navigator.serviceWorker.register('./sw-2027.js', { scope: './' });
        } catch (e) {}
        showToast('🧹 已清除舊版衝突引擎！即將重新整理套用...');
        setTimeout(() => location.reload(), 900);
    }

    function updatePwaInstallUI() {
        const statusEl = document.getElementById('pwa-install-status');
        const btnEl = document.getElementById('btn-pwa-install');
        syncPwaIdentityInputs();
        if (!statusEl || !btnEl) return;

        if (isStandalonePwa()) {
            statusEl.innerHTML = '✅ <b>目前正以「2027 獨立 App」模式開啟！</b><br>獨立資料空間：<code>TravelApp_2027_V1</code>（與 2026 版完全獨立，可離線使用）。';
            btnEl.textContent = '✅ 已安裝並開啟 2027 獨立版';
            btnEl.disabled = true;
            btnEl.style.opacity = '0.7';
            return;
        }

        btnEl.disabled = false;
        btnEl.style.opacity = '1';

        if (isInAppBrowser()) {
            statusEl.innerHTML = '⚠️ 偵測到目前在 <b>LINE／App 內建瀏覽器</b>中，無法安裝桌面 App。<br>請點右上角「⋮」→「以預設瀏覽器（Chrome／Samsung Internet／Safari）開啟」再安裝。';
            btnEl.textContent = '📲 請改用外部瀏覽器開啟';
            return;
        }

        if (deferredInstallPrompt) {
            statusEl.innerHTML = '✅ <b>已通過獨立安裝檢查！</b>點擊下方按鈕即可安裝 2027 獨立版 App，與 2026 版和平並存。';
            btnEl.textContent = '📲 立即安裝 2027 獨立版 App';
            return;
        }

        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
        if (isIOS) {
            statusEl.innerHTML = '🍎 <b>iPhone／iPad 安裝方式：</b>請用 Safari 開啟本頁，點底部 <b>「分享 ⬆️」→「加入主畫面」</b>，即可與 2026 版獨立並存。';
            btnEl.textContent = '🍎 查看 iPhone 安裝提示';
            return;
        }

        if (pwaManifestStatus === 'missing') {
            statusEl.innerHTML = '⚠️ 尚未在同資料夾找到 <code>manifest-2027.json</code>。<br>請展開下方「進階」下載 <code>manifest-2027.json</code> 與 <code>sw-2027.js</code> 上傳至 GitHub，重新整理即可獨立安裝！';
            btnEl.textContent = '📲 查看安裝與排解方式';
        } else {
            statusEl.innerHTML = '💡 已套用 2027 獨立識別碼（<code>manifest-2027.json</code>）。請點瀏覽器選單「新增至主畫面」→「安裝」；若 Chrome 仍顯示「已安裝這個應用程式」，可改用 <b>Samsung Internet</b> 安裝或展開下方進階下載 2026 修正檔。';
            btnEl.textContent = '📲 安裝 2027 獨立版 App';
        }
    }

    function triggerPwaInstall() {
        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            deferredInstallPrompt.userChoice.then((choice) => {
                if (choice && choice.outcome === 'accepted') {
                    showToast('🎉 正在安裝 2027 獨立版 App...');
                }
                deferredInstallPrompt = null;
                updatePwaInstallUI();
            }).catch(() => {});
            return;
        }
        if (isInAppBrowser()) {
            alert('請先點右上角選單，改用 Chrome、Samsung Internet（Android）或 Safari（iPhone）開啟此網址，才能安裝到桌面！');
            return;
        }
        if (/iPad|iPhone|iPod/.test(navigator.userAgent || '')) {
            alert('iPhone 請使用 Safari 瀏覽器開啟，點擊下方中央的「分享（方框加向上箭頭）」→ 往下滑點「加入主畫面」即可與 2026 版並存！');
            return;
        }
        alert('請點擊瀏覽器右上角「⋮」→「新增至主畫面」→ 選擇「安裝」。\n\n若 Chrome 只出現「已安裝這個應用程式」：\n1. 確認本資料夾已上傳最新的 index.html、manifest-2027.json、sw-2027.js 與 icon-192.png。\n2. 若 2026 舊版曾設定 scope: "/" 佔用整個網域，請展開下方進階下載「2026 修正版 manifest.json」更新舊儲存庫，或改用 Samsung Internet 瀏覽器安裝 2027 版即可並存！');
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        updatePwaInstallUI();
    });

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        showToast('🎉 2027 獨立版 App 安裝完成！');
        updatePwaInstallUI();
    });

    window.addEventListener('online', () => updateOnlineOfflineUI(true));
    window.addEventListener('offline', () => updateOnlineOfflineUI(true));

    // 切回 App 前景超過 3 分鐘且有網路時，背景靜默自動檢查是否有新版
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && navigator.onLine !== false && (Date.now() - lastAutoUpdateCheckTs > 180000)) {
            checkForAppUpdates(false);
        }
    });

    async function initPwa2027() {
        // 若剛剛按下單鍵更新並自動重整完成，顯示安心完成提示
        try {
            const justUpdatedCount = sessionStorage.getItem(JUST_UPDATED_FLAG);
            if (justUpdatedCount) {
                sessionStorage.removeItem(JUST_UPDATED_FLAG);
                setTimeout(() => {
                    showToast(`✅ 已更新為最新版並離線保存完成（${justUpdatedCount} 個檔案），搭機可安心瀏覽！`);
                }, 400);
            }
        } catch (e) {}

        if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
            if ('serviceWorker' in navigator) {
                try {
                    const currentDirHref = new URL('./', window.location.href).href;
                    const regs = await navigator.serviceWorker.getRegistrations();
                    for (const reg of regs) {
                        const scriptUrl = (reg.active && reg.active.scriptURL) || (reg.waiting && reg.waiting.scriptURL) || (reg.installing && reg.installing.scriptURL) || '';
                        if (reg.scope === currentDirHref && scriptUrl && !scriptUrl.includes('sw-2027.js')) {
                            await reg.unregister().catch(() => {});
                        }
                    }
                } catch (e) {}

                navigator.serviceWorker.register('./sw-2027.js', { scope: './' })
                    .then((reg) => {
                        // 監聽是否有新版 sw-2027.js 安裝完成
                        reg.addEventListener('updatefound', () => {
                            const installing = reg.installing;
                            if (!installing) return;
                            installing.addEventListener('statechange', () => {
                                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                                    showUpdateAvailableBanner();
                                }
                            });
                        });
                        setTimeout(() => {
                            refreshOfflineCacheStatus();
                            runPwaConflictDiagnostics(false);
                        }, 700);
                    })
                    .catch(() => {
                        refreshOfflineCacheStatus();
                        runPwaConflictDiagnostics(false);
                    });
                navigator.serviceWorker.addEventListener('controllerchange', () => {
                    refreshOfflineCacheStatus();
                    runPwaConflictDiagnostics(false);
                });
            }

            fetch('./manifest-2027.json', { cache: 'no-store' })
                .then((res) => {
                    if (res && res.ok) {
                        pwaManifestStatus = 'ok';
                    } else {
                        throw new Error('manifest-2027.json missing');
                    }
                })
                .catch(() => {
                    pwaManifestStatus = 'missing';
                    try {
                        const fallbackObj = buildManifest2027Object(true);
                        const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(fallbackObj)], { type: 'application/manifest+json' }));
                        const linkEl = document.getElementById('pwa-manifest-link');
                        if (linkEl) linkEl.href = blobUrl;
                    } catch (e) {}
                })
                .finally(() => {
                    updatePwaInstallUI();
                    runPwaConflictDiagnostics(false);
                });

            // 連網開啟 1.8 秒後背景自動檢查 GitHub 是否有新版本
            setTimeout(() => checkForAppUpdates(false), 1800);
        } else {
            pwaManifestStatus = 'local';
            updatePwaInstallUI();
            runPwaConflictDiagnostics(false);
        }
    }

    window.addEventListener('load', initPwa2027);

    // --- 開發者模式預設系統設定 ---
    const defaultSettings = {
        appTitle: '2027 宸宸星星泰國出任務',
        appSubtitle: '2027/03/06 ～ 2027/03/14 ｜ 芭堤雅・曼谷',
        headerEmoji: '🐘',
        headerLeftIcon: 'header_left.png',
        headerFlagImage: 'TH flag.png',
        startBtnText: '🚀 出發！',
        uiStyle: 'magazine',
        activeThemeId: 'morandi-green',
        primaryColor: '#7A9684',
        primaryDark: '#55705F',
        accentColor: '#DFC99B',
        bgColor: '#EFF3EF',
        themeYellowBg: '#FBF5E2',
        themeYellowBorder: '#E5D6AD',
        themeBlueBg: '#E6F1F4',
        bgType: 'image',
        bgImage: '背景圖.png',
        bgDisplayMode: 'repeat',
        bgTileSize: '300px',
        bgImageOpacity: 0.25,
        bgImageBlend: 'normal',
        splashBgType: 'image',
        splashBgColor: '#EFF3EF',
        splashBgImage: 'pattern1.png',
        splashBgMode: 'repeat',
        splashTileSize: '300px',
        splashIcon: 'icon.png',
        splashIconShape: 'rounded',
        splashPlaneImage: 'airplane1.png',
        styleAssets: {
            magazine: {
                bgImage: 'bg_mag.png',
                splashBgImage: 'pattern1_mag.png',
                splashIcon: 'icon_mag.png',
                splashPlaneImage: 'airplane1_mag.png',
                headerLeftIcon: 'header_left_mag.png',
                headerFlagImage: 'th_flag_mag.png'
            },
            classic: {
                bgImage: '背景圖.png',
                splashBgImage: 'pattern1.png',
                splashIcon: 'icon.png',
                splashPlaneImage: 'airplane1.png',
                headerLeftIcon: 'header_left.png',
                headerFlagImage: 'TH flag.png'
            }
        },
        themeBgAssets: {
            'morandi-green':      { bgType: 'image', bgImage: 'bg_mag_green.png',    splashBgType: 'image', splashBgImage: 'pattern1_mag_green.png',    splashBgColor: '#EFF3EF' },
            'milk-tea':           { bgType: 'image', bgImage: 'bg_mag_milktea.png',  splashBgType: 'image', splashBgImage: 'pattern1_mag_milktea.png',  splashBgColor: '#F6F1EA' },
            'cute-soda-pop':      { bgType: 'image', bgImage: 'bg_cute_soda.png',    splashBgType: 'image', splashBgImage: 'pattern1_cute_soda.png',    splashBgColor: '#E9FAFA' },
            'cute-honey-pudding': { bgType: 'image', bgImage: 'bg_cute_pudding.png', splashBgType: 'image', splashBgImage: 'pattern1_cute_pudding.png', splashBgColor: '#FFFBEB' },
            'ocean':              { bgType: 'image', bgImage: '',                    splashBgType: 'image', splashBgImage: '',                          splashBgColor: '#E0F7FA' },
            'sakura':             { bgType: 'image', bgImage: '',                    splashBgType: 'image', splashBgImage: '',                          splashBgColor: '#FFF0F5' },
            'matcha':             { bgType: 'image', bgImage: '',                    splashBgType: 'image', splashBgImage: '',                          splashBgColor: '#EBF8F2' },
            'sunset':             { bgType: 'image', bgImage: '',                    splashBgType: 'image', splashBgImage: '',                          splashBgColor: '#FFF5EB' },
            'lavender':           { bgType: 'image', bgImage: '',                    splashBgType: 'image', splashBgImage: '',                          splashBgColor: '#F3EFFB' }
        },
        mrtImage: 'bangkok_mrt_2025.png',
        mrtTitle: '🚇 曼谷捷運圖',
        mrtMapsByCountry: {
            th: [{ id: 'mrt_th_1', title: '曼谷捷運圖 (BTS/MRT)', image: 'bangkok_mrt_2025.png' }],
            jp: [
                { id: 'mrt_jp_1', title: '東京地鐵路線圖', image: 'mrt_jp_1.png' },
                { id: 'mrt_jp_2', title: '大阪地鐵路線圖', image: 'mrt_jp_2.png' }
            ],
            kr: [
                { id: 'mrt_kr_1', title: '首爾地鐵路線圖', image: 'mrt_kr_1.png' },
                { id: 'mrt_kr_2', title: '釜山地鐵路線圖', image: 'mrt_kr_2.png' }
            ],
            hk: [
                { id: 'mrt_hk_1', title: '香港港鐵路線圖', image: 'mrt_hk_1.png' }
            ]
        },
        travelCountry: 'th',
        mapSearchRegion: 'Thailand',
        targetLangName: '泰文',
        targetLangCode: 'th-TH',
        googleTranslateTl: 'th',
        currencySymbol: '฿',
        speechRate: 0.85,
        bgmVolume: 0.3,
        pwaAppId: 'travel-app-2027-thailand',
        pwaShortName: '2027泰國任務',
        skipSplash: false
    };

    // 開發者模式：2 種日系清新雜誌主題 ＋ 2 種經典可愛風專屬主題 ＋ 5 種通用配色主題
    const THEME_PRESETS = [
        {
            id: 'morandi-green',
            group: 'magazine',
            uiStyle: 'magazine',
            name: '🍃 莫蘭迪綠（雜誌）',
            primaryColor: '#7A9684',
            primaryDark: '#55705F',
            accentColor: '#DFC99B',
            bgColor: '#EFF3EF',
            themeYellowBg: '#FBF5E2',
            themeYellowBorder: '#E5D6AD',
            themeBlueBg: '#E6F1F4'
        },
        {
            id: 'milk-tea',
            group: 'magazine',
            uiStyle: 'magazine',
            name: '🧋 溫柔奶茶（雜誌）',
            primaryColor: '#B39177',
            primaryDark: '#8A6950',
            accentColor: '#E5CFA8',
            bgColor: '#F6F1EA',
            themeYellowBg: '#FAF3DF',
            themeYellowBorder: '#E4D2A6',
            themeBlueBg: '#E9F0F4'
        },
        {
            id: 'cute-soda-pop',
            group: 'cute',
            uiStyle: 'classic',
            name: '🍬 蘇打泡泡（可愛）',
            primaryColor: '#3BBAC2',
            primaryDark: '#23959D',
            accentColor: '#FFE066',
            bgColor: '#E9FAFA',
            themeYellowBg: '#FFF9C4',
            themeYellowBorder: '#FFD54F',
            themeBlueBg: '#DCF4FA'
        },
        {
            id: 'cute-honey-pudding',
            group: 'cute',
            uiStyle: 'classic',
            name: '🍮 蜂蜜布丁（可愛）',
            primaryColor: '#EE9E2E',
            primaryDark: '#C87812',
            accentColor: '#FFE169',
            bgColor: '#FFFBEB',
            themeYellowBg: '#FFF3C4',
            themeYellowBorder: '#FFD166',
            themeBlueBg: '#E6F5FE'
        },
        {
            id: 'ocean',
            group: 'classic',
            uiStyle: 'classic',
            name: '🌊 蔚藍海島',
            primaryColor: '#4AA3DF',
            primaryDark: '#3588c0',
            accentColor: '#FFD700',
            bgColor: '#E0F7FA',
            themeYellowBg: '#FFF9C4',
            themeYellowBorder: '#FFD54F',
            themeBlueBg: '#E1F5FE'
        },
        {
            id: 'sakura',
            group: 'classic',
            uiStyle: 'classic',
            name: '🌸 櫻花粉嫩',
            primaryColor: '#EC6D98',
            primaryDark: '#C94A76',
            accentColor: '#FFE082',
            bgColor: '#FFF0F5',
            themeYellowBg: '#FFF9C4',
            themeYellowBorder: '#FFD54F',
            themeBlueBg: '#E1F5FE'
        },
        {
            id: 'matcha',
            group: 'classic',
            uiStyle: 'classic',
            name: '🌿 抹茶森活',
            primaryColor: '#4CAF82',
            primaryDark: '#2F855A',
            accentColor: '#FFD54F',
            bgColor: '#EBF8F2',
            themeYellowBg: '#FFF9C4',
            themeYellowBorder: '#FFD54F',
            themeBlueBg: '#E1F5FE'
        },
        {
            id: 'sunset',
            group: 'classic',
            uiStyle: 'classic',
            name: '🌅 暖陽珊瑚',
            primaryColor: '#F28B50',
            primaryDark: '#D66328',
            accentColor: '#FFD54F',
            bgColor: '#FFF5EB',
            themeYellowBg: '#FFF9C4',
            themeYellowBorder: '#FFD54F',
            themeBlueBg: '#E1F5FE'
        },
        {
            id: 'lavender',
            group: 'classic',
            uiStyle: 'classic',
            name: '💜 薰衣草夢',
            primaryColor: '#8E7CC3',
            primaryDark: '#6752A3',
            accentColor: '#FFD768',
            bgColor: '#F3EFFB',
            themeYellowBg: '#FFF9C4',
            themeYellowBorder: '#FFD54F',
            themeBlueBg: '#E1F5FE'
        }
    ];

    // 預設 13 頁底部導航固定順序（可於開發者模式自訂名稱、開關、排序或新增自訂頁）
    const defaultNavConfig = [
        { id: 'flights',   label: '航班', icon: 'airplane.png',    styleIcons: { magazine: 'airplane_mag.png',    classic: 'airplane.png' },    emoji: '✈️', enabled: true, builtin: true },
        { id: 'hotel',     label: '飯店', icon: 'hotel.png',       styleIcons: { magazine: 'hotel_mag.png',       classic: 'hotel.png' },       emoji: '🏨', enabled: true, builtin: true },
        { id: 'itinerary', label: '行程', icon: 'liti.png',        styleIcons: { magazine: 'liti_mag.png',        classic: 'liti.png' },        emoji: '📅', enabled: true, builtin: true },
        { id: 'mrt',       label: '捷運', icon: 'train.png',       styleIcons: { magazine: 'train_mag.png',       classic: 'train.png' },       emoji: '🚇', enabled: true, builtin: true },
        { id: 'tickets',   label: '票券', icon: 'ticket.png',      styleIcons: { magazine: 'ticket_mag.png',      classic: 'ticket.png' },      emoji: '🎫', enabled: true, builtin: true },
        { id: 'translate', label: '翻譯', icon: 'man.png',         styleIcons: { magazine: 'man_mag.png',         classic: 'man.png' },         emoji: '🗣️', enabled: true, builtin: true },
        { id: 'phrases',   label: '泰文', icon: 'TH flag.png',     styleIcons: { magazine: 'th_flag_mag.png',     classic: 'TH flag.png' },     emoji: '🇹🇭', enabled: true, builtin: true },
        { id: 'shopping',  label: '必買', icon: 'shoppingbag.png', styleIcons: { magazine: 'shoppingbag_mag.png', classic: 'shoppingbag.png' }, emoji: '🛍️', enabled: true, builtin: true },
        { id: 'notes',     label: '筆記', icon: 'note.png',        styleIcons: { magazine: 'note_mag.png',        classic: 'note.png' },        emoji: '📝', enabled: true, builtin: true },
        { id: 'emergency', label: '求助', icon: 'SOS.png',         styleIcons: { magazine: 'sos_mag.png',         classic: 'SOS.png' },         emoji: '🆘', enabled: true, builtin: true },
        { id: 'currency',  label: '匯率', icon: 'currency.png',    styleIcons: { magazine: 'currency_mag.png',    classic: 'currency.png' },    emoji: '💱', enabled: true, builtin: true },
        { id: 'trips',     label: '旅程', icon: 'trips.png',       styleIcons: { magazine: 'trips_mag.png',       classic: 'trips.png' },       emoji: '🧳', enabled: true, builtin: true },
        { id: 'settings',  label: '設定', icon: 'settings.png',    styleIcons: { magazine: 'settings_mag.png',    classic: 'settings.png' },    emoji: '⚙️', enabled: true, builtin: true, locked: true }
    ];

    // 預設急難救助資料（可於開發者模式自由編輯、增刪，方便切換其他國家）
    const defaultEmergency = {
        title: '🆘 泰國急難救助（點擊一鍵撥號）',
        notice: '急難救助專線僅限緊急情況（車禍、搶劫、生命安危）。\n一般領務問題請於上班時間聯繫駐外辦事處。',
        sections: [
            {
                heading: '《台灣外交部》',
                items: [
                    { label: '急難救助專線（海外直撥）', value: '+886-800-085-095', type: 'tel', note: '' },
                    { label: '國內／免付費專線', value: '0800-085-095', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《駐泰國台北經濟文化辦事處》',
                items: [
                    { label: '緊急電話（非上班時間）', value: '+66-81-6664006', type: 'urgent', note: '' },
                    { label: '辦公室電話（上班時間）', value: '+66-2-119-3555', type: 'tel', note: '' },
                    { label: '電子郵件', value: 'tha@mofa.gov.tw', type: 'mailto', note: '' }
                ]
            },
            {
                heading: '《泰國當地緊急電話》',
                items: [
                    { label: '觀光警察', value: '1155', type: 'urgent', note: '中文服務' },
                    { label: '醫療急救中心', value: '1669', type: 'tel', note: '或撥 1554' },
                    { label: '醫療急救備用', value: '1554', type: 'tel', note: '' },
                    { label: '報警專線', value: '191', type: 'tel', note: '' },
                    { label: '消費者保護辦公室', value: '1166', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《外交部 LINE 帳號》',
                items: [
                    { label: '保平安服務專線 LINE ID', value: '@Taiwan119', type: 'text', note: '' }
                ]
            }
        ]
    };

    // --- 內建分類泰文常用語庫（50 句，含泰文原文 + 發音） ---
    const defaultPhrases = [
        { category: '打招呼', zh: '你好', th: 'สวัสดีครับ / ค่ะ', pron: 'Sawasdee (krub / ka)' },
        { category: '打招呼', zh: '謝謝', th: 'ขอบคุณครับ / ค่ะ', pron: 'Khop khun (krub / ka)' },
        { category: '打招呼', zh: '對不起／不好意思', th: 'ขอโทษครับ / ค่ะ', pron: 'Kor tot (krub / ka)' },
        { category: '打招呼', zh: '沒關係', th: 'ไม่เป็นไร', pron: 'Mai pen rai' },
        { category: '打招呼', zh: '是的', th: 'ใช่', pron: 'Chai' },
        { category: '打招呼', zh: '不是', th: 'ไม่ใช่', pron: 'Mai chai' },
        { category: '打招呼', zh: '可以拍照嗎？', th: 'ถ่ายรูปได้ไหม', pron: 'Tai roop dai mai?' },
        { category: '打招呼', zh: '不懂／不明白', th: 'ไม่เข้าใจ', pron: 'Mai kao jai' },

        { category: '餐飲', zh: '好吃', th: 'อร่อย', pron: 'Aroy' },
        { category: '餐飲', zh: '不辣', th: 'ไม่เผ็ด', pron: 'Mai phet' },
        { category: '餐飲', zh: '一點點辣', th: 'เผ็ดนิดหน่อย', pron: 'Phet nit noi' },
        { category: '餐飲', zh: '不要香菜', th: 'ไม่ใส่ผักชี', pron: 'Mai sai pak chee' },
        { category: '餐飲', zh: '少糖／半糖', th: 'หวานน้อย', pron: 'Wan noi' },
        { category: '餐飲', zh: '買單', th: 'เช็คบิล / เก็บตังค์', pron: 'Check bin / Gep tang' },
        { category: '餐飲', zh: '水', th: 'น้ำเปล่า', pron: 'Nam plao' },
        { category: '餐飲', zh: '冰塊', th: 'น้ำแข็ง', pron: 'Nam kaeng' },
        { category: '餐飲', zh: '不要冰塊', th: 'ไม่ใส่น้ำแข็ง', pron: 'Mai sai nam kaeng' },

        { category: '購物', zh: '多少錢？', th: 'เท่าไหร่', pron: 'Tao rai?' },
        { category: '購物', zh: '太貴了', th: 'แพงไป', pron: 'Paeng pai' },
        { category: '購物', zh: '便宜一點可以嗎？', th: 'ลดหน่อยได้ไหม', pron: 'Lot noi dai mai?' },
        { category: '購物', zh: '我想要這個', th: 'เอาอันนี้', pron: 'Ao an nee' },
        { category: '購物', zh: '不要', th: 'ไม่เอา', pron: 'Mai ao' },
        { category: '購物', zh: '有...嗎？', th: 'มี...ไหม', pron: 'Mee ... mai?' },
        { category: '購物', zh: '可以刷卡嗎？', th: 'รับบัตรเครดิตไหม', pron: 'Rab bat credit mai?' },
        { category: '購物', zh: '可以退稅嗎？', th: 'ขอคืนภาษีได้ไหม', pron: 'Kor keun pah-see dai mai?' },

        { category: '交通', zh: '廁所在哪裡？', th: 'ห้องน้ำอยู่ที่ไหน', pron: 'Hong nam yoo tee nai?' },
        { category: '交通', zh: '直走', th: 'ตรงไป', pron: 'Dtrohng bpai' },
        { category: '交通', zh: '左轉', th: 'เลี้ยวซ้าย', pron: 'Liao sai' },
        { category: '交通', zh: '右轉', th: 'เลี้ยวขวา', pron: 'Liao kwa' },
        { category: '交通', zh: '機場', th: 'สนามบิน', pron: 'Sanam bin' },
        { category: '交通', zh: '飯店', th: 'โรงแรม', pron: 'Rong raem' },
        { category: '交通', zh: '計程車', th: 'แท็กซี่', pron: 'Taxi' },
        { category: '交通', zh: '請跳表 (By Meter)', th: 'กดมิเตอร์นะครับ / คะ', pron: 'Got meter na krub / ka' },
        { category: '交通', zh: '停在這裡', th: 'จอดที่นี่', pron: 'Jort tee nee' },
        { category: '交通', zh: '去...', th: 'ไป...', pron: 'Bpai ...' },

        { category: '緊急', zh: '救命／請幫幫我', th: 'ช่วยด้วย', pron: 'Chuay duay' },
        { category: '緊急', zh: '醫院', th: 'โรงพยาบาล', pron: 'Rong payaban' },
        { category: '緊急', zh: '警察', th: 'ตำรวจ', pron: 'Dtam ruat' },
        { category: '緊急', zh: '我迷路了', th: 'ฉันหลงทาง', pron: 'Chan long tang' },
        { category: '緊急', zh: '我生病了／不舒服', th: 'ฉันไม่สบาย', pron: 'Chan mai sabai' },

        { category: '日常', zh: '好', th: 'ดี', pron: 'Dee' },
        { category: '日常', zh: '熱', th: 'ร้อน', pron: 'Ron' },
        { category: '日常', zh: '冷', th: 'หนาว / เย็น', pron: 'Nao / Yen' },
        { category: '日常', zh: '舒服', th: 'สบาย', pron: 'Sabai' },
        { category: '日常', zh: '漂亮', th: 'สวย', pron: 'Suay' },
        { category: '日常', zh: '可愛', th: 'น่ารัก', pron: 'Narak' },
        { category: '日常', zh: '幾點？', th: 'กี่โมง', pron: 'Gee mong?' },
        { category: '日常', zh: '今天', th: 'วันนี้', pron: 'Wan nee' },
        { category: '日常', zh: '明天', th: 'พรุ่งนี้', pron: 'Prung nee' },
        { category: '日常', zh: '現在', th: 'ตอนนี้', pron: 'Dton nee' }
    ];


    // --- 內建多國旅遊預設資料庫（泰國 / 日本 / 韓國：幣別、翻譯、50 句常用會話、官方急難救助電話、地鐵標題與地圖地區） ---
    const defaultPhrasesJP = [
        { category: '打招呼', zh: '你好（白天）', th: 'こんにちは', pron: 'Konnichiwa' },
        { category: '打招呼', zh: '謝謝（禮貌）', th: 'ありがとうございます', pron: 'Arigatou gozaimasu' },
        { category: '打招呼', zh: '不好意思／請問', th: 'すみません', pron: 'Sumimasen' },
        { category: '打招呼', zh: '沒關係／不要緊', th: '大丈夫です', pron: 'Daijoubu desu' },
        { category: '打招呼', zh: '是的', th: 'はい', pron: 'Hai' },
        { category: '打招呼', zh: '不是／不用了', th: 'いいえ', pron: 'Iie' },
        { category: '打招呼', zh: '可以拍照嗎？', th: '写真を撮ってもいいですか', pron: 'Shashin wo tottemo ii desu ka?' },
        { category: '打招呼', zh: '不懂／聽不明白', th: '分かりません', pron: 'Wakarimasen' },

        { category: '餐飲', zh: '好好吃', th: 'おいしいです', pron: 'Oishii desu' },
        { category: '餐飲', zh: '不要辣', th: '辛くないのでお願いします', pron: 'Karakunai no de onegaishimasu' },
        { category: '餐飲', zh: '不要芥末', th: 'わさび抜きでお願いします', pron: 'Wasabi nuki de onegaishimasu' },
        { category: '餐飲', zh: '不要蔥', th: 'ねぎ抜きでお願いします', pron: 'Negi nuki de onegaishimasu' },
        { category: '餐飲', zh: '請給我兒童餐具／兒童椅', th: '子ども用の食器と椅子をお願いします', pron: 'Kodomo-you no shokki to isu wo onegaishimasu' },
        { category: '餐飲', zh: '結帳', th: 'お会計お願いします', pron: 'Okaikei onegaishimasu' },
        { category: '餐飲', zh: '請給我水', th: 'お水をください', pron: 'Omizu wo kudasai' },
        { category: '餐飲', zh: '請給我冰塊', th: '氷をください', pron: 'Koori wo kudasai' },
        { category: '餐飲', zh: '不要冰塊（去冰）', th: '氷抜きでお願いします', pron: 'Koori nuki de onegaishimasu' },

        { category: '購物', zh: '多少錢？', th: 'いくらですか', pron: 'Ikura desu ka?' },
        { category: '購物', zh: '請給我購物袋', th: '袋をください', pron: 'Fukuro wo kudasai' },
        { category: '購物', zh: '可以試穿嗎？', th: '試着してもいいですか', pron: 'Shichaku shitemo ii desu ka?' },
        { category: '購物', zh: '我要這個', th: 'これをください', pron: 'Kore wo kudasai' },
        { category: '購物', zh: '不用了，謝謝', th: '結構です、ありがとうございます', pron: 'Kekkou desu, arigatou gozaimasu' },
        { category: '購物', zh: '有這個嗎？', th: 'これはありますか', pron: 'Kore wa arimasu ka?' },
        { category: '購物', zh: '可以刷卡嗎？', th: 'クレジットカードは使えますか', pron: 'Kurejitto kaado wa tsukaemasu ka?' },
        { category: '購物', zh: '可以免稅／退稅嗎？', th: '免税できますか', pron: 'Menzei dekimasu ka?' },

        { category: '交通', zh: '廁所在哪裡？', th: 'トイレはどこですか', pron: 'Toire wa doko desu ka?' },
        { category: '交通', zh: '直走', th: 'まっすぐ行ってください', pron: 'Massugu itte kudasai' },
        { category: '交通', zh: '左轉', th: '左に曲がってください', pron: 'Hidari ni magatte kudasai' },
        { category: '交通', zh: '右轉', th: '右に曲がってください', pron: 'Migi ni magatte kudasai' },
        { category: '交通', zh: '機場', th: '空港', pron: 'Kuukou' },
        { category: '交通', zh: '飯店', th: 'ホテル', pron: 'Hoteru' },
        { category: '交通', zh: '計程車', th: 'タクシー', pron: 'Takushii' },
        { category: '交通', zh: '請載我到這裡', th: 'ここまでお願いします', pron: 'Koko made onegaishimasu' },
        { category: '交通', zh: '請在這裡停車', th: 'ここで止めてください', pron: 'Koko de tomete kudasai' },
        { category: '交通', zh: '請問這班車有到...嗎？', th: 'この電車はそこに行きますか', pron: 'Kono densha wa soko ni ikimasu ka?' },

        { category: '緊急', zh: '救命／請幫幫我', th: '助けてください', pron: 'Tasukete kudasai' },
        { category: '緊急', zh: '醫院', th: '病院', pron: 'Byouin' },
        { category: '緊急', zh: '警察', th: '警察', pron: 'Keisatsu' },
        { category: '緊急', zh: '我迷路了', th: '道に迷いました', pron: 'Michi ni mayoimashita' },
        { category: '緊急', zh: '我不舒服／生病了', th: '具合が悪いです', pron: 'Guai ga warui desu' },

        { category: '日常', zh: '好的', th: 'いいです', pron: 'Ii desu' },
        { category: '日常', zh: '好熱', th: '暑いです', pron: 'Atsui desu' },
        { category: '日常', zh: '好冷', th: '寒いです', pron: 'Samui desu' },
        { category: '日常', zh: '很舒服', th: '気持ちいいです', pron: 'Kimochi ii desu' },
        { category: '日常', zh: '好漂亮', th: 'きれいです', pron: 'Kirei desu' },
        { category: '日常', zh: '好可愛', th: 'かわいいです', pron: 'Kawaii desu' },
        { category: '日常', zh: '現在幾點？', th: '今何時ですか', pron: 'Ima nanji desu ka?' },
        { category: '日常', zh: '今天', th: '今日', pron: 'Kyou' },
        { category: '日常', zh: '明天', th: '明日', pron: 'Ashita' },
        { category: '日常', zh: '現在', th: '今', pron: 'Ima' }
    ];

    const defaultPhrasesKR = [
        { category: '打招呼', zh: '你好', th: '안녕하세요', pron: 'Annyeonghaseyo' },
        { category: '打招呼', zh: '謝謝', th: '감사합니다', pron: 'Gamsahamnida' },
        { category: '打招呼', zh: '對不起／不好意思', th: '죄송합니다', pron: 'Joesonghamnida' },
        { category: '打招呼', zh: '沒關係', th: '괜찮아요', pron: 'Gwaenchanayo' },
        { category: '打招呼', zh: '是的', th: '네', pron: 'Ne' },
        { category: '打招呼', zh: '不是', th: '아니요', pron: 'Aniyo' },
        { category: '打招呼', zh: '可以拍照嗎？', th: '사진 찍어도 돼요?', pron: 'Sajin jjigeodo dwaeyo?' },
        { category: '打招呼', zh: '聽不懂／不明白', th: '잘 모르겠어요', pron: 'Jal moreugesseoyo' },

        { category: '餐飲', zh: '好好吃', th: '맛있어요', pron: 'Masisseoyo' },
        { category: '餐飲', zh: '請不要辣', th: '안 맵게 해 주세요', pron: 'An maepge hae juseyo' },
        { category: '餐飲', zh: '一點點辣就好', th: '조금만 맵게 해 주세요', pron: 'Jogeumman maepge hae juseyo' },
        { category: '餐飲', zh: '不要加蔥', th: '파 빼 주세요', pron: 'Pa ppae juseyo' },
        { category: '餐飲', zh: '請給我兒童餐椅', th: '아기 의자 있어요?', pron: 'Agi uija isseoyo?' },
        { category: '餐飲', zh: '買單／結帳', th: '계산해 주세요', pron: 'Gyesanhae juseyo' },
        { category: '餐飲', zh: '請給我水', th: '물 좀 주세요', pron: 'Mul jom juseyo' },
        { category: '餐飲', zh: '請給我冰塊', th: '얼음 좀 주세요', pron: 'Eoreum jom juseyo' },
        { category: '餐飲', zh: '不要冰塊（去冰）', th: '얼음 빼 주세요', pron: 'Eoreum ppae juseyo' },

        { category: '購物', zh: '多少錢？', th: '얼마예요?', pron: 'Eolmayeyo?' },
        { category: '購物', zh: '太貴了', th: '너무 비싸요', pron: 'Neomu bissayo' },
        { category: '購物', zh: '可以便宜一點嗎？', th: '조금 깎아 주세요', pron: 'Jogeum kkakka juseyo' },
        { category: '購物', zh: '我要這個', th: '이거 주세요', pron: 'Igeo juseyo' },
        { category: '購物', zh: '不要／不用了', th: '괜찮아요, 안 살게요', pron: 'Gwaenchanayo, an salgeyo' },
        { category: '購物', zh: '有這個嗎？', th: '이거 있어요?', pron: 'Igeo isseoyo?' },
        { category: '購物', zh: '可以刷卡嗎？', th: '카드 돼요?', pron: 'Kadeu dwaeyo?' },
        { category: '購物', zh: '可以退稅嗎？', th: '택스 리펀 돼요?', pron: 'Taekseu ripeon dwaeyo?' },

        { category: '交通', zh: '廁所在哪裡？', th: '화장실이 어디예요?', pron: 'Hwajangsiri eodiyeyo?' },
        { category: '交通', zh: '直走', th: '직진해 주세요', pron: 'Jikjinhae juseyo' },
        { category: '交通', zh: '左轉', th: '좌회전해 주세요', pron: 'Jwahoejeonhae juseyo' },
        { category: '交通', zh: '右轉', th: '우회전해 주세요', pron: 'Uhoejeonhae juseyo' },
        { category: '交通', zh: '機場', th: '공항', pron: 'Gonghang' },
        { category: '交通', zh: '飯店', th: '호텔', pron: 'Hotel' },
        { category: '交通', zh: '計程車', th: '택시', pron: 'Taeksi' },
        { category: '交通', zh: '請載我到這裡', th: '여기로 가 주세요', pron: 'Yeogiro ga juseyo' },
        { category: '交通', zh: '請在這裡停車', th: '여기서 세워 주세요', pron: 'Yeogiseo sewo juseyo' },
        { category: '交通', zh: '地鐵站在哪裡？', th: '지하철역이 어디예요?', pron: 'Jihacheollyeogi eodiyeyo?' },

        { category: '緊急', zh: '救命／請幫幫我', th: '도와주세요', pron: 'Dowajuseyo' },
        { category: '緊急', zh: '醫院', th: '병원', pron: 'Byeongwon' },
        { category: '緊急', zh: '警察', th: '경찰', pron: 'Gyeongchal' },
        { category: '緊急', zh: '我迷路了', th: '길을 잃었어요', pron: 'Gireul ireosseoyo' },
        { category: '緊急', zh: '我不舒服／生病了', th: '몸이 안 좋아요', pron: 'Momi an joayo' },

        { category: '日常', zh: '好', th: '좋아요', pron: 'Joayo' },
        { category: '日常', zh: '好熱', th: '더워요', pron: 'Deowoyo' },
        { category: '日常', zh: '好冷', th: '추워요', pron: 'Chuwoyo' },
        { category: '日常', zh: '很舒服', th: '편해요', pron: 'Pyeonhaeyo' },
        { category: '日常', zh: '好漂亮', th: '예뻐요', pron: 'Yeppeoyo' },
        { category: '日常', zh: '好可愛', th: '귀여워요', pron: 'Gwiyeowoyo' },
        { category: '日常', zh: '現在幾點？', th: '지금 몇 시예요?', pron: 'Jigeum myeot siyeyo?' },
        { category: '日常', zh: '今天', th: '오늘', pron: 'Oneul' },
        { category: '日常', zh: '明天', th: '내일', pron: 'Naeil' },
        { category: '日常', zh: '現在', th: '지금', pron: 'Jigeum' }
    ];

    const defaultEmergencyJP = {
        title: '🆘 日本急難救助（點擊一鍵撥號）',
        notice: '急難救助專線僅供遭遇重大緊急事件（遭逮捕、重大犯罪受害、緊急就醫、生命安危）使用。\n一般護照、簽證等領務問題，請於上班時間撥打代表處辦公室電話。',
        sections: [
            {
                heading: '《台灣外交部》',
                items: [
                    { label: '急難救助專線（海外直撥）', value: '+886-800-085-095', type: 'tel', note: '' },
                    { label: '國內／免付費專線', value: '0800-085-095', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《台北駐日經濟文化代表處》',
                items: [
                    { label: '東京代表處 緊急手機（24H）', value: '+81-80-1009-7179', type: 'urgent', note: '境內直撥 080-1009-7179' },
                    { label: '東京代表處 夜間警衛室', value: '+81-3-3280-7917', type: 'tel', note: '' },
                    { label: '東京代表處 辦公室（上班時間）', value: '+81-3-3280-7811', type: 'tel', note: '' },
                    { label: '大阪辦事處 緊急電話', value: '+81-90-8794-4568', type: 'urgent', note: '境內直撥 090-8794-4568' }
                ]
            },
            {
                heading: '《日本當地緊急電話》',
                items: [
                    { label: '報警專線（警察署）', value: '110', type: 'urgent', note: '' },
                    { label: '救護車／火警專線', value: '119', type: 'urgent', note: '' },
                    { label: '日本查號台', value: '104', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《外交部 LINE 帳號》',
                items: [
                    { label: '保平安服務專線 LINE ID', value: '@Taiwan119', type: 'text', note: '' }
                ]
            }
        ]
    };

    const defaultEmergencyKR = {
        title: '🆘 韓國急難救助（點擊一鍵撥號）',
        notice: '急難救助專線僅供國人緊急求助之用（車禍、搶劫、緊急就醫、生命安危）。\n一般領務與簽證問題請於上班時間（09:00–18:00）撥打代表部辦公室電話。',
        sections: [
            {
                heading: '《台灣外交部》',
                items: [
                    { label: '急難救助專線（海外直撥）', value: '+886-800-085-095', type: 'tel', note: '' },
                    { label: '國內／免付費專線', value: '0800-085-095', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《駐韓國台北代表部》',
                items: [
                    { label: '急難救助行動電話（24H）', value: '+82-10-9080-2761', type: 'urgent', note: '境內直撥 010-9080-2761' },
                    { label: '辦公室電話（上班時間）', value: '+82-2-6329-6000', type: 'tel', note: '' },
                    { label: '電子郵件', value: 'kor@mofa.gov.tw', type: 'mailto', note: '' }
                ]
            },
            {
                heading: '《韓國當地緊急電話》',
                items: [
                    { label: '報警專線', value: '112', type: 'urgent', note: '' },
                    { label: '救護車／火警專線', value: '119', type: 'urgent', note: '' },
                    { label: '韓國旅遊諮詢／中文翻譯', value: '1330', type: 'tel', note: '24H 觀光熱線' }
                ]
            },
            {
                heading: '《外交部 LINE 帳號》',
                items: [
                    { label: '保平安服務專線 LINE ID', value: '@Taiwan119', type: 'text', note: '' }
                ]
            }
        ]
    };


    const defaultPhrasesHK = [
        { category: '打招呼', zh: '你好', th: '你好', pron: 'Nei5 hou2（雷猴）' },
        { category: '打招呼', zh: '謝謝（幫忙／服務）', th: '唔該晒', pron: 'M4 goi1 saai3（唔該晒）' },
        { category: '打招呼', zh: '謝謝（禮物／招待）', th: '多謝晒', pron: 'Do1 ze6 saai3（多謝晒）' },
        { category: '打招呼', zh: '不好意思／借過', th: '唔好意思', pron: 'M4 hou2 ji3 si1（唔好意思）' },
        { category: '打招呼', zh: '沒關係', th: '唔緊要', pron: 'M4 gan2 jiu3（唔緊要）' },
        { category: '打招呼', zh: '好的／可以', th: '好呀', pron: 'Hou2 aa3（好呀）' },
        { category: '打招呼', zh: '不是／不用了', th: '唔係／唔使喇', pron: 'M4 hai6 / M4 sai2 laa3（唔係／唔使啦）' },
        { category: '打招呼', zh: '可以拍照嗎？', th: '可唔可以影相呀？', pron: 'Ho2 m4 ho2 ji5 jing2 soeng2 aa3?（可唔可以影相呀？）' },

        { category: '餐飲', zh: '好好吃', th: '好好食呀', pron: 'Hou2 hou2 sik6 aa3（好好食呀）' },
        { category: '餐飲', zh: '不要辣', th: '唔該走辣', pron: 'M4 goi1 zau2 laat6（唔該走辣）' },
        { category: '餐飲', zh: '微辣就好', th: '少少辣就得', pron: 'Siu2 siu2 laat6 zau6 dak1（少少辣就得）' },
        { category: '餐飲', zh: '不要蔥／香菜', th: '唔該走蔥走芫茜', pron: 'M4 goi1 zau2 cung1 zau2 jyun4 sai1（唔該走蔥走芫茜）' },
        { category: '餐飲', zh: '請給我兒童椅', th: '唔該有冇 BB 凳呀？', pron: 'M4 goi1 jau5 mou5 BB dang3 aa3?（唔該有冇BB凳呀？）' },
        { category: '餐飲', zh: '結帳／買單', th: '唔該埋單', pron: 'M4 goi1 maai4 daan1（唔該埋單）' },
        { category: '餐飲', zh: '請給我水', th: '唔該畀杯水我', pron: 'M4 goi1 bei2 bui1 seoi2 ngo5（唔該俾杯水我）' },
        { category: '餐飲', zh: '少甜／去糖', th: '唔該少甜／走甜', pron: 'M4 goi1 siu2 tim4 / zau2 tim4（唔該少甜／走甜）' },
        { category: '餐飲', zh: '去冰（不要冰塊）', th: '唔該走冰', pron: 'M4 goi1 zau2 bing1（唔該走冰）' },

        { category: '購物', zh: '這個多少錢？', th: '呢個幾多錢呀？', pron: 'Ni1 go3 gei2 do1 cin2 aa3?（呢個幾多錢呀？）' },
        { category: '購物', zh: '太貴了', th: '好貴呀', pron: 'Hou2 gwai3 aa3（好貴呀）' },
        { category: '購物', zh: '可以便宜一點嗎？', th: '平啲得唔得呀？', pron: 'Peng4 di1 dak1 m4 dak1 aa3?（平啲得唔得呀？）' },
        { category: '購物', zh: '我要這個', th: '唔該要呢個', pron: 'M4 goi1 jiu3 ni1 go3（唔該要呢個）' },
        { category: '購物', zh: '先看看，謝謝', th: '我睇下先，唔該', pron: 'Ngo5 tai2 haa5 sin1, m4 goi1（我睇下先，唔該）' },
        { category: '購物', zh: '有新的／別的尺寸嗎？', th: '有冇大一碼／細一碼？', pron: 'Jau5 mou5 daai6 jat1 maa5 / sai3 jat1 maa5?（有冇大一碼／細一碼？）' },
        { category: '購物', zh: '可以刷卡嗎？', th: '可唔可以碌卡呀？', pron: 'Ho2 m4 ho2 ji5 luk1 kaat1 aa3?（可唔可以碌卡呀？）' },
        { category: '購物', zh: '可以用八達通嗎？', th: '可唔可以拍八達通呀？', pron: 'Ho2 m4 ho2 ji5 paak3 baat3 daat6 tung1 aa3?（可唔可以拍八達通呀？）' },

        { category: '交通', zh: '廁所在哪裡？', th: '唔該廁所喺邊呀？', pron: 'M4 goi1 ci3 so2 hai2 bin1 aa3?（唔該廁所喺邊呀？）' },
        { category: '交通', zh: '直走', th: '直行', pron: 'Zik6 haang4（直行）' },
        { category: '交通', zh: '左轉', th: '轉左', pron: 'Zyun3 zo2（轉左）' },
        { category: '交通', zh: '右轉', th: '轉右', pron: 'Zyun3 jau6（轉右）' },
        { category: '交通', zh: '機場', th: '機場', pron: 'Gei1 coeng4（機場）' },
        { category: '交通', zh: '飯店', th: '酒店', pron: 'Zau2 dim3（酒店）' },
        { category: '交通', zh: '計程車', th: '的士', pron: 'Dik1 si2（的士）' },
        { category: '交通', zh: '麻煩去這裡', th: '唔該去呢度', pron: 'M4 goi1 heoi3 ni1 dou6（唔該去呢度）' },
        { category: '交通', zh: '麻煩這裡下車（小巴／的士）', th: '唔該有落！', pron: 'M4 goi1 jau5 lok6!（唔該有落！）' },
        { category: '交通', zh: '港鐵站在哪裡？', th: '唔該港鐵站喺邊呀？', pron: 'M4 goi1 gong2 tit3 zaam6 hai2 bin1 aa3?（唔該港鐵站喺邊呀？）' },

        { category: '緊急', zh: '救命／請幫幫我', th: '救命呀！唔該幫下我', pron: 'Gau3 meng6 aa3! M4 goi1 bong1 haa5 ngo5（救命呀！唔該幫下我）' },
        { category: '緊急', zh: '醫院', th: '醫院', pron: 'Ji1 jyun2（醫院）' },
        { category: '緊急', zh: '警察', th: '警察', pron: 'Ging2 caat3（警察）' },
        { category: '緊急', zh: '我迷路了', th: '我蕩失路呀', pron: 'Ngo5 dong6 sat1 lou6 aa3（我蕩失路呀）' },
        { category: '緊急', zh: '我不舒服', th: '我唔係好舒服', pron: 'Ngo5 m4 hai6 hou2 syu1 fuk6（我唔係好舒服）' },

        { category: '日常', zh: '沒問題／OK', th: '冇問題', pron: 'Mou5 man6 tai4（冇問題）' },
        { category: '日常', zh: '好熱', th: '好熱呀', pron: 'Hou2 jit6 aa3（好熱呀）' },
        { category: '日常', zh: '好冷', th: '好凍呀', pron: 'Hou2 dung3 aa3（好凍呀）' },
        { category: '日常', zh: '聽不懂（可以說國語嗎？）', th: '唔好意思，我唔係好識聽廣東話', pron: 'M4 hou2 ji3 si1, ngo5 m4 hai6 hou2 sik1 teng1 gwong2 dung1 waa2' },
        { category: '日常', zh: '好漂亮', th: '好靚呀', pron: 'Hou2 leng3 aa3（好靚呀）' },
        { category: '日常', zh: '好可愛', th: '好得意呀', pron: 'Hou2 dak1 ji3 aa3（好得意呀）' },
        { category: '日常', zh: '現在幾點？', th: '而家幾點呀？', pron: 'Ji4 gaa1 gei2 dim2 aa3?（而家幾點呀？）' },
        { category: '日常', zh: '今天', th: '今日', pron: 'Gam1 jat6（今日）' },
        { category: '日常', zh: '明天', th: '聽日', pron: 'Ting1 jat6（聽日）' },
        { category: '日常', zh: '現在', th: '而家', pron: 'Ji4 gaa1（而家）' }
    ];

    const defaultEmergencyHK = {
        title: '🆘 香港急難救助（點擊一鍵撥號）',
        notice: '急難救助專線僅供國人緊急求助之用（車禍、搶劫、緊急就醫、生命安危）。\n一般領務與簽證問題請於上班時間撥打辦事處電話。',
        sections: [
            {
                heading: '《台灣外交部》',
                items: [
                    { label: '急難救助專線（海外直撥）', value: '+886-800-085-095', type: 'tel', note: '' },
                    { label: '國內／免付費專線', value: '0800-085-095', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《台北經濟文化辦事處（香港）》',
                items: [
                    { label: '24 小時急難救助電話', value: '+852-6143-9012', type: 'urgent', note: '境內直撥 6143-9012' },
                    { label: '辦公室電話（上班時間）', value: '+852-2525-8315', type: 'tel', note: '' }
                ]
            },
            {
                heading: '《香港當地緊急電話》',
                items: [
                    { label: '報警／急救／火警', value: '999', type: 'urgent', note: '24H 緊急熱線' },
                    { label: '香港警務處熱線', value: '+852-2527-7177', type: 'tel', note: '' },
                    { label: '香港旅遊發展局熱線', value: '+852-2508-1234', type: 'tel', note: '觀光諮詢' }
                ]
            },
            {
                heading: '《外交部 LINE 帳號》',
                items: [
                    { label: '保平安服務專線 LINE ID', value: '@Taiwan119', type: 'text', note: '' }
                ]
            }
        ]
    };

    const COUNTRY_PRESETS = {
        th: {
            code: 'th',
            name: '泰國',
            currencyCode: 'THB',
            flagEmoji: '🇹🇭',
            currencySymbol: '฿',
            targetLangName: '泰文',
            targetLangCode: 'th-TH',
            googleTranslateTl: 'th',
            mapSearchRegion: 'Thailand',
            mrtTitle: '🚇 曼谷捷運圖',
            flagIconClassic: 'TH flag.png',
            flagIconAlt: 'th_flag.png',
            flagIconMagazine: 'th_flag_mag.png',
            phrases: defaultPhrases,
            emergency: defaultEmergency
        },
        jp: {
            code: 'jp',
            name: '日本',
            currencyCode: 'JPY',
            flagEmoji: '🇯🇵',
            currencySymbol: '¥',
            targetLangName: '日文',
            targetLangCode: 'ja-JP',
            googleTranslateTl: 'ja',
            mapSearchRegion: 'Japan',
            mrtTitle: '🚇 日本地鐵圖',
            flagIconClassic: 'JP flag.png',
            flagIconAlt: 'jp_flag.png',
            flagIconMagazine: 'jp_flag_mag.png',
            phrases: defaultPhrasesJP,
            emergency: defaultEmergencyJP
        },
        kr: {
            code: 'kr',
            name: '韓國',
            currencyCode: 'KRW',
            flagEmoji: '🇰🇷',
            currencySymbol: '₩',
            targetLangName: '韓文',
            targetLangCode: 'ko-KR',
            googleTranslateTl: 'ko',
            mapSearchRegion: 'South Korea',
            mrtTitle: '🚇 韓國地鐵圖',
            flagIconClassic: 'KR flag.png',
            flagIconAlt: 'kr_flag.png',
            flagIconMagazine: 'kr_flag_mag.png',
            phrases: defaultPhrasesKR,
            emergency: defaultEmergencyKR
        },
        hk: {
            code: 'hk',
            name: '香港',
            currencyCode: 'HKD',
            flagEmoji: '🇭🇰',
            currencySymbol: 'HK$',
            targetLangName: '粵語',
            targetLangCode: 'zh-HK',
            googleTranslateTl: 'yue',
            mapSearchRegion: 'Hong Kong',
            mrtTitle: '🚇 香港港鐵圖',
            flagIconClassic: 'HK flag.png',
            flagIconAlt: 'hk_flag.png',
            flagIconMagazine: 'hk_flag_mag.png',
            phrases: defaultPhrasesHK,
            emergency: defaultEmergencyHK
        }
    };

    // --- 💱 匯率換算預設幣別與離線基準匯率（1 單位外幣 ＝ X 台幣 TWD） ---
    const CURRENCY_META = {
        THB: { code: 'THB', flag: '🇹🇭', name: '泰銖', symbol: '฿',   defaultRate: 0.95,   quickAmounts: [50, 100, 200, 500, 1000],     cheatAmounts: [20, 50, 100, 250, 500, 1000, 2000, 5000] },
        JPY: { code: 'JPY', flag: '🇯🇵', name: '日圓', symbol: '¥',   defaultRate: 0.215,  quickAmounts: [500, 1000, 3000, 5000, 10000], cheatAmounts: [100, 500, 1000, 2000, 3000, 5000, 10000, 20000] },
        KRW: { code: 'KRW', flag: '🇰🇷', name: '韓元', symbol: '₩',   defaultRate: 0.0235, quickAmounts: [5000, 10000, 30000, 50000, 100000], cheatAmounts: [1000, 5000, 10000, 20000, 30000, 50000, 100000, 200000] },
        HKD: { code: 'HKD', flag: '🇭🇰', name: '港幣', symbol: 'HK$', defaultRate: 4.18,   quickAmounts: [20, 50, 100, 200, 500],       cheatAmounts: [10, 20, 50, 100, 200, 300, 500, 1000] },
        USD: { code: 'USD', flag: '🇺🇸', name: '美元', symbol: 'US$', defaultRate: 32.5,   quickAmounts: [5, 10, 20, 50, 100],          cheatAmounts: [1, 5, 10, 20, 50, 100, 200, 500] }
    };
    const CURRENCY_ORDER = ['THB', 'JPY', 'KRW', 'HKD', 'USD'];
    const defaultCurrencyState = {
        activeCode: 'THB',
        rates: { THB: 0.95, JPY: 0.215, KRW: 0.0235, HKD: 4.18, USD: 32.5 },
        customRates: {},
        updatedAt: 0,
        source: 'default'
    };

    // --- 2027 基底版預設資料 ---
    const defaultData = {
        settings: Object.assign({}, defaultSettings),
        navConfig: defaultNavConfig.map(n => Object.assign({}, n)),
        customPages: {},
        phrasesByCountry: {},
        emergencyByCountry: {},
        flagAssetsByCountry: {},
        currency: JSON.parse(JSON.stringify(defaultCurrencyState)),
        activeTripId: 'trip_default_2027',
        tripCatalog: [],
        emergency: JSON.parse(JSON.stringify(defaultEmergency)),
        flights: {
            outbound: {
                airline: '星宇航空',
                origin: '台北 (TPE) → 曼谷 (BKK)',
                terminal: '第一航廈',
                number: 'JX741',
                date: '2027-03-06',
                time: '09:20',
                boardingTime: '08:40',
                gate: '待公告',
                pnr: '待填入',
                price: '待填入',
                notes: '請提前 2.5 小時抵達機場報到',
                passengers: [
                    { name: '宸宸', seat: '待選位' },
                    { name: '星星', seat: '待選位' }
                ]
            },
            inbound: {
                airline: '星宇航空',
                origin: '曼谷 (BKK) → 台北 (TPE)',
                terminal: '主航廈',
                number: 'JX742',
                date: '2027-03-14',
                time: '13:45',
                boardingTime: '13:05',
                gate: '待公告',
                pnr: '待填入',
                price: '待填入',
                notes: '保留退稅與免稅店時間',
                passengers: [
                    { name: '宸宸', seat: '待選位' },
                    { name: '星星', seat: '待選位' }
                ]
            }
        },
        hotels: [
            {
                name: '芭堤雅飯店（待更新名稱）',
                address: 'Pattaya, Chon Buri, Thailand',
                transport: '機場專車接送前往芭堤雅',
                checkin: '2027-03-06',
                checkout: '2027-03-08',
                voucher: '',
                photo: '',
                surroundings: '海灘、7-11、泰式按摩、親子設施',
                notes: '芭堤雅 3 天 2 夜住宿'
            },
            {
                name: '曼谷飯店（待更新名稱）',
                address: 'Bangkok, Thailand',
                transport: '芭堤雅包車直達曼谷飯店 / 近 BTS',
                checkin: '2027-03-08',
                checkout: '2027-03-14',
                voucher: '',
                photo: '',
                surroundings: '捷運站、百貨商圈、7-11、按摩店',
                notes: '曼谷市區住宿'
            }
        ],
        itinerary: [
            {
                date: '2027-03-06',
                summary: 'Day 1｜出發泰國 → 前往芭堤雅',
                items: [
                    { time: '12:30', title: '抵達曼谷蘇凡納布機場 (BKK)', desc: '領行李、換匯、與包車司機會合', transport: '專車包車往芭堤雅', mapUrl: '', hours: '24H', mustBuy: '', menu: '', voucher: '', photo: '', notes: '' },
                    { time: '14:30', title: '芭堤雅飯店 Check-in', desc: '辦理入住、泳池放風休息', transport: '步行', mapUrl: '', hours: '14:00 入住', mustBuy: '', menu: '', voucher: '', photo: '', notes: '' }
                ]
            },
            {
                date: '2027-03-07',
                summary: 'Day 2｜芭堤雅親子大放電',
                items: [
                    { time: '09:30', title: '芭堤雅主題景點（待安排）', desc: '恐龍樂園 / 水上設施 / 海灘漫步', transport: 'Grab / 包車', mapUrl: '', hours: '09:00-18:00', mustBuy: '', menu: '', voucher: '', photo: '', notes: '' }
                ]
            },
            {
                date: '2027-03-08',
                summary: 'Day 3｜芭堤雅 → 移動前往曼谷',
                items: [
                    { time: '14:00', title: '退房出發前往曼谷', desc: '搭車前往曼谷飯店辦理入住', transport: '包車', mapUrl: '', hours: '', mustBuy: '', menu: '', voucher: '', photo: '', notes: '' }
                ]
            },
            { date: '2027-03-09', summary: 'Day 4｜曼谷市區探索', items: [] },
            { date: '2027-03-10', summary: 'Day 5｜曼谷親子樂園與美食', items: [] },
            { date: '2027-03-11', summary: 'Day 6｜曼谷經典地標與逛街', items: [] },
            { date: '2027-03-12', summary: 'Day 7｜曼谷悠閒探索日', items: [] },
            { date: '2027-03-13', summary: 'Day 8｜伴手禮採買與泰式大餐', items: [] },
            {
                date: '2027-03-14',
                summary: 'Day 9｜滿載而歸 → 平安返台',
                items: [
                    { time: '10:30', title: '前往曼谷機場報到', desc: '退稅、免稅店最後補貨', transport: '機場接送', mapUrl: '', hours: '', mustBuy: '', menu: '', voucher: '', photo: '', notes: '' }
                ]
            }
        ],
        tickets: [
            {
                name: '2027 票券範例（可編輯或刪除）',
                date: '2027-03-07',
                time: '10:00',
                priceAdult: '฿500',
                priceChild: '฿300',
                location: '芭堤雅 / 曼谷',
                image: '',
                spotPhoto: '',
                notes: '可直接上傳 QR Code 憑證與景點照片'
            }
        ],
        phrases: defaultPhrases,
        shoppingCategories: ['飲料零食', '藥妝好物', '伴手禮'],
        shopping: [
            { category: '飲料零食', item: '手標泰式奶茶', price: '140', location: 'Big C / ChaTraMue', link: '', image: '', notes: '紅色原味 / 金色頂級款', done: false },
            { category: '藥妝好物', item: '泰國草本鼻通', price: '25', location: '7-11 / 藥妝店', link: '', image: '', notes: '多買幾支送親友', done: false },
            { category: '伴手禮', item: '小老闆海苔 / 芒果乾', price: '120', location: 'Big C', link: '', image: '', notes: '認明包裝防買錯', done: false }
        ],
        noteCategories: ['行前提醒', '芭堤雅筆記', '曼谷筆記'],
        notes: [
            {
                category: '行前提醒',
                date: '交通提醒',
                location: 'Bangkok & Pattaya',
                mapUrl: '',
                tags: '交通預約, 必看',
                color: '#FFF9C4',
                pinned: true,
                checklist: [
                    { text: '下載 Grab 與 Bolt 叫車 App 並綁定信用卡', done: false },
                    { text: '確認包車司機接機舉牌位置', done: false }
                ],
                content: '計程車記得確認 By Meter (跳表)，或直接使用 Grab / Bolt 叫車！',
                link: '',
                photo: ''
            },
            {
                category: '芭堤雅筆記',
                date: '戲水必備',
                location: 'Pattaya Beach',
                mapUrl: '',
                tags: '親子友善, 必帶',
                color: '#E8F5E9',
                pinned: false,
                checklist: [
                    { text: '兒童泳衣、泳鏡與臂圈', done: false },
                    { text: '高係數防曬乳、曬後蘆薈與防蚊液', done: false }
                ],
                content: '海邊與飯店泳池玩水必備用品清單。',
                link: '',
                photo: ''
            }
        ]
    };

    // --- 狀態變數 ---
    let appData;
    let currentItineraryDayIndex = 0;
    let currentShoppingCategory = '全部';
    let currentNoteCategory = '全部';
    let currentNoteSearchQuery = '';
    let currentNoteQuickFilter = 'all';
    let editingNoteIndex = null;
    let editingNoteBackup = null;
    let editingNoteIsNew = false;
    let currentPhraseCategory = '全部';
    let devModeOpen = true;
    let currentSettingsTab = 'country';
    let currentDevTab = 'assets';
    let currentVisualSubTab = 'bg';
    let currentModulesSubTab = 'pages';
    let currentMrtMapIndex = 0;
    let editingNavTabIndex = null;
    let editingNavTabBackup = null;
    let editingIconStyle = null;
    let editingBgThemeId = null;
    let activePageId = 'itinerary';
    let activeCustomPageId = null;
    let mapScale = 100;
    let currentTripsFilter = 'all';
    let activeTripSyncTimer = null;
    let journalExportTargetSnapshot = null;

    function clone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function safeStr(val) {
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') return '';
        return String(val);
    }

    function getCategoryLabel(val) {
        const s = safeStr(val).trim();
        return s || '未分類';
    }

    function normalizeMediaField(val) {
        if (Array.isArray(val)) {
            const arr = val.map(v => safeStr(v).trim()).filter(Boolean);
            if (arr.length === 0) return '';
            if (arr.length === 1) return arr[0];
            return arr;
        }
        return safeStr(val).trim();
    }

    function getImageListFromField(val) {
        if (Array.isArray(val)) {
            return val.map(v => safeStr(v).trim()).filter(Boolean);
        }
        const s = safeStr(val).trim();
        return s ? [s] : [];
    }

    function packImageListToField(arr) {
        const clean = (Array.isArray(arr) ? arr : []).map(v => safeStr(v).trim()).filter(Boolean);
        if (clean.length === 0) return '';
        if (clean.length === 1) return clean[0];
        return clean;
    }

    function openPhotoLightbox(src) {
        if (!src) return;
        const lb = document.getElementById('photo-lightbox');
        const img = document.getElementById('photo-lightbox-img');
        if (!lb || !img) return;
        img.src = src;
        lb.classList.add('open');
        lb.setAttribute('aria-hidden', 'false');
    }

    function closePhotoLightbox() {
        const lb = document.getElementById('photo-lightbox');
        const img = document.getElementById('photo-lightbox-img');
        if (lb) {
            lb.classList.remove('open');
            lb.setAttribute('aria-hidden', 'true');
        }
        if (img) img.removeAttribute('src');
    }

    function syncCategoriesFromItems(data) {
        const shopUsed = Array.from(new Set((data.shopping || []).map(s => getCategoryLabel(s.category))));
        const shopOrder = Array.isArray(data.shoppingCategories) ? data.shoppingCategories.map(c => safeStr(c).trim()).filter(Boolean) : [];
        const mergedShop = [];
        shopOrder.forEach(c => { if (!mergedShop.includes(c)) mergedShop.push(c); });
        shopUsed.forEach(c => { if (!mergedShop.includes(c)) mergedShop.push(c); });
        data.shoppingCategories = mergedShop;

        const noteUsed = Array.from(new Set((data.notes || []).map(n => getCategoryLabel(n.category))));
        const noteOrder = Array.isArray(data.noteCategories) ? data.noteCategories.map(c => safeStr(c).trim()).filter(Boolean) : [];
        const mergedNote = [];
        noteOrder.forEach(c => { if (!mergedNote.includes(c)) mergedNote.push(c); });
        noteUsed.forEach(c => { if (!mergedNote.includes(c)) mergedNote.push(c); });
        data.noteCategories = mergedNote;
    }

    function normalizeData(raw) {
        const data = (raw && typeof raw === 'object') ? raw : clone(defaultData);

        data.settings = Object.assign({}, defaultSettings, (data.settings && typeof data.settings === 'object') ? data.settings : {});
        data.settings.primaryColor = normalizeHexColor(data.settings.primaryColor, defaultSettings.primaryColor);
        data.settings.primaryDark = normalizeHexColor(data.settings.primaryDark, defaultSettings.primaryDark);
        data.settings.accentColor = normalizeHexColor(data.settings.accentColor, defaultSettings.accentColor);
        data.settings.bgColor = normalizeHexColor(data.settings.bgColor, defaultSettings.bgColor);
        data.settings.themeYellowBg = normalizeHexColor(data.settings.themeYellowBg, defaultSettings.themeYellowBg);
        data.settings.themeYellowBorder = normalizeHexColor(data.settings.themeYellowBorder, defaultSettings.themeYellowBorder);
        data.settings.themeBlueBg = normalizeHexColor(data.settings.themeBlueBg, defaultSettings.themeBlueBg);
        data.settings.bgType = data.settings.bgType === 'solid' ? 'solid' : 'image';
        data.settings.splashBgType = data.settings.splashBgType === 'solid' ? 'solid' : 'image';
        data.settings.splashBgColor = normalizeHexColor(data.settings.splashBgColor, data.settings.bgColor || defaultSettings.splashBgColor);
        data.settings.speechRate = Number(data.settings.speechRate) || 0.85;
        data.settings.bgmVolume = isNaN(Number(data.settings.bgmVolume)) ? 0.3 : Math.min(1, Math.max(0, Number(data.settings.bgmVolume)));
        data.settings.bgImageOpacity = isNaN(Number(data.settings.bgImageOpacity)) ? 0.25 : Math.min(1, Math.max(0, Number(data.settings.bgImageOpacity)));
        data.settings.bgImageBlend = data.settings.bgImageBlend === 'multiply' ? 'multiply' : 'normal';
        const validTileSizes = ['200px', '300px', '450px', 'auto'];
        data.settings.bgTileSize = validTileSizes.includes(data.settings.bgTileSize) ? data.settings.bgTileSize : '300px';
        data.settings.splashTileSize = validTileSizes.includes(data.settings.splashTileSize) ? data.settings.splashTileSize : '300px';
        data.settings.skipSplash = Boolean(data.settings.skipSplash);
        if (!safeStr(data.settings.headerLeftIcon).trim()) {
            data.settings.headerLeftIcon = defaultSettings.headerLeftIcon;
        }
        const rawSA = (data.settings.styleAssets && typeof data.settings.styleAssets === 'object') ? data.settings.styleAssets : {};
        const pickSA = (sk, k) => {
            if (rawSA[sk] && rawSA[sk][k] !== undefined) {
                const v = safeStr(rawSA[sk][k]);
                if (k === 'headerLeftIcon' && !v.trim()) return safeStr(defaultSettings.styleAssets[sk][k]);
                return v;
            }
            if (sk === 'classic' && (k === 'bgImage' || k === 'splashBgImage')) {
                const legacy = safeStr(data.settings[k]).trim();
                if (legacy && legacy !== defaultSettings[k]) return legacy;
            }
            return safeStr(defaultSettings.styleAssets[sk][k]);
        };
        data.settings.styleAssets = {
            magazine: {
                bgImage: pickSA('magazine', 'bgImage'),
                splashBgImage: pickSA('magazine', 'splashBgImage'),
                splashIcon: pickSA('magazine', 'splashIcon'),
                splashPlaneImage: pickSA('magazine', 'splashPlaneImage'),
                headerLeftIcon: pickSA('magazine', 'headerLeftIcon'),
                headerFlagImage: pickSA('magazine', 'headerFlagImage')
            },
            classic: {
                bgImage: pickSA('classic', 'bgImage'),
                splashBgImage: pickSA('classic', 'splashBgImage'),
                splashIcon: pickSA('classic', 'splashIcon'),
                splashPlaneImage: pickSA('classic', 'splashPlaneImage'),
                headerLeftIcon: pickSA('classic', 'headerLeftIcon'),
                headerFlagImage: pickSA('classic', 'headerFlagImage')
            }
        };

        const validThemeIds = THEME_PRESETS.map(t => t.id);
        let resolvedThemeId = safeStr(data.settings.activeThemeId).trim();
        if (!validThemeIds.includes(resolvedThemeId)) {
            const matched = THEME_PRESETS.find(t =>
                safeStr(data.settings.primaryColor).toLowerCase() === t.primaryColor.toLowerCase() &&
                safeStr(data.settings.bgColor).toLowerCase() === t.bgColor.toLowerCase()
            );
            resolvedThemeId = matched ? matched.id : (data.settings.uiStyle === 'classic' ? 'cute-soda-pop' : 'morandi-green');
        }
        data.settings.activeThemeId = resolvedThemeId;

        const hasRawTBA = Boolean(data.settings.themeBgAssets && typeof data.settings.themeBgAssets === 'object');
        const rawTBA = hasRawTBA ? data.settings.themeBgAssets : {};
        const normTBA = {};
        THEME_PRESETS.forEach(t => {
            const defEntry = defaultSettings.themeBgAssets[t.id] || { bgType: 'image', bgImage: '', splashBgType: 'image', splashBgImage: '', splashBgColor: t.bgColor };
            const rawEntry = (rawTBA[t.id] && typeof rawTBA[t.id] === 'object') ? rawTBA[t.id] : null;
            let bgTypeVal = rawEntry && rawEntry.bgType === 'solid' ? 'solid' : (rawEntry && rawEntry.bgType === 'image' ? 'image' : defEntry.bgType);
            let bgImgVal = (rawEntry && rawEntry.bgImage !== undefined) ? safeStr(rawEntry.bgImage) : safeStr(defEntry.bgImage);
            let splashTypeVal = rawEntry && rawEntry.splashBgType === 'solid' ? 'solid' : (rawEntry && rawEntry.splashBgType === 'image' ? 'image' : defEntry.splashBgType);
            let splashImgVal = (rawEntry && rawEntry.splashBgImage !== undefined) ? safeStr(rawEntry.splashBgImage) : safeStr(defEntry.splashBgImage);
            let splashColVal = normalizeHexColor(rawEntry && rawEntry.splashBgColor, defEntry.splashBgColor || t.bgColor);

            // 向下相容舊版：若舊設定尚未建立 themeBgAssets 且使用者已上傳自訂背景圖或設為純色，自動保留到目前主題
            if (!hasRawTBA && t.id === resolvedThemeId) {
                const sk = data.settings.uiStyle === 'classic' ? 'classic' : 'magazine';
                if (data.settings.bgType === 'solid') bgTypeVal = 'solid';
                if (data.settings.splashBgType === 'solid') splashTypeVal = 'solid';
                const prevStyleBg = safeStr(data.settings.styleAssets[sk] && data.settings.styleAssets[sk].bgImage).trim();
                const prevStyleSplash = safeStr(data.settings.styleAssets[sk] && data.settings.styleAssets[sk].splashBgImage).trim();
                if (prevStyleBg && prevStyleBg !== defaultSettings.styleAssets[sk].bgImage) bgImgVal = prevStyleBg;
                if (prevStyleSplash && prevStyleSplash !== defaultSettings.styleAssets[sk].splashBgImage) splashImgVal = prevStyleSplash;
                splashColVal = normalizeHexColor(data.settings.splashBgColor, splashColVal);
            }

            normTBA[t.id] = {
                bgType: bgTypeVal,
                bgImage: bgImgVal,
                splashBgType: splashTypeVal,
                splashBgImage: splashImgVal,
                splashBgColor: splashColVal
            };
        });
        data.settings.themeBgAssets = normTBA;

        if (!data.flights || typeof data.flights !== 'object') data.flights = clone(defaultData.flights);
        ['outbound', 'inbound'].forEach(leg => {
            if (!data.flights[leg] || typeof data.flights[leg] !== 'object') data.flights[leg] = clone(defaultData.flights[leg]);
            ['airline', 'origin', 'terminal', 'number', 'date', 'time', 'boardingTime', 'gate', 'pnr', 'price', 'notes'].forEach(k => {
                data.flights[leg][k] = safeStr(data.flights[leg][k]);
            });
            if (!Array.isArray(data.flights[leg].passengers)) data.flights[leg].passengers = [];
            data.flights[leg].passengers = data.flights[leg].passengers.map(p => ({
                name: safeStr(p && p.name),
                seat: safeStr(p && p.seat)
            }));
        });

        if (!Array.isArray(data.hotels)) data.hotels = clone(defaultData.hotels);
        data.hotels = data.hotels.map(h => ({
            name: safeStr(h && h.name),
            address: safeStr(h && h.address),
            transport: safeStr(h && h.transport),
            checkin: safeStr(h && h.checkin),
            checkout: safeStr(h && h.checkout),
            voucher: normalizeMediaField(h && h.voucher),
            photo: normalizeMediaField(h && h.photo),
            surroundings: safeStr(h && h.surroundings),
            notes: safeStr(h && h.notes)
        }));

        if (!Array.isArray(data.itinerary)) data.itinerary = clone(defaultData.itinerary);
        data.itinerary = data.itinerary.map(day => ({
            date: safeStr(day && day.date),
            summary: safeStr(day && day.summary),
            items: Array.isArray(day && day.items) ? day.items.map(it => ({
                time: safeStr(it && it.time),
                title: safeStr(it && it.title),
                desc: safeStr(it && it.desc),
                transport: safeStr(it && it.transport),
                mapUrl: safeStr(it && it.mapUrl),
                hours: safeStr(it && it.hours),
                mustBuy: safeStr(it && it.mustBuy),
                menu: safeStr(it && it.menu),
                voucher: normalizeMediaField(it && it.voucher),
                photo: normalizeMediaField(it && it.photo),
                notes: safeStr(it && it.notes)
            })) : []
        }));

        if (!Array.isArray(data.tickets)) data.tickets = [];
        data.tickets = data.tickets.map(t => ({
            name: safeStr(t && t.name),
            date: safeStr(t && t.date),
            time: safeStr(t && t.time),
            priceAdult: safeStr(t && t.priceAdult),
            priceChild: safeStr(t && t.priceChild),
            location: safeStr(t && t.location),
            image: normalizeMediaField(t && t.image),
            spotPhoto: normalizeMediaField(t && t.spotPhoto),
            notes: safeStr(t && t.notes)
        }));

        if (!Array.isArray(data.phrases)) data.phrases = clone(defaultPhrases);
        data.phrases = data.phrases.map(p => ({
            category: safeStr(p && p.category).trim() || '日常',
            zh: safeStr(p && p.zh),
            th: safeStr(p && p.th),
            pron: safeStr(p && p.pron)
        }));

        if (!Array.isArray(data.shopping)) data.shopping = [];
        data.shopping = data.shopping.map(s => ({
            category: safeStr(s && s.category),
            item: safeStr(s && s.item),
            price: safeStr(s && s.price),
            location: safeStr(s && s.location),
            link: safeStr(s && s.link),
            image: normalizeMediaField(s && s.image),
            notes: safeStr(s && s.notes),
            done: Boolean(s && s.done)
        }));

        if (!Array.isArray(data.notes)) data.notes = [];
        const validNoteColors = ['#FFF9C4', '#E8F5E9', '#E1F5FE', '#FCE4EC', '#FFFFFF'];
        data.notes = data.notes.map(n => {
            const rawColor = normalizeHexColor(n && n.color, '#FFF9C4');
            return {
                category: safeStr(n && n.category).trim() || '行前提醒',
                date: safeStr(n && n.date),
                location: safeStr(n && n.location),
                mapUrl: safeStr(n && n.mapUrl),
                tags: safeStr(n && n.tags),
                color: validNoteColors.includes(rawColor) ? rawColor : '#FFF9C4',
                pinned: Boolean(n && n.pinned),
                checklist: Array.isArray(n && n.checklist) ? n.checklist.map(c => ({
                    text: safeStr(c && c.text),
                    done: Boolean(c && c.done)
                })) : [],
                content: safeStr(n && n.content),
                link: safeStr(n && n.link),
                photo: normalizeMediaField(n && n.photo)
            };
        });

        // 標準化導航頁籤設定（確保內建 10 頁都在清單中，並保留作法 A 雙風格預設 Icon）
        if (!Array.isArray(data.navConfig) || !data.navConfig.length) {
            data.navConfig = clone(defaultNavConfig);
        } else {
            const seen = new Set();
            data.navConfig = data.navConfig.filter(n => n && n.id && !seen.has(n.id) && (seen.add(n.id), true)).map(n => {
                const def = defaultNavConfig.find(d => d.id === n.id);
                const defSI = (def && def.styleIcons) ? def.styleIcons : { magazine: '', classic: '' };
                const rawSI = (n.styleIcons && typeof n.styleIcons === 'object') ? n.styleIcons : null;
                return {
                    id: safeStr(n.id),
                    label: safeStr(n.label).trim() || (def ? def.label : '自訂頁'),
                    icon: safeStr(n.icon) || (def ? def.icon : ''),
                    styleIcons: {
                        magazine: (rawSI && rawSI.magazine !== undefined) ? safeStr(rawSI.magazine) : safeStr(defSI.magazine),
                        classic: (rawSI && rawSI.classic !== undefined) ? safeStr(rawSI.classic) : safeStr(defSI.classic)
                    },
                    emoji: safeStr(n.emoji) || (def ? def.emoji : '📌'),
                    enabled: n.id === 'settings' ? true : (n.enabled !== false),
                    builtin: Boolean(def),
                    locked: n.id === 'settings'
                };
            });
            defaultNavConfig.forEach(def => {
                if (!seen.has(def.id)) {
                    const settingsPos = data.navConfig.findIndex(item => item.id === 'settings');
                    if (def.id !== 'settings' && settingsPos >= 0) {
                        data.navConfig.splice(settingsPos, 0, clone(def));
                    } else {
                        data.navConfig.push(clone(def));
                    }
                }
            });
        }

        if (!data.customPages || typeof data.customPages !== 'object') data.customPages = {};
        data.navConfig.forEach(n => {
            if (!n.builtin) {
                if (!Array.isArray(data.customPages[n.id])) data.customPages[n.id] = [];
                data.customPages[n.id] = data.customPages[n.id].map(it => ({
                    title: safeStr(it && it.title),
                    content: safeStr(it && it.content),
                    link: safeStr(it && it.link),
                    photo: normalizeMediaField(it && it.photo)
                }));
            }
        });

        if (!data.emergency || typeof data.emergency !== 'object' || !Array.isArray(data.emergency.sections)) {
            data.emergency = clone(defaultEmergency);
        } else {
            data.emergency.title = safeStr(data.emergency.title) || defaultEmergency.title;
            data.emergency.notice = safeStr(data.emergency.notice);
            data.emergency.sections = data.emergency.sections.map(sec => ({
                heading: safeStr(sec && sec.heading),
                items: Array.isArray(sec && sec.items) ? sec.items.map(it => ({
                    label: safeStr(it && it.label),
                    value: safeStr(it && it.value),
                    type: ['tel', 'urgent', 'mailto', 'text'].includes(it && it.type) ? it.type : 'tel',
                    note: safeStr(it && it.note)
                })) : []
            }));
        }

        const validCountryCodes = Object.keys(COUNTRY_PRESETS);
        let cCode = safeStr(data.settings.travelCountry).trim().toLowerCase();
        if (!validCountryCodes.includes(cCode)) {
            const tl = safeStr(data.settings.googleTranslateTl).trim().toLowerCase();
            const langCode = safeStr(data.settings.targetLangCode).trim().toLowerCase();
            cCode = (tl === 'ja') ? 'jp' : ((tl === 'ko') ? 'kr' : ((tl === 'yue' || langCode === 'zh-hk') ? 'hk' : 'th'));
        }
        data.settings.travelCountry = cCode;
        if (!data.phrasesByCountry || typeof data.phrasesByCountry !== 'object') data.phrasesByCountry = {};
        if (!data.emergencyByCountry || typeof data.emergencyByCountry !== 'object') data.emergencyByCountry = {};
        if (!data.flagAssetsByCountry || typeof data.flagAssetsByCountry !== 'object') data.flagAssetsByCountry = {};
        const rawCur = (data.currency && typeof data.currency === 'object') ? data.currency : {};
        const normRates = Object.assign({}, defaultCurrencyState.rates);
        if (rawCur.rates && typeof rawCur.rates === 'object') {
            CURRENCY_ORDER.forEach(k => {
                const v = Number(rawCur.rates[k]);
                if (!isNaN(v) && v > 0) normRates[k] = v;
            });
        }
        const normCustomRates = {};
        if (rawCur.customRates && typeof rawCur.customRates === 'object') {
            CURRENCY_ORDER.forEach(k => {
                const v = Number(rawCur.customRates[k]);
                if (!isNaN(v) && v > 0) normCustomRates[k] = v;
            });
        }
        data.currency = {
            activeCode: CURRENCY_META[rawCur.activeCode] ? rawCur.activeCode : (COUNTRY_PRESETS[cCode].currencyCode || 'THB'),
            rates: normRates,
            customRates: normCustomRates,
            updatedAt: Number(rawCur.updatedAt) || 0,
            source: safeStr(rawCur.source) || 'default'
        };

        if (!Array.isArray(data.tripCatalog)) data.tripCatalog = [];
        data.tripCatalog = data.tripCatalog
            .filter(t => t && t.id)
            .map(t => ({
                id: safeStr(t.id),
                title: safeStr(t.title).trim() || '未命名旅程',
                subtitle: safeStr(t.subtitle).trim(),
                country: COUNTRY_PRESETS[safeStr(t.country).trim().toLowerCase()] ? safeStr(t.country).trim().toLowerCase() : 'th',
                daysCount: Number(t.daysCount) || 0,
                hotelsCount: Number(t.hotelsCount) || 0,
                shoppingCount: Number(t.shoppingCount) || 0,
                notesCount: Number(t.notesCount) || 0,
                note: safeStr(t.note).trim(),
                savedAt: Number(t.savedAt) || Date.now(),
                updatedAt: Number(t.updatedAt) || Date.now()
            }));

        if (!safeStr(data.activeTripId).trim() || !data.tripCatalog.some(t => t.id === data.activeTripId)) {
            const firstId = safeStr(data.activeTripId).trim() || ('trip_' + Date.now());
            data.activeTripId = firstId;
            if (!data.tripCatalog.some(t => t.id === firstId)) {
                data.tripCatalog.unshift({
                    id: firstId,
                    title: safeStr(data.settings.appTitle).trim() || defaultSettings.appTitle,
                    subtitle: safeStr(data.settings.appSubtitle).trim(),
                    country: data.settings.travelCountry || 'th',
                    daysCount: (data.itinerary || []).length,
                    hotelsCount: (data.hotels || []).length,
                    shoppingCount: (data.shopping || []).length,
                    notesCount: (data.notes || []).length,
                    note: '',
                    savedAt: Date.now(),
                    updatedAt: Date.now()
                });
            }
        }

        syncCategoriesFromItems(data);
        return data;
    }

    function persistLastStyleSettings() {
        if (!appData || !appData.settings) return;
        const nowTs = Date.now();
        appData.settings.settingsSavedAt = nowTs;
        const styleSnap = {
            settings: clone(appData.settings),
            navConfig: clone(appData.navConfig || defaultNavConfig),
            savedAt: nowTs
        };
        try { localStorage.setItem(LAST_STYLE_STORAGE_KEY, JSON.stringify(styleSnap)); } catch (e) {}
        try { saveHdAssetToIDB(LAST_STYLE_IDB_KEY, styleSnap).catch(() => {}); } catch (e) {}
    }

    function mergeSavedStyleSnapshot(targetData, styleSnap) {
        if (!targetData || !styleSnap || typeof styleSnap !== 'object') return false;
        if (!styleSnap.settings || typeof styleSnap.settings !== 'object') return false;
        const curTs = Number(targetData.settings && targetData.settings.settingsSavedAt) || 0;
        const snapTs = Number(styleSnap.savedAt || (styleSnap.settings && styleSnap.settings.settingsSavedAt)) || 0;
        if (snapTs >= curTs) {
            targetData.settings = Object.assign({}, targetData.settings, clone(styleSnap.settings));
            if (Array.isArray(styleSnap.navConfig) && styleSnap.navConfig.length) {
                targetData.navConfig = clone(styleSnap.navConfig);
            }
            return true;
        }
        return false;
    }

    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const parsedMain = stored ? JSON.parse(stored) : clone(defaultData);
        try {
            const lastStyleRaw = localStorage.getItem(LAST_STYLE_STORAGE_KEY);
            if (lastStyleRaw) {
                const lastStyleObj = JSON.parse(lastStyleRaw);
                mergeSavedStyleSnapshot(parsedMain, lastStyleObj);
            }
        } catch (e2) {}
        appData = normalizeData(parsedMain);
    } catch (e) {
        appData = normalizeData(clone(defaultData));
    }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(appData)); } catch (e) {}
    persistLastStyleSettings();

    function normalizeHexColor(val, fallback) {
        let s = safeStr(val).trim();
        if (!s) return fallback;
        if (!s.startsWith('#')) s = '#' + s;
        if (/^#[0-9a-fA-F]{3}$/.test(s)) {
            s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
        }
        return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
    }

    function hexToRgbStr(hex, fallback) {
        const clean = normalizeHexColor(hex, fallback || '#7A9684').slice(1);
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        return `${r}, ${g}, ${b}`;
    }

    function getActiveStyleKey() {
        return (appData && appData.settings && appData.settings.uiStyle === 'classic') ? 'classic' : 'magazine';
    }

    function getEditingIconStyle() {
        if (editingIconStyle === 'magazine' || editingIconStyle === 'classic') return editingIconStyle;
        return getActiveStyleKey();
    }

    function getStyleNameLabel(styleKey) {
        return styleKey === 'classic' ? '✨ 經典可愛風' : '📖 日系清新雜誌風';
    }

    function ensureStyleAssetsObj() {
        if (!appData.settings.styleAssets || typeof appData.settings.styleAssets !== 'object') {
            appData.settings.styleAssets = clone(defaultSettings.styleAssets);
        }
        ['magazine', 'classic'].forEach(sk => {
            if (!appData.settings.styleAssets[sk] || typeof appData.settings.styleAssets[sk] !== 'object') {
                appData.settings.styleAssets[sk] = clone(defaultSettings.styleAssets[sk]);
            }
        });
    }

    function getResolvedSettingAsset(key, styleKey) {
        const s = appData.settings || defaultSettings;
        const sk = styleKey || getActiveStyleKey();
        const override = s.styleAssets && s.styleAssets[sk] ? safeStr(s.styleAssets[sk][key]).trim() : '';
        if (override === '__NONE__') return '';
        if (override) {
            const resolvedOverride = resolveAssetValue(override);
            if (resolvedOverride) return resolvedOverride;
        }
        return resolveAssetValue(s[key]);
    }

    function getResolvedNavIcon(tab, styleKey) {
        if (!tab) return '';
        const sk = styleKey || getActiveStyleKey();
        const override = (tab.styleIcons && typeof tab.styleIcons === 'object') ? safeStr(tab.styleIcons[sk]).trim() : '';
        if (override === '__EMOJI__') return '';
        if (override) return override;
        return safeStr(tab.icon).trim();
    }

    function getThemePresetById(themeId) {
        return THEME_PRESETS.find(t => t.id === themeId) || null;
    }

    function getActiveThemeId() {
        const cur = safeStr(appData && appData.settings && appData.settings.activeThemeId).trim();
        if (getThemePresetById(cur)) return cur;
        return getActiveStyleKey() === 'classic' ? 'cute-soda-pop' : 'morandi-green';
    }

    function getEditingBgThemeId() {
        if (editingBgThemeId && getThemePresetById(editingBgThemeId)) return editingBgThemeId;
        return getActiveThemeId();
    }

    function ensureThemeBgAssetsObj() {
        if (!appData.settings.themeBgAssets || typeof appData.settings.themeBgAssets !== 'object') {
            appData.settings.themeBgAssets = clone(defaultSettings.themeBgAssets);
        }
        THEME_PRESETS.forEach(t => {
            if (!appData.settings.themeBgAssets[t.id] || typeof appData.settings.themeBgAssets[t.id] !== 'object') {
                const defEntry = defaultSettings.themeBgAssets[t.id] || { bgType: 'image', bgImage: '', splashBgType: 'image', splashBgImage: '', splashBgColor: t.bgColor };
                appData.settings.themeBgAssets[t.id] = clone(defEntry);
            }
        });
    }

    function getEffectiveThemeIdForStyle(styleKey) {
        const activeTid = getActiveThemeId();
        const preset = getThemePresetById(activeTid);
        if (!preset) return styleKey === 'classic' ? 'cute-soda-pop' : 'morandi-green';
        // 若使用者已為此主題上傳自訂背景圖或設為純色，切換排版風格時仍優先保留該主題的背景設定
        ensureThemeBgAssetsObj();
        const tba = appData.settings.themeBgAssets[activeTid];
        if (tba && (isUploadedImageRef(tba.bgImage) || isUploadedImageRef(tba.splashBgImage) || tba.bgType === 'solid' || tba.splashBgType === 'solid')) {
            return activeTid;
        }
        // 若使用者手動切換了排版風格而未切換專屬主題，風格專屬主題與現行風格不符時回退使用風格底圖
        if (preset.group === 'magazine' && styleKey === 'classic') return null;
        if (preset.group === 'cute' && styleKey === 'magazine') return null;
        return activeTid;
    }

    function getResolvedThemeBgConfig(themeId, styleKey) {
        ensureStyleAssetsObj();
        ensureThemeBgAssetsObj();
        const s = appData.settings || defaultSettings;
        const sk = styleKey || getActiveStyleKey();
        const tba = (themeId && s.themeBgAssets && s.themeBgAssets[themeId]) ? s.themeBgAssets[themeId] : null;
        const styleBg = getResolvedSettingAsset('bgImage', sk);
        const styleSplash = getResolvedSettingAsset('splashBgImage', sk);
        const defBg = resolveAssetValue(s.bgImage) || safeStr(defaultSettings.bgImage).trim();
        const defSplash = resolveAssetValue(s.splashBgImage) || safeStr(defaultSettings.splashBgImage).trim();

        const bgType = tba ? (tba.bgType === 'solid' ? 'solid' : 'image') : (s.bgType === 'solid' ? 'solid' : 'image');
        const splashBgType = tba ? (tba.splashBgType === 'solid' ? 'solid' : 'image') : (s.splashBgType === 'solid' ? 'solid' : 'image');

        let bgChain = [];
        const rawThemeBg = tba ? safeStr(tba.bgImage).trim() : '';
        const resolvedThemeBg = rawThemeBg === '__NONE__' ? '' : resolveAssetValue(rawThemeBg);
        if (rawThemeBg === '__NONE__') {
            bgChain = [];
        } else {
            [resolvedThemeBg, styleBg, defBg].forEach(u => {
                if (u && !bgChain.includes(u)) bgChain.push(u);
            });
        }

        let splashBgChain = [];
        const rawThemeSplash = tba ? safeStr(tba.splashBgImage).trim() : '';
        const resolvedThemeSplash = rawThemeSplash === '__NONE__' ? '' : resolveAssetValue(rawThemeSplash);
        if (rawThemeSplash === '__NONE__') {
            splashBgChain = [];
        } else {
            [resolvedThemeSplash, styleSplash, defSplash].forEach(u => {
                if (u && !splashBgChain.includes(u)) splashBgChain.push(u);
            });
        }

        const splashBgColor = normalizeHexColor(
            tba && tba.splashBgColor ? tba.splashBgColor : s.splashBgColor,
            normalizeHexColor(s.bgColor, defaultSettings.bgColor)
        );

        return { bgType, bgChain, splashBgType, splashBgChain, splashBgColor, rawThemeBg, rawThemeSplash };
    }

    function applyBgImageChain(el, urlList) {
        if (!el) return;
        const chain = (urlList || [])
            .map(u => safeStr(u).trim())
            .filter((u, idx, arr) => u && arr.indexOf(u) === idx);
        const reqId = String(Number(el.dataset.bgReqId || '0') + 1);
        el.dataset.bgReqId = reqId;

        if (!chain.length) {
            el.style.backgroundImage = 'none';
            return;
        }
        const tryIndex = (idx) => {
            if (el.dataset.bgReqId !== reqId) return;
            const current = chain[idx];
            if (!current) {
                el.style.backgroundImage = 'none';
                return;
            }
            el.style.backgroundImage = `url('${current.replace(/'/g, "\\'")}')`;
            if (current.startsWith('data:image/') || idx >= chain.length - 1) {
                return;
            }
            const probe = new Image();
            probe.onerror = function() {
                tryIndex(idx + 1);
            };
            probe.src = current;
        };
        tryIndex(0);
    }

    function handleThumbFallback(imgEl) {
        if (!imgEl) return;
        const list = safeStr(imgEl.dataset.fallbacks).split('||').filter(Boolean);
        const nextIdx = Number(imgEl.dataset.fbIdx || '0');
        if (nextIdx < list.length) {
            imgEl.dataset.fbIdx = String(nextIdx + 1);
            imgEl.src = list[nextIdx];
            imgEl.style.opacity = '0.68';
        } else {
            imgEl.onerror = null;
            imgEl.style.opacity = '0.25';
        }
    }


    function getActiveCountryCode() {
        const c = safeStr(appData && appData.settings && appData.settings.travelCountry).trim().toLowerCase();
        return COUNTRY_PRESETS[c] ? c : 'th';
    }

    function getActiveCountryPreset() {
        return COUNTRY_PRESETS[getActiveCountryCode()] || COUNTRY_PRESETS.th;
    }

    function snapshotCurrentCountryFlagAssets() {
        ensureStyleAssetsObj();
        const s = appData.settings;
        const phraseTab = (appData.navConfig || []).find(n => n.id === 'phrases');
        return {
            headerFlagImage: safeStr(s.headerFlagImage),
            headerFlagClassic: safeStr(s.styleAssets.classic.headerFlagImage),
            headerFlagMagazine: safeStr(s.styleAssets.magazine.headerFlagImage),
            navIcon: phraseTab ? safeStr(phraseTab.icon) : '',
            navIconClassic: (phraseTab && phraseTab.styleIcons) ? safeStr(phraseTab.styleIcons.classic) : '',
            navIconMagazine: (phraseTab && phraseTab.styleIcons) ? safeStr(phraseTab.styleIcons.magazine) : ''
        };
    }

    function applyCountryFlagAssets(countryCode, savedFlags) {
        const preset = COUNTRY_PRESETS[countryCode] || COUNTRY_PRESETS.th;
        ensureStyleAssetsObj();
        const s = appData.settings;
        const useSaved = savedFlags && typeof savedFlags === 'object';

        s.headerFlagImage = (useSaved && savedFlags.headerFlagImage !== undefined && savedFlags.headerFlagImage !== '')
            ? savedFlags.headerFlagImage
            : preset.flagIconClassic;
        s.styleAssets.classic.headerFlagImage = (useSaved && savedFlags.headerFlagClassic !== undefined && savedFlags.headerFlagClassic !== '')
            ? savedFlags.headerFlagClassic
            : preset.flagIconClassic;
        s.styleAssets.magazine.headerFlagImage = (useSaved && savedFlags.headerFlagMagazine !== undefined && savedFlags.headerFlagMagazine !== '')
            ? savedFlags.headerFlagMagazine
            : preset.flagIconMagazine;

        const phraseTab = (appData.navConfig || []).find(n => n.id === 'phrases');
        if (phraseTab) {
            phraseTab.label = preset.targetLangName;
            phraseTab.emoji = preset.flagEmoji;
            phraseTab.icon = (useSaved && savedFlags.navIcon !== undefined && savedFlags.navIcon !== '')
                ? savedFlags.navIcon
                : preset.flagIconClassic;
            if (!phraseTab.styleIcons || typeof phraseTab.styleIcons !== 'object') {
                phraseTab.styleIcons = { magazine: '', classic: '' };
            }
            phraseTab.styleIcons.classic = (useSaved && savedFlags.navIconClassic !== undefined && savedFlags.navIconClassic !== '')
                ? savedFlags.navIconClassic
                : preset.flagIconClassic;
            phraseTab.styleIcons.magazine = (useSaved && savedFlags.navIconMagazine !== undefined && savedFlags.navIconMagazine !== '')
                ? savedFlags.navIconMagazine
                : preset.flagIconMagazine;
        }
    }

    function renderCountrySwitcherUI() {
        const curCode = getActiveCountryCode();
        const preset = COUNTRY_PRESETS[curCode] || COUNTRY_PRESETS.th;
        const s = appData.settings || defaultSettings;
        const isMag = getActiveStyleKey() === 'magazine';
        const activeFlagFile = isMag ? preset.flagIconMagazine : preset.flagIconClassic;

        document.querySelectorAll('#country-preset-grid .country-preset-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.country === curCode);
            const c = btn.dataset.country;
            const img = btn.querySelector('.country-flag-img');
            const cp = COUNTRY_PRESETS[c];
            if (img && cp) {
                const targetSrc = isMag ? cp.flagIconMagazine : cp.flagIconClassic;
                if (img.dataset.boundStyle !== (isMag ? 'mag' : 'classic')) {
                    img.dataset.boundStyle = isMag ? 'mag' : 'classic';
                    img.dataset.flagStep = '0';
                    img.onerror = function() { applyCountrySvgFlag(this, c); };
                    img.src = targetSrc;
                }
            }
        });

        const summaryEl = document.getElementById('country-summary-box');
        if (summaryEl) {
            const phraseCount = Array.isArray(appData.phrases) ? appData.phrases.length : 0;
            summaryEl.innerHTML = `
                <div>目前套用：<b>${preset.flagEmoji} ${escapeHtml(preset.name)}</b> ｜ 幣別：<b>${escapeHtml(s.currencySymbol || preset.currencySymbol)}</b> ｜ 翻譯語系：<b>${escapeHtml(s.targetLangName || preset.targetLangName)} (${escapeHtml(s.targetLangCode || preset.targetLangCode)})</b></div>
                <div style="margin-top:2px; opacity:0.88;">常用會話：<b>${phraseCount} 句</b> ｜ 地圖地區：<b>${escapeHtml(s.mapSearchRegion || preset.mapSearchRegion)}</b> ｜ 地鐵標題：<b>${escapeHtml(s.mrtTitle || preset.mrtTitle)}</b></div>
                <div style="margin-top:2px; opacity:0.85;">國旗圖示檔名（${isMag ? '雜誌風' : '可愛風'}）：<code>${escapeHtml(activeFlagFile)}</code>（缺檔自動顯示 ${preset.flagEmoji}）</div>
            `;
        }
    }

    function switchTravelCountry(countryCode) {
        const nextPreset = COUNTRY_PRESETS[countryCode];
        if (!nextPreset) return;
        const prevCode = getActiveCountryCode();

        if (!appData.phrasesByCountry || typeof appData.phrasesByCountry !== 'object') appData.phrasesByCountry = {};
        if (!appData.emergencyByCountry || typeof appData.emergencyByCountry !== 'object') appData.emergencyByCountry = {};
        if (!appData.flagAssetsByCountry || typeof appData.flagAssetsByCountry !== 'object') appData.flagAssetsByCountry = {};

        // 切換前自動保存原國家的常用語、急難救助與自訂國旗圖示
        if (prevCode !== countryCode) {
            appData.phrasesByCountry[prevCode] = clone(appData.phrases || []);
            appData.emergencyByCountry[prevCode] = clone(appData.emergency || defaultEmergency);
            appData.flagAssetsByCountry[prevCode] = snapshotCurrentCountryFlagAssets();
        }

        const s = appData.settings;
        s.travelCountry = countryCode;
        s.currencySymbol = nextPreset.currencySymbol;
        s.targetLangName = nextPreset.targetLangName;
        s.targetLangCode = nextPreset.targetLangCode;
        s.googleTranslateTl = nextPreset.googleTranslateTl;
        s.mapSearchRegion = nextPreset.mapSearchRegion;
        s.mrtTitle = nextPreset.mrtTitle;

        // 切換對應國家的頁首右側國旗與底部導航頁籤國旗（涵蓋雙風格）
        applyCountryFlagAssets(countryCode, appData.flagAssetsByCountry[countryCode]);

        const savedPhrases = appData.phrasesByCountry[countryCode];
        appData.phrases = (Array.isArray(savedPhrases) && savedPhrases.length)
            ? clone(savedPhrases)
            : clone(nextPreset.phrases);
        currentPhraseCategory = '全部';

        const savedEmergency = appData.emergencyByCountry[countryCode];
        appData.emergency = (savedEmergency && Array.isArray(savedEmergency.sections))
            ? clone(savedEmergency)
            : clone(nextPreset.emergency);

        if (appData.currency && nextPreset.currencyCode && CURRENCY_META[nextPreset.currencyCode]) {
            appData.currency.activeCode = nextPreset.currencyCode;
        }

        currentMrtMapIndex = 0;
        if (saveToLocal()) {
            applySettings();
            renderMrtPage();
            renderEmergencyView();
            renderCountrySwitcherUI();
            if (devModeOpen) renderDevMode();
            showToast(`${nextPreset.flagEmoji} 已切換為「${nextPreset.name}」模式（國旗、幣別 ${nextPreset.currencySymbol}、${nextPreset.targetLangName}翻譯與常用語已同步更新）`);
        }
    }

    function resetCurrentCountryDefaults() {
        const curCode = getActiveCountryCode();
        const preset = COUNTRY_PRESETS[curCode] || COUNTRY_PRESETS.th;
        if (!confirm(`確定要將「${preset.name}」的常用會話、急難救助電話與預設國旗檔名恢復為預設值嗎？（行程、飯店、必買與筆記資料不會受影響）`)) return;
        appData.phrases = clone(preset.phrases);
        appData.emergency = clone(preset.emergency);
        if (appData.phrasesByCountry) delete appData.phrasesByCountry[curCode];
        if (appData.emergencyByCountry) delete appData.emergencyByCountry[curCode];
        if (appData.flagAssetsByCountry) delete appData.flagAssetsByCountry[curCode];
        applyCountryFlagAssets(curCode, null);
        currentPhraseCategory = '全部';
        if (saveToLocal()) {
            applySettings();
            renderEmergencyView();
            renderCountrySwitcherUI();
            if (devModeOpen) renderDevMode();
            showToast(`↩️ 已恢復「${preset.name}」預設國旗、常用語與求助電話`);
        }
    }

    // --- 套用開發者模式設定到整個介面 ---
    function applySettings() {
        const s = appData.settings || defaultSettings;
        document.title = s.appTitle || defaultSettings.appTitle;

        const root = document.documentElement;
        const isMag = s.uiStyle !== 'classic';
        document.body.classList.toggle('style-magazine', isMag);
        const activePrimary = normalizeHexColor(s.primaryColor, defaultSettings.primaryColor);
        const activePrimaryDark = normalizeHexColor(s.primaryDark, defaultSettings.primaryDark);
        const activeAccent = normalizeHexColor(s.accentColor, defaultSettings.accentColor);
        const activeBgColor = normalizeHexColor(s.bgColor, defaultSettings.bgColor);
        const bgOpacity = isNaN(Number(s.bgImageOpacity)) ? 0.25 : Math.min(1, Math.max(0, Number(s.bgImageOpacity)));

        root.style.setProperty('--primary-color', activePrimary);
        root.style.setProperty('--primary-dark', activePrimaryDark);
        root.style.setProperty('--primary-rgb', hexToRgbStr(activePrimary, defaultSettings.primaryColor));
        root.style.setProperty('--accent-color', activeAccent);
        root.style.setProperty('--bg-color', activeBgColor);
        root.style.setProperty('--bg-img-opacity', String(bgOpacity));
        root.style.backgroundColor = activeBgColor;
        document.body.style.backgroundColor = activeBgColor;
        document.body.style.backgroundImage = 'none';

        root.style.setProperty('--theme-yellow-bg', normalizeHexColor(s.themeYellowBg, isMag ? '#FBF5E2' : '#FFF9C4'));
        root.style.setProperty('--theme-yellow-border', normalizeHexColor(s.themeYellowBorder, isMag ? '#E5D6AD' : '#FFD54F'));
        root.style.setProperty('--theme-blue-bg', normalizeHexColor(s.themeBlueBg, isMag ? '#E6F1F4' : '#E1F5FE'));

        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) themeMeta.setAttribute('content', s.primaryColor || defaultSettings.primaryColor);
        const appleTitleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
        if (appleTitleMeta) appleTitleMeta.setAttribute('content', s.appTitle || defaultSettings.appTitle);

        const activeStyleKey = isMag ? 'magazine' : 'classic';
        const effectiveThemeId = getEffectiveThemeIdForStyle(activeStyleKey);
        const resolvedBg = getResolvedThemeBgConfig(effectiveThemeId, activeStyleKey);

        const bgLayer = document.getElementById('bg-pattern-layer');
        if (bgLayer) {
            if (resolvedBg.bgType !== 'solid' && resolvedBg.bgChain.length && bgOpacity > 0) {
                bgLayer.style.display = 'block';
                applyBgImageChain(bgLayer, resolvedBg.bgChain);
                bgLayer.style.opacity = String(bgOpacity);
                bgLayer.style.mixBlendMode = s.bgImageBlend === 'multiply' ? 'multiply' : 'normal';
                if (s.bgDisplayMode === 'cover') {
                    bgLayer.style.backgroundSize = 'cover';
                    bgLayer.style.backgroundRepeat = 'no-repeat';
                    bgLayer.style.backgroundPosition = 'center center';
                } else {
                    bgLayer.style.backgroundSize = s.bgTileSize || '300px';
                    bgLayer.style.backgroundRepeat = 'repeat';
                    bgLayer.style.backgroundPosition = 'top left';
                }
            } else {
                bgLayer.style.display = 'none';
                bgLayer.style.backgroundImage = 'none';
            }
        }

        const splash = document.getElementById('splash-screen');
        if (splash) {
            splash.style.backgroundColor = resolvedBg.splashBgColor || activeBgColor || '#B3E5FC';
            if (resolvedBg.splashBgType !== 'solid' && resolvedBg.splashBgChain.length) {
                applyBgImageChain(splash, resolvedBg.splashBgChain);
                if (s.splashBgMode === 'cover') {
                    splash.style.backgroundSize = 'cover';
                    splash.style.backgroundRepeat = 'no-repeat';
                    splash.style.backgroundPosition = 'center center';
                } else {
                    splash.style.backgroundSize = s.splashTileSize || '300px';
                    splash.style.backgroundRepeat = 'repeat';
                    splash.style.backgroundPosition = 'top left';
                }
            } else {
                splash.style.backgroundImage = 'none';
            }
            if (s.skipSplash && !splash.dataset.previewing) splash.style.display = 'none';
        }
        const effectiveSplashIcon = getResolvedSettingAsset('splashIcon', activeStyleKey);
        const splashIcon = document.getElementById('splash-icon-img');
        if (splashIcon) {
            delete splashIcon.dataset.fallbackStep;
            splashIcon.onerror = function() {
                const step = Number(this.dataset.fallbackStep || '0');
                const classicSrc = safeStr(s.splashIcon || defaultSettings.splashIcon).trim();
                if (step === 0 && classicSrc && this.getAttribute('src') !== classicSrc) {
                    this.dataset.fallbackStep = '1';
                    this.src = classicSrc;
                } else if (step < 2 && this.getAttribute('src') !== 'TH flag.png') {
                    this.dataset.fallbackStep = '2';
                    this.src = 'TH flag.png';
                } else {
                    this.onerror = null;
                }
            };
            if (effectiveSplashIcon) {
                splashIcon.style.display = '';
                splashIcon.src = effectiveSplashIcon;
            } else {
                splashIcon.style.display = 'none';
            }
            if (s.splashIconShape === 'circle') splashIcon.style.borderRadius = '50%';
            else if (s.splashIconShape === 'square') splashIcon.style.borderRadius = '16px';
            else splashIcon.style.borderRadius = '50px';
        }

        const effectiveSplashPlane = getResolvedSettingAsset('splashPlaneImage', activeStyleKey);
        const splashPlane = document.getElementById('splash-plane-img');
        if (splashPlane) {
            delete splashPlane.dataset.fallbackStep;
            splashPlane.onerror = function() {
                const classicPlane = safeStr(s.splashPlaneImage || defaultSettings.splashPlaneImage).trim();
                if (!this.dataset.fallbackStep && classicPlane && this.getAttribute('src') !== classicPlane) {
                    this.dataset.fallbackStep = '1';
                    this.src = classicPlane;
                } else {
                    this.style.display = 'none';
                }
            };
            if (effectiveSplashPlane) {
                splashPlane.style.display = '';
                splashPlane.src = effectiveSplashPlane;
            } else {
                splashPlane.style.display = 'none';
            }
        }

        const splashTitle = document.getElementById('splash-title-text');
        if (splashTitle) splashTitle.textContent = s.appTitle || defaultSettings.appTitle;

        const splashSub = document.getElementById('splash-subtitle-text');
        if (splashSub) splashSub.textContent = s.appSubtitle || '';

        const startBtn = document.getElementById('start-btn');
        if (startBtn) startBtn.textContent = s.startBtnText || defaultSettings.startBtnText;

        const isImageRef = (val) => {
            const v = safeStr(val).trim();
            return Boolean(v && (v.startsWith('data:image/') || /^https?:\/\//i.test(v) || /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(v)));
        };
        const headerEmoji = document.getElementById('header-emoji-text');
        const headerLeftImg = document.getElementById('header-left-icon-img');
        const effectiveLeftIcon = getResolvedSettingAsset('headerLeftIcon', activeStyleKey);
        const customLeftSrc = effectiveLeftIcon || (isImageRef(s.headerEmoji) ? safeStr(s.headerEmoji).trim() : '');
        if (headerEmoji) headerEmoji.textContent = isImageRef(s.headerEmoji) ? '' : (s.headerEmoji || '');
        if (headerLeftImg && headerEmoji) {
            delete headerLeftImg.dataset.fallbackStep;
            headerLeftImg.onerror = function() {
                const classicLeft = safeStr(s.headerLeftIcon || defaultSettings.headerLeftIcon).trim();
                if (!this.dataset.fallbackStep && classicLeft && this.getAttribute('src') !== classicLeft) {
                    this.dataset.fallbackStep = '1';
                    this.src = classicLeft;
                } else {
                    this.style.display = 'none';
                    if (headerEmoji && headerEmoji.textContent) headerEmoji.style.display = '';
                }
            };
            if (customLeftSrc) {
                headerLeftImg.src = customLeftSrc;
                headerLeftImg.style.display = '';
                headerEmoji.style.display = 'none';
            } else {
                headerLeftImg.style.display = 'none';
                headerLeftImg.removeAttribute('src');
                headerEmoji.style.display = '';
            }
        }

        const headerTitle = document.getElementById('header-title-text');
        if (headerTitle) headerTitle.textContent = s.appTitle || defaultSettings.appTitle;

        const headerSub = document.getElementById('header-subtitle-text');
        if (headerSub) headerSub.textContent = s.appSubtitle || '';

        const resolvedMrtSrc = getResolvedMrtImageSrc();
        const mrtImg = document.getElementById('mrt-img');
        if (mrtImg && resolvedMrtSrc && mrtImg.getAttribute('src') !== resolvedMrtSrc) {
            mrtImg.src = resolvedMrtSrc;
        }
        const mrtLbImg = document.getElementById('mrt-lightbox-img');
        if (mrtLbImg && resolvedMrtSrc && mrtLbImg.getAttribute('src') !== resolvedMrtSrc) {
            mrtLbImg.src = resolvedMrtSrc;
        }

        const effectiveFlagIcon = getResolvedSettingAsset('headerFlagImage', activeStyleKey);
        const headerFlag = document.getElementById('header-flag-img');
        const headerFlagEmoji = document.getElementById('header-flag-emoji');
        const activeCountryPreset = getActiveCountryPreset();
        const rawFlagStyleOverride = (s.styleAssets && s.styleAssets[activeStyleKey]) ? safeStr(s.styleAssets[activeStyleKey].headerFlagImage).trim() : '';
        const flagExplicitlyHidden = rawFlagStyleOverride === '__NONE__';
        if (headerFlagEmoji) {
            headerFlagEmoji.textContent = activeCountryPreset.flagEmoji || '';
            headerFlagEmoji.style.display = 'none';
        }
        if (headerFlag) {
            if (flagExplicitlyHidden || !effectiveFlagIcon) {
                headerFlag.onerror = null;
                headerFlag.onload = null;
                headerFlag.style.display = 'none';
                if (headerFlagEmoji) headerFlagEmoji.style.display = 'none';
            } else {
                const flagCandidates = [
                    effectiveFlagIcon,
                    activeCountryPreset.flagIconClassic,
                    activeCountryPreset.flagIconAlt
                ].map(x => safeStr(x).trim()).filter((x, idx, arr) => x && arr.indexOf(x) === idx);
                let flagTryIdx = 0;
                headerFlag.onload = function() {
                    this.style.display = '';
                    if (headerFlagEmoji) headerFlagEmoji.style.display = 'none';
                };
                headerFlag.onerror = function() {
                    flagTryIdx += 1;
                    if (flagTryIdx < flagCandidates.length) {
                        this.src = flagCandidates[flagTryIdx];
                    } else {
                        this.onerror = null;
                        this.style.display = 'none';
                        if (headerFlagEmoji && activeCountryPreset.flagEmoji) {
                            headerFlagEmoji.style.display = 'inline';
                        }
                    }
                };
                headerFlag.style.display = '';
                headerFlag.src = flagCandidates[0];
                if (headerFlag.complete && headerFlag.naturalWidth > 0) {
                    if (headerFlagEmoji) headerFlagEmoji.style.display = 'none';
                }
            }
        }

        const mrtTitle = document.getElementById('mrt-title-text');
        if (mrtTitle) mrtTitle.textContent = s.mrtTitle || defaultSettings.mrtTitle;

        const targetName = s.targetLangName || '泰文';
        const targetCode = s.targetLangCode || 'th-TH';
        const transLabel = document.getElementById('trans-target-label');
        if (transLabel) transLabel.textContent = `${targetName} (${targetCode})`;
        const speakTargetBtn = document.getElementById('btn-speak-target');
        if (speakTargetBtn) speakTargetBtn.textContent = `🔊 播放${targetName}`;

        const audioBGM = document.getElementById('audio-bgm');
        if (audioBGM) audioBGM.volume = Math.min(1, Math.max(0, Number(s.bgmVolume) || 0.3));

        renderBottomNav();
        renderCountrySwitcherUI();
        updateSettingsHeroPills();
    }

    function renderBottomNav() {
        const nav = document.getElementById('bottom-nav');
        if (!nav) return;
        const styleKey = getActiveStyleKey();
        const activeCountryPreset = getActiveCountryPreset();
        const visibleTabs = (appData.navConfig || defaultNavConfig).filter(n => n.enabled || n.id === 'settings');
        nav.innerHTML = visibleTabs.map(n => {
            const isActive = n.id === activePageId;
            const resolvedIcon = getResolvedNavIcon(n, styleKey);
            const fallbackList = [];
            const classicCandidate = safeStr(n.icon).trim();
            if (classicCandidate && classicCandidate !== resolvedIcon) fallbackList.push(classicCandidate);
            if (n.id === 'phrases') {
                [activeCountryPreset.flagIconClassic, activeCountryPreset.flagIconAlt].forEach(fc => {
                    if (fc && fc !== resolvedIcon && !fallbackList.includes(fc)) fallbackList.push(fc);
                });
            }
            const iconHtml = resolvedIcon
                ? `<img src="${escapeAttr(resolvedIcon)}" class="nav-icon-img" alt="${escapeAttr(n.label)}" data-fallback-chain="${escapeAttr(fallbackList.join('||'))}" data-fallback-emoji="${escapeAttr(n.emoji || '📌')}" onerror="handleNavImgError(this, this.dataset.fallbackEmoji)">`
                : `<span class="nav-icon-fallback">${escapeHtml(n.emoji || '📌')}</span>`;
            return `<div class="nav-item ${isActive ? 'active' : ''}" data-page="${escapeAttr(n.id)}" onclick="switchPage(this.dataset.page, this)">${iconHtml}<span>${escapeHtml(n.label)}</span></div>`;
        }).join('');
    }

    // --- 安全轉義與圖片/連結渲染 ---
    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeAttr(str) {
        return escapeHtml(str);
    }

    function handleNavImgError(imgEl, emoji, fallbackIcon) {
        if (imgEl) {
            const chainRaw = safeStr(imgEl.dataset.fallbackChain);
            const chain = chainRaw ? chainRaw.split('||').filter(Boolean) : (fallbackIcon ? [fallbackIcon] : []);
            const idx = Number(imgEl.dataset.fallbackIdx || '0');
            if (idx < chain.length) {
                imgEl.dataset.fallbackIdx = String(idx + 1);
                if (imgEl.getAttribute('src') !== chain[idx]) {
                    imgEl.src = chain[idx];
                    return;
                }
            }
        }
        const span = document.createElement('span');
        span.className = 'nav-icon-fallback';
        span.textContent = emoji || '📌';
        if (imgEl && imgEl.parentNode) imgEl.parentNode.replaceChild(span, imgEl);
    }

    function handleMrtFallback(imgEl) {
        imgEl.onerror = null;
        imgEl.src = 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Bangkok_Mass_Transit_Network_Map.png/1024px-Bangkok_Mass_Transit_Network_Map.png';
        imgEl.alt = '曼谷捷運參考圖';
    }

    function formatSingleMediaItem(str) {
        if (!str) return '';
        if (str.startsWith('data:image/')) {
            return `<img src="${escapeAttr(str)}" class="auto-img" alt="上傳圖片" onclick="openPhotoLightbox(this.src)">`;
        }
        if (/^https?:\/\/.+\.(jpeg|jpg|gif|png|webp|bmp|svg)(\?.*)?$/i.test(str)) {
            return `<img src="${escapeAttr(str)}" class="auto-img" alt="圖片" onclick="openPhotoLightbox(this.src)">`;
        }
        const parts = str.split(/(https?:\/\/[^\s<>"']+)/g);
        return parts.map((part, idx) => {
            if (idx % 2 === 1) {
                return `<a href="${escapeAttr(part)}" target="_blank" rel="noopener" class="auto-link">🔗 開啟連結</a>`;
            }
            return escapeHtml(part);
        }).join('');
    }

    function formatContent(text) {
        if (!text) return '';
        if (Array.isArray(text)) {
            const list = getImageListFromField(text);
            if (!list.length) return '';
            if (list.length === 1) return formatSingleMediaItem(list[0]);
            return `<div class="multi-photo-grid">${list.map((src, idx) => `
                <div class="multi-photo-cell">
                    ${formatSingleMediaItem(src)}
                </div>
            `).join('')}</div>`;
        }
        const str = safeStr(text).trim();
        if (!str) return '';
        return formatSingleMediaItem(str);
    }

    // --- 儲存與通知 ---
    function saveToLocal(skipTripSync) {
        syncCategoriesFromItems(appData);
        updateActiveTripCatalogMeta(false);
        persistLastStyleSettings();
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
            if (!skipTripSync) scheduleActiveTripSnapshotSync();
            return true;
        } catch (e) {
            showToast('⚠️ 儲存空間不足！請減少照片或先匯出 JSON 備份');
            return false;
        }
    }

    function saveData(section) {
        if (saveToLocal()) {
            showToast('✨ 儲存成功！');
            toggleEdit(section, false);
        }
    }

    function showToast(msg) {
        const c = document.getElementById('toast-container');
        const t = document.createElement('div');
        t.className = 'toast';
        t.textContent = msg;
        c.appendChild(t);
        setTimeout(() => {
            t.style.opacity = '0';
            t.style.transition = 'opacity 0.4s';
            setTimeout(() => t.remove(), 450);
        }, 2200);
    }

    // 防呆雙重確認重置
    function resetApp() {
        if (!confirm('⚠️ 確定要重置 2027 所有資料嗎？\n（僅重置 2027 版，不會影響 2026 資料）')) return;
        if (!confirm('🚨 再次確認：重置後將恢復為 2027 初始範本，未備份資料將無法復原，確定繼續？')) return;
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(TRIP_LS_FALLBACK_KEY);
        clearAllHdAssetsFromIDB();
        showToast('已重置為 2027 初始資料...');
        setTimeout(() => location.reload(), 800);
    }

    // --- 超低延遲音效系統（Web Audio API 預解碼＋自動裁切 MP3 前段靜音＋雙層預載音訊池，保留 4 個實體 audio 標籤） ---
    let soundAudioCtx = null;
    let audioHardwarePrimed = false;
    const soundBufferCache = {};
    const soundTrimOffset = {};
    const soundRawCache = {};
    const soundDecodingInFlight = {};
    const htmlAudioPool = {};
    const clickHtmlPool = [];
    let clickPoolCursor = 0;
    let lastInstantSoundTime = 0;
    let tapStartPos = null;

    function getSoundAudioCtx() {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!soundAudioCtx) {
            try {
                soundAudioCtx = new Ctx({ latencyHint: 'interactive' });
            } catch (e) {
                try { soundAudioCtx = new Ctx(); } catch (e2) { return null; }
            }
        }
        if (soundAudioCtx && soundAudioCtx.state === 'suspended') {
            soundAudioCtx.resume().catch(() => {});
        }
        return soundAudioCtx;
    }

    // 自動偵測並跳過 MP3 檔案開頭的靜音緩衝（消除編碼填充與檔案前段無聲造成的體感延遲）
    function computeLeadingSilenceOffset(audioBuffer, maxTrimSec) {
        try {
            const sampleRate = audioBuffer.sampleRate || 44100;
            const channelCount = audioBuffer.numberOfChannels || 1;
            const maxSamples = Math.min(audioBuffer.length, Math.floor(sampleRate * (maxTrimSec || 0.35)));
            const threshold = 0.008;
            const channels = [];
            for (let c = 0; c < channelCount; c++) {
                channels.push(audioBuffer.getChannelData(c));
            }
            for (let i = 0; i < maxSamples; i += 4) {
                for (let c = 0; c < channels.length; c++) {
                    if (Math.abs(channels[c][i]) >= threshold) {
                        const offsetSec = Math.max(0, (i / sampleRate) - 0.004);
                        return offsetSec;
                    }
                }
            }
        } catch (e) {}
        return 0;
    }

    function getAllSfxUrls() {
        const urls = [AUDIO_FILES.opening, AUDIO_FILES.click];
        Object.keys(AUDIO_FILES.pages || {}).forEach(k => {
            if (AUDIO_FILES.pages[k]) urls.push(AUDIO_FILES.pages[k]);
        });
        return Array.from(new Set(urls));
    }

    function decodeRawToBuffer(url, arrayBuf) {
        const ctx = soundAudioCtx;
        if (!ctx || !arrayBuf || soundBufferCache[url] || soundDecodingInFlight[url]) return;
        soundDecodingInFlight[url] = true;
        const onDecoded = (decoded) => {
            soundBufferCache[url] = decoded;
            // 短音效自動裁切開頭靜音（opening 音樂最多微調 0.12 秒，避免截掉前奏）
            const maxTrim = (url === AUDIO_FILES.opening) ? 0.12 : 0.45;
            soundTrimOffset[url] = computeLeadingSilenceOffset(decoded, maxTrim);
            delete soundDecodingInFlight[url];
        };
        const onFail = () => {
            delete soundDecodingInFlight[url];
        };
        try {
            const copy = arrayBuf.slice(0);
            const maybePromise = ctx.decodeAudioData(copy, onDecoded, onFail);
            if (maybePromise && typeof maybePromise.catch === 'function') {
                maybePromise.catch(onFail);
            }
        } catch (e) {
            onFail();
        }
    }

    function preloadAllSoundBuffers() {
        const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        const urls = getAllSfxUrls();

        // 1) 建立預載 HTML5 Audio 音訊池（file:// 模式或解碼完成前的即時備援，絕不臨時 cloneNode）
        if (!clickHtmlPool.length) {
            for (let i = 0; i < 4; i++) {
                const a = new Audio();
                a.preload = 'auto';
                a.src = AUDIO_FILES.click;
                clickHtmlPool.push(a);
            }
        }
        urls.forEach(url => {
            if (!htmlAudioPool[url]) {
                const a = new Audio();
                a.preload = 'auto';
                a.src = url;
                htmlAudioPool[url] = a;
            }
        });

        // 2) HTTP/HTTPS 下透過 fetch + Web Audio API 提前解碼為記憶體 PCM（點擊 <5ms 零延遲）
        if (!isHttp || !(window.AudioContext || window.webkitAudioContext)) return;
        const ctx = getSoundAudioCtx();
        urls.forEach(url => {
            if (soundBufferCache[url]) return;
            if (soundRawCache[url]) {
                if (ctx) decodeRawToBuffer(url, soundRawCache[url]);
                return;
            }
            fetch(encodeURI(url))
                .then(res => (res && res.ok) ? res.arrayBuffer() : null)
                .then(buf => {
                    if (!buf) return;
                    soundRawCache[url] = buf;
                    if (soundAudioCtx) decodeRawToBuffer(url, buf);
                })
                .catch(() => {});
        });
    }

    // 首次觸控喚醒行動裝置音訊硬體管線，確保第 1 下點擊就不延遲
    function unlockAndDecodeAllSounds() {
        const ctx = getSoundAudioCtx();
        if (!ctx) return;
        if (!audioHardwarePrimed) {
            audioHardwarePrimed = true;
            try {
                const silentBuf = ctx.createBuffer(1, 1, 22050);
                const node = ctx.createBufferSource();
                node.buffer = silentBuf;
                node.connect(ctx.destination);
                node.start(0);
            } catch (e) {}
        }
        Object.keys(soundRawCache).forEach(url => {
            if (!soundBufferCache[url] && soundRawCache[url]) {
                decodeRawToBuffer(url, soundRawCache[url]);
            }
        });
    }

    function playSoundInstant(url, volume) {
        if (!url) return;
        const vol = (typeof volume === 'number' && !isNaN(volume)) ? Math.min(1, Math.max(0, volume)) : 0.55;

        // 優先使用 Web Audio API 記憶體 AudioBuffer ＋ 自動跳過開頭靜音（真正零延遲、連點可疊加）
        const ctx = getSoundAudioCtx();
        const decoded = soundBufferCache[url];
        if (ctx && decoded) {
            const startPlay = () => {
                try {
                    const src = ctx.createBufferSource();
                    const gain = ctx.createGain();
                    src.buffer = decoded;
                    gain.gain.value = vol;
                    src.connect(gain);
                    gain.connect(ctx.destination);
                    const offset = soundTrimOffset[url] || 0;
                    src.start(0, offset);
                } catch (e) {}
            };
            if (ctx.state === 'suspended') {
                ctx.resume().then(startPlay).catch(startPlay);
            } else {
                startPlay();
            }
            return;
        }

        // 若尚未解碼完成（或本機 file:// 開啟），改用預載音訊池零等待播放
        if (soundRawCache[url] && ctx) {
            decodeRawToBuffer(url, soundRawCache[url]);
        }
        if (url === AUDIO_FILES.click && clickHtmlPool.length) {
            const el = clickHtmlPool[clickPoolCursor % clickHtmlPool.length];
            clickPoolCursor += 1;
            try {
                el.pause();
                el.currentTime = 0;
                el.volume = vol;
                el.play().catch(() => {});
                return;
            } catch (e) {}
        }
        const pooled = htmlAudioPool[url];
        if (pooled) {
            try {
                pooled.pause();
                pooled.currentTime = 0;
                pooled.volume = vol;
                pooled.play().catch(() => {});
                return;
            } catch (e) {}
        }
        const fallbackEl = document.getElementById('audio-page-effect');
        if (fallbackEl) {
            if (fallbackEl.getAttribute('src') !== url) fallbackEl.src = url;
            fallbackEl.currentTime = 0;
            fallbackEl.volume = vol;
            fallbackEl.play().catch(() => {});
        }
    }

    function initAudio() {
        const audioOpening = document.getElementById('audio-opening');
        const audioBGM = document.getElementById('audio-bgm');
        const audioClick = document.getElementById('audio-click');
        const audioPage = document.getElementById('audio-page-effect');

        audioOpening.src = AUDIO_FILES.opening;
        audioBGM.src = AUDIO_FILES.bgm;
        audioClick.src = AUDIO_FILES.click;
        audioBGM.volume = Number(appData.settings.bgmVolume) || 0.3;

        preloadAllSoundBuffers();

        // 切回 App 前景時自動恢復 AudioContext，避免解鎖螢幕後第一聲延遲
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && soundAudioCtx && soundAudioCtx.state === 'suspended') {
                soundAudioCtx.resume().catch(() => {});
            }
        });

        // 1) 手指按下瞬間（pointerdown）：立即喚醒音訊硬體，一般按鈕與勾選圈直接零延遲出聲
        document.addEventListener('pointerdown', (e) => {
            unlockAndDecodeAllSounds();
            tapStartPos = { x: e.clientX, y: e.clientY };

            if (e.target.id === 'start-btn') return;
            if (e.target.closest('.speak-btn')) return;
            // 橫向捲動列內的導航頁籤與分頁，留到 pointerup 確認非滑動後再出聲
            if (e.target.closest('.bottom-nav') || e.target.closest('.tabs-scroll-bar')) return;

            if (e.target.closest('button') || e.target.closest('.check-circle')) {
                playSoundInstant(AUDIO_FILES.click, 0.45);
                lastInstantSoundTime = Date.now();
            }
        }, { passive: true });

        // 2) 手指放開瞬間（pointerup）：捲動列內的底部頁籤／分頁若移動 <12px 視為點擊，比 click 更早出聲且不誤觸滑動
        document.addEventListener('pointerup', (e) => {
            if (e.target.id === 'start-btn') return;
            if (e.target.closest('.speak-btn')) return;
            if (tapStartPos) {
                const moved = Math.hypot(e.clientX - tapStartPos.x, e.clientY - tapStartPos.y);
                if (moved > 12) return;
            }
            const navItem = e.target.closest('.nav-item');
            if (navItem) {
                const pageId = navItem.getAttribute('data-page');
                const soundFile = AUDIO_FILES.pages[pageId];
                const hasPageSfx = Boolean(soundFile && (soundBufferCache[soundFile] || (htmlAudioPool[soundFile] && htmlAudioPool[soundFile].readyState >= 2)));
                playSoundInstant(hasPageSfx ? soundFile : AUDIO_FILES.click, hasPageSfx ? 0.75 : 0.5);
                lastInstantSoundTime = Date.now();
                return;
            }
            if (e.target.closest('.date-tab')) {
                playSoundInstant(AUDIO_FILES.click, 0.45);
                lastInstantSoundTime = Date.now();
            }
        }, { passive: true });

        // 3) 鍵盤或無 pointer 事件的備援觸發（450ms 去重防連播）
        document.addEventListener('click', (e) => {
            if (e.target.id === 'start-btn') return;
            if (e.target.closest('.speak-btn')) return;
            if (Date.now() - lastInstantSoundTime <= 450) return;

            const navItem = e.target.closest('.nav-item');
            if (navItem) {
                unlockAndDecodeAllSounds();
                const pageId = navItem.getAttribute('data-page');
                const soundFile = AUDIO_FILES.pages[pageId];
                const hasPageSfx = Boolean(soundFile && (soundBufferCache[soundFile] || (htmlAudioPool[soundFile] && htmlAudioPool[soundFile].readyState >= 2)));
                playSoundInstant(hasPageSfx ? soundFile : AUDIO_FILES.click, hasPageSfx ? 0.75 : 0.5);
                return;
            }
            if (e.target.closest('button') || e.target.closest('.date-tab') || e.target.closest('.check-circle')) {
                unlockAndDecodeAllSounds();
                playSoundInstant(AUDIO_FILES.click, 0.45);
            }
        });
    }

    function startApp() {
        const screen = document.getElementById('splash-screen');
        if (screen) {
            delete screen.dataset.previewing;
            screen.style.pointerEvents = 'none';
            screen.style.opacity = '0';
            setTimeout(() => { screen.style.display = 'none'; }, 800);
        }

        try { unlockAndDecodeAllSounds(); } catch (e) {}

        try {
            if (soundBufferCache[AUDIO_FILES.opening]) {
                playSoundInstant(AUDIO_FILES.opening, 0.85);
            } else {
                const openAudio = document.getElementById('audio-opening');
                if (openAudio && openAudio.src && openAudio.paused) openAudio.play().catch(() => {});
            }
        } catch (e) {}

        try {
            const bgm = document.getElementById('audio-bgm');
            if (bgm && bgm.src) bgm.play().catch(() => {});
        } catch (e) {}
    }

    // --- 頁面切換（切換時自動收回編輯模式，防止畫面錯亂） ---
    const editableSections = ['flights', 'hotel', 'itinerary', 'tickets', 'phrases', 'shopping', 'notes'];

    function getEditBtnLabel(section) {
        const map = {
            flights: '✏️ 編輯',
            hotel: '✏️ 編輯',
            itinerary: '✏️ 編輯當日行程',
            tickets: '✏️ 編輯',
            phrases: '✏️ 管理',
            shopping: '✏️ 編輯清單',
            notes: '✏️ 寫筆記'
        };
        return map[section] || '✏️ 編輯';
    }

    function isEditing(section) {
        const el = document.getElementById(`edit-${section}`);
        return Boolean(el && el.style.display !== 'none');
    }

    function discardUnsavedSingleNote() {
        if (editingNoteIndex === null) return;
        if (editingNoteIsNew) {
            if (editingNoteIndex >= 0 && editingNoteIndex < appData.notes.length) {
                appData.notes.splice(editingNoteIndex, 1);
            }
        } else if (editingNoteBackup && appData.notes[editingNoteIndex]) {
            appData.notes[editingNoteIndex] = clone(editingNoteBackup);
        }
        editingNoteIndex = null;
        editingNoteBackup = null;
        editingNoteIsNew = false;
    }

    function setEditMode(section, editing) {
        const v = document.getElementById(`view-${section}`);
        const e = document.getElementById(`edit-${section}`);
        const btn = document.getElementById(`btn-edit-${section}`);
        if (!v || !e || !btn) return;
        if (editing) {
            e.style.display = 'block';
            v.style.display = 'none';
            btn.textContent = '👀 返回檢視';
            if (section === 'notes') {
                const addTopBtn = document.getElementById('btn-add-note-top');
                if (addTopBtn) addTopBtn.style.display = (editingNoteIndex !== null) ? 'none' : '';
            }
        } else {
            if (section === 'notes') {
                discardUnsavedSingleNote();
                const addTopBtn = document.getElementById('btn-add-note-top');
                if (addTopBtn) addTopBtn.style.display = '';
            }
            e.style.display = 'none';
            v.style.display = 'block';
            btn.textContent = getEditBtnLabel(section);
        }
    }

    function toggleEdit(section, forceState) {
        const next = (typeof forceState === 'boolean') ? forceState : !isEditing(section);
        if (section === 'notes' && next) {
            // 點擊「✏️ 寫筆記」進入全部筆記與分類排序模式（與「➕ 新增筆記」及單則編輯清楚分開）
            editingNoteIndex = null;
            editingNoteBackup = null;
            editingNoteIsNew = false;
        }
        setEditMode(section, next);
        renderView(section);
    }

    function editSingleNote(idx) {
        if (!appData.notes[idx]) return;
        editingNoteIndex = idx;
        editingNoteIsNew = false;
        editingNoteBackup = clone(appData.notes[idx]);
        setEditMode('notes', true);
        renderView('notes');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function startNewNote() {
        const defaultCat = currentNoteCategory === '全部' ? (appData.noteCategories[0] || '行前提醒') : currentNoteCategory;
        appData.notes.push({
            category: defaultCat,
            date: '',
            location: '',
            mapUrl: '',
            tags: '',
            color: '#FFF9C4',
            pinned: false,
            checklist: [],
            content: '',
            link: '',
            photo: ''
        });
        editingNoteIndex = appData.notes.length - 1;
        editingNoteIsNew = true;
        editingNoteBackup = null;
        setEditMode('notes', true);
        renderView('notes');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function saveSingleNote(idx) {
        if (!appData.notes[idx]) return;
        const wasNew = editingNoteIsNew;
        editingNoteIndex = null;
        editingNoteBackup = null;
        editingNoteIsNew = false;
        if (saveToLocal()) {
            showToast(wasNew ? '✨ 已新增並儲存此則筆記！' : '✨ 已獨立儲存此則筆記！');
            setEditMode('notes', false);
            renderView('notes');
        }
    }

    function saveSingleNoteInList(idx) {
        if (!appData.notes[idx]) return;
        if (saveToLocal()) {
            showToast('✨ 已獨立儲存此則筆記！');
            renderView('notes');
        }
    }

    function cancelSingleNoteEdit() {
        const wasNew = editingNoteIsNew;
        setEditMode('notes', false);
        renderView('notes');
        showToast(wasNew ? '已取消新增筆記' : '已還原此則筆記變更');
    }

    function switchPage(pageId, navEl) {
        editableSections.forEach(sec => setEditMode(sec, false));
        setCustomPageEditMode(false);
        activePageId = pageId;

        document.querySelectorAll('.page').forEach(el => el.classList.remove('active'));
        const builtinTarget = document.getElementById('page-' + pageId);
        if (builtinTarget) {
            activeCustomPageId = null;
            builtinTarget.classList.add('active');
            if (pageId === 'mrt') renderMrtPage();
            else renderView(pageId);
        } else {
            activeCustomPageId = pageId;
            const customHost = document.getElementById('page-custom-host');
            if (customHost) customHost.classList.add('active');
            renderCustomPage();
        }

        document.querySelectorAll('.nav-item').forEach(el => {
            el.classList.toggle('active', el.dataset.page === pageId);
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function switchItineraryDay(index) {
        currentItineraryDayIndex = index;
        renderView('itinerary');
    }

    function switchShoppingCategory(cat) {
        currentShoppingCategory = cat;
        renderView('shopping');
    }

    function switchNoteCategory(cat) {
        currentNoteCategory = cat;
        renderView('notes');
    }

    function switchPhraseCategory(cat) {
        currentPhraseCategory = cat;
        renderView('phrases');
    }

    // --- Base64 圖片自動壓縮（MAX_WIDTH = 800, JPEG 0.6） ---
    function compressImage(file, callback) {
        if (!file) return;
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function(event) {
            const img = new Image();
            img.src = event.target.result;
            img.onload = function() {
                const MAX_WIDTH = 800;
                let width = img.width;
                let height = img.height;
                if (width > MAX_WIDTH) {
                    height = Math.round((height * MAX_WIDTH) / width);
                    width = MAX_WIDTH;
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
                callback(dataUrl);
            };
        };
    }


    // 專用小圖示壓縮（保留 PNG/WebP 透明背景，適合標題左右 Icon 與飛機動畫圖）
    function compressIconImage(file, callback, maxWidth) {
        if (!file) return;
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function(event) {
            const img = new Image();
            img.src = event.target.result;
            img.onload = function() {
                const MAX_ICON_WIDTH = maxWidth || 256;
                let width = img.width;
                let height = img.height;
                if (width > MAX_ICON_WIDTH) {
                    height = Math.round((height * MAX_ICON_WIDTH) / width);
                    width = MAX_ICON_WIDTH;
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                const keepAlpha = /png|webp|svg|gif/i.test(file.type || '');
                if (!keepAlpha) {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, width, height);
                }
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = keepAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.75);
                callback(dataUrl);
            };
        };
    }


    // 捷運／地鐵路線圖專用高解析度處理器（保留原始清晰度，避免 800px 壓縮造成站名模糊）
    function compressMapImage(file, callback) {
        if (!file) return;
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function(event) {
            const rawDataUrl = event.target.result;
            // SVG 向量圖完全保留原檔，放大不失真
            if (/svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '')) {
                callback(rawDataUrl, { width: 0, height: 0, keptOriginal: true });
                return;
            }
            const img = new Image();
            img.src = rawDataUrl;
            img.onload = function() {
                const origW = img.naturalWidth || img.width;
                const origH = img.naturalHeight || img.height;
                const maxSide = Math.max(origW, origH);

                // 4MB 以內且最大邊 <= 4096px：100% 保留原始高解析度圖檔，不經畫布降質壓縮
                if (file.size <= 4 * 1024 * 1024 && maxSide <= 4096) {
                    callback(rawDataUrl, { width: origW, height: origH, keptOriginal: true });
                    return;
                }

                // 超大圖檔才進行溫和高畫質縮放（最大邊保留至 3200px、高畫質品質 0.92）
                const MAX_MAP_DIM = 3200;
                let width = origW;
                let height = origH;
                if (maxSide > MAX_MAP_DIM) {
                    const ratio = MAX_MAP_DIM / maxSide;
                    width = Math.round(origW * ratio);
                    height = Math.round(origH * ratio);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, width, height);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, width, height);

                let outUrl = '';
                try {
                    outUrl = canvas.toDataURL('image/webp', 0.92);
                } catch (e) {}
                if (!outUrl || !outUrl.startsWith('data:image/webp')) {
                    outUrl = canvas.toDataURL('image/jpeg', 0.92);
                }
                callback(outUrl, { width, height, keptOriginal: false });
            };
        };
    }

    // 智慧儲存高解析度捷運圖（小圖直存 LocalStorage，高畫質大圖自動存入 IndexedDB 不撐爆空間）
    function storeHdMrtImage(dataUrl, meta, onSuccess) {
        hdMrtImageCache = dataUrl;
        const finishOk = (storageMode) => {
            applySettings();
            renderDevMode();
            const resText = (meta && meta.width && meta.height) ? `（${meta.width}×${meta.height} px）` : '';
            showToast(`🚇 已保留高解析度地鐵圖${resText}！`);
            if (typeof onSuccess === 'function') onSuccess(storageMode);
        };

        const saveViaIDB = () => {
            saveHdMrtToIDB(dataUrl).then(() => {
                appData.settings.mrtImage = MRT_IDB_MARKER;
                if (saveToLocal()) finishOk('idb');
            }).catch(() => {
                // 若瀏覽器停用 IndexedDB，退回嘗試寫入 LocalStorage
                appData.settings.mrtImage = dataUrl;
                if (saveToLocal()) finishOk('ls');
            });
        };

        if (dataUrl.length <= 1200000) {
            appData.settings.mrtImage = dataUrl;
            try {
                syncCategoriesFromItems(appData);
                localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
                deleteHdMrtFromIDB();
                finishOk('ls');
            } catch (e) {
                saveViaIDB();
            }
        } else {
            saveViaIDB();
        }
    }


    // 主畫面／開場背景圖專用高解析度處理器（保留原始清晰度與紙張／水彩紋理，避免 800px 壓縮變糊）
    function compressBgImage(file, callback) {
        if (!file) return;
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function(event) {
            const rawDataUrl = event.target.result;
            // SVG 向量底紋完全保留原檔
            if (/svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '')) {
                callback(rawDataUrl, { width: 0, height: 0, keptOriginal: true });
                return;
            }
            const img = new Image();
            img.src = rawDataUrl;
            img.onload = function() {
                const origW = img.naturalWidth || img.width;
                const origH = img.naturalHeight || img.height;
                const maxSide = Math.max(origW, origH);

                // 4MB 以內且最長邊 <= 2880px：100% 保留原始高解析度圖檔，不經畫布降質壓縮
                if (file.size <= 4 * 1024 * 1024 && maxSide <= 2880) {
                    callback(rawDataUrl, { width: origW, height: origH, keptOriginal: true });
                    return;
                }

                // 超大相機原圖才進行溫和高畫質縮放（最長邊保留至 2400px、高畫質 0.90）
                const MAX_BG_DIM = 2400;
                let width = origW;
                let height = origH;
                if (maxSide > MAX_BG_DIM) {
                    const ratio = MAX_BG_DIM / maxSide;
                    width = Math.round(origW * ratio);
                    height = Math.round(origH * ratio);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                const keepAlpha = /png|webp|gif/i.test(file.type || '');
                if (!keepAlpha) {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, width, height);
                }
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, width, height);

                let outUrl = '';
                try {
                    outUrl = canvas.toDataURL('image/webp', 0.90);
                } catch (e) {}
                if (!outUrl || !outUrl.startsWith('data:image/webp')) {
                    outUrl = keepAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.90);
                }
                callback(outUrl, { width, height, keptOriginal: false });
            };
        };
    }

    // 智慧儲存高解析度背景圖（小圖直存 LocalStorage，高畫質大圖自動存入 IndexedDB，多個主題可安心各自存高畫質原圖）
    function storeHdBgAsset(assetKey, dataUrl, assignRefFn, onComplete) {
        hdAssetCache[assetKey] = dataUrl;
        const marker = IDB_ASSET_PREFIX + assetKey;

        const saveViaIDB = () => {
            saveHdAssetToIDB(assetKey, dataUrl).then(() => {
                assignRefFn(marker);
                if (saveToLocal()) onComplete('idb');
            }).catch(() => {
                assignRefFn(dataUrl);
                if (saveToLocal()) onComplete('ls');
            });
        };

        if (dataUrl.length <= 350000) {
            assignRefFn(dataUrl);
            try {
                syncCategoriesFromItems(appData);
                localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
                deleteHdAssetFromIDB(assetKey);
                hdAssetCache[assetKey] = dataUrl;
                onComplete('ls');
            } catch (e) {
                saveViaIDB();
            }
        } else {
            saveViaIDB();
        }
    }

    // 統一圖片欄位更新／多張上傳／排序／清除（支援單張與多張圖片陣列）
    function getNestedImage(section, idx1, field, idx2) {
        if (section === 'hotel' && appData.hotels[idx1]) return appData.hotels[idx1][field];
        if (section === 'itinerary' && appData.itinerary[idx1] && appData.itinerary[idx1].items[idx2]) return appData.itinerary[idx1].items[idx2][field];
        if (section === 'tickets' && appData.tickets[idx1]) return appData.tickets[idx1][field];
        if (section === 'shopping' && appData.shopping[idx1]) return appData.shopping[idx1][field];
        if (section === 'notes' && appData.notes[idx1]) return appData.notes[idx1][field];
        if (section === 'custom' && activeCustomPageId && appData.customPages[activeCustomPageId] && appData.customPages[activeCustomPageId][idx1]) {
            return appData.customPages[activeCustomPageId][idx1][field];
        }
        return '';
    }

    function setNestedImage(section, idx1, field, val, idx2) {
        const normalized = normalizeMediaField(val);
        if (section === 'hotel' && appData.hotels[idx1]) appData.hotels[idx1][field] = normalized;
        else if (section === 'itinerary' && appData.itinerary[idx1] && appData.itinerary[idx1].items[idx2]) appData.itinerary[idx1].items[idx2][field] = normalized;
        else if (section === 'tickets' && appData.tickets[idx1]) appData.tickets[idx1][field] = normalized;
        else if (section === 'shopping' && appData.shopping[idx1]) appData.shopping[idx1][field] = normalized;
        else if (section === 'notes' && appData.notes[idx1]) appData.notes[idx1][field] = normalized;
        else if (section === 'custom' && activeCustomPageId && appData.customPages[activeCustomPageId] && appData.customPages[activeCustomPageId][idx1]) {
            appData.customPages[activeCustomPageId][idx1][field] = normalized;
        }
    }

    function rerenderSectionAfterMediaChange(sec) {
        if (sec === 'notes' && editingNoteIndex !== null && editingNoteBackup && appData.notes[editingNoteIndex]) {
            editingNoteBackup.photo = clone(appData.notes[editingNoteIndex].photo);
        }
        if (sec === 'custom') renderCustomPage();
        else renderView(sec);
    }

    function compressImageAsync(file) {
        return new Promise((resolve) => {
            compressImage(file, (base64) => resolve(base64 || ''));
        });
    }

    function handleImageUrlInput(inputEl) {
        const sec = inputEl.dataset.sec;
        const idx1 = Number(inputEl.dataset.idx1);
        const idx2 = inputEl.dataset.idx2 !== undefined ? Number(inputEl.dataset.idx2) : -1;
        const field = inputEl.dataset.field;
        const curList = getImageListFromField(getNestedImage(sec, idx1, field, idx2));
        // 若目前沒有上傳照片（僅 0 張或 1 張純網址），即時同步該網址；若已有多張或已上傳照片則等待按「加入網址」
        if (curList.length === 0 || (curList.length === 1 && !curList[0].startsWith('data:image/'))) {
            setNestedImage(sec, idx1, field, inputEl.value.trim(), idx2);
        }
    }

    function appendImageUrlFromButton(btnEl) {
        const row = btnEl.closest('.url-add-row');
        const inputEl = row ? row.querySelector('input[type="text"]') : null;
        if (!inputEl) return;
        const url = safeStr(inputEl.value).trim();
        if (!url) {
            showToast('請先輸入或貼上圖片網址');
            return;
        }
        const sec = inputEl.dataset.sec;
        const idx1 = Number(inputEl.dataset.idx1);
        const idx2 = inputEl.dataset.idx2 !== undefined ? Number(inputEl.dataset.idx2) : -1;
        const field = inputEl.dataset.field;
        const prevRaw = getNestedImage(sec, idx1, field, idx2);
        const curList = getImageListFromField(prevRaw);
        if (!curList.includes(url)) curList.push(url);
        setNestedImage(sec, idx1, field, packImageListToField(curList), idx2);
        if (saveToLocal()) {
            showToast(`🔗 已加入圖片連結（目前共 ${curList.length} 張）！`);
            rerenderSectionAfterMediaChange(sec);
        } else {
            setNestedImage(sec, idx1, field, prevRaw, idx2);
        }
    }

    async function handleImageFileUpload(inputEl) {
        const files = Array.from(inputEl.files || []).filter(f => f && (!f.type || f.type.startsWith('image/')));
        if (!files.length) return;
        const sec = inputEl.dataset.sec;
        const idx1 = Number(inputEl.dataset.idx1);
        const idx2 = inputEl.dataset.idx2 !== undefined ? Number(inputEl.dataset.idx2) : -1;
        const field = inputEl.dataset.field;

        if (files.length > 1) {
            showToast(`⏳ 正在壓縮 ${files.length} 張圖片，請稍候...`);
        }
        const compressedList = [];
        for (let i = 0; i < files.length; i++) {
            const b64 = await compressImageAsync(files[i]);
            if (b64) compressedList.push(b64);
        }
        inputEl.value = '';
        if (!compressedList.length) return;

        const prevRaw = getNestedImage(sec, idx1, field, idx2);
        const existingList = getImageListFromField(prevRaw);
        const merged = existingList.concat(compressedList);
        setNestedImage(sec, idx1, field, packImageListToField(merged), idx2);

        if (saveToLocal()) {
            showToast(compressedList.length > 1
                ? `📷 已一次上傳並壓縮 ${compressedList.length} 張圖片（目前共 ${merged.length} 張）！`
                : `📷 圖片壓縮並儲存成功（目前共 ${merged.length} 張）！`);
            rerenderSectionAfterMediaChange(sec);
        } else {
            setNestedImage(sec, idx1, field, prevRaw, idx2);
        }
    }

    function removeNestedImageAt(btnEl, removeIdx) {
        const sec = btnEl.dataset.sec;
        const idx1 = Number(btnEl.dataset.idx1);
        const idx2 = btnEl.dataset.idx2 !== undefined ? Number(btnEl.dataset.idx2) : -1;
        const field = btnEl.dataset.field;
        const list = getImageListFromField(getNestedImage(sec, idx1, field, idx2));
        if (removeIdx < 0 || removeIdx >= list.length) return;
        list.splice(removeIdx, 1);
        setNestedImage(sec, idx1, field, packImageListToField(list), idx2);
        if (saveToLocal()) {
            showToast(`🗑️ 已移除第 ${removeIdx + 1} 張圖片${list.length ? `（剩餘 ${list.length} 張）` : ''}`);
            rerenderSectionAfterMediaChange(sec);
        }
    }

    function moveNestedImage(btnEl, fromIdx, delta) {
        const sec = btnEl.dataset.sec;
        const idx1 = Number(btnEl.dataset.idx1);
        const idx2 = btnEl.dataset.idx2 !== undefined ? Number(btnEl.dataset.idx2) : -1;
        const field = btnEl.dataset.field;
        const list = getImageListFromField(getNestedImage(sec, idx1, field, idx2));
        const toIdx = fromIdx + delta;
        if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) return;
        const tmp = list[fromIdx];
        list[fromIdx] = list[toIdx];
        list[toIdx] = tmp;
        setNestedImage(sec, idx1, field, packImageListToField(list), idx2);
        if (saveToLocal()) {
            rerenderSectionAfterMediaChange(sec);
        }
    }

    function handleImageClear(btnEl) {
        const sec = btnEl.dataset.sec;
        const idx1 = Number(btnEl.dataset.idx1);
        const idx2 = btnEl.dataset.idx2 !== undefined ? Number(btnEl.dataset.idx2) : -1;
        const field = btnEl.dataset.field;
        const list = getImageListFromField(getNestedImage(sec, idx1, field, idx2));
        if (list.length > 1 && !confirm(`確定要一次清除全部 ${list.length} 張圖片嗎？`)) return;
        setNestedImage(sec, idx1, field, '', idx2);
        saveToLocal();
        rerenderSectionAfterMediaChange(sec);
    }

    function buildImageInputHtml(label, currentVal, sec, idx1, field, idx2) {
        const imgList = getImageListFromField(currentVal);
        const hasImages = imgList.length > 0;
        const isSingleUrl = imgList.length === 1 && !imgList[0].startsWith('data:image/');
        const displayUrl = isSingleUrl ? imgList[0] : '';
        const placeholder = hasImages
            ? `✅ 已存 ${imgList.length} 張圖片（可再點下方一次多選新增，或貼新網址加入）`
            : '貼上圖片網址，或點下方按鈕一次選取多張圖片上傳';
        const dataAttrs = `data-sec="${sec}" data-idx1="${idx1}" data-field="${field}"` + (idx2 !== undefined ? ` data-idx2="${idx2}"` : '');
        const countBadge = hasImages ? `<span class="dev-badge" style="margin-left:6px;">共 ${imgList.length} 張</span>` : '';

        const galleryHtml = hasImages ? `
            <div class="img-preview-box">
                <div class="edit-photo-grid">
                    ${imgList.map((src, pIdx) => `
                        <div class="edit-photo-card">
                            <img src="${escapeAttr(src)}" alt="圖片 ${pIdx + 1}" onclick="openPhotoLightbox(this.src)">
                            <div class="edit-photo-bar">
                                <span class="edit-photo-idx">#${pIdx + 1}</span>
                                <div class="edit-photo-btns">
                                    ${imgList.length > 1 ? `<button type="button" class="sort-btn" ${pIdx === 0 ? 'disabled' : ''} ${dataAttrs} onclick="moveNestedImage(this, ${pIdx}, -1)" title="往前移">◀</button>` : ''}
                                    ${imgList.length > 1 ? `<button type="button" class="sort-btn" ${pIdx === imgList.length - 1 ? 'disabled' : ''} ${dataAttrs} onclick="moveNestedImage(this, ${pIdx}, 1)" title="往後移">▶</button>` : ''}
                                    <button type="button" class="danger icon-btn" ${dataAttrs} onclick="removeNestedImageAt(this, ${pIdx})" title="刪除此張">✕</button>
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        return `
            <label>${label}${countBadge}</label>
            <div class="url-add-row">
                <input type="text" placeholder="${placeholder}" value="${escapeAttr(displayUrl)}" ${dataAttrs} oninput="handleImageUrlInput(this)" onkeydown="if(event.key==='Enter'){ event.preventDefault(); appendImageUrlFromButton(this); }">
                <button type="button" class="outline" onclick="appendImageUrlFromButton(this)">➕ 加入網址</button>
            </div>
            <div class="upload-row">
                <label class="file-upload-btn">
                    📁 上傳圖片（可一次多選）
                    <input type="file" style="display:none;" accept="image/*" multiple ${dataAttrs} onchange="handleImageFileUpload(this)">
                </label>
                ${hasImages ? `<button type="button" class="danger icon-btn" style="font-size:0.8rem; padding:6px 12px;" ${dataAttrs} onclick="handleImageClear(this)">🗑️ 全部清除 (${imgList.length}張)</button>` : ''}
            </div>
            ${galleryHtml}
        `;
    }

    // --- 開發者模式（四大頁籤：標題與配色 / 背景與開場 / 功能頁籤 / 求助電話） ---
    function switchVisualSubTab(subKey) {
        currentVisualSubTab = ['bg', 'icons', 'mrt'].includes(subKey) ? subKey : 'bg';
        currentDevTab = 'assets';
        renderDevMode();
    }

    function switchModulesSubTab(subKey) {
        currentModulesSubTab = ['pages', 'emergency'].includes(subKey) ? subKey : 'pages';
        currentDevTab = currentModulesSubTab;
        renderDevMode();
    }

    function switchSettingsTab(tabKey) {
        // 相容舊版 分頁代號（appearance -> theme / visuals / modules）
        let mappedTab = tabKey;
        if (tabKey === 'appearance') {
            if (currentDevTab === 'general') mappedTab = 'theme';
            else if (currentDevTab === 'pages' || currentDevTab === 'emergency') {
                mappedTab = 'modules';
                currentModulesSubTab = currentDevTab;
            } else {
                mappedTab = 'visuals';
            }
        }
        const validTabs = ['country', 'theme', 'visuals', 'modules', 'offline', 'backup'];
        currentSettingsTab = validTabs.includes(mappedTab) ? mappedTab : 'country';

        document.querySelectorAll('#page-settings .settings-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.stab === currentSettingsTab);
        });
        document.querySelectorAll('#page-settings .settings-panel').forEach(p => {
            p.classList.toggle('active', p.id === 'settings-panel-' + currentSettingsTab);
        });

        devModeOpen = true;
        renderDevMode();

        if (currentSettingsTab === 'offline') {
            updatePwaInstallUI();
            refreshOfflineCacheStatus();
            runPwaConflictDiagnostics(false);
        } else if (currentSettingsTab === 'country') {
            renderCountrySwitcherUI();
        }
        updateSettingsHeroPills();
    }

    function updateSettingsHeroPills(offlineShortText) {
        const cPill = document.getElementById('settings-pill-country');
        const sPill = document.getElementById('settings-pill-style');
        const oPill = document.getElementById('settings-pill-offline');
        if (cPill) {
            const cp = getActiveCountryPreset();
            cPill.textContent = `${cp.flagEmoji} ${cp.name}`;
        }
        if (sPill) {
            const isMag = getActiveStyleKey() === 'magazine';
            const preset = getThemePresetById(getActiveThemeId());
            const shortTheme = preset ? preset.name.replace(/（.*?）/g, '').trim() : (isMag ? '雜誌風' : '可愛風');
            sPill.textContent = `${isMag ? '📖' : '✨'} ${shortTheme}`;
        }
        if (oPill && offlineShortText) {
            oPill.textContent = offlineShortText;
        }
    }

    function toggleDevMode() {
        devModeOpen = true;
        if (currentSettingsTab !== 'appearance') {
            switchSettingsTab('appearance');
            return;
        }
        const panel = document.getElementById('settings-panel-visuals') || document.getElementById('dev-mode-panel');
        if (panel) panel.style.display = 'block';
        renderDevMode();
    }

    function switchDevTab(tab) {
        currentDevTab = tab;
        if (tab === 'general') {
            switchSettingsTab('theme');
            return;
        }
        if (tab === 'assets') {
            switchSettingsTab('visuals');
            return;
        }
        if (tab === 'pages' || tab === 'emergency') {
            currentModulesSubTab = tab;
            switchSettingsTab('modules');
            return;
        }
        renderDevMode();
    }

    function buildDevAssetCard(opts) {
        const rawVal = safeStr(appData.settings[opts.key]);
        const isIdbMrt = opts.key === 'mrtImage' && rawVal === MRT_IDB_MARKER;
        const val = isIdbMrt ? (hdMrtImageCache || '') : rawVal;
        const isBase64 = isIdbMrt || val.startsWith('data:image/');
        const displayUrl = isBase64 ? '' : val;
        const placeholder = isBase64 ? '✅ 已上傳自訂圖片（貼新檔名或網址可覆蓋）' : opts.placeholder;
        const thumbClass = opts.isCircle ? 'dev-asset-thumb circle' : 'dev-asset-thumb';
        const resSuffix = (opts.key === 'mrtImage' && hdMrtNaturalMeta.width && hdMrtNaturalMeta.height)
            ? `（${hdMrtNaturalMeta.width}×${hdMrtNaturalMeta.height} px）`
            : '';
        const statusText = isIdbMrt
            ? `目前使用：<b>原圖高解析度地鐵圖</b>${resSuffix}（高容量離線儲存）`
            : (isBase64
                ? (opts.key === 'mrtImage' ? `目前使用：<b>高解析度上傳地鐵圖</b>${resSuffix}` : '目前使用：手機／電腦上傳之壓縮圖片')
                : (val ? `目前使用：${escapeHtml(val)}${resSuffix}` : '目前狀態：已清除／隱藏'));
        return `
            <div class="dev-item-card">
                <div class="dev-item-row" style="margin-bottom:6px;">
                    <b style="color:#3949AB;">${escapeHtml(opts.title)}</b>
                    <span class="dev-badge">${escapeHtml(opts.badge)}</span>
                </div>
                <div style="font-size:0.78rem; color:#607D8B; margin-bottom:6px;">${escapeHtml(opts.desc)}</div>
                <div class="dev-asset-preview">
                    ${val ? `<img src="${escapeAttr(val)}" class="${thumbClass}" alt="預覽" onerror="this.style.opacity='0.25'">` : `<div class="${thumbClass}" style="display:flex;align-items:center;justify-content:center;color:#999;font-size:0.75rem;">無圖片</div>`}
                    <div class="dev-asset-meta">
                        <div>${statusText}</div>
                        <div class="dev-asset-actions">
                            <label class="file-upload-btn" style="padding:5px 10px; font-size:0.78rem;">
                                📁 上傳圖片
                                <input type="file" style="display:none;" accept="image/*" data-setting-key="${opts.key}" onchange="handleDevAssetUpload(this)">
                            </label>
                            <button type="button" class="sort-btn" onclick="resetSingleDevAsset('${opts.key}')">↩️ 預設</button>
                            ${opts.allowClear ? `<button type="button" class="danger icon-btn" style="padding:4px 9px; font-size:0.78rem;" onclick="clearSingleDevAsset('${opts.key}')">🗑️ 隱藏</button>` : ''}
                        </div>
                    </div>
                </div>
                <input type="text" style="margin:4px 0 4px 0; padding:8px 10px; font-size:0.88rem;" placeholder="${placeholder}" value="${escapeAttr(displayUrl)}" data-setting-key="${opts.key}" data-is-uploaded="${isBase64 ? '1' : '0'}" onchange="handleDevAssetUrlChange(this)">
                ${opts.extraHtml || ''}
            </div>
        `;
    }


    const SOLID_BG_SWATCHES = [
        { name: '莫蘭迪綠', color: '#EFF3EF' },
        { name: '溫柔奶茶', color: '#F6F1EA' },
        { name: '奶油和紙', color: '#FDFBF7' },
        { name: 'Baby Blue', color: '#D6F0FA' },
        { name: '櫻花粉', color: '#FFEBF2' },
        { name: '薄荷森綠', color: '#E5F5EC' },
        { name: '暖陽杏橘', color: '#FFF0E3' },
        { name: '薰衣草紫', color: '#EFEBF9' }
    ];

    function switchEditingBgTheme(themeId) {
        if (!getThemePresetById(themeId)) return;
        editingBgThemeId = themeId;
        renderDevMode();
    }

    function applyEditingBgThemeNow() {
        const tid = getEditingBgThemeId();
        applyThemePreset(tid);
    }

    function openThemeBgEditor(themeId) {
        editingBgThemeId = (themeId && getThemePresetById(themeId)) ? themeId : getActiveThemeId();
        currentDevTab = 'assets';
        currentVisualSubTab = 'bg';
        switchSettingsTab('visuals');
        const panel = document.getElementById('dev-mode-panel');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function setBgMode(target, mode, themeId) {
        const cleanMode = mode === 'solid' ? 'solid' : 'image';
        ensureThemeBgAssetsObj();
        const tid = (themeId && getThemePresetById(themeId)) ? themeId : getActiveThemeId();
        const tba = appData.settings.themeBgAssets[tid];
        const defEntry = defaultSettings.themeBgAssets[tid] || { bgImage: '', splashBgImage: '' };
        const preset = getThemePresetById(tid);

        if (target === 'main') {
            tba.bgType = cleanMode;
            if (cleanMode === 'image' && tba.bgImage === '__NONE__') {
                tba.bgImage = defEntry.bgImage || '';
            }
            if (tid === getActiveThemeId()) appData.settings.bgType = cleanMode;
        } else if (target === 'splash') {
            tba.splashBgType = cleanMode;
            if (cleanMode === 'image' && tba.splashBgImage === '__NONE__') {
                tba.splashBgImage = defEntry.splashBgImage || '';
            }
            if (tid === getActiveThemeId()) appData.settings.splashBgType = cleanMode;
        }

        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            const themeName = preset ? preset.name : '目前主題';
            const label = target === 'main' ? '主畫面背景' : '開始畫面背景底圖';
            showToast(cleanMode === 'solid' ? `🎨 「${themeName}」${label}已切換為「純色畫面」` : `🖼️ 「${themeName}」${label}已切換為「圖片模式」`);
        }
    }

    function syncSplashColorToMain(themeId) {
        ensureThemeBgAssetsObj();
        const tid = (themeId && getThemePresetById(themeId)) ? themeId : getEditingBgThemeId();
        const preset = getThemePresetById(tid);
        const mainColor = tid === getActiveThemeId()
            ? normalizeHexColor(appData.settings.bgColor, defaultSettings.bgColor)
            : normalizeHexColor(preset && preset.bgColor, defaultSettings.bgColor);
        appData.settings.themeBgAssets[tid].splashBgColor = mainColor;
        appData.settings.themeBgAssets[tid].splashBgType = 'solid';
        if (tid === getActiveThemeId()) {
            appData.settings.splashBgColor = mainColor;
            appData.settings.splashBgType = 'solid';
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`🔗 「${preset ? preset.name : ''}」開始畫面純色已同步為 ${mainColor}`);
        }
    }

    function handleThemeBgUpload(inputEl) {
        const file = inputEl.files && inputEl.files[0];
        const key = inputEl.dataset.bgKey;
        const tid = inputEl.dataset.themeId || getEditingBgThemeId();
        if (!file || !key || !getThemePresetById(tid)) return;
        ensureThemeBgAssetsObj();
        const assetKey = `theme_${tid}_${key}`;
        compressBgImage(file, (hdDataUrl, meta) => {
            storeHdBgAsset(assetKey, hdDataUrl, (refVal) => {
                appData.settings.themeBgAssets[tid][key] = refVal;
                if (key === 'bgImage') {
                    appData.settings.themeBgAssets[tid].bgType = 'image';
                    if (tid === getActiveThemeId()) appData.settings.bgType = 'image';
                } else if (key === 'splashBgImage') {
                    appData.settings.themeBgAssets[tid].splashBgType = 'image';
                    if (tid === getActiveThemeId()) appData.settings.splashBgType = 'image';
                }
            }, () => {
                applySettings();
                renderDevMode();
                const preset = getThemePresetById(tid);
                const resText = (meta && meta.width && meta.height) ? `（${meta.width}×${meta.height} px）` : '';
                showToast(`🖼️ 已儲存「${preset ? preset.name : tid}」高解析度${key === 'bgImage' ? '背景圖' : '開場底圖'}${resText}！`);
            });
        });
    }

    function handleThemeBgUrlChange(inputEl) {
        const key = inputEl.dataset.bgKey;
        const tid = inputEl.dataset.themeId || getEditingBgThemeId();
        if (!key || !getThemePresetById(tid)) return;
        ensureThemeBgAssetsObj();
        cleanupReplacedIdbRef(appData.settings.themeBgAssets[tid][key]);
        const val = inputEl.value.trim();
        appData.settings.themeBgAssets[tid][key] = val;
        if (val) {
            if (key === 'bgImage') {
                appData.settings.themeBgAssets[tid].bgType = 'image';
                if (tid === getActiveThemeId()) appData.settings.bgType = 'image';
            } else if (key === 'splashBgImage') {
                appData.settings.themeBgAssets[tid].splashBgType = 'image';
                if (tid === getActiveThemeId()) appData.settings.splashBgType = 'image';
            }
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            const preset = getThemePresetById(tid);
            showToast(`🖼️ 已儲存「${preset ? preset.name : tid}」專屬${key === 'bgImage' ? '背景圖' : '開場底圖'}！`);
        }
    }

    function resetThemeBgAsset(key, themeId) {
        const tid = (themeId && getThemePresetById(themeId)) ? themeId : getEditingBgThemeId();
        ensureThemeBgAssetsObj();
        cleanupReplacedIdbRef(appData.settings.themeBgAssets[tid][key]);
        const defEntry = defaultSettings.themeBgAssets[tid] || { bgImage: '', splashBgImage: '' };
        appData.settings.themeBgAssets[tid][key] = safeStr(defEntry[key]);
        if (key === 'bgImage') {
            appData.settings.themeBgAssets[tid].bgType = 'image';
            if (tid === getActiveThemeId()) appData.settings.bgType = 'image';
        } else if (key === 'splashBgImage') {
            appData.settings.themeBgAssets[tid].splashBgType = 'image';
            if (tid === getActiveThemeId()) appData.settings.splashBgType = 'image';
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            const preset = getThemePresetById(tid);
            showToast(`↩️ 「${preset ? preset.name : tid}」已恢復預設檔名`);
        }
    }

    function hideThemeBgAsset(key, themeId) {
        const tid = (themeId && getThemePresetById(themeId)) ? themeId : getEditingBgThemeId();
        ensureThemeBgAssetsObj();
        cleanupReplacedIdbRef(appData.settings.themeBgAssets[tid][key]);
        appData.settings.themeBgAssets[tid][key] = '__NONE__';
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            const preset = getThemePresetById(tid);
            showToast(`已於「${preset ? preset.name : tid}」隱藏此背景圖`);
        }
    }

    function onThemeSplashColorChange(themeId, rawVal, shouldSave) {
        const clean = normalizeHexColor(rawVal, null);
        if (!clean) {
            if (shouldSave) {
                renderDevMode();
                showToast('⚠️ 請輸入有效 6 碼色碼（例：#EFF3EF）');
            }
            return;
        }
        ensureThemeBgAssetsObj();
        const tid = (themeId && getThemePresetById(themeId)) ? themeId : getEditingBgThemeId();
        appData.settings.themeBgAssets[tid].splashBgColor = clean;
        if (tid === getActiveThemeId()) {
            appData.settings.splashBgColor = clean;
        }
        const picker = document.getElementById('dev-asset-splashBgColor');
        const hexInput = document.getElementById('dev-asset-splashBgColor-hex');
        const solidPreview = document.getElementById('dev-solid-preview-splashBgColor');
        const solidText = document.getElementById('dev-solid-text-splashBgColor');
        if (picker && picker.value.toUpperCase() !== clean) picker.value = clean;
        if (hexInput && document.activeElement !== hexInput) hexInput.value = clean;
        if (solidPreview) solidPreview.style.backgroundColor = clean;
        if (solidText) solidText.textContent = clean;

        applySettings();
        if (shouldSave) {
            saveToLocal();
            const preset = getThemePresetById(tid);
            showToast(`🎨 已儲存「${preset ? preset.name : tid}」開場純色 (${clean})`);
        }
    }

    function buildThemeBgSwitcherBanner() {
        ensureThemeBgAssetsObj();
        const editTid = getEditingBgThemeId();
        const activeTid = getActiveThemeId();
        const isCurrentActive = editTid === activeTid;
        const editPreset = getThemePresetById(editTid);

        const renderChip = (t) => {
            const tba = appData.settings.themeBgAssets[t.id] || {};
            const hasCustomUpload = isUploadedImageRef(tba.bgImage) || isUploadedImageRef(tba.splashBgImage);
            const mark = tba.bgType === 'solid' ? '🎨' : (hasCustomUpload ? '📷' : '');
            return `
                <button type="button" class="theme-bg-chip ${t.id === editTid ? 'active' : ''}" onclick="switchEditingBgTheme('${t.id}')">
                    <span class="theme-bg-chip-dot" style="background-color:${t.primaryColor};"></span>
                    <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(t.name.replace(/（.*?）/g, ''))}</span>
                    ${mark ? `<span style="font-size:0.74rem;">${mark}</span>` : ''}
                </button>`;
        };

        return `
            <div class="theme-bg-banner">
                <div class="style-icon-banner-title">
                    <span>🎨 選擇要個別設定背景圖的配色主題</span>
                    <span class="dev-badge ${isCurrentActive ? 'style-own' : ''}">${isCurrentActive ? '目前畫面使用中' : '編輯其他主題'}</span>
                </div>
                <div style="font-size:0.76rem; color:#607D8B; margin-bottom:6px; line-height:1.45;">
                    每個配色主題都可獨立設定並儲存不同的主畫面背景與開場底圖，切換配色時會自動帶入！
                </div>

                <div class="theme-bg-sublabel">📖 日系清新雜誌主題</div>
                <div class="theme-bg-grid">
                    ${THEME_PRESETS.filter(t => t.group === 'magazine').map(renderChip).join('')}
                </div>

                <div class="theme-bg-sublabel">✨ 經典可愛風主題</div>
                <div class="theme-bg-grid">
                    ${THEME_PRESETS.filter(t => t.group === 'cute').map(renderChip).join('')}
                </div>

                <details style="margin:6px 0 8px 0; border-color:rgba(var(--primary-rgb), 0.2);">
                    <summary style="padding:7px 10px; font-size:0.78rem; color:#607D8B;">🎨 5 款通用配色也能各自設定專屬背景圖（展開選取） <span>▾</span></summary>
                    <div class="details-content" style="padding:8px;">
                        <div class="theme-bg-grid" style="margin:0;">
                            ${THEME_PRESETS.filter(t => t.group === 'classic').map(renderChip).join('')}
                        </div>
                    </div>
                </details>

                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <span style="font-size:0.78rem; font-weight:bold; color:var(--primary-dark);">正在編輯：${escapeHtml(editPreset ? editPreset.name : editTid)}</span>
                    ${!isCurrentActive ? `<button type="button" class="dev-btn" style="padding:5px 11px; font-size:0.76rem;" onclick="applyEditingBgThemeNow()">👁️ 立即套用此主題預覽</button>` : ''}
                </div>
            </div>
        `;
    }

    function buildDevSolidColorBlock(opts) {
        const tid = opts.themeId || getEditingBgThemeId();
        const preset = getThemePresetById(tid);
        const isSplash = Boolean(opts.isSplash);
        ensureThemeBgAssetsObj();
        const currentHex = isSplash
            ? normalizeHexColor(appData.settings.themeBgAssets[tid].splashBgColor, (preset && preset.bgColor) || defaultSettings.bgColor)
            : normalizeHexColor(tid === getActiveThemeId() ? appData.settings.bgColor : ((preset && preset.bgColor) || appData.settings.bgColor), defaultSettings.bgColor);
        const defaultHex = (preset && preset.bgColor) || defaultSettings[opts.colorKey] || '#EFF3EF';

        const pickerOnInput = isSplash
            ? `onThemeSplashColorChange('${tid}', this.value, false)`
            : `onColorPickerInput('bgColor', this.value, false)`;
        const pickerOnChange = isSplash
            ? `onThemeSplashColorChange('${tid}', this.value, true)`
            : `onColorPickerInput('bgColor', this.value, true)`;
        const hexOnInput = isSplash
            ? `onThemeSplashColorChange('${tid}', this.value, false)`
            : `onColorHexInput('bgColor', this.value, false)`;
        const hexOnChange = isSplash
            ? `onThemeSplashColorChange('${tid}', this.value, true)`
            : `onColorHexInput('bgColor', this.value, true)`;
        const resetClick = isSplash
            ? `onThemeSplashColorChange('${tid}', '${defaultHex}', true); renderDevMode();`
            : `applyColorChange('bgColor', '${defaultHex}', true); renderDevMode();`;

        return `
            <div class="dev-asset-preview">
                <div id="dev-solid-preview-${opts.colorKey}" class="solid-swatch-preview" style="background-color:${escapeAttr(currentHex)};"></div>
                <div class="dev-asset-meta">
                    <div>目前使用：<b>純色畫面</b>（<span id="dev-solid-text-${opts.colorKey}">${escapeHtml(currentHex)}</span>）</div>
                    <div class="dev-asset-actions">
                        <button type="button" class="sort-btn" onclick="${resetClick}">↩️ 預設色</button>
                        ${isSplash ? `<button type="button" class="sort-btn" onclick="syncSplashColorToMain('${tid}')">🔗 同步主畫面底色</button>` : ''}
                        ${isSplash ? `<button type="button" class="dev-btn" style="padding:4px 10px; font-size:0.78rem;" onclick="previewSplashScreen()">🎬 預覽開場</button>` : ''}
                    </div>
                </div>
            </div>
            <label style="margin-top:4px; font-size:0.8rem;">自訂純色配色（點選色塊或輸入 6 碼 HEX 色碼）</label>
            <div class="color-field-row" style="margin:4px 0 8px 0;">
                <input type="color" id="dev-asset-${opts.colorKey}" value="${escapeAttr(currentHex)}" oninput="${pickerOnInput}" onchange="${pickerOnChange}">
                <input type="text" class="hex-input" id="dev-asset-${opts.colorKey}-hex" maxlength="7" value="${escapeAttr(currentHex)}" oninput="${hexOnInput}" onchange="${hexOnChange}">
            </div>
            <label style="margin-top:2px; font-size:0.78rem; color:#607D8B;">快速選色（點選立即套用）</label>
            <div class="solid-palette-grid">
                ${SOLID_BG_SWATCHES.map(sw => `
                    <button type="button" class="solid-palette-chip ${currentHex === sw.color.toUpperCase() ? 'active' : ''}" onclick="${isSplash ? `onThemeSplashColorChange('${tid}', '${sw.color}', true); renderDevMode();` : `applyColorChange('bgColor', '${sw.color}', true); renderDevMode();`}">
                        <span class="solid-palette-dot" style="background-color:${sw.color};"></span>
                        <span>${escapeHtml(sw.name)}</span>
                    </button>
                `).join('')}
            </div>
        `;
    }

    function buildDevBgModeCard(opts) {
        ensureStyleAssetsObj();
        ensureThemeBgAssetsObj();
        const editTid = getEditingBgThemeId();
        const preset = getThemePresetById(editTid);
        const themeStyleKey = (preset && preset.group === 'magazine')
            ? 'magazine'
            : ((preset && preset.group === 'cute') ? 'classic' : getActiveStyleKey());
        const tba = appData.settings.themeBgAssets[editTid];
        const resolved = getResolvedThemeBgConfig(editTid, themeStyleKey);

        const isSolid = opts.target === 'main' ? (tba.bgType === 'solid') : (tba.splashBgType === 'solid');
        const rawThemeVal = safeStr(tba[opts.imageKey]).trim();
        const chain = opts.target === 'main' ? resolved.bgChain : resolved.splashBgChain;
        const primaryImg = chain[0] || '';
        const fallbacksStr = chain.slice(1).join('||');
        const isHidden = rawThemeVal === '__NONE__';
        const isOwn = Boolean(rawThemeVal && !isHidden);
        const isIdbStored = rawThemeVal.startsWith(IDB_ASSET_PREFIX);
        const isBase64 = isIdbStored || primaryImg.startsWith('data:image/');
        const displayUrl = isHidden ? '' : (rawThemeVal && !isUploadedImageRef(rawThemeVal) ? rawThemeVal : (!isBase64 ? primaryImg : ''));
        const placeholder = isBase64 ? '✅ 已保留原圖高解析度背景（貼新檔名或網址可覆蓋）' : opts.placeholder;
        const shortThemeName = preset ? preset.name : editTid;
        const resSpanId = `dev-bg-res-${opts.target}-${editTid}`;
        const badgeText = isSolid
            ? `${shortThemeName}・純色`
            : (isHidden ? '此主題隱藏' : (isBase64 ? '原圖高畫質' : (isOwn ? `${shortThemeName}專屬` : '沿用風格底圖')));
        const statusText = isHidden
            ? `目前狀態：在「${escapeHtml(shortThemeName)}」中隱藏背景圖（改顯純底色）`
            : (isBase64
                ? `目前使用：<b>${escapeHtml(shortThemeName)}</b> 原圖高解析度背景 <span id="${resSpanId}" style="color:var(--primary-dark); font-weight:bold;"></span>${isIdbStored ? '（高容量離線儲存）' : ''}`
                : (primaryImg
                    ? `目前使用：<b>${escapeHtml(primaryImg)}</b> <span id="${resSpanId}" style="color:var(--primary-dark);"></span>${isOwn ? '' : '（沿用風格預設）'}`
                    : '目前狀態：未設定'));

        const innerContent = isSolid
            ? buildDevSolidColorBlock({ colorKey: opts.colorKey, isSplash: opts.target === 'splash', themeId: editTid })
            : `
                <div class="dev-asset-preview">
                    ${primaryImg ? `<img src="${escapeAttr(primaryImg)}" class="dev-asset-thumb" alt="預覽" data-fallbacks="${escapeAttr(fallbacksStr)}" onload="var el=document.getElementById('${resSpanId}'); if(el && this.naturalWidth){ el.textContent='（'+this.naturalWidth+'×'+this.naturalHeight+' px）'; }" onerror="handleThumbFallback(this)">` : `<div class="dev-asset-thumb" style="display:flex;align-items:center;justify-content:center;color:#999;font-size:0.75rem;">${isHidden ? '已隱藏' : '無圖片'}</div>`}
                    <div class="dev-asset-meta">
                        <div>${statusText}</div>
                        <div class="dev-asset-actions">
                            <label class="file-upload-btn" style="padding:5px 10px; font-size:0.78rem;">
                                📁 上傳此主題背景
                                <input type="file" style="display:none;" accept="image/*" data-bg-key="${opts.imageKey}" data-theme-id="${editTid}" onchange="handleThemeBgUpload(this)">
                            </label>
                            <button type="button" class="sort-btn" onclick="resetThemeBgAsset('${opts.imageKey}', '${editTid}')">↩️ 預設檔名</button>
                            <button type="button" class="danger icon-btn" style="padding:4px 9px; font-size:0.78rem;" onclick="hideThemeBgAsset('${opts.imageKey}', '${editTid}')">🗑️ 此主題隱藏</button>
                        </div>
                    </div>
                </div>
                <label style="margin-top:4px; font-size:0.78rem; color:#607D8B;">✨ 內建 3 組主題圖片（點擊快速切換，對應檔名如下）</label>
                <div class="preset-pack-grid">
                    ${getBuiltInBgPresets(editTid, opts.target === 'splash').map(pr => {
                        const isPicked = !isHidden && (rawThemeVal === pr.file || (!rawThemeVal && primaryImg === pr.file));
                        return `
                            <button type="button" class="preset-pack-card ${isPicked ? 'active' : ''}" onclick="selectBuiltInThemeBg('${editTid}', '${opts.imageKey}', '${pr.file}')">
                                <img src="${escapeAttr(pr.file)}" class="preset-pack-thumb" alt="${escapeAttr(pr.label)}" onerror="this.style.opacity='0.25'">
                                <span>${escapeHtml(pr.label)}</span>
                                <span style="font-size:0.65rem; font-weight:normal; color:#78909C; word-break:break-all;">${escapeHtml(pr.file)}</span>
                            </button>`;
                    }).join('')}
                </div>
                <input type="text" style="margin:4px 0 4px 0; padding:8px 10px; font-size:0.88rem;" placeholder="${placeholder}" value="${escapeAttr(displayUrl)}" data-bg-key="${opts.imageKey}" data-theme-id="${editTid}" data-is-uploaded="${isBase64 ? '1' : '0'}" onchange="handleThemeBgUrlChange(this)">
                ${opts.imageExtraHtml || ''}
            `;

        return `
            <div class="dev-item-card">
                <div class="dev-item-row" style="margin-bottom:4px;">
                    <b style="color:var(--primary-dark);">${escapeHtml(opts.title)}</b>
                    <span class="dev-badge ${!isSolid && isOwn ? 'style-own' : ''}">${escapeHtml(badgeText)}</span>
                </div>
                <div style="font-size:0.78rem; color:#607D8B; margin-bottom:6px;">${escapeHtml(opts.desc)}</div>
                <div class="bg-mode-switch">
                    <button type="button" class="bg-mode-btn ${!isSolid ? 'active' : ''}" onclick="setBgMode('${opts.target}', 'image', '${editTid}')">🖼️ 圖片背景</button>
                    <button type="button" class="bg-mode-btn ${isSolid ? 'active' : ''}" onclick="setBgMode('${opts.target}', 'solid', '${editTid}')">🎨 純色畫面</button>
                </div>
                ${innerContent}
            </div>
        `;
    }

    function switchEditingIconStyle(styleKey) {
        editingIconStyle = styleKey === 'classic' ? 'classic' : 'magazine';
        renderDevMode();
    }

    function applyEditingIconStyleNow() {
        const sk = getEditingIconStyle();
        setUiStyle(sk);
    }

    function copyStyleIconsFromOther(scope) {
        const target = getEditingIconStyle();
        const source = target === 'magazine' ? 'classic' : 'magazine';
        const srcName = getStyleNameLabel(source);
        const dstName = getStyleNameLabel(target);
        if (!confirm(`確定要將「${srcName}」的${scope === 'nav' ? '全部頁籤 Icon' : '背景圖與開場／頁首 Icon'}複製套用到「${dstName}」嗎？`)) return;

        if (scope === 'nav') {
            appData.navConfig.forEach(n => {
                if (!n.styleIcons || typeof n.styleIcons !== 'object') n.styleIcons = { magazine: '', classic: '' };
                const srcVal = safeStr(n.styleIcons[source]);
                n.styleIcons[target] = srcVal || safeStr(n.icon);
            });
        } else {
            ensureStyleAssetsObj();
            ['bgImage', 'splashBgImage', 'splashIcon', 'splashPlaneImage', 'headerLeftIcon', 'headerFlagImage'].forEach(k => {
                const srcVal = safeStr(appData.settings.styleAssets[source][k]);
                appData.settings.styleAssets[target][k] = srcVal || safeStr(appData.settings[k]);
            });
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`📋 已將「${srcName}」素材複製到「${dstName}」！`);
        }
    }

    function buildStyleIconSwitcherBanner(scope) {
        const editStyle = getEditingIconStyle();
        const activeStyle = getActiveStyleKey();
        const isCurrentActive = editStyle === activeStyle;
        const bannerTitle = scope === 'assets' ? '🎭 切換要自訂開場與頁首 Icon 的排版風格' : '🎭 切換要自訂底部頁籤 Icon 的排版風格';
        const copyBtnText = scope === 'assets'
            ? `📋 複製${getStyleNameLabel(editStyle === 'magazine' ? 'classic' : 'magazine')}的開場與頁首 Icon`
            : `📋 複製${getStyleNameLabel(editStyle === 'magazine' ? 'classic' : 'magazine')}的 Icon`;
        return `
            <div class="style-icon-banner">
                <div class="style-icon-banner-title">
                    <span>${bannerTitle}</span>
                    <span class="dev-badge ${isCurrentActive ? 'style-own' : ''}">${isCurrentActive ? '目前畫面使用中' : '編輯另一套風格'}</span>
                </div>
                <div class="bg-mode-switch" style="margin:4px 0 8px 0;">
                    <button type="button" class="bg-mode-btn ${editStyle === 'magazine' ? 'active' : ''}" onclick="switchEditingIconStyle('magazine')">📖 日系清新雜誌風</button>
                    <button type="button" class="bg-mode-btn ${editStyle === 'classic' ? 'active' : ''}" onclick="switchEditingIconStyle('classic')">✨ 經典可愛風</button>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    ${!isCurrentActive ? `<button type="button" class="dev-btn" style="padding:5px 12px; font-size:0.78rem;" onclick="applyEditingIconStyleNow()">👁️ 切換畫面為${getStyleNameLabel(editStyle)}預覽</button>` : ''}
                    <button type="button" class="sort-btn" onclick="copyStyleIconsFromOther('${scope}')">${copyBtnText}</button>
                </div>
            </div>
        `;
    }

    function buildDevStyleIconCard(opts) {
        ensureStyleAssetsObj();
        const editStyle = getEditingIconStyle();
        const rawOverride = safeStr(appData.settings.styleAssets[editStyle][opts.key]).trim();
        const resolved = getResolvedSettingAsset(opts.key, editStyle);
        const isOwn = Boolean(rawOverride && rawOverride !== '__NONE__');
        const isHidden = rawOverride === '__NONE__';
        const isIdbStored = isIdbAssetRef(rawOverride) || isIdbAssetRef(appData.settings[opts.key]);
        const isBase64 = isIdbStored || isUploadedImageRef(rawOverride) || resolved.startsWith('data:image/');
        const displayUrl = isHidden ? '' : (rawOverride && !isUploadedImageRef(rawOverride) ? rawOverride : (!isBase64 ? resolved : ''));
        const placeholder = isBase64 ? '✅ 已上傳自訂圖示（貼新檔名或網址可覆蓋）' : opts.placeholder;
        const thumbClass = opts.isCircle ? 'dev-asset-thumb circle' : 'dev-asset-thumb';
        const styleTag = isHidden
            ? '此風格隱藏'
            : (isOwn ? (editStyle === 'magazine' ? '📖 雜誌風專屬' : '✨ 經典風專屬') : '共用預設');
        const statusText = isHidden
            ? `目前狀態：在「${getStyleNameLabel(editStyle)}」中隱藏`
            : (isBase64
                ? `目前使用：<b>${isOwn ? getStyleNameLabel(editStyle) + '專屬上傳圖示' : '共用上傳圖示'}</b>${isIdbStored ? '（高容量離線儲存）' : ''}`
                : (resolved ? `目前使用：${escapeHtml(resolved)}${isOwn ? '' : '（沿用共用預設）'}` : '目前狀態：未設定'));

        return `
            <div class="dev-item-card">
                <div class="dev-item-row" style="margin-bottom:6px;">
                    <b style="color:var(--primary-dark);">${escapeHtml(opts.title)}</b>
                    <span class="dev-badge ${isOwn ? 'style-own' : ''}">${escapeHtml(styleTag)}</span>
                </div>
                <div style="font-size:0.78rem; color:#607D8B; margin-bottom:6px;">${escapeHtml(opts.desc)}</div>
                <div class="dev-asset-preview">
                    ${resolved ? `<img src="${escapeAttr(resolved)}" class="${thumbClass}" style="object-fit:contain; padding:4px;" alt="預覽" onerror="this.style.opacity='0.25'">` : `<div class="${thumbClass}" style="display:flex;align-items:center;justify-content:center;color:#999;font-size:0.75rem;">${isHidden ? '已隱藏' : '無圖片'}</div>`}
                    <div class="dev-asset-meta">
                        <div>${statusText}</div>
                        <div class="dev-asset-actions">
                            <label class="file-upload-btn" style="padding:5px 10px; font-size:0.78rem;">
                                📁 上傳此風格 Icon
                                <input type="file" style="display:none;" accept="image/*" data-setting-key="${opts.key}" data-style-key="${editStyle}" onchange="handleStyleAssetUpload(this)">
                            </label>
                            <button type="button" class="sort-btn" onclick="resetStyleAsset('${opts.key}', '${editStyle}')">↩️ 預設檔名</button>
                            ${opts.allowClear ? `<button type="button" class="danger icon-btn" style="padding:4px 9px; font-size:0.78rem;" onclick="hideStyleAsset('${opts.key}', '${editStyle}')">🗑️ 此風格隱藏</button>` : ''}
                        </div>
                    </div>
                </div>
                ${opts.key === 'splashIcon' ? `
                    <label style="margin-top:4px; font-size:0.78rem; color:#607D8B;">✨ 內建 3 組中央 Icon（點擊快速切換，對應檔名如下）</label>
                    <div class="preset-pack-grid">
                        ${getBuiltInSplashIconPresets(editStyle).map(pr => {
                            const isPicked = !isHidden && (rawOverride === pr.file || (!rawOverride && resolved === pr.file));
                            return `
                                <button type="button" class="preset-pack-card ${isPicked ? 'active' : ''}" onclick="selectBuiltInSplashIcon('${editStyle}', '${pr.file}')">
                                    <img src="${escapeAttr(pr.file)}" class="preset-pack-thumb icon-thumb" alt="${escapeAttr(pr.label)}" onerror="this.style.opacity='0.25'">
                                    <span>${escapeHtml(pr.label)}</span>
                                    <span style="font-size:0.65rem; font-weight:normal; color:#78909C; word-break:break-all;">${escapeHtml(pr.file)}</span>
                                </button>`;
                        }).join('')}
                    </div>
                ` : ''}
                <input type="text" style="margin:4px 0 4px 0; padding:8px 10px; font-size:0.88rem;" placeholder="${placeholder}" value="${escapeAttr(displayUrl)}" data-setting-key="${opts.key}" data-style-key="${editStyle}" data-is-uploaded="${isBase64 ? '1' : '0'}" onchange="handleStyleAssetUrlChange(this)">
                ${opts.extraHtml || ''}
            </div>
        `;
    }

    function handleStyleAssetUpload(inputEl) {
        const file = inputEl.files && inputEl.files[0];
        const key = inputEl.dataset.settingKey;
        const styleKey = inputEl.dataset.styleKey || getEditingIconStyle();
        if (!file || !key) return;
        ensureStyleAssetsObj();
        const isBg = key === 'bgImage' || key === 'splashBgImage';
        const assetKey = `style_${styleKey}_${key}`;
        if (isBg) {
            compressBgImage(file, (hdDataUrl, meta) => {
                storeHdBgAsset(assetKey, hdDataUrl, (refVal) => {
                    appData.settings.styleAssets[styleKey][key] = refVal;
                    if (key === 'bgImage') appData.settings.bgType = 'image';
                    if (key === 'splashBgImage') appData.settings.splashBgType = 'image';
                }, () => {
                    applySettings();
                    renderDevMode();
                    const resText = (meta && meta.width && meta.height) ? `（${meta.width}×${meta.height} px）` : '';
                    showToast(`🖼️ 已更新「${getStyleNameLabel(styleKey)}」高解析度背景圖${resText}！`);
                });
            });
        } else {
            const maxW = key === 'splashIcon' ? 512 : 256;
            compressIconImage(file, (base64) => {
                storeHdBgAsset(assetKey, base64, (refVal) => {
                    appData.settings.styleAssets[styleKey][key] = refVal;
                }, () => {
                    applySettings();
                    renderDevMode();
                    showToast(`🖼️ 已更新「${getStyleNameLabel(styleKey)}」專屬 Icon！`);
                });
            }, maxW);
        }
    }

    function handleStyleAssetUrlChange(inputEl) {
        const key = inputEl.dataset.settingKey;
        const styleKey = inputEl.dataset.styleKey || getEditingIconStyle();
        if (!key) return;
        ensureStyleAssetsObj();
        cleanupReplacedIdbRef(appData.settings.styleAssets[styleKey][key]);
        const val = inputEl.value.trim();
        appData.settings.styleAssets[styleKey][key] = val;
        if (key === 'bgImage' && val) appData.settings.bgType = 'image';
        if (key === 'splashBgImage' && val) appData.settings.splashBgType = 'image';
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            const isBg = key === 'bgImage' || key === 'splashBgImage';
            showToast(`🖼️ 已更新「${getStyleNameLabel(styleKey)}」專屬${isBg ? '背景圖' : ' Icon'}！`);
        }
    }

    function resetStyleAsset(key, styleKey) {
        const sk = styleKey || getEditingIconStyle();
        ensureStyleAssetsObj();
        cleanupReplacedIdbRef(appData.settings.styleAssets[sk][key]);
        if (key === 'headerFlagImage') {
            const cp = getActiveCountryPreset();
            appData.settings.styleAssets[sk][key] = sk === 'magazine' ? cp.flagIconMagazine : cp.flagIconClassic;
        } else {
            appData.settings.styleAssets[sk][key] = safeStr(defaultSettings.styleAssets[sk] && defaultSettings.styleAssets[sk][key]);
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`↩️ 「${getStyleNameLabel(sk)}」已恢復預設檔名`);
        }
    }

    function hideStyleAsset(key, styleKey) {
        const sk = styleKey || getEditingIconStyle();
        ensureStyleAssetsObj();
        cleanupReplacedIdbRef(appData.settings.styleAssets[sk][key]);
        appData.settings.styleAssets[sk][key] = '__NONE__';
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`已於「${getStyleNameLabel(sk)}」隱藏此圖示`);
        }
    }

    // 底部導航頁籤：依排版風格自訂 Icon
    function updateNavStyleIconUrl(idx, styleKey, val) {
        const tab = appData.navConfig[idx];
        if (!tab) return;
        if (!tab.styleIcons || typeof tab.styleIcons !== 'object') tab.styleIcons = { magazine: '', classic: '' };
        tab.styleIcons[styleKey] = safeStr(val).trim();
        saveToLocal();
        renderBottomNav();
        renderDevMode();
    }

    function handleNavStyleIconUpload(inputEl) {
        const file = inputEl.files && inputEl.files[0];
        const idx = Number(inputEl.dataset.navIdx);
        const styleKey = inputEl.dataset.styleKey || getEditingIconStyle();
        const tab = appData.navConfig[idx];
        if (!file || !tab) return;
        if (!tab.styleIcons || typeof tab.styleIcons !== 'object') tab.styleIcons = { magazine: '', classic: '' };
        compressIconImage(file, (base64) => {
            tab.styleIcons[styleKey] = base64;
            if (saveToLocal()) {
                renderBottomNav();
                renderDevMode();
                showToast(`✨ 已上傳「${tab.label}」在${getStyleNameLabel(styleKey)}的專屬 Icon！`);
            }
        }, 256);
    }

    function resetNavStyleIcon(idx, styleKey) {
        const tab = appData.navConfig[idx];
        if (!tab) return;
        if (!tab.styleIcons || typeof tab.styleIcons !== 'object') tab.styleIcons = { magazine: '', classic: '' };
        if (tab.id === 'phrases') {
            const cp = getActiveCountryPreset();
            tab.styleIcons[styleKey] = styleKey === 'magazine' ? cp.flagIconMagazine : cp.flagIconClassic;
        } else {
            const def = defaultNavConfig.find(d => d.id === tab.id);
            tab.styleIcons[styleKey] = (def && def.styleIcons && def.styleIcons[styleKey] !== undefined) ? def.styleIcons[styleKey] : '';
        }
        if (saveToLocal()) {
            renderBottomNav();
            renderDevMode();
            showToast(`↩️ 「${tab.label}」已恢復${getStyleNameLabel(styleKey)}預設檔名`);
        }
    }

    function setNavStyleEmojiOnly(idx, styleKey) {
        const tab = appData.navConfig[idx];
        if (!tab) return;
        if (!tab.styleIcons || typeof tab.styleIcons !== 'object') tab.styleIcons = { magazine: '', classic: '' };
        tab.styleIcons[styleKey] = '__EMOJI__';
        if (saveToLocal()) {
            renderBottomNav();
            renderDevMode();
            showToast(`😀 「${tab.label}」於${getStyleNameLabel(styleKey)}改為顯示 Emoji`);
        }
    }

    function handleDevAssetUpload(inputEl) {
        const file = inputEl.files && inputEl.files[0];
        const key = inputEl.dataset.settingKey;
        if (!file || !key) return;
        if (key === 'mrtImage') {
            compressMapImage(file, (hdDataUrl, meta) => {
                if (meta && meta.width && meta.height) {
                    hdMrtNaturalMeta = { width: meta.width, height: meta.height };
                }
                storeHdMrtImage(hdDataUrl, meta);
            });
            return;
        }
        if (key === 'bgImage' || key === 'splashBgImage') {
            const assetKey = `global_${key}`;
            compressBgImage(file, (hdDataUrl, meta) => {
                storeHdBgAsset(assetKey, hdDataUrl, (refVal) => {
                    appData.settings[key] = refVal;
                    if (key === 'bgImage') appData.settings.bgType = 'image';
                    if (key === 'splashBgImage') appData.settings.splashBgType = 'image';
                }, () => {
                    applySettings();
                    renderDevMode();
                    const resText = (meta && meta.width && meta.height) ? `（${meta.width}×${meta.height} px）` : '';
                    showToast(`🖼️ 已儲存高解析度背景圖${resText}！`);
                });
            });
            return;
        }
        const isSmallIcon = ['headerLeftIcon', 'headerFlagImage', 'splashPlaneImage'].includes(key);
        const compressor = isSmallIcon ? compressIconImage : compressImage;
        compressor(file, (base64) => {
            appData.settings[key] = base64;
            if (key === 'bgImage') appData.settings.bgType = 'image';
            if (key === 'splashBgImage') appData.settings.splashBgType = 'image';
            if (saveToLocal()) {
                applySettings();
                renderDevMode();
                showToast('🖼️ 已壓縮並即時套用新圖片！');
            }
        });
    }

    function handleDevAssetUrlChange(inputEl) {
        const key = inputEl.dataset.settingKey;
        if (!key) return;
        appData.settings[key] = inputEl.value.trim();
        if (key === 'mrtImage') {
            hdMrtImageCache = '';
            deleteHdMrtFromIDB();
        }
        if (key === 'bgImage' && appData.settings[key]) appData.settings.bgType = 'image';
        if (key === 'splashBgImage' && appData.settings[key]) appData.settings.splashBgType = 'image';
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('🖼️ 圖片設定已更新並套用！');
        }
    }

    function updateDevAssetOption(key, val) {
        appData.settings[key] = val;
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('✨ 主題顯示方式已更新！');
        }
    }

    function resetSingleDevAsset(key) {
        appData.settings[key] = defaultSettings[key];
        if (key === 'mrtImage') {
            hdMrtImageCache = '';
            deleteHdMrtFromIDB();
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('↩️ 已恢復此項預設圖片');
        }
    }

    function clearSingleDevAsset(key) {
        appData.settings[key] = '';
        if (key === 'mrtImage') {
            hdMrtImageCache = '';
            deleteHdMrtFromIDB();
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('已清除／隱藏此圖片');
        }
    }

    function resetAllDevAssets() {
        if (!confirm('確定要將背景圖、開場底圖、開場 Icon、飛機圖、國旗與捷運圖全部恢復為 2027 預設檔名嗎？')) return;
        ['bgType', 'bgImage', 'bgDisplayMode', 'bgTileSize', 'bgImageOpacity', 'bgImageBlend', 'splashBgType', 'splashBgColor', 'splashBgImage', 'splashBgMode', 'splashTileSize', 'splashIcon', 'splashIconShape', 'splashPlaneImage', 'headerLeftIcon', 'headerFlagImage', 'mrtImage'].forEach(k => {
            appData.settings[k] = defaultSettings[k];
        });
        appData.settings.styleAssets = clone(defaultSettings.styleAssets);
        appData.settings.themeBgAssets = clone(defaultSettings.themeBgAssets);
        clearImageHdAssetsOnlyFromIDB();
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('↩️ 已全部恢復預設圖片素材');
        }
    }


    function saveDevAssetSettings() {
        const panel = document.getElementById('dev-mode-panel');
        ensureStyleAssetsObj();
        ensureThemeBgAssetsObj();
        const editTid = getEditingBgThemeId();
        let customMainBgHex = null;

        if (panel) {
            // 1. 讀取所有背景顯示／平鋪／混合／外框下拉選單
            panel.querySelectorAll('select[data-asset-opt]').forEach(sel => {
                const k = sel.dataset.assetOpt;
                if (k) appData.settings[k] = sel.value;
            });

            // 2. 讀取背景圖透明度滑桿
            const opSlider = panel.querySelector('.bg-opacity-slider');
            if (opSlider) {
                const pct = Math.min(100, Math.max(0, Number(opSlider.value) || 0));
                appData.settings.bgImageOpacity = Number((pct / 100).toFixed(2));
            }

            // 3. 讀取純色畫面 HEX 色碼（若目前處於純色模式）
            const mainHexEl = document.getElementById('dev-asset-bgColor-hex');
            if (mainHexEl) {
                customMainBgHex = normalizeHexColor(mainHexEl.value, null);
                if (customMainBgHex) appData.settings.bgColor = customMainBgHex;
            }
            const splashHexEl = document.getElementById('dev-asset-splashBgColor-hex');
            if (splashHexEl) {
                const cleanSplash = normalizeHexColor(splashHexEl.value, null);
                if (cleanSplash) {
                    appData.settings.themeBgAssets[editTid].splashBgColor = cleanSplash;
                    if (editTid === getActiveThemeId()) appData.settings.splashBgColor = cleanSplash;
                }
            }

            // 4. 讀取目前編輯主題的背景圖／開場底圖網址或檔名欄位（完整保護已上傳的原圖）
            panel.querySelectorAll('input[data-bg-key][data-theme-id]').forEach(inp => {
                const key = inp.dataset.bgKey;
                const tid = inp.dataset.themeId;
                if (!key || !tid || !appData.settings.themeBgAssets[tid]) return;
                const curStored = safeStr(appData.settings.themeBgAssets[tid][key]).trim();
                const isUploaded = inp.dataset.isUploaded === '1' || isUploadedImageRef(curStored);
                const val = safeStr(inp.value).trim();
                if (isUploaded && !val) return;
                if (val !== curStored) {
                    if (val) {
                        cleanupReplacedIdbRef(curStored);
                        appData.settings.themeBgAssets[tid][key] = val;
                        if (key === 'bgImage') {
                            appData.settings.themeBgAssets[tid].bgType = 'image';
                            if (tid === getActiveThemeId()) appData.settings.bgType = 'image';
                        } else if (key === 'splashBgImage') {
                            appData.settings.themeBgAssets[tid].splashBgType = 'image';
                            if (tid === getActiveThemeId()) appData.settings.splashBgType = 'image';
                        }
                    } else if (curStored !== '__NONE__' && !isUploadedImageRef(curStored)) {
                        appData.settings.themeBgAssets[tid][key] = '';
                    }
                }
            });

            // 5. 讀取目前編輯風格的開場／頁首 Icon 欄位（完整保護已上傳圖示）
            panel.querySelectorAll('input[data-setting-key][data-style-key]').forEach(inp => {
                const key = inp.dataset.settingKey;
                const sk = inp.dataset.styleKey;
                if (!key || !sk || !appData.settings.styleAssets[sk]) return;
                const curStored = safeStr(appData.settings.styleAssets[sk][key]).trim();
                const isUploaded = inp.dataset.isUploaded === '1' || isUploadedImageRef(curStored);
                const val = safeStr(inp.value).trim();
                if (isUploaded && !val) return;
                if (val !== curStored) {
                    if (val) {
                        cleanupReplacedIdbRef(curStored);
                        appData.settings.styleAssets[sk][key] = val;
                    } else if (curStored !== '__NONE__' && !isUploadedImageRef(curStored)) {
                        appData.settings.styleAssets[sk][key] = '';
                    }
                }
            });

            // 6. 讀取共用圖片欄位（如捷運／地鐵路線圖，完整保護已上傳原圖）
            panel.querySelectorAll('input[data-setting-key]:not([data-style-key])').forEach(inp => {
                const key = inp.dataset.settingKey;
                if (!key) return;
                const curStored = safeStr(appData.settings[key]).trim();
                const isUploaded = inp.dataset.isUploaded === '1' || isUploadedImageRef(curStored);
                const val = safeStr(inp.value).trim();
                if (isUploaded && !val) return;
                if (val && val !== curStored) {
                    appData.settings[key] = val;
                    if (key === 'mrtImage') {
                        hdMrtImageCache = '';
                        deleteHdMrtFromIDB();
                    }
                }
            });
        }

        // 7. 同步目前編輯的主題背景設定為啟用中，並保留目前介面風格與已上傳的圖示／背景圖
        if (editTid && editTid !== getActiveThemeId()) {
            const preset = getThemePresetById(editTid);
            if (preset) {
                appData.settings.activeThemeId = preset.id;
                appData.settings.primaryColor = normalizeHexColor(preset.primaryColor, defaultSettings.primaryColor);
                appData.settings.primaryDark = normalizeHexColor(preset.primaryDark, defaultSettings.primaryDark);
                appData.settings.accentColor = normalizeHexColor(preset.accentColor, defaultSettings.accentColor);
                appData.settings.bgColor = customMainBgHex || normalizeHexColor(preset.bgColor, defaultSettings.bgColor);
                appData.settings.themeYellowBg = normalizeHexColor(preset.themeYellowBg, appData.settings.uiStyle === 'classic' ? '#FFF9C4' : '#FBF5E2');
                appData.settings.themeYellowBorder = normalizeHexColor(preset.themeYellowBorder, appData.settings.uiStyle === 'classic' ? '#FFD54F' : '#E5D6AD');
                appData.settings.themeBlueBg = normalizeHexColor(preset.themeBlueBg, appData.settings.uiStyle === 'classic' ? '#E1F5FE' : '#E6F1F4');
            }
        }

        const activeTba = appData.settings.themeBgAssets[getActiveThemeId()];
        if (activeTba) {
            appData.settings.bgType = activeTba.bgType === 'solid' ? 'solid' : 'image';
            appData.settings.splashBgType = activeTba.splashBgType === 'solid' ? 'solid' : 'image';
            if (activeTba.splashBgColor) {
                appData.settings.splashBgColor = normalizeHexColor(activeTba.splashBgColor, appData.settings.bgColor);
            }
        }

        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('💾 背景與開場設定已儲存並套用（已保留所有上傳圖示與背景）！');
        }
    }

    function previewSplashScreen() {
        applySettings();
        const screen = document.getElementById('splash-screen');
        if (!screen) return;
        screen.dataset.previewing = '1';
        screen.style.pointerEvents = 'auto';
        screen.style.display = 'flex';
        screen.style.opacity = '1';

        // 重播飛機飛行動畫
        const plane = document.getElementById('splash-plane-img');
        if (plane && getResolvedSettingAsset('splashPlaneImage', getActiveStyleKey())) {
            plane.style.display = '';
            plane.style.animation = 'none';
            void plane.offsetWidth;
            plane.style.animation = 'planeFly 5s linear forwards';
        }
    }

    function renderDevMode() {
        const s = appData.settings;

        // 1. 國家分頁內的「手動自訂地區、語系與幣別代碼」
        const regionBox = document.getElementById('dev-region-fields-box');
        if (regionBox) {
            regionBox.innerHTML = `
                <div class="dev-grid-2">
                    <div>
                        <label style="margin-top:0;">捷運／地鐵頁標題</label>
                        <input type="text" id="dev-mrtTitle" value="${escapeAttr(s.mrtTitle)}">
                    </div>
                    <div>
                        <label style="margin-top:0;">地圖預設搜尋地區</label>
                        <input type="text" id="dev-mapSearchRegion" value="${escapeAttr(s.mapSearchRegion)}">
                    </div>
                </div>
                <div class="dev-grid-2">
                    <div>
                        <label>當地語言名稱</label>
                        <input type="text" id="dev-targetLangName" value="${escapeAttr(s.targetLangName)}">
                    </div>
                    <div>
                        <label>語音代碼（如 ja-JP）</label>
                        <input type="text" id="dev-targetLangCode" value="${escapeAttr(s.targetLangCode)}">
                    </div>
                </div>
                <div class="dev-grid-2">
                    <div>
                        <label>Google 翻譯代碼</label>
                        <input type="text" id="dev-googleTranslateTl" value="${escapeAttr(s.googleTranslateTl)}">
                    </div>
                    <div>
                        <label>幣別符號（如 ¥ / HK$）</label>
                        <input type="text" id="dev-currencySymbol" value="${escapeAttr(s.currencySymbol)}">
                    </div>
                </div>
                <button type="button" class="dev-btn full-width" style="margin-top:6px; animation:none;" onclick="saveDevSettings()">💾 儲存地區與語系設定</button>
            `;
        }

        // 1.5 國家分頁內的「🚇 捷運／地鐵路線圖（依國家管理多張）」
        const countryMrtPanel = document.getElementById('dev-country-mrt-panel');
        if (countryMrtPanel) {
            const curCode = getActiveCountryCode();
            const curPreset = getActiveCountryPreset();
            const mrtList = getCountryMrtMaps(curCode);
            countryMrtPanel.innerHTML = `
                <div style="font-size:0.8rem; color:var(--primary-dark); background:rgba(var(--primary-rgb), 0.08); border-radius:11px; padding:8px 10px; margin-bottom:10px;">
                    目前管理國家：<b>${curPreset.flagEmoji} ${escapeHtml(curPreset.name)}</b>（共 ${mrtList.length} 張路線圖；切換上方國家即可管理該國路線圖）
                </div>
                ${mrtList.map((m, mIdx) => {
                    const resolved = resolveAssetValue(m.image);
                    const isUploaded = isUploadedImageRef(m.image);
                    const displayUrl = isUploaded ? '' : safeStr(m.image);
                    const defaultNameHint = (curCode === 'th' && mIdx === 0) ? 'bangkok_mrt_2025.png' : `mrt_${curCode}_${mIdx + 1}.png`;
                    return `
                    <div class="dev-item-card">
                        <div class="dev-item-row" style="margin-bottom:6px;">
                            <b style="color:var(--primary-dark);">🗺️ 路線圖 ${mIdx + 1}</b>
                            <div class="edit-group-actions">
                                <span class="dev-badge">${isUploaded ? '原圖高畫質' : '檔名／網址'}</span>
                                ${mrtList.length > 1 ? `<button type="button" class="danger icon-btn" style="padding:3px 8px; font-size:0.78rem;" onclick="removeCountryMrtMap('${curCode}', ${mIdx})">🗑️</button>` : ''}
                            </div>
                        </div>
                        <label style="margin-top:2px; font-size:0.78rem;">路線圖名稱（顯示於捷運頁上方分頁）</label>
                        <input type="text" style="padding:7px 10px; margin:3px 0 8px 0; font-size:0.86rem;" value="${escapeAttr(m.title || '')}" onchange="updateCountryMrtField('${curCode}', ${mIdx}, 'title', this.value)">
                        <div class="dev-asset-preview" style="margin:4px 0 8px 0;">
                            ${resolved ? `<img src="${escapeAttr(resolved)}" class="dev-asset-thumb" alt="預覽" onclick="openPhotoLightbox(this.src)" onerror="this.style.opacity='0.25'">` : `<div class="dev-asset-thumb" style="display:flex;align-items:center;justify-content:center;color:#999;font-size:0.75rem;">無圖片</div>`}
                            <div class="dev-asset-meta">
                                <div>${isUploaded ? '<b>已上傳原圖高解析度地鐵圖</b>' : `對應檔名：<code>${escapeHtml(displayUrl || defaultNameHint)}</code>`}</div>
                                <div class="dev-asset-actions">
                                    <label class="file-upload-btn" style="padding:5px 10px; font-size:0.78rem;">
                                        📁 上傳高畫質圖（可多選）
                                        <input type="file" style="display:none;" accept="image/*" multiple data-country="${curCode}" data-mrt-idx="${mIdx}" onchange="handleCountryMrtUpload(this)">
                                    </label>
                                </div>
                            </div>
                        </div>
                        <input type="text" style="margin:2px 0 0 0; padding:7px 10px; font-size:0.84rem;" placeholder="${isUploaded ? '✅ 已上傳高畫質地鐵圖（輸入新檔名可覆蓋）' : `輸入檔名（建議：${defaultNameHint}）或網址`}" value="${escapeAttr(displayUrl)}" onchange="updateCountryMrtField('${curCode}', ${mIdx}, 'image', this.value)">
                    </div>`;
                }).join('')}
                <button type="button" class="outline full-width" style="margin-top:4px; animation:none; padding:8px 12px; font-size:0.86rem;" onclick="addCountryMrtMap('${curCode}')">➕ 新增一張「${escapeHtml(curPreset.name)}」捷運／地鐵路線圖</button>
            `;
        }

        // 2. 分頁 2（🎨 標題與配色）：基本標題與開場 + 排版風格與主題配色
        const themePanel = document.getElementById('dev-theme-panel');
        if (themePanel) {
            themePanel.innerHTML = `
                <div class="dev-section-box">
                    <div class="dev-section-heading"><span>📝 基本標題與開場文字</span></div>
                    <label style="margin-top:4px;">程式主標題（頁首、開場畫面與分頁標題）</label>
                    <input type="text" id="dev-appTitle" value="${escapeAttr(s.appTitle)}">

                    <label>程式副標題（日期與旅遊地點）</label>
                    <input type="text" id="dev-appSubtitle" value="${escapeAttr(s.appSubtitle)}">

                    <div class="dev-grid-2">
                        <div>
                            <label>標題左側圖示 / Emoji</label>
                            <input type="text" id="dev-headerEmoji" placeholder="例：🐘 或檔名 icon.png" value="${escapeAttr(s.headerEmoji)}">
                        </div>
                        <div>
                            <label>開場出發按鈕文字</label>
                            <input type="text" id="dev-startBtnText" value="${escapeAttr(s.startBtnText)}">
                        </div>
                    </div>
                    <div class="dev-inline-icon-bar">
                        ${(() => {
                            const sk = getActiveStyleKey();
                            const curLeft = getResolvedSettingAsset('headerLeftIcon', sk);
                            return `
                                ${curLeft ? `<img src="${escapeAttr(curLeft)}" class="dev-inline-thumb" alt="左側自訂圖示" onerror="this.style.display='none'">` : ''}
                                <label class="file-upload-btn" style="padding:5px 12px; font-size:0.8rem;">
                                    📁 上傳左側 Icon（${getStyleNameLabel(sk)}）
                                    <input type="file" style="display:none;" accept="image/*" data-setting-key="headerLeftIcon" data-style-key="${sk}" onchange="handleStyleAssetUpload(this)">
                                </label>
                                ${curLeft ? `<button type="button" class="sort-btn" onclick="hideStyleAsset('headerLeftIcon', '${sk}')">↩️ 改回 Emoji</button>` : '<span style="font-size:0.76rem; color:#78909C;">可依排版風格各自設定圖示</span>'}
                            `;
                        })()}
                    </div>
                    <label class="dev-checkbox-row" style="margin:6px 0 2px 0;">
                        <input type="checkbox" id="dev-skipSplash" ${s.skipSplash ? 'checked' : ''}>
                        下次開啟時直接略過開場動畫
                    </label>
                </div>

                <div class="dev-section-box">
                    <div class="dev-section-heading"><span>🎨 排版風格與主題配色</span></div>
                    <label style="margin-top:4px;">介面排版風格（隨時一鍵切換）</label>
                    <div class="ui-style-toggle">
                        <button type="button" class="ui-style-btn ${s.uiStyle !== 'classic' ? 'active' : ''}" onclick="setUiStyle('magazine')">📖 日系清新雜誌風</button>
                        <button type="button" class="ui-style-btn ${s.uiStyle === 'classic' ? 'active' : ''}" onclick="setUiStyle('classic')">✨ 經典可愛風</button>
                    </div>

                    <label>快速套用配色主題</label>
                    <div class="theme-group-label">📖 日系清新雜誌主題（2 款）</div>
                    <div class="theme-presets-grid">
                        ${THEME_PRESETS.filter(t => t.group === 'magazine').map(t => {
                            const isSelected =
                                s.uiStyle !== 'classic' &&
                                safeStr(s.primaryColor).toLowerCase() === t.primaryColor.toLowerCase() &&
                                safeStr(s.primaryDark).toLowerCase() === t.primaryDark.toLowerCase() &&
                                safeStr(s.accentColor).toLowerCase() === t.accentColor.toLowerCase() &&
                                safeStr(s.bgColor).toLowerCase() === t.bgColor.toLowerCase();
                            return `
                                <button type="button" class="theme-preset-btn magazine-featured ${isSelected ? 'active' : ''}" onclick="applyThemePreset('${t.id}')">
                                    <span>${escapeHtml(t.name)}</span>
                                    <span class="theme-swatches">
                                        <span class="theme-swatch" style="background:${t.primaryColor};"></span>
                                        <span class="theme-swatch" style="background:${t.primaryDark};"></span>
                                        <span class="theme-swatch" style="background:${t.accentColor};"></span>
                                        <span class="theme-swatch" style="background:${t.bgColor};"></span>
                                    </span>
                                </button>`;
                        }).join('')}
                    </div>

                    <div class="theme-group-label">✨ 經典可愛風主題（2 款）</div>
                    <div class="theme-presets-grid">
                        ${THEME_PRESETS.filter(t => t.group === 'cute').map(t => {
                            const isSelected =
                                s.uiStyle === 'classic' &&
                                safeStr(s.primaryColor).toLowerCase() === t.primaryColor.toLowerCase() &&
                                safeStr(s.primaryDark).toLowerCase() === t.primaryDark.toLowerCase() &&
                                safeStr(s.accentColor).toLowerCase() === t.accentColor.toLowerCase() &&
                                safeStr(s.bgColor).toLowerCase() === t.bgColor.toLowerCase();
                            return `
                                <button type="button" class="theme-preset-btn cute-featured ${isSelected ? 'active' : ''}" onclick="applyThemePreset('${t.id}')">
                                    <span>${escapeHtml(t.name)}</span>
                                    <span class="theme-swatches">
                                        <span class="theme-swatch" style="background:${t.primaryColor};"></span>
                                        <span class="theme-swatch" style="background:${t.primaryDark};"></span>
                                        <span class="theme-swatch" style="background:${t.accentColor};"></span>
                                        <span class="theme-swatch" style="background:${t.bgColor};"></span>
                                    </span>
                                </button>`;
                        }).join('')}
                    </div>

                    <div class="theme-group-label">🎨 通用配色主題（5 款，雙風格皆可混搭）</div>
                    <div class="theme-presets-grid">
                        ${THEME_PRESETS.filter(t => t.group === 'classic').map(t => {
                            const isSelected =
                                safeStr(s.primaryColor).toLowerCase() === t.primaryColor.toLowerCase() &&
                                safeStr(s.primaryDark).toLowerCase() === t.primaryDark.toLowerCase() &&
                                safeStr(s.accentColor).toLowerCase() === t.accentColor.toLowerCase() &&
                                safeStr(s.bgColor).toLowerCase() === t.bgColor.toLowerCase();
                            return `
                                <button type="button" class="theme-preset-btn ${isSelected ? 'active' : ''}" onclick="applyThemePreset('${t.id}')">
                                    <span>${escapeHtml(t.name)}</span>
                                    <span class="theme-swatches">
                                        <span class="theme-swatch" style="background:${t.primaryColor};"></span>
                                        <span class="theme-swatch" style="background:${t.primaryDark};"></span>
                                        <span class="theme-swatch" style="background:${t.accentColor};"></span>
                                        <span class="theme-swatch" style="background:${t.bgColor};"></span>
                                    </span>
                                </button>`;
                        }).join('')}
                    </div>

                    <div class="dev-slider-box" style="margin-bottom:10px;">
                        ${(() => {
                            const curTid = getActiveThemeId();
                            const curPreset = getThemePresetById(curTid);
                            const curBgCfg = getResolvedThemeBgConfig(getEffectiveThemeIdForStyle(getActiveStyleKey()), getActiveStyleKey());
                            const isCurSolid = curBgCfg.bgType === 'solid';
                            const curImgLabel = isCurSolid
                                ? '🎨 純色畫面'
                                : (curBgCfg.bgChain[0] ? (curBgCfg.bgChain[0].startsWith('data:image/') ? '📷 已上傳自訂背景圖' : curBgCfg.bgChain[0]) : '純底色');
                            return `
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
                                    <span style="font-size:0.8rem; font-weight:bold; color:var(--primary-dark);">${escapeHtml(curPreset ? curPreset.name : '目前主題')}背景：${escapeHtml(curImgLabel)}</span>
                                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                                        <button type="button" class="dev-quick-chip ${isCurSolid ? 'active' : ''}" onclick="setBgMode('main', '${isCurSolid ? 'image' : 'solid'}', '${curTid}')">${isCurSolid ? '改回圖片背景' : '改純色'}</button>
                                        <button type="button" class="dev-quick-chip" onclick="openThemeBgEditor('${curTid}')">🖼️ 換此主題背景圖</button>
                                    </div>
                                </div>
                            `;
                        })()}
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="font-size:0.84rem; font-weight:bold; color:#555;">🖼️ 背景圖透明度</span>
                            <span id="dev-bgOpacity-label" class="bg-opacity-label" style="font-size:0.84rem; font-weight:bold; color:var(--primary-dark);">${Math.round((isNaN(Number(s.bgImageOpacity)) ? 0.25 : Number(s.bgImageOpacity)) * 100)}%</span>
                        </div>
                        <input type="range" id="dev-bgImageOpacity" class="bg-opacity-slider" min="0" max="100" step="5" value="${Math.round((isNaN(Number(s.bgImageOpacity)) ? 0.25 : Number(s.bgImageOpacity)) * 100)}" oninput="updateBgOpacity(this.value, false)" onchange="updateBgOpacity(this.value, true)">
                        <div class="dev-quick-chips">
                            <button type="button" class="dev-quick-chip ${Math.round(Number(s.bgImageOpacity) * 100) === 0 ? 'active' : ''}" onclick="updateBgOpacity(0, true)">0% 純底色</button>
                            <button type="button" class="dev-quick-chip ${Math.round(Number(s.bgImageOpacity) * 100) === 25 ? 'active' : ''}" onclick="updateBgOpacity(25, true)">25% 柔霧</button>
                            <button type="button" class="dev-quick-chip ${Math.round(Number(s.bgImageOpacity) * 100) === 55 ? 'active' : ''}" onclick="updateBgOpacity(55, true)">55% 適中</button>
                            <button type="button" class="dev-quick-chip ${Math.round(Number(s.bgImageOpacity) * 100) === 100 ? 'active' : ''}" onclick="updateBgOpacity(100, true)">100% 原圖</button>
                        </div>
                    </div>

                    <details style="margin: 0; border-color: rgba(var(--primary-rgb), 0.25);">
                        <summary style="font-size:0.84rem; color:var(--primary-dark);">🎛️ 進階微調：自訂各處色票 HEX（點擊展開） <span>▾</span></summary>
                        <div class="details-content">
                            <div class="dev-grid-2">
                                <div>
                                    <label style="margin-top:0; font-size:0.82rem;">主色系 (Primary)</label>
                                    <div class="color-field-row">
                                        <input type="color" id="dev-primaryColor" value="${escapeAttr(normalizeHexColor(s.primaryColor, defaultSettings.primaryColor))}" oninput="onColorPickerInput('primaryColor', this.value, false)" onchange="onColorPickerInput('primaryColor', this.value, true)">
                                        <input type="text" class="hex-input" id="dev-primaryColor-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.primaryColor, defaultSettings.primaryColor))}" oninput="onColorHexInput('primaryColor', this.value, false)" onchange="onColorHexInput('primaryColor', this.value, true)">
                                    </div>
                                </div>
                                <div>
                                    <label style="margin-top:0; font-size:0.82rem;">深主色 (Primary Dark)</label>
                                    <div class="color-field-row">
                                        <input type="color" id="dev-primaryDark" value="${escapeAttr(normalizeHexColor(s.primaryDark, defaultSettings.primaryDark))}" oninput="onColorPickerInput('primaryDark', this.value, false)" onchange="onColorPickerInput('primaryDark', this.value, true)">
                                        <input type="text" class="hex-input" id="dev-primaryDark-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.primaryDark, defaultSettings.primaryDark))}" oninput="onColorHexInput('primaryDark', this.value, false)" onchange="onColorHexInput('primaryDark', this.value, true)">
                                    </div>
                                </div>
                            </div>
                            <div class="dev-grid-2">
                                <div>
                                    <label style="margin-top:0; font-size:0.82rem;">強調色 (Accent)</label>
                                    <div class="color-field-row">
                                        <input type="color" id="dev-accentColor" value="${escapeAttr(normalizeHexColor(s.accentColor, defaultSettings.accentColor))}" oninput="onColorPickerInput('accentColor', this.value, false)" onchange="onColorPickerInput('accentColor', this.value, true)">
                                        <input type="text" class="hex-input" id="dev-accentColor-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.accentColor, defaultSettings.accentColor))}" oninput="onColorHexInput('accentColor', this.value, false)" onchange="onColorHexInput('accentColor', this.value, true)">
                                    </div>
                                </div>
                                <div>
                                    <label style="margin-top:0; font-size:0.82rem;">頁面底色 (Bg Color)</label>
                                    <div class="color-field-row">
                                        <input type="color" id="dev-bgColor" value="${escapeAttr(normalizeHexColor(s.bgColor, defaultSettings.bgColor))}" oninput="onColorPickerInput('bgColor', this.value, false)" onchange="onColorPickerInput('bgColor', this.value, true)">
                                        <input type="text" class="hex-input" id="dev-bgColor-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.bgColor, defaultSettings.bgColor))}" oninput="onColorHexInput('bgColor', this.value, false)" onchange="onColorHexInput('bgColor', this.value, true)">
                                    </div>
                                </div>
                            </div>
                            <div class="dev-grid-2">
                                <div>
                                    <label style="margin-top:0; font-size:0.82rem;">行程主題框底色</label>
                                    <div class="color-field-row" style="margin-bottom:6px;">
                                        <input type="color" id="dev-themeYellowBg" value="${escapeAttr(normalizeHexColor(s.themeYellowBg, defaultSettings.themeYellowBg))}" oninput="onColorPickerInput('themeYellowBg', this.value, false)" onchange="onColorPickerInput('themeYellowBg', this.value, true)">
                                        <input type="text" class="hex-input" id="dev-themeYellowBg-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.themeYellowBg, defaultSettings.themeYellowBg))}" oninput="onColorHexInput('themeYellowBg', this.value, false)" onchange="onColorHexInput('themeYellowBg', this.value, true)">
                                    </div>
                                </div>
                                <div>
                                    <label style="margin-top:0; font-size:0.82rem;">行程主題框邊框</label>
                                    <div class="color-field-row" style="margin-bottom:6px;">
                                        <input type="color" id="dev-themeYellowBorder" value="${escapeAttr(normalizeHexColor(s.themeYellowBorder, defaultSettings.themeYellowBorder))}" oninput="onColorPickerInput('themeYellowBorder', this.value, false)" onchange="onColorPickerInput('themeYellowBorder', this.value, true)">
                                        <input type="text" class="hex-input" id="dev-themeYellowBorder-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.themeYellowBorder, defaultSettings.themeYellowBorder))}" oninput="onColorHexInput('themeYellowBorder', this.value, false)" onchange="onColorHexInput('themeYellowBorder', this.value, true)">
                                    </div>
                                </div>
                            </div>
                            <label style="margin-top:4px; font-size:0.82rem;">行程時間標題／分類標籤底色</label>
                            <div class="color-field-row" style="margin-bottom:6px;">
                                <input type="color" id="dev-themeBlueBg" value="${escapeAttr(normalizeHexColor(s.themeBlueBg, defaultSettings.themeBlueBg))}" oninput="onColorPickerInput('themeBlueBg', this.value, false)" onchange="onColorPickerInput('themeBlueBg', this.value, true)">
                                <input type="text" class="hex-input" id="dev-themeBlueBg-hex" maxlength="7" value="${escapeAttr(normalizeHexColor(s.themeBlueBg, defaultSettings.themeBlueBg))}" oninput="onColorHexInput('themeBlueBg', this.value, false)" onchange="onColorHexInput('themeBlueBg', this.value, true)">
                            </div>
                            <div class="dev-darkmode-tip" style="margin-bottom:0;">
                                💡 點選色塊或直接輸入 HEX 色碼皆會立即套用並儲存；若手機瀏覽器有開「網頁強制深色模式」，建議關閉以保留原本粉嫩色調。
                            </div>
                        </div>
                    </details>
                </div>

                <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px;">
                    <button type="button" class="dev-btn" style="flex:1;" onclick="saveDevSettings()">💾 儲存並套用設定</button>
                    <button type="button" class="outline" style="flex:1;" onclick="resetDevSettings()">↩️ 恢復預設外觀</button>
                </div>
            `;
        }

        // 3. 分頁 3（🖼️ 背景與圖示）：3 個子分頁膠囊（背景底圖 / 開場與頁首 Icon / 地鐵路線圖）
        const visualsPanel = document.getElementById('dev-mode-panel');
        if (visualsPanel) {
            let vBody = '';
            if (currentVisualSubTab === 'bg') {
                vBody = `
                    ${buildThemeBgSwitcherBanner()}
                    ${buildDevBgModeCard({
                        target: 'main',
                        typeKey: 'bgType',
                        imageKey: 'bgImage',
                        colorKey: 'bgColor',
                        title: '🖼️ 主畫面背景（依配色主題獨立儲存）',
                        badge: '主題專屬',
                        desc: '上傳時保留原圖高解析度（不降質壓縮），大圖自動存至高容量離線空間；每個配色主題各自記憶背景圖或純色畫面。',
                        placeholder: '輸入此主題專屬檔名（例：bg_mag_green.png）或圖片網址',
                        imageExtraHtml: `
                            <label style="margin-top:6px; font-size:0.8rem;">背景顯示模式</label>
                            <select style="padding:7px 10px; margin:3px 0 6px 0; font-size:0.88rem;" data-asset-opt="bgDisplayMode" onchange="updateDevAssetOption('bgDisplayMode', this.value)">
                                <option value="repeat" ${s.bgDisplayMode !== 'cover' ? 'selected' : ''}>🧩 磁磚重複平鋪（適合花紋底圖）</option>
                                <option value="cover" ${s.bgDisplayMode === 'cover' ? 'selected' : ''}>🖼️ 滿版高畫質填滿（適合插畫／風景／桌布）</option>
                            </select>
                            ${s.bgDisplayMode !== 'cover' ? `
                                <label style="margin-top:4px; font-size:0.8rem;">平鋪紋理縮放尺寸（依底圖精細度調整）</label>
                                <select style="padding:7px 10px; margin:3px 0 6px 0; font-size:0.88rem;" data-asset-opt="bgTileSize" onchange="updateDevAssetOption('bgTileSize', this.value)">
                                    <option value="200px" ${s.bgTileSize === '200px' ? 'selected' : ''}>🔍 細緻密鋪 (200px)</option>
                                    <option value="300px" ${(!s.bgTileSize || s.bgTileSize === '300px') ? 'selected' : ''}>✨ 預設適中 (300px)</option>
                                    <option value="450px" ${s.bgTileSize === '450px' ? 'selected' : ''}>🌿 舒展大花紋 (450px)</option>
                                    <option value="auto" ${s.bgTileSize === 'auto' ? 'selected' : ''}>📐 原圖 1:1 像素尺寸 (auto)</option>
                                </select>
                            ` : ''}
                            <label style="margin-top:4px; font-size:0.8rem;">與頁面底色混合方式</label>
                            <select style="padding:7px 10px; margin:3px 0 6px 0; font-size:0.88rem;" data-asset-opt="bgImageBlend" onchange="updateDevAssetOption('bgImageBlend', this.value)">
                                <option value="normal" ${s.bgImageBlend !== 'multiply' ? 'selected' : ''}>✨ 柔霧透明疊加（推薦，清楚呈現頁面底色）</option>
                                <option value="multiply" ${s.bgImageBlend === 'multiply' ? 'selected' : ''}>🎨 正片疊底染色（白底插畫紋理自動染上底色）</option>
                            </select>
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                                <span style="font-size:0.8rem; font-weight:bold; color:#555;">背景圖透明度（0% 純底色 ～ 100% 原圖）</span>
                                <span class="bg-opacity-label" style="font-size:0.8rem; font-weight:bold; color:var(--primary-dark);">${Math.round((isNaN(Number(s.bgImageOpacity)) ? 0.25 : Number(s.bgImageOpacity)) * 100)}%</span>
                            </div>
                            <input type="range" class="bg-opacity-slider" style="margin:4px 0 0 0; padding:0; border:none;" min="0" max="100" step="5" value="${Math.round((isNaN(Number(s.bgImageOpacity)) ? 0.25 : Number(s.bgImageOpacity)) * 100)}" oninput="updateBgOpacity(this.value, false)" onchange="updateBgOpacity(this.value, true)">
                        `
                    })}
                    ${buildDevBgModeCard({
                        target: 'splash',
                        typeKey: 'splashBgType',
                        imageKey: 'splashBgImage',
                        colorKey: 'splashBgColor',
                        title: '🎨 開始畫面背景底圖（依配色主題獨立儲存）',
                        badge: '高彩度主題',
                        desc: '上傳時保留原圖高解析度與原始高彩度（不加淡化漸層），每個配色主題各自記憶專屬開場底圖或純色畫面。',
                        placeholder: '輸入此主題專屬檔名（例：pattern1_mag_green.png）或圖片網址',
                        imageExtraHtml: `
                            <label style="margin-top:6px; font-size:0.8rem;">開場底圖顯示模式</label>
                            <select style="padding:7px 10px; margin:3px 0 6px 0; font-size:0.88rem;" data-asset-opt="splashBgMode" onchange="updateDevAssetOption('splashBgMode', this.value)">
                                <option value="repeat" ${s.splashBgMode !== 'cover' ? 'selected' : ''}>🧩 磁磚重複平鋪（預設）</option>
                                <option value="cover" ${s.splashBgMode === 'cover' ? 'selected' : ''}>🖼️ 滿版高畫質海報填滿</option>
                            </select>
                            ${s.splashBgMode !== 'cover' ? `
                                <label style="margin-top:4px; font-size:0.8rem;">開場底圖平鋪尺寸</label>
                                <select style="padding:7px 10px; margin:3px 0 0 0; font-size:0.88rem;" data-asset-opt="splashTileSize" onchange="updateDevAssetOption('splashTileSize', this.value)">
                                    <option value="200px" ${s.splashTileSize === '200px' ? 'selected' : ''}>🔍 細緻密鋪 (200px)</option>
                                    <option value="300px" ${(!s.splashTileSize || s.splashTileSize === '300px') ? 'selected' : ''}>✨ 預設適中 (300px)</option>
                                    <option value="450px" ${s.splashTileSize === '450px' ? 'selected' : ''}>🌿 舒展大花紋 (450px)</option>
                                    <option value="auto" ${s.splashTileSize === 'auto' ? 'selected' : ''}>📐 原圖 1:1 像素尺寸 (auto)</option>
                                </select>
                            ` : ''}
                        `
                    })}
                `;
            } else if (currentVisualSubTab === 'icons') {
                const cp = getActiveCountryPreset();
                vBody = `
                    ${buildStyleIconSwitcherBanner('assets')}
                    ${buildDevStyleIconCard({
                        key: 'splashIcon',
                        title: '🌟 開始畫面中央 Icon',
                        desc: '可為「日系雜誌風」與「經典可愛風」各自設定不同的開場大圖示（預設 icon.png）。',
                        placeholder: '輸入檔名（例：icon_mag.png）或圖片網址',
                        allowClear: true,
                        isCircle: s.splashIconShape === 'circle',
                        extraHtml: `
                            <label style="margin-top:6px; font-size:0.8rem;">Icon 外框造型</label>
                            <select style="padding:7px 10px; margin:3px 0 0 0; font-size:0.88rem;" data-asset-opt="splashIconShape" onchange="updateDevAssetOption('splashIconShape', this.value)">
                                <option value="rounded" ${(!s.splashIconShape || s.splashIconShape === 'rounded') ? 'selected' : ''}>⬜ 圓角方形（預設）</option>
                                <option value="circle" ${s.splashIconShape === 'circle' ? 'selected' : ''}>⚪ 圓形徽章</option>
                                <option value="square" ${s.splashIconShape === 'square' ? 'selected' : ''}>🔲 微圓角相框</option>
                            </select>
                        `
                    })}
                    ${buildDevStyleIconCard({
                        key: 'splashPlaneImage',
                        title: '✈️ 開始畫面飛行動畫圖示',
                        desc: '可依不同排版風格更換開場飛行動畫圖示（預設 airplane1.png，支援透明 PNG）。',
                        placeholder: '輸入檔名（例：airplane1.png）或圖片網址',
                        allowClear: true
                    })}
                    ${buildDevStyleIconCard({
                        key: 'headerLeftIcon',
                        title: '🐘 標題左側自訂 Icon',
                        desc: '預設為「header_left_mag.png（雜誌風）／header_left.png（可愛風）」（支援透明 PNG）；缺檔或點隱藏則自動改顯示 Emoji。',
                        placeholder: '輸入檔名（例：header_left.png 或 header_left_mag.png）',
                        allowClear: true
                    })}
                    ${buildDevStyleIconCard({
                        key: 'headerFlagImage',
                        title: '🏳️ 標題右側國旗／小圖示',
                        desc: `切換國家時會自動切換！目前國家（${cp.name}）預設：雜誌風 ${cp.flagIconMagazine} ／ 可愛風 ${cp.flagIconClassic}（缺檔自動顯示 ${cp.flagEmoji}）。`,
                        placeholder: `輸入檔名（例：${cp.flagIconMagazine} 或 ${cp.flagIconClassic}）或留白隱藏`,
                        allowClear: true
                    })}
                `;
            }

            visualsPanel.innerHTML = `
                <div class="settings-subpill-bar">
                    <button type="button" class="settings-subpill-btn ${currentVisualSubTab !== 'icons' ? 'active' : ''}" onclick="switchVisualSubTab('bg')">🖼️ 背景底圖</button>
                    <button type="button" class="settings-subpill-btn ${currentVisualSubTab === 'icons' ? 'active' : ''}" onclick="switchVisualSubTab('icons')">🌟 開場與頁首 Icon</button>
                </div>
                ${vBody}
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                    <button type="button" class="dev-btn full-width" style="margin-top:0; animation:none;" onclick="saveDevAssetSettings()">💾 儲存並套用設定</button>
                    <button type="button" class="secondary" style="flex:1; min-width:130px;" onclick="previewSplashScreen()">🎬 預覽開場畫面</button>
                    <button type="button" class="outline" style="flex:1; min-width:130px;" onclick="resetAllDevAssets()">↩️ 恢復全部預設圖片</button>
                </div>
            `;
        }

        // 4. 分頁 4（📑 頁籤與求助）：2 個子分頁膠囊（底部導航頁籤 / 急難救助電話）
        const modulesPanel = document.getElementById('dev-modules-panel');
        if (modulesPanel) {
            const editStyle = getEditingIconStyle();
            let mBody = '';
            if (currentModulesSubTab === 'pages') {
                if (editingNavTabIndex !== null && appData.navConfig[editingNavTabIndex]) {
                    const n = appData.navConfig[editingNavTabIndex];
                    const idx = editingNavTabIndex;
                    const renderStyleIconSubBox = (sk) => {
                        const styleVal = (n.styleIcons && typeof n.styleIcons === 'object') ? safeStr(n.styleIcons[sk]).trim() : '';
                        const resolvedIcon = getResolvedNavIcon(n, sk);
                        const isEmojiForced = styleVal === '__EMOJI__';
                        const isOwn = Boolean(styleVal && !isEmojiForced);
                        const isBase64 = resolvedIcon.startsWith('data:image/');
                        const inputDisplay = isEmojiForced ? '' : (isOwn && !styleVal.startsWith('data:image/') ? styleVal : (!isBase64 ? resolvedIcon : ''));
                        return `
                            <div class="dev-section-box" style="margin-bottom:10px;">
                                <div class="dev-section-heading">
                                    <span>${getStyleNameLabel(sk)} 頁籤 Icon</span>
                                    <span class="dev-badge ${isOwn ? 'style-own' : ''}">${isEmojiForced ? '使用 Emoji' : (isOwn ? '已自訂' : '沿用預設')}</span>
                                </div>
                                <div class="nav-icon-edit-row">
                                    ${resolvedIcon
                                        ? `<img src="${escapeAttr(resolvedIcon)}" class="nav-icon-edit-thumb" alt="${escapeAttr(n.label)}" onerror="this.style.opacity='0.25'">`
                                        : `<div class="nav-icon-edit-thumb">${escapeHtml(n.emoji || '📌')}</div>`}
                                    <div style="flex:1; min-width:0;">
                                        <div class="dev-asset-actions" style="margin-top:0;">
                                            <label class="file-upload-btn" style="padding:5px 10px; font-size:0.76rem;">
                                                📁 上傳 Icon
                                                <input type="file" style="display:none;" accept="image/*" data-nav-idx="${idx}" data-style-key="${sk}" onchange="handleNavStyleIconUpload(this)">
                                            </label>
                                            <button type="button" class="sort-btn" onclick="resetNavStyleIcon(${idx}, '${sk}')">↩️ 預設</button>
                                            <button type="button" class="sort-btn" onclick="setNavStyleEmojiOnly(${idx}, '${sk}')">😀 Emoji</button>
                                        </div>
                                        <div style="font-size:0.72rem; color:#78909C; margin-top:4px; word-break:break-all;">
                                            ${isEmojiForced ? '固定顯示備用 Emoji' : (isBase64 ? '已上傳透明 PNG／壓縮圖示' : (resolvedIcon ? `圖檔：${escapeHtml(resolvedIcon)}` : '未設定圖檔'))}
                                        </div>
                                    </div>
                                </div>
                                <input type="text" style="margin:2px 0 0 0; padding:7px 10px; font-size:0.84rem;" placeholder="${isBase64 ? '✅ 已上傳圖示（輸入新檔名可覆蓋）' : '輸入圖檔名或圖片網址'}" value="${escapeAttr(inputDisplay)}" data-nav-idx="${idx}" data-style-key="${sk}" onchange="updateNavStyleIconUrl(${idx}, '${sk}', this.value)">
                            </div>
                        `;
                    };

                    mBody = `
                        <div class="single-note-banner">
                            <span>✏️ 正在獨立編輯頁籤：「${escapeHtml(n.label)}」（同時設定雙風格 Icon，不影響其他頁籤）</span>
                        </div>
                        <div class="dev-item-card">
                            <div class="dev-grid-2">
                                <div>
                                    <label style="margin-top:2px; font-size:0.8rem;">頁籤名稱</label>
                                    <input type="text" style="margin:4px 0 8px 0; padding:8px 10px;" value="${escapeAttr(n.label)}" oninput="updateNavField(${idx}, 'label', this.value)">
                                </div>
                                <div>
                                    <label style="margin-top:2px; font-size:0.8rem;">備用 Emoji</label>
                                    <input type="text" style="margin:4px 0 8px 0; padding:8px 10px;" value="${escapeAttr(n.emoji || '')}" oninput="updateNavField(${idx}, 'emoji', this.value)">
                                </div>
                            </div>
                            ${renderStyleIconSubBox('magazine')}
                            ${renderStyleIconSubBox('classic')}
                            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                                <button type="button" class="dev-btn" style="flex:1; min-width:130px; padding:10px 12px;" onclick="saveSingleNavTab(${idx})">💾 獨立儲存此頁籤</button>
                                <button type="button" class="outline" style="flex:1; min-width:100px; padding:10px 12px;" onclick="cancelSingleNavTabEdit()">✖️ 取消</button>
                            </div>
                        </div>
                    `;
                } else {
                    const activeSk = getActiveStyleKey();
                    mBody = `
                        <div style="font-size:0.82rem; color:#5C6BC0; margin-bottom:10px; line-height:1.5;">
                            點選任一頁籤右側的<b>「✏️ 編輯」</b>即可單獨修改該頁籤名稱，並同時設定<b>「📖 日系清新雜誌風」</b>與<b>「✨ 經典可愛風」</b>的 Icon，獨立儲存不影響其他頁籤。
                        </div>
                        ${appData.navConfig.map((n, idx) => {
                            const curIcon = getResolvedNavIcon(n, activeSk);
                            return `
                            <div class="nav-compact-row">
                                <div class="nav-compact-left">
                                    ${curIcon
                                        ? `<img src="${escapeAttr(curIcon)}" class="nav-compact-icon" alt="${escapeAttr(n.label)}" onerror="this.style.display='none'">`
                                        : `<span class="nav-compact-icon">${escapeHtml(n.emoji || '📌')}</span>`}
                                    <div style="min-width:0;">
                                        <div style="font-weight:bold; font-size:0.9rem; color:var(--primary-dark);">${escapeHtml(n.label)}</div>
                                        <div style="font-size:0.72rem; color:#78909C;">${n.builtin ? '內建頁籤' : '自訂頁籤'}${n.locked ? '（常駐）' : ''}</div>
                                    </div>
                                </div>
                                <div class="edit-group-actions">
                                    ${!n.locked ? `<label style="margin:0; display:inline-flex; align-items:center; font-size:0.78rem; cursor:pointer;"><input type="checkbox" ${n.enabled ? 'checked' : ''} onchange="toggleNavEnabled(${idx}, this.checked)">顯示</label>` : ''}
                                    <button type="button" class="sort-btn" onclick="moveNavTab(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
                                    <button type="button" class="sort-btn" onclick="moveNavTab(${idx}, 1)" ${idx === appData.navConfig.length - 1 ? 'disabled' : ''}>⬇️</button>
                                    <button type="button" class="dev-btn" style="padding:5px 10px; font-size:0.78rem; border-radius:11px; box-shadow:none;" onclick="editSingleNavTab(${idx})">✏️ 編輯</button>
                                    ${!n.builtin ? `<button type="button" class="danger icon-btn" style="padding:3px 8px; font-size:0.78rem;" onclick="deleteCustomNavTab(${idx})">🗑️</button>` : ''}
                                </div>
                            </div>`;
                        }).join('')}
                        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                            <button type="button" class="success" style="flex:1;" onclick="addCustomNavTab()">➕ 新增自訂功能頁面</button>
                            <button type="button" class="outline" style="flex:1;" onclick="resetNavConfig()">↩️ 恢復預設 13 頁</button>
                        </div>
                    `;
                }
            } else {
                const em = appData.emergency;
                mBody = `
                    <div style="font-size:0.82rem; color:#5C6BC0; margin-bottom:10px; line-height:1.5;">
                        出國到日本、韓國、香港或歐洲時，可直接修改各區塊標題與一鍵撥號電話。
                    </div>
                    <label>求助頁主標題</label>
                    <input type="text" value="${escapeAttr(em.title)}" oninput="appData.emergency.title=this.value; renderEmergencyView();">

                    <label>底部提醒說明文字</label>
                    <textarea oninput="appData.emergency.notice=this.value; renderEmergencyView();">${escapeHtml(em.notice)}</textarea>

                    ${em.sections.map((sec, sIdx) => `
                        <div class="dev-item-card">
                            <div class="dev-item-row" style="margin-bottom:8px;">
                                <b style="color:#D84315;">區塊 ${sIdx + 1}</b>
                                <div class="edit-group-actions">
                                    <button type="button" class="sort-btn" onclick="moveEmergencySection(${sIdx}, -1)" ${sIdx === 0 ? 'disabled' : ''}>⬆️</button>
                                    <button type="button" class="sort-btn" onclick="moveEmergencySection(${sIdx}, 1)" ${sIdx === em.sections.length - 1 ? 'disabled' : ''}>⬇️</button>
                                    <button type="button" class="danger icon-btn" style="padding:3px 8px; font-size:0.8rem;" onclick="removeEmergencySection(${sIdx})">🗑️</button>
                                </div>
                            </div>
                            <label style="margin-top:4px; font-size:0.82rem;">區塊標題</label>
                            <input type="text" style="padding:8px 10px;" value="${escapeAttr(sec.heading)}" oninput="appData.emergency.sections[${sIdx}].heading=this.value; renderEmergencyView();">
                            ${sec.items.map((it, iIdx) => `
                                <div style="background:#f8fbfd; border:1px solid #e3eaf2; border-radius:12px; padding:10px; margin-bottom:8px;">
                                    <div class="dev-item-row" style="margin-bottom:4px;">
                                        <span style="font-size:0.8rem; font-weight:bold; color:#555;">聯絡項目 ${iIdx + 1}</span>
                                        <button type="button" class="danger icon-btn" style="padding:2px 8px; font-size:0.76rem;" onclick="removeEmergencyItem(${sIdx}, ${iIdx})">🗑️</button>
                                    </div>
                                    <div class="dev-grid-2">
                                        <div>
                                            <label style="margin-top:2px; font-size:0.78rem;">名稱</label>
                                            <input type="text" style="padding:7px 9px; margin:3px 0 6px 0;" value="${escapeAttr(it.label)}" oninput="appData.emergency.sections[${sIdx}].items[${iIdx}].label=this.value; renderEmergencyView();">
                                        </div>
                                        <div>
                                            <label style="margin-top:2px; font-size:0.78rem;">類型</label>
                                            <select style="padding:7px 9px; margin:3px 0 6px 0;" onchange="appData.emergency.sections[${sIdx}].items[${iIdx}].type=this.value; renderEmergencyView();">
                                                <option value="tel" ${it.type === 'tel' ? 'selected' : ''}>📞 一般撥號</option>
                                                <option value="urgent" ${it.type === 'urgent' ? 'selected' : ''}>🚨 緊急紅鈕撥號</option>
                                                <option value="mailto" ${it.type === 'mailto' ? 'selected' : ''}>✉️ Email</option>
                                                <option value="text" ${it.type === 'text' ? 'selected' : ''}>💬 純文字／LINE</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div class="dev-grid-2">
                                        <div>
                                            <label style="margin-top:2px; font-size:0.78rem;">電話／信箱／帳號</label>
                                            <input type="text" style="padding:7px 9px; margin:3px 0 2px 0;" value="${escapeAttr(it.value)}" oninput="appData.emergency.sections[${sIdx}].items[${iIdx}].value=this.value; renderEmergencyView();">
                                        </div>
                                        <div>
                                            <label style="margin-top:2px; font-size:0.78rem;">備註（選填）</label>
                                            <input type="text" style="padding:7px 9px; margin:3px 0 2px 0;" value="${escapeAttr(it.note || '')}" oninput="appData.emergency.sections[${sIdx}].items[${iIdx}].note=this.value; renderEmergencyView();">
                                        </div>
                                    </div>
                                </div>
                            `).join('')}
                            <button type="button" class="outline full-width" style="animation:none; margin-top:4px; padding:6px 10px; font-size:0.84rem;" onclick="addEmergencyItem(${sIdx})">➕ 新增此區塊電話／資訊</button>
                        </div>
                    `).join('')}

                    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                        <button type="button" class="secondary" style="flex:1;" onclick="addEmergencySection()">➕ 新增求助區塊</button>
                        <button type="button" class="dev-btn" style="flex:1;" onclick="saveEmergencySettings()">💾 儲存求助電話</button>
                    </div>
                    <button type="button" class="outline full-width" style="animation:none; margin-top:8px;" onclick="resetEmergencySettings()">↩️ 恢復預設求助電話</button>
                `;
            }

            modulesPanel.innerHTML = `
                <div class="settings-subpill-bar">
                    <button type="button" class="settings-subpill-btn ${currentModulesSubTab === 'pages' ? 'active' : ''}" onclick="switchModulesSubTab('pages')">📑 底部導航頁籤</button>
                    <button type="button" class="settings-subpill-btn ${currentModulesSubTab === 'emergency' ? 'active' : ''}" onclick="switchModulesSubTab('emergency')">📞 急難救助電話</button>
                </div>
                ${mBody}
            `;
        }

        // 5. 分頁 6（🔄 備份與音效）：語音朗讀與背景音樂
        const audioPanel = document.getElementById('dev-audio-panel');
        if (audioPanel) {
            audioPanel.innerHTML = `
                <div class="dev-grid-2">
                    <div>
                        <label style="margin-top:0;">朗讀語速 (0.5～1.5)</label>
                        <input type="number" step="0.05" min="0.5" max="1.5" id="dev-speechRate" value="${escapeAttr(s.speechRate)}">
                    </div>
                    <div>
                        <label style="margin-top:0;">背景音樂音量 (0.0～1.0)</label>
                        <input type="number" step="0.05" min="0" max="1" id="dev-bgmVolume" value="${escapeAttr(s.bgmVolume)}">
                    </div>
                </div>
                <button type="button" class="dev-btn full-width" style="margin-top:4px; animation:none;" onclick="saveDevSettings()">💾 儲存音效與語速設定</button>
            `;
        }
    }

    function setUiStyle(styleMode) {
        appData.settings.uiStyle = styleMode === 'classic' ? 'classic' : 'magazine';
        editingIconStyle = appData.settings.uiStyle;
        if (appData.settings.uiStyle === 'classic') {
            appData.settings.themeYellowBg = '#FFF9C4';
            appData.settings.themeYellowBorder = '#FFD54F';
            appData.settings.themeBlueBg = '#E1F5FE';
        } else {
            appData.settings.themeYellowBg = '#FBF5E2';
            appData.settings.themeYellowBorder = '#E5D6AD';
            appData.settings.themeBlueBg = '#E6F1F4';
        }
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(appData.settings.uiStyle === 'magazine' ? '📖 已切換為日系清新雜誌風！' : '✨ 已切換為經典可愛風！');
        }
    }

    function syncColorControlUI(field, hexVal) {
        const clean = normalizeHexColor(hexVal, defaultSettings[field] || '#7A9684');
        const picker = document.getElementById('dev-' + field);
        const hexInput = document.getElementById('dev-' + field + '-hex');
        if (picker && picker.value.toUpperCase() !== clean) picker.value = clean;
        if (hexInput && document.activeElement !== hexInput) hexInput.value = clean;

        const assetPicker = document.getElementById('dev-asset-' + field);
        const assetHex = document.getElementById('dev-asset-' + field + '-hex');
        const solidPreview = document.getElementById('dev-solid-preview-' + field);
        const solidText = document.getElementById('dev-solid-text-' + field);
        if (assetPicker && assetPicker.value.toUpperCase() !== clean) assetPicker.value = clean;
        if (assetHex && document.activeElement !== assetHex) assetHex.value = clean;
        if (solidPreview) solidPreview.style.backgroundColor = clean;
        if (solidText) solidText.textContent = clean;
    }

    function applyColorChange(field, rawVal, shouldSave) {
        const clean = normalizeHexColor(rawVal, null);
        if (!clean) return false;
        appData.settings[field] = clean;
        syncColorControlUI(field, clean);

        // 若背景圖目前為 100% 不透明，改頁面底色時自動微調為 25% 柔霧讓新底色立刻可見
        if (field === 'bgColor' && getResolvedSettingAsset('bgImage', getActiveStyleKey()) && Number(appData.settings.bgImageOpacity) >= 0.95) {
            appData.settings.bgImageOpacity = 0.25;
            document.querySelectorAll('.bg-opacity-slider').forEach(el => { el.value = '25'; });
            document.querySelectorAll('.bg-opacity-label').forEach(el => { el.textContent = '25%'; });
            showToast('✨ 已自動將背景圖調為 25% 柔霧，讓新底色立即顯示！');
        }
        applySettings();
        if (shouldSave) {
            saveToLocal();
            // 更新主題按鈕高亮狀態
            document.querySelectorAll('.theme-preset-btn').forEach(btn => btn.classList.remove('active'));
            showToast(`🎨 已更新自訂配色 (${clean})`);
        }
        return true;
    }

    function onColorPickerInput(field, val, shouldSave) {
        applyColorChange(field, val, shouldSave);
    }

    function onColorHexInput(field, val, shouldSave) {
        const trimmed = safeStr(val).trim();
        const clean = normalizeHexColor(trimmed, null);
        if (clean) {
            applyColorChange(field, clean, shouldSave);
        } else if (shouldSave) {
            // 輸入不合法時還原為目前有效色碼
            syncColorControlUI(field, appData.settings[field]);
            showToast('⚠️ 請輸入有效 6 碼色碼（例：#7A9684）');
        }
    }

    function updateBgOpacity(pctVal, shouldSave) {
        const pct = Math.min(100, Math.max(0, Number(pctVal) || 0));
        appData.settings.bgImageOpacity = Number((pct / 100).toFixed(2));
        if (pct > 0) {
            ensureThemeBgAssetsObj();
            const curTid = currentDevTab === 'assets' ? getEditingBgThemeId() : getActiveThemeId();
            if (appData.settings.themeBgAssets[curTid] && appData.settings.themeBgAssets[curTid].bgType === 'solid') {
                appData.settings.themeBgAssets[curTid].bgType = 'image';
            }
            if (curTid === getActiveThemeId()) appData.settings.bgType = 'image';
        }
        document.querySelectorAll('.bg-opacity-label').forEach(el => { el.textContent = pct + '%'; });
        document.querySelectorAll('.bg-opacity-slider').forEach(el => { el.value = String(pct); });
        applySettings();
        if (shouldSave) {
            saveToLocal();
            renderDevMode();
            showToast(pct === 0 ? '🎨 已切換為 100% 純頁面底色' : `🖼️ 背景圖透明度已設為 ${pct}%`);
        }
    }

    function applyThemePreset(presetId) {
        const preset = THEME_PRESETS.find(t => t.id === presetId);
        if (!preset) return;
        ensureThemeBgAssetsObj();
        // 雜誌專屬主題自動切換日系雜誌風；可愛風專屬主題自動切換經典可愛風；5 款通用配色保留目前排版風格
        if (preset.group === 'magazine') {
            appData.settings.uiStyle = 'magazine';
            editingIconStyle = 'magazine';
        } else if (preset.group === 'cute') {
            appData.settings.uiStyle = 'classic';
            editingIconStyle = 'classic';
        }
        appData.settings.activeThemeId = preset.id;
        editingBgThemeId = preset.id;

        const tba = appData.settings.themeBgAssets[preset.id];
        appData.settings.bgType = tba.bgType === 'solid' ? 'solid' : 'image';
        appData.settings.splashBgType = tba.splashBgType === 'solid' ? 'solid' : 'image';
        appData.settings.primaryColor = normalizeHexColor(preset.primaryColor, defaultSettings.primaryColor);
        appData.settings.primaryDark = normalizeHexColor(preset.primaryDark, defaultSettings.primaryDark);
        appData.settings.accentColor = normalizeHexColor(preset.accentColor, defaultSettings.accentColor);
        appData.settings.bgColor = normalizeHexColor(preset.bgColor, defaultSettings.bgColor);
        appData.settings.splashBgColor = normalizeHexColor(tba.splashBgColor, preset.bgColor);

        const resolvedBg = getResolvedThemeBgConfig(preset.id, getActiveStyleKey());
        if (resolvedBg.bgType !== 'solid' && resolvedBg.bgChain.length && Number(appData.settings.bgImageOpacity) >= 0.95) {
            appData.settings.bgImageOpacity = 0.25;
        }
        appData.settings.themeYellowBg = normalizeHexColor(preset.themeYellowBg, appData.settings.uiStyle === 'classic' ? '#FFF9C4' : '#FBF5E2');
        appData.settings.themeYellowBorder = normalizeHexColor(preset.themeYellowBorder, appData.settings.uiStyle === 'classic' ? '#FFD54F' : '#E5D6AD');
        appData.settings.themeBlueBg = normalizeHexColor(preset.themeBlueBg, appData.settings.uiStyle === 'classic' ? '#E1F5FE' : '#E6F1F4');

        ['primaryColor', 'primaryDark', 'accentColor', 'bgColor', 'themeYellowBg', 'themeYellowBorder', 'themeBlueBg'].forEach(k => {
            syncColorControlUI(k, appData.settings[k]);
        });

        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast(`🎨 已套用「${preset.name}」主題並自動帶入專屬背景！`);
        }
    }

    function saveDevSettings() {
        const rate = parseFloat(document.getElementById('dev-speechRate').value);
        const vol = parseFloat(document.getElementById('dev-bgmVolume').value);
        appData.settings = Object.assign({}, appData.settings, {
            appTitle: document.getElementById('dev-appTitle').value.trim() || defaultSettings.appTitle,
            appSubtitle: document.getElementById('dev-appSubtitle').value.trim(),
            headerEmoji: document.getElementById('dev-headerEmoji').value.trim(),
            startBtnText: document.getElementById('dev-startBtnText').value.trim() || defaultSettings.startBtnText,
            mrtTitle: document.getElementById('dev-mrtTitle').value.trim() || defaultSettings.mrtTitle,
            targetLangName: document.getElementById('dev-targetLangName').value.trim() || defaultSettings.targetLangName,
            targetLangCode: document.getElementById('dev-targetLangCode').value.trim() || defaultSettings.targetLangCode,
            googleTranslateTl: document.getElementById('dev-googleTranslateTl').value.trim() || defaultSettings.googleTranslateTl,
            currencySymbol: document.getElementById('dev-currencySymbol').value.trim() || defaultSettings.currencySymbol,
            primaryColor: normalizeHexColor(document.getElementById('dev-primaryColor-hex') ? document.getElementById('dev-primaryColor-hex').value : document.getElementById('dev-primaryColor').value, defaultSettings.primaryColor),
            primaryDark: normalizeHexColor(document.getElementById('dev-primaryDark-hex') ? document.getElementById('dev-primaryDark-hex').value : document.getElementById('dev-primaryDark').value, defaultSettings.primaryDark),
            accentColor: normalizeHexColor(document.getElementById('dev-accentColor-hex') ? document.getElementById('dev-accentColor-hex').value : document.getElementById('dev-accentColor').value, defaultSettings.accentColor),
            bgColor: normalizeHexColor(document.getElementById('dev-bgColor-hex') ? document.getElementById('dev-bgColor-hex').value : document.getElementById('dev-bgColor').value, defaultSettings.bgColor),
            themeYellowBg: document.getElementById('dev-themeYellowBg-hex') ? normalizeHexColor(document.getElementById('dev-themeYellowBg-hex').value, appData.settings.themeYellowBg) : appData.settings.themeYellowBg,
            themeYellowBorder: document.getElementById('dev-themeYellowBorder-hex') ? normalizeHexColor(document.getElementById('dev-themeYellowBorder-hex').value, appData.settings.themeYellowBorder) : appData.settings.themeYellowBorder,
            themeBlueBg: document.getElementById('dev-themeBlueBg-hex') ? normalizeHexColor(document.getElementById('dev-themeBlueBg-hex').value, appData.settings.themeBlueBg) : appData.settings.themeBlueBg,
            bgImageOpacity: document.getElementById('dev-bgImageOpacity') ? Number((Number(document.getElementById('dev-bgImageOpacity').value) / 100).toFixed(2)) : appData.settings.bgImageOpacity,
            mapSearchRegion: document.getElementById('dev-mapSearchRegion').value.trim() || defaultSettings.mapSearchRegion,
            speechRate: isNaN(rate) ? 0.85 : Math.min(1.5, Math.max(0.5, rate)),
            bgmVolume: isNaN(vol) ? 0.3 : Math.min(1, Math.max(0, vol)),
            skipSplash: document.getElementById('dev-skipSplash').checked
        });
        if (saveToLocal()) {
            applySettings();
            renderCountrySwitcherUI();
            showToast('🛠️ 標題與配色設定已儲存並套用！');
        }
    }

    function resetDevSettings() {
        if (!confirm('確定要將標題、配色與語系設定恢復為 2027 泰國預設值嗎？（已上傳的背景圖與開場 Icon 會保留，不動旅遊資料）')) return;
        const keepAssets = {
            bgType: appData.settings.bgType,
            bgImage: appData.settings.bgImage,
            bgDisplayMode: appData.settings.bgDisplayMode,
            bgTileSize: appData.settings.bgTileSize,
            bgImageOpacity: appData.settings.bgImageOpacity,
            bgImageBlend: appData.settings.bgImageBlend,
            splashBgType: appData.settings.splashBgType,
            splashBgColor: appData.settings.splashBgColor,
            splashBgImage: appData.settings.splashBgImage,
            splashBgMode: appData.settings.splashBgMode,
            splashTileSize: appData.settings.splashTileSize,
            splashIcon: appData.settings.splashIcon,
            splashIconShape: appData.settings.splashIconShape,
            splashPlaneImage: appData.settings.splashPlaneImage,
            headerLeftIcon: appData.settings.headerLeftIcon,
            headerFlagImage: appData.settings.headerFlagImage,
            mrtImage: appData.settings.mrtImage,
            styleAssets: clone(appData.settings.styleAssets || defaultSettings.styleAssets),
            themeBgAssets: clone(appData.settings.themeBgAssets || defaultSettings.themeBgAssets)
        };
        appData.settings = Object.assign({}, defaultSettings, keepAssets);
        if (saveToLocal()) {
            applySettings();
            renderDevMode();
            showToast('↩️ 已恢復預設標題與配色');
        }
    }

    // --- 開發者模式：頁籤增刪、開關與排序 ---
    function updateNavField(idx, field, val) {
        if (!appData.navConfig[idx]) return;
        appData.navConfig[idx][field] = val;
        renderBottomNav();
    }

    function toggleNavEnabled(idx, checked) {
        if (!appData.navConfig[idx] || appData.navConfig[idx].locked) return;
        appData.navConfig[idx].enabled = checked;
        saveToLocal();
        renderBottomNav();
    }

    function moveNavTab(idx, dir) {
        const target = idx + dir;
        if (target < 0 || target >= appData.navConfig.length) return;
        const temp = appData.navConfig[idx];
        appData.navConfig[idx] = appData.navConfig[target];
        appData.navConfig[target] = temp;
        saveToLocal();
        renderBottomNav();
        renderDevMode();
    }

    function addCustomNavTab() {
        const label = prompt('請輸入新功能頁籤名稱（例：美食清單、租車資訊、退稅攻略）：');
        if (!label || !label.trim()) return;
        const emoji = prompt('請輸入頁籤顯示圖示 Emoji（例：🍜、🚗、🏖️）：', '📌') || '📌';
        const newId = 'custom_' + Date.now();
        const settingsIdx = appData.navConfig.findIndex(n => n.id === 'settings');
        const insertIdx = settingsIdx >= 0 ? settingsIdx : appData.navConfig.length;
        const newTab = { id: newId, label: label.trim(), icon: '', styleIcons: { magazine: '', classic: '' }, emoji: emoji.trim() || '📌', enabled: true, builtin: false };
        appData.navConfig.splice(insertIdx, 0, newTab);
        appData.customPages[newId] = [{ title: '範例卡片', content: '點擊右上角「✏️ 編輯」即可新增文字、連結與照片！', link: '', photo: '' }];
        saveToLocal();
        renderBottomNav();
        renderDevMode();
        showToast(`✅ 已新增自訂頁面「${label.trim()}」`);
    }

    function deleteCustomNavTab(idx) {
        const tab = appData.navConfig[idx];
        if (!tab || tab.builtin) return;
        if (!confirm(`確定要刪除自訂頁面「${tab.label}」與其所有內容嗎？`)) return;
        delete appData.customPages[tab.id];
        appData.navConfig.splice(idx, 1);
        saveToLocal();
        renderBottomNav();
        renderDevMode();
        showToast('🗑️ 已刪除自訂頁面');
    }

    function saveNavConfig() {
        if (saveToLocal()) {
            renderBottomNav();
            showToast('📑 功能頁籤設定已儲存！');
        }
    }

    function editSingleNavTab(idx) {
        if (!appData.navConfig[idx]) return;
        editingNavTabIndex = idx;
        editingNavTabBackup = clone(appData.navConfig[idx]);
        renderDevMode();
    }

    function saveSingleNavTab(idx) {
        if (!appData.navConfig[idx]) return;
        const tabName = appData.navConfig[idx].label || '頁籤';
        editingNavTabIndex = null;
        editingNavTabBackup = null;
        if (saveToLocal()) {
            renderBottomNav();
            renderDevMode();
            showToast(`💾 已獨立儲存「${tabName}」頁籤設定！`);
        }
    }

    function cancelSingleNavTabEdit() {
        if (editingNavTabIndex !== null && editingNavTabBackup && appData.navConfig[editingNavTabIndex]) {
            appData.navConfig[editingNavTabIndex] = clone(editingNavTabBackup);
        }
        editingNavTabIndex = null;
        editingNavTabBackup = null;
        renderBottomNav();
        renderDevMode();
        showToast('已還原此頁籤變更');
    }

    function resetNavConfig() {
        if (!confirm('確定要恢復預設 13 頁順序、名稱與雙風格預設 Icon 嗎？（自訂頁面將會保留在清單末尾）')) return;
        const customs = appData.navConfig.filter(n => !n.builtin);
        appData.navConfig = clone(defaultNavConfig).concat(customs);
        applyCountryFlagAssets(getActiveCountryCode(), null);
        saveToLocal();
        renderBottomNav();
        renderDevMode();
        showToast('↩️ 已恢復預設 13 頁與雙風格預設 Icon');
    }

    // --- 開發者模式：急難救助電話動態渲染與編輯 ---
    function renderEmergencyView() {
        const box = document.getElementById('emergency-view-container');
        if (!box) return;
        const em = appData.emergency || defaultEmergency;
        const renderItemHtml = (it) => {
            const noteStr = it.note ? ` <span style="font-size:0.84rem; color:#666;">(${escapeHtml(it.note)})</span>` : '';
            if (it.type === 'tel' || it.type === 'urgent') {
                const cleanTel = safeStr(it.value).replace(/[^0-9+*#]/g, '');
                const icon = it.type === 'urgent' ? '🚨' : '📞';
                const cls = it.type === 'urgent' ? 'dial-link urgent' : 'dial-link';
                return `<p>${escapeHtml(it.label)}：<a class="${cls}" href="tel:${escapeAttr(cleanTel)}">${icon} ${escapeHtml(it.value)}</a>${noteStr}</p>`;
            }
            if (it.type === 'mailto') {
                return `<p>${escapeHtml(it.label)}：<a class="auto-link" href="mailto:${escapeAttr(it.value)}">${escapeHtml(it.value)}</a>${noteStr}</p>`;
            }
            return `<p>${escapeHtml(it.label)}：<strong>${escapeHtml(it.value)}</strong>${noteStr}</p>`;
        };
        box.innerHTML = `
            <h3 style="color:#D84315; text-align:center; margin-top:0;">${escapeHtml(em.title)}</h3>
            ${em.sections.map(sec => `
                <h4>${escapeHtml(sec.heading)}</h4>
                ${sec.items.map(renderItemHtml).join('')}
            `).join('')}
            ${em.notice ? `<p style="background:#FFF3E0; padding:10px 12px; font-size:0.85rem; border-radius:12px; margin-top:12px; color:#5D4037; white-space:pre-wrap;">${escapeHtml(em.notice)}</p>` : ''}
        `;
    }

    function addEmergencySection() {
        appData.emergency.sections.push({ heading: '《新緊急聯絡區塊》', items: [{ label: '聯絡電話', value: '', type: 'tel', note: '' }] });
        renderEmergencyView();
        renderDevMode();
    }

    function removeEmergencySection(sIdx) {
        if (!confirm('確定刪除此整個求助區塊嗎？')) return;
        appData.emergency.sections.splice(sIdx, 1);
        saveToLocal();
        renderEmergencyView();
        renderDevMode();
    }

    function moveEmergencySection(sIdx, dir) {
        const target = sIdx + dir;
        if (target < 0 || target >= appData.emergency.sections.length) return;
        const temp = appData.emergency.sections[sIdx];
        appData.emergency.sections[sIdx] = appData.emergency.sections[target];
        appData.emergency.sections[target] = temp;
        saveToLocal();
        renderEmergencyView();
        renderDevMode();
    }

    function addEmergencyItem(sIdx) {
        appData.emergency.sections[sIdx].items.push({ label: '', value: '', type: 'tel', note: '' });
        renderDevMode();
    }

    function removeEmergencyItem(sIdx, iIdx) {
        appData.emergency.sections[sIdx].items.splice(iIdx, 1);
        saveToLocal();
        renderEmergencyView();
        renderDevMode();
    }

    function saveEmergencySettings() {
        if (saveToLocal()) {
            renderEmergencyView();
            showToast('📞 求助電話設定已儲存！');
        }
    }

    function resetEmergencySettings() {
        const curCode = getActiveCountryCode();
        const preset = COUNTRY_PRESETS[curCode] || COUNTRY_PRESETS.th;
        if (!confirm(`確定要恢復「${preset.name}」的預設急難救助電話嗎？`)) return;
        appData.emergency = clone(preset.emergency);
        if (appData.emergencyByCountry) delete appData.emergencyByCountry[curCode];
        saveToLocal();
        renderEmergencyView();
        renderDevMode();
        showToast(`↩️ 已恢復「${preset.name}」預設求助電話`);
    }

    // --- 自訂功能頁面渲染與編輯 ---
    function setCustomPageEditMode(editing) {
        const v = document.getElementById('view-custom-page');
        const e = document.getElementById('edit-custom-page');
        const btn = document.getElementById('btn-edit-custom');
        if (!v || !e || !btn) return;
        e.style.display = editing ? 'block' : 'none';
        v.style.display = editing ? 'none' : 'block';
        btn.textContent = editing ? '👀 返回檢視' : '✏️ 編輯';
    }

    function toggleCustomPageEdit() {
        const e = document.getElementById('edit-custom-page');
        const next = e.style.display === 'none';
        setCustomPageEditMode(next);
        renderCustomPage();
    }

    function renderCustomPage() {
        if (!activeCustomPageId) return;
        const tab = appData.navConfig.find(n => n.id === activeCustomPageId);
        const titleEl = document.getElementById('custom-page-title');
        if (titleEl) titleEl.textContent = tab ? `${tab.emoji || '📌'} ${tab.label}` : '自訂頁面';
        const items = appData.customPages[activeCustomPageId] || [];

        document.getElementById('view-custom-page').innerHTML = items.length
            ? items.map(it => `
                <div class="card" style="background:#f8fcff; border-color:#e1f5fe; margin-bottom:14px;">
                    <div style="font-weight:bold; color:var(--primary-dark); font-size:1.05rem; margin-bottom:6px;">📌 ${escapeHtml(it.title || '未命名卡片')}</div>
                    <div style="white-space:pre-wrap; line-height:1.6;">${formatContent(it.content || '')}</div>
                    ${it.link ? `<div style="margin-top:8px;"><a href="${escapeAttr(it.link)}" target="_blank" rel="noopener" class="auto-link">🔗 開啟連結</a></div>` : ''}
                    ${it.photo ? `<div style="margin-top:8px;">${formatContent(it.photo)}</div>` : ''}
                </div>`).join('')
            : '<div style="text-align:center; padding:24px; color:#888;">本頁尚無內容，點擊右上角「✏️ 編輯」新增！</div>';

        document.getElementById('custom-page-form').innerHTML = items.map((it, idx) => `
            <div class="edit-group">
                <div class="edit-group-header">
                    <h4 style="margin:0; color:var(--primary-color);">卡片 ${idx + 1}</h4>
                    <div class="edit-group-actions">
                        <button type="button" class="sort-btn" onclick="moveCustomPageItem(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
                        <button type="button" class="sort-btn" onclick="moveCustomPageItem(${idx}, 1)" ${idx === items.length - 1 ? 'disabled' : ''}>⬇️</button>
                        <button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeCustomPageItem(${idx})">🗑️</button>
                    </div>
                </div>
                <label>標題</label>
                <input type="text" value="${escapeAttr(it.title || '')}" oninput="appData.customPages[activeCustomPageId][${idx}].title=this.value">
                <label>內容</label>
                <textarea oninput="appData.customPages[activeCustomPageId][${idx}].content=this.value">${escapeHtml(it.content || '')}</textarea>
                <label>連結（選填）</label>
                <input type="text" placeholder="https://..." value="${escapeAttr(it.link || '')}" oninput="appData.customPages[activeCustomPageId][${idx}].link=this.value">
                ${buildImageInputHtml('📷 圖片（網址或上傳壓縮）', it.photo, 'custom', idx, 'photo')}
            </div>`).join('');
    }

    function addCustomPageItem() {
        if (!activeCustomPageId) return;
        if (!Array.isArray(appData.customPages[activeCustomPageId])) appData.customPages[activeCustomPageId] = [];
        appData.customPages[activeCustomPageId].push({ title: '', content: '', link: '', photo: '' });
        renderCustomPage();
    }

    function removeCustomPageItem(idx) {
        if (!activeCustomPageId || !confirm('確定刪除此卡片？')) return;
        appData.customPages[activeCustomPageId].splice(idx, 1);
        saveToLocal();
        renderCustomPage();
    }

    function moveCustomPageItem(idx, dir) {
        if (!activeCustomPageId) return;
        const arr = appData.customPages[activeCustomPageId];
        const target = idx + dir;
        if (target < 0 || target >= arr.length) return;
        const temp = arr[idx];
        arr[idx] = arr[target];
        arr[target] = temp;
        saveToLocal();
        renderCustomPage();
    }

    function saveCustomPageData() {
        if (saveToLocal()) {
            showToast('✨ 本頁內容已儲存！');
            setCustomPageEditMode(false);
            renderCustomPage();
        }
    }

    // --- 2027 JSON 備份與同步（自動包含／還原高解析度捷運圖） ---
    function buildExportPayload() {
        const payload = clone(appData);
        if (!payload.settings) return payload;
        if (payload.settings.mrtImage === MRT_IDB_MARKER) {
            const realMrt = hdMrtImageCache || hdAssetCache[MRT_IDB_KEY] || '';
            if (realMrt) payload.settings.mrtImage = realMrt;
        }
        ['bgImage', 'splashBgImage'].forEach(k => {
            if (isIdbAssetRef(payload.settings[k])) {
                const resolved = resolveAssetValue(payload.settings[k]);
                if (resolved) payload.settings[k] = resolved;
            }
        });
        if (payload.settings.styleAssets && typeof payload.settings.styleAssets === 'object') {
            ['magazine', 'classic'].forEach(sk => {
                const sa = payload.settings.styleAssets[sk];
                if (!sa) return;
                ['bgImage', 'splashBgImage'].forEach(k => {
                    if (isIdbAssetRef(sa[k])) {
                        const resolved = resolveAssetValue(sa[k]);
                        if (resolved) sa[k] = resolved;
                    }
                });
            });
        }
        if (payload.settings.themeBgAssets && typeof payload.settings.themeBgAssets === 'object') {
            Object.keys(payload.settings.themeBgAssets).forEach(tid => {
                const tba = payload.settings.themeBgAssets[tid];
                if (!tba) return;
                ['bgImage', 'splashBgImage'].forEach(k => {
                    if (isIdbAssetRef(tba[k])) {
                        const resolved = resolveAssetValue(tba[k]);
                        if (resolved) tba[k] = resolved;
                    }
                });
            });
        }
        return payload;
    }

    function finalizeImportedData(parsedData, successMsg) {
        appData = normalizeData(parsedData);
        const idbTasks = [];
        const queueIdbOffload = (assetKey, dataUrl, assignMarkerFn) => {
            hdAssetCache[assetKey] = dataUrl;
            idbTasks.push(
                saveHdAssetToIDB(assetKey, dataUrl)
                    .then(() => { assignMarkerFn(); })
                    .catch(() => {})
            );
        };

        const importedMrt = safeStr(appData.settings && appData.settings.mrtImage).trim();
        if (importedMrt.startsWith('data:image/') && importedMrt.length > 1200000) {
            hdMrtImageCache = importedMrt;
            queueIdbOffload(MRT_IDB_KEY, importedMrt, () => { appData.settings.mrtImage = MRT_IDB_MARKER; });
        } else if (!importedMrt.startsWith('data:image/')) {
            hdMrtImageCache = '';
            deleteHdMrtFromIDB();
        }

        ['bgImage', 'splashBgImage'].forEach(k => {
            const v = safeStr(appData.settings[k]).trim();
            if (v.startsWith('data:image/') && v.length > 350000) {
                const ak = `global_${k}`;
                queueIdbOffload(ak, v, () => { appData.settings[k] = IDB_ASSET_PREFIX + ak; });
            }
        });
        ['magazine', 'classic'].forEach(sk => {
            const sa = appData.settings.styleAssets && appData.settings.styleAssets[sk];
            if (!sa) return;
            ['bgImage', 'splashBgImage'].forEach(k => {
                const v = safeStr(sa[k]).trim();
                if (v.startsWith('data:image/') && v.length > 350000) {
                    const ak = `style_${sk}_${k}`;
                    queueIdbOffload(ak, v, () => { sa[k] = IDB_ASSET_PREFIX + ak; });
                }
            });
        });
        if (appData.settings.themeBgAssets) {
            Object.keys(appData.settings.themeBgAssets).forEach(tid => {
                const tba = appData.settings.themeBgAssets[tid];
                if (!tba) return;
                ['bgImage', 'splashBgImage'].forEach(k => {
                    const v = safeStr(tba[k]).trim();
                    if (v.startsWith('data:image/') && v.length > 350000) {
                        const ak = `theme_${tid}_${k}`;
                        queueIdbOffload(ak, v, () => { tba[k] = IDB_ASSET_PREFIX + ak; });
                    }
                });
            });
        }

        const finishReload = () => {
            if (saveToLocal()) {
                showToast(successMsg);
                setTimeout(() => location.reload(), 1200);
            }
        };
        if (idbTasks.length) {
            Promise.all(idbTasks).then(finishReload);
        } else {
            finishReload();
        }
    }

    function exportJSON() {
        const dataStr = JSON.stringify(buildExportPayload(), null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `TravelApp_2027_backup_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('💾 已下載 2027 JSON 備份檔（含高畫質背景與地鐵圖）！');
    }

    function handleFileImport(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const newData = JSON.parse(e.target.result);
                if (newData && (newData.flights || newData.itinerary)) {
                    if (!confirm('確定要匯入此備份檔並覆蓋目前的 2027 資料嗎？')) return;
                    finalizeImportedData(newData, '✅ 還原成功！重新整理中...');
                } else {
                    alert('❌ 備份檔格式不正確！');
                }
            } catch (error) {
                alert('❌ JSON 檔案讀取失敗，請確認檔案未損毀。');
            }
        };
        reader.readAsText(file);
        input.value = '';
    }

    function exportData() {
        const str = JSON.stringify(buildExportPayload());
        const area = document.getElementById('transfer-area');
        area.value = str;
        area.select();
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(str)
                .then(() => showToast('📤 已複製 2027 同步代碼！'))
                .catch(() => { document.execCommand('copy'); showToast('📤 已複製 2027 同步代碼！'); });
        } else {
            document.execCommand('copy');
            showToast('📤 已複製 2027 同步代碼！');
        }
    }

    function importData() {
        const raw = document.getElementById('transfer-area').value.trim();
        if (!raw) { alert('請先在上方框框貼上同步代碼！'); return; }
        try {
            const parsed = JSON.parse(raw);
            if (!parsed || (!parsed.flights && !parsed.itinerary)) {
                alert('❌ 代碼格式錯誤！');
                return;
            }
            if (!confirm('確定要讀取這段代碼並覆蓋目前的 2027 資料嗎？')) return;
            finalizeImportedData(parsed, '✅ 代碼讀取成功！重新整理中...');
        } catch (e) {
            alert('❌ 代碼解析失敗，請確認有完整複製！');
        }
    }

    // --- 通用排序工具 ---
    function moveArr(section, idx, dir) {
        const arr = appData[section];
        if (!Array.isArray(arr)) return;
        const target = idx + dir;
        if (target < 0 || target >= arr.length) return;
        const temp = arr[idx];
        arr[idx] = arr[target];
        arr[target] = temp;
        saveToLocal();
        renderView(section === 'hotels' ? 'hotel' : section);
    }

    // 行程：調整各日期順序
    function moveDay(dIdx, dir) {
        const target = dIdx + dir;
        if (target < 0 || target >= appData.itinerary.length) return;
        const temp = appData.itinerary[dIdx];
        appData.itinerary[dIdx] = appData.itinerary[target];
        appData.itinerary[target] = temp;
        if (currentItineraryDayIndex === dIdx) currentItineraryDayIndex = target;
        else if (currentItineraryDayIndex === target) currentItineraryDayIndex = dIdx;
        saveToLocal();
        renderView('itinerary');
        showToast(`✅ 已調整日期順序（目前位於 Day ${currentItineraryDayIndex + 1}）`);
    }

    // 行程：調整當日細項順序
    function moveItm(dIdx, iIdx, dir, ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        const items = appData.itinerary[dIdx].items;
        const target = iIdx + dir;
        if (target < 0 || target >= items.length) return;
        const temp = items[iIdx];
        items[iIdx] = items[target];
        items[target] = temp;
        saveToLocal();
        renderView('itinerary');
    }

    // 必買／筆記：調整分類順序
    function moveCategory(type, cIdx, dir) {
        const key = type === 'shopping' ? 'shoppingCategories' : 'noteCategories';
        syncCategoriesFromItems(appData);
        const arr = appData[key];
        const target = cIdx + dir;
        if (!Array.isArray(arr) || target < 0 || target >= arr.length) return;
        const temp = arr[cIdx];
        arr[cIdx] = arr[target];
        arr[target] = temp;
        saveToLocal();
        renderView(type);
    }

    function addNewCategory(type) {
        const name = prompt(`請輸入新的${type === 'shopping' ? '必買' : '筆記'}分類名稱：`);
        if (!name || !name.trim()) return;
        const trimmed = name.trim();
        const key = type === 'shopping' ? 'shoppingCategories' : 'noteCategories';
        syncCategoriesFromItems(appData);
        if (!appData[key].includes(trimmed)) {
            appData[key].push(trimmed);
            saveToLocal();
            if (type === 'shopping') currentShoppingCategory = trimmed;
            else currentNoteCategory = trimmed;
            renderView(type);
            showToast(`✅ 已新增分類「${trimmed}」`);
        } else {
            showToast('此分類已存在');
        }
    }

    // 分類內項目上下排序（必買 / 筆記 / 泰文常用語共用）
    function moveFilteredItem(section, currentCat, realIdx, dir) {
        const list = appData[section];
        const visibleIndices = list
            .map((item, i) => ({ item, i }))
            .filter(x => currentCat === '全部' || getCategoryLabel(x.item.category) === currentCat)
            .map(x => x.i);
        const pos = visibleIndices.indexOf(realIdx);
        const targetPos = pos + dir;
        if (pos === -1 || targetPos < 0 || targetPos >= visibleIndices.length) return;
        const swapRealIdx = visibleIndices[targetPos];
        const temp = list[realIdx];
        list[realIdx] = list[swapRealIdx];
        list[swapRealIdx] = temp;
        saveToLocal();
        renderView(section);
    }

    // --- 頁面渲染引擎 ---
    function renderView(section) {
        try {
            if (renderers[section]) renderers[section]();
        } catch (e) {
            console.error('Render error:', section, e);
        }
    }

    const renderers = {
        // 1. 航班（去回程獨立管理 + 純文字 24 小時制 + 動態乘客座位）
        flights: () => {
            const flightFields = {
                airline: '航空公司',
                origin: '出發／抵達地點',
                terminal: '航廈',
                number: '航班號碼',
                date: '航班日期',
                time: '出發時間 (24小時制)',
                boardingTime: '登機時間 (24小時制)',
                gate: '登機門',
                pnr: '訂位代碼 (PNR)',
                price: '票價',
                notes: '備註'
            };

            const genView = (title, d) => {
                let h = `<h3 class="section-title">${title}</h3>`;
                for (let k in flightFields) {
                    h += `<div class="info-row"><span class="info-label">${flightFields[k].replace(' (24小時制)', '')}</span><span class="info-value">${formatContent(d[k] || '-')}</span></div>`;
                }
                const paxText = (d.passengers || []).length
                    ? d.passengers.map(p => `${escapeHtml(p.name || '未填')} (${escapeHtml(p.seat || '-')})`).join('、')
                    : '-';
                h += `<div class="info-row"><span class="info-label">旅客／座位</span><span class="info-value">${paxText}</span></div>`;
                return h;
            };

            document.getElementById('view-flights').innerHTML =
                genView('✈️ 去程 (Outbound)', appData.flights.outbound) +
                '<br>' +
                genView('✈️ 回程 (Inbound)', appData.flights.inbound);

            const genEdit = (type, data) => {
                let html = '';
                for (let k in flightFields) {
                    html += `<label>${flightFields[k]}</label>`;
                    if (k === 'notes') {
                        html += `<textarea oninput="appData.flights.${type}.${k}=this.value">${escapeHtml(data[k] || '')}</textarea>`;
                    } else if (k === 'time' || k === 'boardingTime') {
                        html += `<input type="text" inputmode="text" placeholder="例：09:20 或 21:45" value="${escapeAttr(data[k] || '')}" oninput="appData.flights.${type}.${k}=this.value">`;
                    } else {
                        html += `<input type="text" value="${escapeAttr(data[k] || '')}" oninput="appData.flights.${type}.${k}=this.value">`;
                    }
                }
                html += `<label>旅客與座位名單</label><div>`;
                (data.passengers || []).forEach((p, idx) => {
                    html += `
                        <div style="display:flex; gap:6px; align-items:center;">
                            <input type="text" placeholder="旅客姓名" value="${escapeAttr(p.name || '')}" oninput="appData.flights.${type}.passengers[${idx}].name=this.value">
                            <input type="text" placeholder="座位" value="${escapeAttr(p.seat || '')}" oninput="appData.flights.${type}.passengers[${idx}].seat=this.value">
                            <button type="button" class="danger icon-btn" style="margin-bottom:6px;" onclick="removePax('${type}', ${idx})">🗑️</button>
                        </div>`;
                });
                html += `</div><button type="button" class="secondary outline full-width" onclick="addPax('${type}')">➕ 新增旅客</button>`;
                return html;
            };

            document.getElementById('edit-flights-outbound').innerHTML = genEdit('outbound', appData.flights.outbound);
            document.getElementById('edit-flights-inbound').innerHTML = genEdit('inbound', appData.flights.inbound);
        },

        // 2. 飯店（多飯店陣列 + 上下排序 + 雙圖上傳：入住憑證＋飯店環境照）
        hotel: () => {
            document.getElementById('view-hotel').innerHTML = appData.hotels.length
                ? appData.hotels.map((h, i) => `
                    <div style="border-bottom:3px solid var(--accent-color); padding-bottom:16px; margin-bottom:18px;">
                        <h3 style="color:var(--primary-color); margin-top:0;">🏨 ${i + 1}. ${escapeHtml(h.name || '未命名飯店')}</h3>
                        <div class="info-row"><span class="info-label">地址</span><span class="info-value">${formatContent(h.address || '-')}</span></div>
                        <div class="info-row"><span class="info-label">交通</span><span class="info-value">${formatContent(h.transport || '-')}</span></div>
                        <div class="info-row"><span class="info-label">入住／退房</span><span class="info-value">${escapeHtml(h.checkin || '-')} ～ ${escapeHtml(h.checkout || '-')}</span></div>
                        ${h.voucher ? `<div style="margin-top:10px;"><b>🎫 入住憑證：</b><div>${formatContent(h.voucher)}</div></div>` : ''}
                        ${h.photo ? `<div style="margin-top:10px;"><b>📷 飯店環境照：</b><div>${formatContent(h.photo)}</div></div>` : ''}
                        <div class="detail-card" style="background:#FFF9C4; margin-top:12px;">
                            <div><b>🏪 週邊環境：</b>${formatContent(h.surroundings || '-')}</div>
                            <div style="margin-top:6px;"><b>📝 備註：</b>${formatContent(h.notes || '-')}</div>
                        </div>
                    </div>`).join('')
                : '<div style="text-align:center; padding:24px; color:#888;">尚無飯店資料，請點擊右上角編輯新增</div>';

            document.getElementById('hotel-form-container').innerHTML = appData.hotels.map((h, idx) => `
                <div class="edit-group">
                    <div class="edit-group-header">
                        <h4 style="margin:0; color:var(--primary-color);">🏨 飯店 ${idx + 1}</h4>
                        <div class="edit-group-actions">
                            <button type="button" class="sort-btn" onclick="moveArr('hotels', ${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
                            <button type="button" class="sort-btn" onclick="moveArr('hotels', ${idx}, 1)" ${idx === appData.hotels.length - 1 ? 'disabled' : ''}>⬇️</button>
                            <button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeHotel(${idx})">🗑️</button>
                        </div>
                    </div>
                    <label>飯店名稱</label>
                    <input type="text" value="${escapeAttr(h.name || '')}" oninput="appData.hotels[${idx}].name=this.value">
                    <label>地址</label>
                    <input type="text" value="${escapeAttr(h.address || '')}" oninput="appData.hotels[${idx}].address=this.value">
                    <label>交通方式</label>
                    <input type="text" value="${escapeAttr(h.transport || '')}" oninput="appData.hotels[${idx}].transport=this.value">
                    <label>入住日期 (YYYY-MM-DD)</label>
                    <input type="text" placeholder="2027-03-06" value="${escapeAttr(h.checkin || '')}" oninput="appData.hotels[${idx}].checkin=this.value">
                    <label>退房日期 (YYYY-MM-DD)</label>
                    <input type="text" placeholder="2027-03-08" value="${escapeAttr(h.checkout || '')}" oninput="appData.hotels[${idx}].checkout=this.value">
                    ${buildImageInputHtml('🎫 入住憑證（圖片上傳或連結）', h.voucher, 'hotel', idx, 'voucher')}
                    ${buildImageInputHtml('📷 飯店環境照（圖片上傳或連結）', h.photo, 'hotel', idx, 'photo')}
                    <label>週邊環境</label>
                    <textarea oninput="appData.hotels[${idx}].surroundings=this.value">${escapeHtml(h.surroundings || '')}</textarea>
                    <label>備註</label>
                    <textarea oninput="appData.hotels[${idx}].notes=this.value">${escapeHtml(h.notes || '')}</textarea>
                </div>`).join('');
        },

        // 3. 行程（只編輯對應日期 + 調整日期順序 + 黃色主題框 + 淺藍色時間標題框 + 智慧地圖按鈕 + 行程上下排序）
        itinerary: () => {
            if (currentItineraryDayIndex >= appData.itinerary.length) {
                currentItineraryDayIndex = Math.max(0, appData.itinerary.length - 1);
            }

            // 頂部 Day 橫向分頁列（檢視與編輯模式皆可點選切換日期）
            document.getElementById('itinerary-tabs').innerHTML = appData.itinerary.map((d, i) => `
                <div class="date-tab ${i === currentItineraryDayIndex ? 'active' : ''}" onclick="switchItineraryDay(${i})">
                    Day ${i + 1}<br><span style="font-size:0.72rem; opacity:0.9;">${escapeHtml(d.date || '未定日期')}</span>
                </div>`).join('');

            const day = appData.itinerary[currentItineraryDayIndex];
            const region = (appData.settings && appData.settings.mapSearchRegion) || 'Thailand';

            // 檢視模式
            if (day) {
                const buildSmartMapBtn = (i) => {
                    if (i.mapUrl && i.mapUrl.trim()) {
                        return `<a class="map-pill-btn" href="${escapeAttr(i.mapUrl.trim())}" target="_blank" rel="noopener">📍 開啟指定地圖</a>`;
                    }
                    if (i.title && i.title.trim()) {
                        return `<a class="map-pill-btn search-mode" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(i.title.trim() + ' ' + region)}" target="_blank" rel="noopener">🔍 搜尋 Google 地圖</a>`;
                    }
                    return '';
                };

                document.getElementById('view-itinerary').innerHTML = `
                    <div class="day-theme-banner">📅 ${escapeHtml(day.summary || `Day ${currentItineraryDayIndex + 1} 行程主題（點擊編輯設定）`)}</div>
                    ${day.items.length ? day.items.map(i => `
                        <div class="timeline-item">
                            <div class="timeline-header-box">
                                <div style="font-weight:bold; color:var(--primary-dark); font-size:1.08rem;">${escapeHtml(i.time || '')} ${escapeHtml(i.title || '未命名行程')}</div>
                                ${i.desc ? `<div style="color:#555; font-size:0.92rem; margin-top:4px;">${escapeHtml(i.desc)}</div>` : ''}
                            </div>
                            <div class="detail-card">
                                ${i.transport ? `<div class="detail-row"><span class="detail-icon">🚌</span><div><b>交通：</b>${formatContent(i.transport)}</div></div>` : ''}
                                ${buildSmartMapBtn(i) ? `<div class="detail-row"><span class="detail-icon">🗺️</span><div>${buildSmartMapBtn(i)}</div></div>` : ''}
                                ${i.hours ? `<div class="detail-row"><span class="detail-icon">🕒</span><div><b>營業：</b>${escapeHtml(i.hours)}</div></div>` : ''}
                                ${i.mustBuy ? `<div class="detail-row"><span class="detail-icon">🛍️</span><div><b>必買：</b>${formatContent(i.mustBuy)}</div></div>` : ''}
                                ${i.menu ? `<div class="detail-row"><span class="detail-icon">🍴</span><div><b>推薦：</b>${formatContent(i.menu)}</div></div>` : ''}
                                ${i.voucher ? `<div class="detail-row"><span class="detail-icon">🎫</span><div><b>憑證：</b><br>${formatContent(i.voucher)}</div></div>` : ''}
                                ${i.photo ? `<div class="detail-row"><span class="detail-icon">📷</span><div><b>景點照片：</b><br>${formatContent(i.photo)}</div></div>` : ''}
                                ${i.notes ? `<div class="detail-row"><span class="detail-icon">📝</span><div><b>備註：</b>${formatContent(i.notes)}</div></div>` : ''}
                            </div>
                        </div>`).join('') : '<div class="card" style="text-align:center; color:#888;">這一天尚未安排細項，點擊右上角「✏️ 編輯當日行程」開始規劃吧！</div>'}
                `;
            } else {
                document.getElementById('view-itinerary').innerHTML = '<div class="card" style="text-align:center; padding:24px; color:#888;">尚無行程</div>';
            }

            // 編輯模式：1) 各日期順序調整面板
            document.getElementById('itinerary-day-order-box').innerHTML = appData.itinerary.length > 1 ? `
                <details class="order-manager-box">
                    <summary>🔀 調整各日期順序（共 ${appData.itinerary.length} 天，點擊展開） <span>▾</span></summary>
                    <div style="margin-top:6px;">
                        ${appData.itinerary.map((d, idx) => `
                            <div class="order-row ${idx === currentItineraryDayIndex ? 'current-highlight' : ''}">
                                <div class="order-row-title" onclick="switchItineraryDay(${idx})" style="cursor:pointer;">
                                    <b>Day ${idx + 1}</b>（${escapeHtml(d.date || '未定')}）${escapeHtml(d.summary || '')}
                                </div>
                                <div class="edit-group-actions">
                                    <button type="button" class="sort-btn" onclick="moveDay(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
                                    <button type="button" class="sort-btn" onclick="moveDay(${idx}, 1)" ${idx === appData.itinerary.length - 1 ? 'disabled' : ''}>⬇️</button>
                                </div>
                            </div>`).join('')}
                    </div>
                </details>
            ` : '';

            // 編輯模式：2) 僅顯示「目前選取的對應日期」編輯表單（不顯示其他日期）
            const dIdx = currentItineraryDayIndex;
            if (day) {
                document.getElementById('itinerary-form-container').innerHTML = `
                    <div class="edit-group" style="border:2px solid var(--theme-yellow-border);">
                        <div class="edit-group-header">
                            <h4 style="margin:0; color:#5D4037;">📅 正在編輯：Day ${dIdx + 1}（${escapeHtml(day.date || '未定日期')}）</h4>
                            <div class="edit-group-actions">
                                <button type="button" class="sort-btn" title="往前移一天" onclick="moveDay(${dIdx}, -1)" ${dIdx === 0 ? 'disabled' : ''}>⬅️ 前移</button>
                                <button type="button" class="sort-btn" title="往後移一天" onclick="moveDay(${dIdx}, 1)" ${dIdx === appData.itinerary.length - 1 ? 'disabled' : ''}>後移 ➡️</button>
                                <button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeDay(${dIdx})">🗑️</button>
                            </div>
                        </div>
                        <div style="font-size:0.8rem; color:#78909C; margin-bottom:8px;">💡 點擊上方其他 Day 分頁即可直接切換編輯對應日期</div>
                        <label>日期</label>
                        <input type="date" value="${escapeAttr(day.date || '')}" oninput="appData.itinerary[${dIdx}].date=this.value; updateDayTabDate(${dIdx}, this.value)">
                        <label>當日主題（顯示於黃色主題框）</label>
                        <input type="text" placeholder="例：芭堤雅海灘與恐龍樂園" value="${escapeAttr(day.summary || '')}" oninput="appData.itinerary[${dIdx}].summary=this.value">
                        <hr style="border:none; border-top:1px dashed #ddd; margin:12px 0;">
                        <label>當日行程項目（可使用 ⬆️ ⬇️ 調整順序）</label>
                        <div>
                            ${day.items.map((item, iIdx) => `
                                <details>
                                    <summary>
                                        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(item.time || '未填時間')} - ${escapeHtml(item.title || '新行程項目')}</span>
                                        <span class="edit-group-actions" onclick="event.preventDefault(); event.stopPropagation();">
                                            <button type="button" class="sort-btn" onclick="moveItm(${dIdx}, ${iIdx}, -1, event)" ${iIdx === 0 ? 'disabled' : ''}>⬆️</button>
                                            <button type="button" class="sort-btn" onclick="moveItm(${dIdx}, ${iIdx}, 1, event)" ${iIdx === day.items.length - 1 ? 'disabled' : ''}>⬇️</button>
                                            <button type="button" class="danger icon-btn" style="padding:3px 8px; font-size:0.8rem;" onclick="removeItm(${dIdx}, ${iIdx}, event)">🗑️</button>
                                        </span>
                                    </summary>
                                    <div class="details-content">
                                        <label>時間（純文字 24 小時制）</label>
                                        <input type="text" placeholder="例：09:30 或 14:00-16:00" value="${escapeAttr(item.time || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].time=this.value">
                                        <label>標題</label>
                                        <input type="text" value="${escapeAttr(item.title || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].title=this.value">
                                        <label>簡述</label>
                                        <input type="text" value="${escapeAttr(item.desc || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].desc=this.value">
                                        <label>交通方式</label>
                                        <input type="text" value="${escapeAttr(item.transport || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].transport=this.value">
                                        <label>Google 地圖連結（留白將自動搜尋 Google Maps）</label>
                                        <input type="text" placeholder="https://maps.app.goo.gl/..." value="${escapeAttr(item.mapUrl || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].mapUrl=this.value">
                                        <label>營業時間</label>
                                        <input type="text" placeholder="例：10:00-22:00" value="${escapeAttr(item.hours || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].hours=this.value">
                                        <label>必買</label>
                                        <input type="text" value="${escapeAttr(item.mustBuy || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].mustBuy=this.value">
                                        <label>推薦菜單／亮點</label>
                                        <input type="text" value="${escapeAttr(item.menu || '')}" oninput="appData.itinerary[${dIdx}].items[${iIdx}].menu=this.value">
                                        ${buildImageInputHtml('🎫 憑證（網址或上傳圖片）', item.voucher, 'itinerary', dIdx, 'voucher', iIdx)}
                                        ${buildImageInputHtml('📷 景點照片（網址或上傳圖片）', item.photo, 'itinerary', dIdx, 'photo', iIdx)}
                                        <label>備註</label>
                                        <textarea oninput="appData.itinerary[${dIdx}].items[${iIdx}].notes=this.value">${escapeHtml(item.notes || '')}</textarea>
                                    </div>
                                </details>`).join('')}
                        </div>
                        <button type="button" class="outline full-width" onclick="addItm(${dIdx})">➕ 新增當日行程項目</button>
                    </div>`;
            } else {
                document.getElementById('itinerary-form-container').innerHTML = '<div class="card" style="text-align:center; color:#888;">請先點下方「➕ 新增一天」</div>';
            }
        },

        // 5. 票券（成人/兒童獨立價格 + QR Code 上傳 + 景點照片多張上傳 + 純文字 24 小時制時間 + 上下排序）
        tickets: () => {
            const list = appData.tickets || [];
            document.getElementById('view-tickets').innerHTML = list.length
                ? list.map(t => `
                    <div class="ticket-card">
                        <div class="ticket-header">
                            <div class="ticket-title">🎫 ${escapeHtml(t.name || '未命名票券')}</div>
                            <div style="font-size:0.88rem; color:#666; text-align:right; flex-shrink:0;">${escapeHtml(t.date || '')} ${escapeHtml(t.time || '')}</div>
                        </div>
                        <div class="ticket-info-row">
                            <span class="ticket-info-label">價格：</span>
                            <div class="ticket-info-value">
                                <span class="ticket-price-tag">成人：${escapeHtml(t.priceAdult || '-')}</span>
                                <span class="ticket-price-tag" style="background:#E0F2F1; color:#00695C;">兒童：${escapeHtml(t.priceChild || '-')}</span>
                            </div>
                        </div>
                        <div class="ticket-info-row"><span class="ticket-info-label">地點：</span><div class="ticket-info-value">${formatContent(t.location || '-')}</div></div>
                        <div class="ticket-info-row"><span class="ticket-info-label">備註：</span><div class="ticket-info-value">${formatContent(t.notes || '-')}</div></div>
                        ${t.image ? `<div style="margin-top:10px; border-top:1px dashed #ccc; padding-top:10px;"><b>📱 QR Code / 憑證：</b><br>${formatContent(t.image)}</div>` : ''}
                        ${t.spotPhoto ? `<div style="margin-top:10px; border-top:1px dashed #ccc; padding-top:10px;"><b>📷 景點照片：</b><br>${formatContent(t.spotPhoto)}</div>` : ''}
                    </div>`).join('')
                : '<div style="text-align:center; padding:24px; color:#888;">尚無票券資料</div>';

            document.getElementById('tickets-form').innerHTML = list.map((t, i) => `
                <div class="edit-group">
                    <div class="edit-group-header">
                        <h4 style="margin:0; color:var(--primary-color);">🎫 票券 ${i + 1}</h4>
                        <div class="edit-group-actions">
                            <button type="button" class="sort-btn" onclick="moveArr('tickets', ${i}, -1)" ${i === 0 ? 'disabled' : ''}>⬆️</button>
                            <button type="button" class="sort-btn" onclick="moveArr('tickets', ${i}, 1)" ${i === list.length - 1 ? 'disabled' : ''}>⬇️</button>
                            <button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeArr('tickets', ${i})">🗑️</button>
                        </div>
                    </div>
                    <label>票券名稱</label>
                    <input type="text" value="${escapeAttr(t.name || '')}" oninput="appData.tickets[${i}].name=this.value">
                    <label>日期</label>
                    <input type="text" placeholder="2027-03-07" value="${escapeAttr(t.date || '')}" oninput="appData.tickets[${i}].date=this.value">
                    <label>時間（純文字 24 小時制）</label>
                    <input type="text" placeholder="例：10:00 或 14:30" value="${escapeAttr(t.time || '')}" oninput="appData.tickets[${i}].time=this.value">
                    <label>成人價格</label>
                    <input type="text" placeholder="例：${escapeAttr((appData.settings && appData.settings.currencySymbol) || '฿')}500" value="${escapeAttr(t.priceAdult || '')}" oninput="appData.tickets[${i}].priceAdult=this.value">
                    <label>兒童價格</label>
                    <input type="text" placeholder="例：${escapeAttr((appData.settings && appData.settings.currencySymbol) || '฿')}300" value="${escapeAttr(t.priceChild || '')}" oninput="appData.tickets[${i}].priceChild=this.value">
                    <label>地點</label>
                    <input type="text" value="${escapeAttr(t.location || '')}" oninput="appData.tickets[${i}].location=this.value">
                    ${buildImageInputHtml('📱 QR Code / 憑證圖片上傳', t.image, 'tickets', i, 'image')}
                    ${buildImageInputHtml('📷 景點照片（網址或一次多張上傳）', t.spotPhoto, 'tickets', i, 'spotPhoto')}
                    <label>備註</label>
                    <textarea oninput="appData.tickets[${i}].notes=this.value">${escapeHtml(t.notes || '')}</textarea>
                </div>`).join('');
        },

        // 7. 泰文常用語（內建分類句庫 + 強化語音朗讀 0.85 + 自訂增刪與分類內上下排序）
        phrases: () => {
            const cats = ['全部', ...Array.from(new Set(appData.phrases.map(p => getCategoryLabel(p.category || '日常'))))];
            if (!cats.includes(currentPhraseCategory)) currentPhraseCategory = '全部';

            document.getElementById('phrases-tabs').innerHTML = cats.map(c => `
                <div class="date-tab ${c === currentPhraseCategory ? 'active' : ''}" data-cat="${escapeAttr(c)}" onclick="switchPhraseCategory(this.dataset.cat)">${escapeHtml(c)}</div>
            `).join('');

            const filtered = appData.phrases
                .map((p, idx) => ({ p, idx }))
                .filter(x => currentPhraseCategory === '全部' || getCategoryLabel(x.p.category || '日常') === currentPhraseCategory);

            document.getElementById('view-phrases').innerHTML = filtered.length
                ? filtered.map(({ p }) => `
                    <div class="phrase-card">
                        <div style="flex:1;">
                            <div class="shopping-cat">${escapeHtml(p.category || '日常')}</div>
                            <div style="font-weight:bold; font-size:1rem;">${escapeHtml(p.zh)}</div>
                            <div class="phrase-th">${escapeHtml(p.th)}</div>
                            ${p.pron ? `<div class="phrase-pron">${escapeHtml(p.pron)}</div>` : ''}
                        </div>
                        <button type="button" class="icon-btn outline speak-btn" data-text="${escapeAttr(p.th || p.pron)}" onclick="speakTarget(null, this.dataset.text)">🔊</button>
                    </div>`).join('')
                : '<div style="text-align:center; padding:20px; color:#888;">此分類尚無句型</div>';

            document.getElementById('phrases-form').innerHTML = filtered.map(({ p, idx }, fPos) => `
                <div class="edit-group">
                    <div class="edit-group-header">
                        <span class="shopping-cat" style="margin:0;">${escapeHtml(p.category || '日常')}</span>
                        <div class="edit-group-actions">
                            <button type="button" class="sort-btn" onclick="moveFilteredItem('phrases', currentPhraseCategory, ${idx}, -1)" ${fPos === 0 ? 'disabled' : ''}>⬆️</button>
                            <button type="button" class="sort-btn" onclick="moveFilteredItem('phrases', currentPhraseCategory, ${idx}, 1)" ${fPos === filtered.length - 1 ? 'disabled' : ''}>⬇️</button>
                            <button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeArr('phrases', ${idx})">🗑️</button>
                        </div>
                    </div>
                    <label>分類</label>
                    <input type="text" placeholder="例：打招呼、餐飲、購物、交通、緊急、日常" value="${escapeAttr(p.category || '')}" oninput="appData.phrases[${idx}].category=this.value">
                    <label>中文</label>
                    <input type="text" placeholder="中文意思" value="${escapeAttr(p.zh || '')}" oninput="appData.phrases[${idx}].zh=this.value">
                    <label>${escapeHtml((appData.settings && appData.settings.targetLangName) || '泰文')}原文（語音朗讀用）</label>
                    <input type="text" placeholder="輸入當地語言原文（語音朗讀用）" value="${escapeAttr(p.th || '')}" oninput="appData.phrases[${idx}].th=this.value">
                    <label>拼音／發音提示（選填）</label>
                    <input type="text" placeholder="例：Sawasdee krub" value="${escapeAttr(p.pron || '')}" oninput="appData.phrases[${idx}].pron=this.value">
                </div>`).join('');
        },

        // 8. 必買（頂部動態分類分頁＋實體橫向滾軸、調整分類順序、藍色標籤、商品照、打勾劃線、分類內排序）
        shopping: () => {
            syncCategoriesFromItems(appData);
            const cats = ['全部', ...appData.shoppingCategories];
            if (!cats.includes(currentShoppingCategory)) currentShoppingCategory = '全部';

            document.getElementById('shopping-tabs').innerHTML = cats.map(c => `
                <div class="date-tab ${c === currentShoppingCategory ? 'active' : ''}" data-cat="${escapeAttr(c)}" onclick="switchShoppingCategory(this.dataset.cat)">${escapeHtml(c)}</div>
            `).join('');

            const filtered = appData.shopping
                .map((s, idx) => ({ s, idx }))
                .filter(x => currentShoppingCategory === '全部' || getCategoryLabel(x.s.category) === currentShoppingCategory);

            document.getElementById('view-shopping').innerHTML = filtered.length
                ? filtered.map(({ s, idx }) => `
                    <div class="shopping-item ${s.done ? 'checked' : ''}">
                        <div class="check-circle" onclick="toggleShopCheck(${idx})">${s.done ? '✔' : ''}</div>
                        <div style="flex-grow:1; min-width:0;">
                            <div class="shopping-cat">${escapeHtml(getCategoryLabel(s.category))}</div>
                            <div style="font-size:1.02rem;">
                                <b>${escapeHtml(s.item || '未命名商品')}</b>
                                ${s.location ? `<span style="font-size:0.8rem; background:#f0f4f8; color:#546E7A; padding:2px 8px; border-radius:8px; margin-left:6px;">📍 ${escapeHtml(s.location)}</span>` : ''}
                            </div>
                            ${s.link ? `<div style="margin-top:5px;"><a href="${escapeAttr(s.link)}" target="_blank" rel="noopener" class="auto-link">🔗 參考連結</a></div>` : ''}
                            ${s.image ? `<div style="margin-top:6px;">${formatContent(s.image)}</div>` : ''}
                            ${s.notes ? `<div style="font-size:0.86rem; color:#666; margin-top:4px;">📝 ${formatContent(s.notes)}</div>` : ''}
                        </div>
                        <div style="font-weight:bold; color:var(--primary-color); white-space:nowrap; font-size:1rem;">${s.price ? `${escapeHtml((appData.settings && appData.settings.currencySymbol) || '฿')}${escapeHtml(s.price)}` : ''}</div>
                    </div>`).join('')
                : '<div style="text-align:center; padding:24px; color:#888;">此分類尚無必買商品</div>';

            // 必買分類順序調整面板
            document.getElementById('shopping-cat-order-box').innerHTML = `
                <details class="order-manager-box">
                    <summary>🔀 調整必買分類順序（共 ${appData.shoppingCategories.length} 個分類，點擊展開） <span>▾</span></summary>
                    <div style="margin-top:6px;">
                        ${appData.shoppingCategories.map((c, cIdx) => `
                            <div class="order-row ${c === currentShoppingCategory ? 'current-highlight' : ''}">
                                <div class="order-row-title" data-cat="${escapeAttr(c)}" onclick="switchShoppingCategory(this.dataset.cat)" style="cursor:pointer;">
                                    <span class="shopping-cat" style="margin:0;">${escapeHtml(c)}</span>
                                </div>
                                <div class="edit-group-actions">
                                    <button type="button" class="sort-btn" onclick="moveCategory('shopping', ${cIdx}, -1)" ${cIdx === 0 ? 'disabled' : ''}>⬆️</button>
                                    <button type="button" class="sort-btn" onclick="moveCategory('shopping', ${cIdx}, 1)" ${cIdx === appData.shoppingCategories.length - 1 ? 'disabled' : ''}>⬇️</button>
                                </div>
                            </div>`).join('')}
                        <button type="button" class="outline full-width" style="margin-top:10px; padding:7px 12px; font-size:0.85rem; animation:none;" onclick="addNewCategory('shopping')">➕ 新增必買分類</button>
                    </div>
                </details>
            `;

            document.getElementById('shopping-form').innerHTML = filtered.map(({ s, idx }, fPos) => `
                <div class="edit-group">
                    <div class="edit-group-header">
                        <span class="shopping-cat" style="margin:0;">${escapeHtml(getCategoryLabel(s.category))}</span>
                        <div class="edit-group-actions">
                            <button type="button" class="sort-btn" onclick="moveFilteredItem('shopping', currentShoppingCategory, ${idx}, -1)" ${fPos === 0 ? 'disabled' : ''}>⬆️</button>
                            <button type="button" class="sort-btn" onclick="moveFilteredItem('shopping', currentShoppingCategory, ${idx}, 1)" ${fPos === filtered.length - 1 ? 'disabled' : ''}>⬇️</button>
                            <button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeArr('shopping', ${idx})">🗑️</button>
                        </div>
                    </div>
                    <label>分類（輸入新名稱會自動建立頂部分頁）</label>
                    <input type="text" list="shopping-cat-datalist" placeholder="例：飲料零食、藥妝好物、伴手禮" value="${escapeAttr(s.category || '')}" oninput="appData.shopping[${idx}].category=this.value">
                    <label>商品名稱</label>
                    <input type="text" placeholder="商品名稱" value="${escapeAttr(s.item || '')}" oninput="appData.shopping[${idx}].item=this.value">
                    <label>預估價格 (${escapeHtml((appData.settings && appData.settings.currencySymbol) || '฿')})</label>
                    <input type="text" placeholder="例：140" value="${escapeAttr(s.price || '')}" oninput="appData.shopping[${idx}].price=this.value">
                    <label>購買地點</label>
                    <input type="text" placeholder="例：Big C / 7-11" value="${escapeAttr(s.location || '')}" oninput="appData.shopping[${idx}].location=this.value">
                    <label>參考連結</label>
                    <input type="text" placeholder="https://..." value="${escapeAttr(s.link || '')}" oninput="appData.shopping[${idx}].link=this.value">
                    <label>備註</label>
                    <input type="text" placeholder="口味、規格、幫誰買..." value="${escapeAttr(s.notes || '')}" oninput="appData.shopping[${idx}].notes=this.value">
                    ${buildImageInputHtml('📷 防買錯商品照（網址或上傳圖片）', s.image, 'shopping', idx, 'image')}
                </div>`).join('') + `<datalist id="shopping-cat-datalist">${appData.shoppingCategories.map(c => `<option value="${escapeAttr(c)}"></option>`).join('')}</datalist>`;
        },

        // 9. 筆記（合併置頂按鈕、日期／標題置頂第一欄、單則獨立編輯儲存、新增筆記與寫筆記分離）
        notes: () => {
            syncCategoriesFromItems(appData);
            const cats = ['全部', ...appData.noteCategories];
            if (!cats.includes(currentNoteCategory)) currentNoteCategory = '全部';

            document.getElementById('notes-tabs').innerHTML = cats.map(c => `
                <div class="date-tab ${c === currentNoteCategory ? 'active' : ''}" data-cat="${escapeAttr(c)}" onclick="switchNoteCategory(this.dataset.cat)">${escapeHtml(c)}</div>
            `).join('');

            const q = safeStr(currentNoteSearchQuery).trim().toLowerCase();
            const filtered = appData.notes
                .map((n, idx) => ({ n, idx }))
                .filter(({ n }) => {
                    if (currentNoteCategory !== '全部' && getCategoryLabel(n.category) !== currentNoteCategory) return false;
                    if (currentNoteQuickFilter === 'pinned' && !n.pinned) return false;
                    if (currentNoteQuickFilter === 'todo') {
                        const cl = Array.isArray(n.checklist) ? n.checklist : [];
                        if (!cl.some(item => !item.done)) return false;
                    }
                    if (currentNoteQuickFilter === 'photo' && !n.photo) return false;
                    if (q) {
                        const hay = [
                            n.category, n.date, n.content, n.location, n.tags,
                            ...(Array.isArray(n.checklist) ? n.checklist.map(c => c.text) : [])
                        ].map(x => safeStr(x).toLowerCase()).join(' ');
                        if (!hay.includes(q)) return false;
                    }
                    return true;
                });

            // 檢視模式：置頂筆記自動排在最上方（維持各自相對順序）
            const viewSorted = [
                ...filtered.filter(x => x.n.pinned),
                ...filtered.filter(x => !x.n.pinned)
            ];

            const region = (appData.settings && appData.settings.mapSearchRegion) || 'Thailand';
            const buildNoteMapBtn = (n) => {
                if (n.mapUrl && n.mapUrl.trim()) {
                    return `<a class="map-pill-btn" href="${escapeAttr(n.mapUrl.trim())}" target="_blank" rel="noopener">📍 開啟指定地圖</a>`;
                }
                if (n.location && n.location.trim()) {
                    return `<a class="map-pill-btn search-mode" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(n.location.trim() + ' ' + region)}" target="_blank" rel="noopener">🔍 搜尋地點地圖</a>`;
                }
                return '';
            };

            const noteBorderMap = {
                '#FFF9C4': '#FFE082',
                '#E8F5E9': '#A5D6A7',
                '#E1F5FE': '#81D4FA',
                '#FCE4EC': '#F48FB1',
                '#FFFFFF': '#CFD8DC'
            };

            const toolbarHtml = `
                <div class="notes-toolbar-box">
                    <div class="notes-search-row">
                        <input type="text" id="notes-search-input" placeholder="🔍 搜尋標題、內容、地點、標籤或待辦..." value="${escapeAttr(currentNoteSearchQuery)}" oninput="setNoteSearchQuery(this.value)">
                        ${currentNoteSearchQuery ? `<button type="button" class="sort-btn" onclick="setNoteSearchQuery('')">✕</button>` : ''}
                    </div>
                    <div class="notes-filter-chips">
                        <button type="button" class="note-filter-chip ${currentNoteQuickFilter === 'all' ? 'active' : ''}" onclick="setNoteQuickFilter('all')">全部 (${appData.notes.length})</button>
                        <button type="button" class="note-filter-chip ${currentNoteQuickFilter === 'pinned' ? 'active' : ''}" onclick="setNoteQuickFilter('pinned')">📌 置頂</button>
                        <button type="button" class="note-filter-chip ${currentNoteQuickFilter === 'todo' ? 'active' : ''}" onclick="setNoteQuickFilter('todo')">☑️ 未完成待辦</button>
                        <button type="button" class="note-filter-chip ${currentNoteQuickFilter === 'photo' ? 'active' : ''}" onclick="setNoteQuickFilter('photo')">📷 有照片</button>
                    </div>
                    <details style="margin:8px 0 0 0; border-color:rgba(var(--primary-rgb), 0.25);">
                        <summary style="padding:7px 10px; font-size:0.8rem; color:var(--primary-dark);">✨ 快速套用旅行筆記範本（一鍵建立） <span>▾</span></summary>
                        <div class="details-content" style="padding:8px;">
                            <div class="note-template-bar" style="margin:0;">
                                <button type="button" class="note-tpl-btn" onclick="addNoteFromTemplate('packing')">🧳 親子行前檢查表</button>
                                <button type="button" class="note-tpl-btn" onclick="addNoteFromTemplate('transport')">🚕 交通與包車備忘</button>
                                <button type="button" class="note-tpl-btn" onclick="addNoteFromTemplate('food')">🍜 口袋美食餐廳</button>
                                <button type="button" class="note-tpl-btn" onclick="addNoteFromTemplate('medical')">💊 隨身常備藥品</button>
                            </div>
                        </div>
                    </details>
                </div>
            `;

            const cardsHtml = viewSorted.length
                ? viewSorted.map(({ n, idx }) => {
                    const bgCol = n.color || '#FFF9C4';
                    const bdCol = noteBorderMap[bgCol] || '#FFE082';
                    const tagList = safeStr(n.tags).split(/[,，、#\s]+/).map(t => t.trim()).filter(Boolean);
                    const cl = Array.isArray(n.checklist) ? n.checklist : [];
                    const doneCnt = cl.filter(c => c.done).length;
                    const mapBtnHtml = buildNoteMapBtn(n);

                    return `
                        <div class="card" style="background:${escapeAttr(bgCol)}; border-color:${escapeAttr(bdCol)}; margin-bottom:14px; padding:16px;">
                            <div class="note-card-header">
                                <div class="note-card-badges">
                                    <span class="shopping-cat" style="margin:0;">${escapeHtml(getCategoryLabel(n.category))}</span>
                                </div>
                                <div class="note-card-tools">
                                    <button type="button" class="${n.pinned ? 'is-pinned' : ''}" onclick="toggleNotePin(${idx})" title="${n.pinned ? '點擊取消置頂' : '點擊置頂此筆記'}">${n.pinned ? '📌 已置頂' : '📍 置頂'}</button>
                                    <button type="button" onclick="editSingleNote(${idx})" title="僅編輯此則筆記">✏️ 編輯</button>
                                    <button type="button" onclick="copySingleNote(${idx})" title="複製筆記文字">📋 複製</button>
                                </div>
                            </div>
                            <div style="font-weight:bold; color:#4E342E; font-size:1.05rem; margin-bottom:6px;">📝 ${escapeHtml(n.date || '備忘筆記')}</div>
                            ${n.location ? `<div style="font-size:0.86rem; color:#455A64; margin-bottom:6px;">📍 <b>地點：</b>${escapeHtml(n.location)}</div>` : ''}
                            ${n.content ? `<div style="white-space:pre-wrap; line-height:1.62;">${formatContent(n.content)}</div>` : ''}
                            ${cl.length ? `
                                <div class="note-checklist-box">
                                    <div class="note-checklist-head">
                                        <span>☑️ 待辦檢查清單</span>
                                        <span>已完成 ${doneCnt} / ${cl.length} 項</span>
                                    </div>
                                    ${cl.map((item, cIdx) => `
                                        <div class="note-check-row ${item.done ? 'done' : ''}" onclick="toggleNoteChecklistItem(${idx}, ${cIdx})">
                                            <span class="note-mini-box">${item.done ? '✓' : ''}</span>
                                            <span class="note-check-text">${escapeHtml(item.text || '未命名項目')}</span>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : ''}
                            ${tagList.length ? `
                                <div class="note-tags-row">
                                    ${tagList.map(tg => `<span class="note-tag-pill">#${escapeHtml(tg)}</span>`).join('')}
                                </div>
                            ` : ''}
                            ${(mapBtnHtml || n.link) ? `
                                <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:10px;">
                                    ${mapBtnHtml}
                                    ${n.link ? `<a href="${escapeAttr(n.link)}" target="_blank" rel="noopener" class="auto-link">🔗 開啟相關連結</a>` : ''}
                                </div>
                            ` : ''}
                            ${n.photo ? `<div style="margin-top:8px;">${formatContent(n.photo)}</div>` : ''}
                        </div>`;
                }).join('')
                : '<div style="text-align:center; padding:24px; color:#888;">找不到符合條件的筆記，試試清除篩選或點上方「➕ 新增筆記」！</div>';

            document.getElementById('view-notes').innerHTML = toolbarHtml + cardsHtml;

            const noteColorOptions = [
                { hex: '#FFF9C4', name: '奶油黃' },
                { hex: '#E8F5E9', name: '薄荷綠' },
                { hex: '#E1F5FE', name: '晴空藍' },
                { hex: '#FCE4EC', name: '櫻花粉' },
                { hex: '#FFFFFF', name: '純白紙' }
            ];
            const quickTagOptions = ['必帶', '親子友善', '美食口袋', '交通預約', '雨天備案', '退稅購物'];

            const buildSingleNoteFormCard = (n, idx, options) => {
                const curColor = n.color || '#FFF9C4';
                const cl = Array.isArray(n.checklist) ? n.checklist : [];
                const isSingle = Boolean(options && options.isSingle);
                const fPos = options ? options.fPos : 0;
                const totalFiltered = options ? options.totalFiltered : 1;

                return `
                <div class="edit-group">
                    <div class="edit-group-header">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                            <span class="shopping-cat" style="margin:0;">${escapeHtml(getCategoryLabel(n.category))}</span>
                        </div>
                        <div class="edit-group-actions">
                            <button type="button" class="sort-btn" style="${n.pinned ? 'background:#FFE082; color:#5D4037; border-color:#FFB300; font-weight:bold;' : ''}" onclick="appData.notes[${idx}].pinned=!appData.notes[${idx}].pinned; renderView('notes');">${n.pinned ? '📌 已置頂' : '📍 置頂'}</button>
                            ${!isSingle ? `<button type="button" class="sort-btn" onclick="moveFilteredItem('notes', currentNoteCategory, ${idx}, -1)" ${fPos === 0 ? 'disabled' : ''}>⬆️</button>` : ''}
                            ${!isSingle ? `<button type="button" class="sort-btn" onclick="moveFilteredItem('notes', currentNoteCategory, ${idx}, 1)" ${fPos === totalFiltered - 1 ? 'disabled' : ''}>⬇️</button>` : ''}
                            ${!editingNoteIsNew ? `<button type="button" class="danger icon-btn" style="padding:4px 10px; font-size:0.85rem;" onclick="removeSingleNote(${idx})">🗑️</button>` : ''}
                        </div>
                    </div>

                    <label style="margin-top:2px;">📅 日期／標題</label>
                    <input type="text" placeholder="例：2027-03-06 或 行前提醒" value="${escapeAttr(n.date || '')}" oninput="appData.notes[${idx}].date=this.value">

                    <label>📂 分類（輸入新名稱會自動建立頂部分頁）</label>
                    <input type="text" list="notes-cat-datalist" placeholder="例：行前提醒、芭堤雅筆記、曼谷筆記" value="${escapeAttr(n.category || '')}" oninput="appData.notes[${idx}].category=this.value">

                    <label>🎨 便條紙底色</label>
                    <div class="note-color-swatches">
                        ${noteColorOptions.map(opt => `
                            <button type="button" class="note-color-btn ${curColor === opt.hex ? 'active' : ''}" style="background:${opt.hex};" title="${opt.name}" onclick="appData.notes[${idx}].color='${opt.hex}'; renderView('notes');">${curColor === opt.hex ? '✓' : ''}</button>
                        `).join('')}
                    </div>

                    <label>📍 地點／店名（選填，可自動產生 Google 地圖按鈕）</label>
                    <input type="text" placeholder="例：ICONSIAM 或 Terminal 21" value="${escapeAttr(n.location || '')}" oninput="appData.notes[${idx}].location=this.value">
                    <label>🗺️ 指定 Google 地圖網址（選填）</label>
                    <input type="text" placeholder="貼上 Google Maps 分享連結..." value="${escapeAttr(n.mapUrl || '')}" oninput="appData.notes[${idx}].mapUrl=this.value">
                    <label>🏷️ 標籤（以逗號分隔，點下方可快速加入）</label>
                    <input type="text" placeholder="例：必帶, 親子友善, 美食口袋" value="${escapeAttr(n.tags || '')}" oninput="appData.notes[${idx}].tags=this.value">
                    <div style="display:flex; flex-wrap:wrap; gap:5px; margin:-4px 0 10px 0;">
                        ${quickTagOptions.map(qt => `<button type="button" class="sort-btn" style="font-size:0.74rem;" onclick="appendNoteTag(${idx}, '${qt}')">+ #${qt}</button>`).join('')}
                    </div>

                    <label>📝 內容</label>
                    <textarea placeholder="輸入筆記內容..." oninput="appData.notes[${idx}].content=this.value">${escapeHtml(n.content || '')}</textarea>

                    <label>☑️ 內嵌待辦檢查清單（檢視模式下可直接打勾）</label>
                    <div style="background:#fff; border:1.5px solid #e0e7ef; border-radius:14px; padding:10px; margin:6px 0 12px 0;">
                        ${cl.map((item, cIdx) => `
                            <div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">
                                <input type="checkbox" ${item.done ? 'checked' : ''} onchange="appData.notes[${idx}].checklist[${cIdx}].done=this.checked">
                                <input type="text" style="margin:0; padding:7px 10px; font-size:0.88rem;" placeholder="待辦事項內容..." value="${escapeAttr(item.text || '')}" oninput="appData.notes[${idx}].checklist[${cIdx}].text=this.value">
                                <button type="button" class="danger icon-btn" style="padding:5px 9px; font-size:0.8rem;" onclick="removeNoteChecklistItem(${idx}, ${cIdx})">✕</button>
                            </div>
                        `).join('')}
                        <button type="button" class="outline" style="padding:6px 12px; font-size:0.82rem; margin-top:2px;" onclick="addNoteChecklistItem(${idx})">➕ 新增待辦項目</button>
                    </div>

                    <label>🔗 相關連結（選填）</label>
                    <input type="text" placeholder="https://..." value="${escapeAttr(n.link || '')}" oninput="appData.notes[${idx}].link=this.value">
                    ${buildImageInputHtml('📷 筆記照片（網址或一次多張上傳）', n.photo, 'notes', idx, 'photo')}

                    ${isSingle ? `
                        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
                            <button type="button" class="dev-btn" style="flex:1; min-width:140px; padding:11px 14px;" onclick="saveSingleNote(${idx})">💾 ${editingNoteIsNew ? '儲存新增筆記' : '儲存此則筆記'}</button>
                            <button type="button" class="outline" style="flex:1; min-width:110px; padding:11px 14px;" onclick="cancelSingleNoteEdit()">✖️ 取消</button>
                        </div>
                    ` : `
                        <button type="button" class="dev-btn full-width" style="margin-top:8px; animation:none; padding:9px 14px; font-size:0.88rem;" onclick="saveSingleNoteInList(${idx})">💾 獨立儲存此則筆記</button>
                    `}
                </div>`;
            };

            const catOrderBox = document.getElementById('notes-cat-order-box');
            const bulkActionsBox = document.getElementById('notes-bulk-actions');
            const datalistHtml = `<datalist id="notes-cat-datalist">${appData.noteCategories.map(c => `<option value="${escapeAttr(c)}"></option>`).join('')}</datalist>`;

            // 模式 A：單則筆記編輯 / 新增筆記（只顯示點選的那則筆記，獨立儲存、不影響其他筆記）
            if (editingNoteIndex !== null && appData.notes[editingNoteIndex]) {
                if (catOrderBox) catOrderBox.style.display = 'none';
                if (bulkActionsBox) bulkActionsBox.style.display = 'none';
                const targetNote = appData.notes[editingNoteIndex];
                const bannerHtml = `
                    <div class="single-note-banner">
                        <span>${editingNoteIsNew ? '➕ 正在新增一則新筆記（儲存後不影響其他筆記）' : `✏️ 正在獨立編輯筆記（${escapeHtml(targetNote.date || '備忘筆記')}）`}</span>
                    </div>
                `;
                document.getElementById('notes-form').innerHTML = bannerHtml + buildSingleNoteFormCard(targetNote, editingNoteIndex, { isSingle: true }) + datalistHtml;
                return;
            }

            // 模式 B：「✏️ 寫筆記」全部管理與分類順序調整模式
            if (catOrderBox) {
                catOrderBox.style.display = 'block';
                catOrderBox.innerHTML = `
                    <details class="order-manager-box">
                        <summary>🔀 調整筆記分類順序（共 ${appData.noteCategories.length} 個分類，點擊展開） <span>▾</span></summary>
                        <div style="margin-top:6px;">
                            ${appData.noteCategories.map((c, cIdx) => `
                                <div class="order-row ${c === currentNoteCategory ? 'current-highlight' : ''}">
                                    <div class="order-row-title" data-cat="${escapeAttr(c)}" onclick="switchNoteCategory(this.dataset.cat)" style="cursor:pointer;">
                                        <span class="shopping-cat" style="margin:0;">${escapeHtml(c)}</span>
                                    </div>
                                    <div class="edit-group-actions">
                                        <button type="button" class="sort-btn" onclick="moveCategory('notes', ${cIdx}, -1)" ${cIdx === 0 ? 'disabled' : ''}>⬆️</button>
                                        <button type="button" class="sort-btn" onclick="moveCategory('notes', ${cIdx}, 1)" ${cIdx === appData.noteCategories.length - 1 ? 'disabled' : ''}>⬇️</button>
                                    </div>
                                </div>`).join('')}
                            <button type="button" class="outline full-width" style="margin-top:10px; padding:7px 12px; font-size:0.85rem; animation:none;" onclick="addNewCategory('notes')">➕ 新增筆記分類</button>
                        </div>
                    </details>
                `;
            }
            if (bulkActionsBox) bulkActionsBox.style.display = filtered.length ? 'block' : 'none';

            document.getElementById('notes-form').innerHTML = (filtered.length
                ? filtered.map(({ n, idx }, fPos) => buildSingleNoteFormCard(n, idx, { isSingle: false, fPos, totalFiltered: filtered.length })).join('')
                : '<div style="text-align:center; padding:24px; color:#888;">此分類尚無筆記，可點上方「➕ 新增筆記」建立！</div>') + datalistHtml;
        },

        emergency: () => {
            renderEmergencyView();
        },

        currency: () => {
            renderCurrencyPage(true);
            const cur = ensureCurrencyState();
            if (navigator.onLine !== false && (!cur.updatedAt || (Date.now() - cur.updatedAt > 43200000))) {
                fetchLiveExchangeRates(false);
            }
        },

        trips: () => {
            renderTripsPage();
        },

        settings: () => {
            switchSettingsTab(currentSettingsTab);
            renderCountrySwitcherUI();
            updatePwaInstallUI();
            refreshOfflineCacheStatus();
            runPwaConflictDiagnostics(false);
            updateSettingsHeroPills();
        }
    };


    // --- 💱 匯率換算引擎（即時抓匯率＋離線保存＋自訂匯率＋算式支援） ---
    function ensureCurrencyState() {
        if (!appData.currency || typeof appData.currency !== 'object') {
            appData.currency = clone(defaultCurrencyState);
        }
        if (!CURRENCY_META[appData.currency.activeCode]) {
            const cp = getActiveCountryPreset();
            appData.currency.activeCode = (cp && cp.currencyCode && CURRENCY_META[cp.currencyCode]) ? cp.currencyCode : 'THB';
        }
        if (!appData.currency.rates || typeof appData.currency.rates !== 'object') {
            appData.currency.rates = clone(defaultCurrencyState.rates);
        }
        if (!appData.currency.customRates || typeof appData.currency.customRates !== 'object') {
            appData.currency.customRates = {};
        }
        return appData.currency;
    }

    function getEffectiveFxRate(code) {
        const cur = ensureCurrencyState();
        const custom = Number(cur.customRates && cur.customRates[code]);
        if (!isNaN(custom) && custom > 0) return custom;
        const live = Number(cur.rates && cur.rates[code]);
        if (!isNaN(live) && live > 0) return live;
        return (CURRENCY_META[code] && CURRENCY_META[code].defaultRate) || 1;
    }

    function isUsingCustomFxRate(code) {
        const cur = ensureCurrencyState();
        const custom = Number(cur.customRates && cur.customRates[code]);
        return !isNaN(custom) && custom > 0;
    }

    function evaluateAmountExpr(rawStr) {
        let s = safeStr(rawStr).trim()
            .replace(/,/g, '')
            .replace(/×/g, '*')
            .replace(/÷/g, '/')
            .replace(/＋/g, '+')
            .replace(/－/g, '-');
        if (!s) return null;
        if (/^[0-9]+(\.[0-9]*)?$/.test(s)) {
            const n = parseFloat(s);
            return isNaN(n) ? null : n;
        }
        if (/^[0-9.+\-*/()\s]+$/.test(s)) {
            try {
                const val = Function('"use strict"; return (' + s + ');')();
                if (typeof val === 'number' && isFinite(val) && val >= 0) return val;
            } catch (e) {}
        }
        return null;
    }

    function formatFxNumber(val, maxDec) {
        if (val === null || val === undefined || isNaN(val)) return '';
        const dec = maxDec !== undefined ? maxDec : (val >= 100 ? 0 : (val >= 10 ? 1 : 2));
        return Number(val.toFixed(dec)).toLocaleString('en-US', { maximumFractionDigits: dec });
    }

    function selectFxCurrency(code) {
        if (!CURRENCY_META[code]) return;
        const cur = ensureCurrencyState();
        cur.activeCode = code;
        saveToLocal();
        renderCurrencyPage(true);
    }

    function clearCurrencyInputs() {
        const fEl = document.getElementById('fx-foreign-input');
        const tEl = document.getElementById('fx-twd-input');
        if (fEl) fEl.value = '';
        if (tEl) tEl.value = '';
        const hint = document.getElementById('fx-calc-hint');
        if (hint) hint.textContent = '雙向即時換算';
    }

    function setForeignQuickAmount(amt) {
        const fEl = document.getElementById('fx-foreign-input');
        if (!fEl) return;
        fEl.value = String(amt);
        onForeignAmountInput(fEl.value);
    }

    function onForeignAmountInput(rawVal) {
        const cur = ensureCurrencyState();
        const rate = getEffectiveFxRate(cur.activeCode);
        const tEl = document.getElementById('fx-twd-input');
        const hint = document.getElementById('fx-calc-hint');
        const val = evaluateAmountExpr(rawVal);
        if (val === null) {
            if (tEl) tEl.value = '';
            if (hint) hint.textContent = '雙向即時換算';
            return;
        }
        const twd = val * rate;
        if (tEl) tEl.value = twd >= 100 ? String(Math.round(twd)) : Number(twd.toFixed(1)).toString();
        if (hint) {
            const isExpr = /[+\-*/×÷＋－]/.test(safeStr(rawVal));
            const meta = CURRENCY_META[cur.activeCode];
            hint.textContent = isExpr ? `算式小計：${meta.symbol}${formatFxNumber(val, 2)}` : '雙向即時換算';
        }
    }

    function onTwdAmountInput(rawVal) {
        const cur = ensureCurrencyState();
        const rate = getEffectiveFxRate(cur.activeCode);
        const fEl = document.getElementById('fx-foreign-input');
        const hint = document.getElementById('fx-calc-hint');
        const val = evaluateAmountExpr(rawVal);
        if (val === null || !rate) {
            if (fEl) fEl.value = '';
            if (hint) hint.textContent = '雙向即時換算';
            return;
        }
        const foreign = val / rate;
        if (fEl) fEl.value = foreign >= 100 ? String(Math.round(foreign)) : Number(foreign.toFixed(2)).toString();
        if (hint) hint.textContent = '已由台幣反推外幣';
    }

    function saveCustomFxRate(rawVal) {
        const cur = ensureCurrencyState();
        const num = parseFloat(rawVal);
        if (isNaN(num) || num <= 0) {
            renderCurrencyPage(false);
            showToast('⚠️ 請輸入大於 0 的有效匯率數字');
            return;
        }
        cur.customRates[cur.activeCode] = Number(num.toFixed(6));
        if (saveToLocal()) {
            renderCurrencyPage(false);
            const fEl = document.getElementById('fx-foreign-input');
            if (fEl && fEl.value.trim()) onForeignAmountInput(fEl.value);
            showToast(`✅ 已套用自訂匯率：1 ${cur.activeCode} = ${num} TWD`);
        }
    }

    function resetCurrentFxRate() {
        const cur = ensureCurrencyState();
        if (cur.customRates && Object.prototype.hasOwnProperty.call(cur.customRates, cur.activeCode)) {
            delete cur.customRates[cur.activeCode];
        }
        if (saveToLocal()) {
            renderCurrencyPage(false);
            const fEl = document.getElementById('fx-foreign-input');
            if (fEl && fEl.value.trim()) onForeignAmountInput(fEl.value);
            showToast(`↩️ 已恢復 ${cur.activeCode} 系統／即時匯率`);
        }
    }

    async function fetchLiveExchangeRates(manualTrigger) {
        const cur = ensureCurrencyState();
        if (navigator.onLine === false) {
            if (manualTrigger) showToast('✈️ 目前為離線模式，持續使用已保存匯率換算');
            return;
        }
        const btn = document.getElementById('btn-fx-refresh');
        if (manualTrigger && btn) {
            btn.disabled = true;
            btn.textContent = '⏳ 更新匯率中...';
        }

        let updatedCount = 0;
        const applyFromTwdMap = (twdToMap) => {
            if (!twdToMap || typeof twdToMap !== 'object') return 0;
            let cnt = 0;
            CURRENCY_ORDER.forEach(code => {
                const v = Number(twdToMap[code] || twdToMap[code.toLowerCase()]);
                if (!isNaN(v) && v > 0) {
                    cur.rates[code] = Number((1 / v).toFixed(6));
                    cnt += 1;
                }
            });
            return cnt;
        };

        try {
            const res = await fetch('https://open.er-api.com/v6/latest/TWD', { cache: 'no-store' });
            if (res && res.ok) {
                const data = await res.json();
                updatedCount = applyFromTwdMap(data && data.rates);
            }
        } catch (e) {}

        if (!updatedCount) {
            try {
                const res2 = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json', { cache: 'no-store' });
                if (res2 && res2.ok) {
                    const data2 = await res2.json();
                    updatedCount = applyFromTwdMap(data2 && data2.twd);
                }
            } catch (e) {}
        }

        if (btn) {
            btn.disabled = false;
            btn.textContent = '🔄 更新即時匯率';
        }

        if (updatedCount > 0) {
            cur.updatedAt = Date.now();
            cur.source = 'live';
            saveToLocal();
            renderCurrencyPage(false);
            const fEl = document.getElementById('fx-foreign-input');
            if (fEl && fEl.value.trim()) onForeignAmountInput(fEl.value);
            if (manualTrigger) showToast(`✅ 已更新 ${updatedCount} 種即時匯率並離線保存！`);
        } else if (manualTrigger) {
            showToast('⚠️ 無法取得即時匯率，目前維持已保存匯率（可手動輸入自訂匯率）');
        }
    }

    function renderCurrencyPage(recalcForeign) {
        const cur = ensureCurrencyState();
        const code = cur.activeCode;
        const meta = CURRENCY_META[code] || CURRENCY_META.THB;
        const rate = getEffectiveFxRate(code);
        const invRate = rate > 0 ? (1 / rate) : 0;
        const isCustom = isUsingCustomFxRate(code);

        const pillsEl = document.getElementById('fx-currency-pills');
        if (pillsEl) {
            pillsEl.innerHTML = CURRENCY_ORDER.map(c => {
                const m = CURRENCY_META[c];
                return `<button type="button" class="fx-pill ${c === code ? 'active' : ''}" onclick="selectFxCurrency('${c}')">${m.flag} ${escapeHtml(m.name)} (${c})</button>`;
            }).join('');
        }

        const labelEl = document.getElementById('fx-foreign-label');
        const symEl = document.getElementById('fx-foreign-symbol');
        const editCodeEl = document.getElementById('fx-edit-code');
        const rateInputEl = document.getElementById('fx-custom-rate-input');
        const rateDisplayEl = document.getElementById('fx-rate-display');
        const rateMetaEl = document.getElementById('fx-rate-meta');

        if (labelEl) labelEl.textContent = `${meta.flag} ${meta.name} (${meta.code})`;
        if (symEl) symEl.textContent = meta.symbol;
        if (editCodeEl) editCodeEl.textContent = meta.code;
        if (rateInputEl && document.activeElement !== rateInputEl) {
            rateInputEl.value = rate < 0.1 ? rate.toFixed(4) : rate.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
        }
        if (rateDisplayEl) {
            const rateStr = rate < 0.1 ? rate.toFixed(4) : rate.toFixed(3);
            const invStr = invRate >= 10 ? invRate.toFixed(2) : invRate.toFixed(4);
            rateDisplayEl.textContent = `1 ${meta.code} ≈ ${rateStr} TWD ｜ 1 TWD ≈ ${invStr} ${meta.code}`;
        }
        if (rateMetaEl) {
            const timeStr = formatFriendlyTime(cur.updatedAt);
            const sourceTag = isCustom
                ? '✏️ 目前使用「自訂匯率」（已離線保存）'
                : (cur.source === 'live' && timeStr
                    ? `🟢 即時匯率（更新時間：${timeStr}，離線可用）`
                    : '📌 內建離線參考匯率（連網可點右上角更新即時匯率）');
            rateMetaEl.textContent = sourceTag;
        }

        const chipsEl = document.getElementById('fx-quick-chips');
        if (chipsEl) {
            chipsEl.innerHTML = meta.quickAmounts.map(amt =>
                `<button type="button" class="fx-quick-chip" onclick="setForeignQuickAmount(${amt})">${escapeHtml(meta.symbol)}${amt.toLocaleString('en-US')}</button>`
            ).join('');
        }

        const cheatEl = document.getElementById('fx-cheat-grid');
        if (cheatEl) {
            cheatEl.innerHTML = meta.cheatAmounts.map(amt => {
                const twdVal = amt * rate;
                return `
                    <div class="fx-cheat-item" onclick="setForeignQuickAmount(${amt})">
                        <span class="fx-cheat-foreign">${escapeHtml(meta.symbol)}${amt.toLocaleString('en-US')}</span>
                        <span class="fx-cheat-twd">≈ NT$${formatFxNumber(twdVal, twdVal >= 100 ? 0 : 1)}</span>
                    </div>`;
            }).join('');
        }

        const fEl = document.getElementById('fx-foreign-input');
        if (recalcForeign && fEl && fEl.value.trim()) {
            onForeignAmountInput(fEl.value);
        }
    }


    // --- 🧳 多趟旅遊紀錄簿引擎（IndexedDB 大容量離線儲存＋切換自動保存＋匯入舊檔＋建立新旅程） ---
    function buildTripSnapshotFromAppData(sourceData) {
        const d = sourceData || appData;
        const s = (d && d.settings) ? d.settings : defaultSettings;
        const cCode = COUNTRY_PRESETS[safeStr(s.travelCountry).toLowerCase()] ? safeStr(s.travelCountry).toLowerCase() : 'th';
        const resolvedMrt = (d === appData) ? getResolvedMrtImageSrc() : safeStr(s.mrtImage || defaultSettings.mrtImage);
        return {
            schemaVersion: 1,
            exportedAt: Date.now(),
            meta: {
                appTitle: safeStr(s.appTitle).trim() || defaultSettings.appTitle,
                appSubtitle: safeStr(s.appSubtitle).trim(),
                headerEmoji: safeStr(s.headerEmoji),
                travelCountry: cCode,
                currencySymbol: safeStr(s.currencySymbol) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].currencySymbol) || '฿',
                targetLangName: safeStr(s.targetLangName) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].targetLangName) || '泰文',
                targetLangCode: safeStr(s.targetLangCode) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].targetLangCode) || 'th-TH',
                googleTranslateTl: safeStr(s.googleTranslateTl) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].googleTranslateTl) || 'th',
                mapSearchRegion: safeStr(s.mapSearchRegion) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].mapSearchRegion) || 'Thailand',
                mrtTitle: safeStr(s.mrtTitle) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].mrtTitle) || '🚇 曼谷捷運圖',
                mrtImage: resolvedMrt,
                currencyActiveCode: (d.currency && d.currency.activeCode) || (COUNTRY_PRESETS[cCode] && COUNTRY_PRESETS[cCode].currencyCode) || 'THB'
            },
            flights: clone(d.flights || defaultData.flights),
            hotels: clone(d.hotels || []),
            itinerary: clone(d.itinerary || []),
            tickets: clone(d.tickets || []),
            phrases: clone(d.phrases || []),
            shoppingCategories: clone(d.shoppingCategories || []),
            shopping: clone(d.shopping || []),
            noteCategories: clone(d.noteCategories || []),
            notes: clone(d.notes || []),
            emergency: clone(d.emergency || defaultEmergency),
            customPages: clone(d.customPages || {})
        };
    }

    function updateActiveTripCatalogMeta(touchTimestamp) {
        if (!appData || !Array.isArray(appData.tripCatalog)) return;
        let entry = appData.tripCatalog.find(t => t.id === appData.activeTripId);
        if (!entry) {
            const newId = safeStr(appData.activeTripId).trim() || ('trip_' + Date.now());
            appData.activeTripId = newId;
            entry = { id: newId, note: '', savedAt: Date.now(), updatedAt: Date.now() };
            appData.tripCatalog.unshift(entry);
        }
        entry.title = safeStr(appData.settings && appData.settings.appTitle).trim() || defaultSettings.appTitle;
        entry.subtitle = safeStr(appData.settings && appData.settings.appSubtitle).trim();
        entry.country = getActiveCountryCode();
        entry.daysCount = Array.isArray(appData.itinerary) ? appData.itinerary.length : 0;
        entry.hotelsCount = Array.isArray(appData.hotels) ? appData.hotels.length : 0;
        entry.shoppingCount = Array.isArray(appData.shopping) ? appData.shopping.length : 0;
        entry.notesCount = Array.isArray(appData.notes) ? appData.notes.length : 0;
        if (touchTimestamp) entry.updatedAt = Date.now();
    }

    function scheduleActiveTripSnapshotSync() {
        if (activeTripSyncTimer) clearTimeout(activeTripSyncTimer);
        activeTripSyncTimer = setTimeout(() => {
            activeTripSyncTimer = null;
            syncActiveTripSnapshotNow(false);
        }, 700);
    }

    async function syncActiveTripSnapshotNow(showNotice) {
        if (!appData || !appData.activeTripId) return false;
        updateActiveTripCatalogMeta(true);
        const snap = buildTripSnapshotFromAppData(appData);
        const ok = await saveTripSnapshotToIDB(appData.activeTripId, snap);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(appData)); } catch (e) {}
        if (showNotice) {
            showToast(ok ? '💾 已將目前旅程完整儲存至旅遊紀錄簿！' : '⚠️ 儲存空間不足，建議先匯出 JSON 備份');
            if (activePageId === 'trips') renderTripsPage();
        }
        return ok;
    }

    async function duplicateCurrentTripAsArchive() {
        await syncActiveTripSnapshotNow(false);
        const defName = `${safeStr(appData.settings.appTitle).trim() || '我的旅程'}（備份 ${new Date().toISOString().slice(5, 10)}）`;
        const title = prompt('請輸入要另存的新紀錄名稱：', defName);
        if (!title || !title.trim()) return;
        const note = prompt('可加上一句備註（選填，例：行前定案版、實際走訪紀錄）：', '') || '';

        const newId = 'trip_' + Date.now();
        const snap = buildTripSnapshotFromAppData(appData);
        snap.meta.appTitle = title.trim();

        const ok = await saveTripSnapshotToIDB(newId, snap);
        if (!ok) {
            showToast('⚠️ 儲存失敗，請確認瀏覽器儲存空間');
            return;
        }
        appData.tripCatalog.unshift({
            id: newId,
            title: title.trim(),
            subtitle: snap.meta.appSubtitle,
            country: snap.meta.travelCountry,
            daysCount: snap.itinerary.length,
            hotelsCount: snap.hotels.length,
            shoppingCount: snap.shopping.length,
            notesCount: snap.notes.length,
            note: note.trim(),
            savedAt: Date.now(),
            updatedAt: Date.now()
        });
        saveToLocal(true);
        renderTripsPage();
        showToast(`📋 已另存為獨立旅程紀錄「${title.trim()}」`);
    }

    async function applyTripSnapshotToActiveApp(tripId, snap) {
        if (!snap || typeof snap !== 'object') return false;
        const meta = snap.meta || {};
        const nextCode = COUNTRY_PRESETS[safeStr(meta.travelCountry).toLowerCase()]
            ? safeStr(meta.travelCountry).toLowerCase()
            : 'th';
        const preset = COUNTRY_PRESETS[nextCode] || COUNTRY_PRESETS.th;

        appData.activeTripId = tripId;
        appData.settings.appTitle = safeStr(meta.appTitle).trim() || defaultSettings.appTitle;
        appData.settings.appSubtitle = safeStr(meta.appSubtitle).trim();
        if (meta.headerEmoji !== undefined) appData.settings.headerEmoji = safeStr(meta.headerEmoji);
        appData.settings.travelCountry = nextCode;
        appData.settings.currencySymbol = safeStr(meta.currencySymbol) || preset.currencySymbol;
        appData.settings.targetLangName = safeStr(meta.targetLangName) || preset.targetLangName;
        appData.settings.targetLangCode = safeStr(meta.targetLangCode) || preset.targetLangCode;
        appData.settings.googleTranslateTl = safeStr(meta.googleTranslateTl) || preset.googleTranslateTl;
        appData.settings.mapSearchRegion = safeStr(meta.mapSearchRegion) || preset.mapSearchRegion;
        appData.settings.mrtTitle = safeStr(meta.mrtTitle) || preset.mrtTitle;

        // 切換對應國旗圖示
        applyCountryFlagAssets(nextCode, appData.flagAssetsByCountry && appData.flagAssetsByCountry[nextCode]);

        // 還原此趟旅程的地鐵圖（支援高畫質 IndexedDB 自動管理）
        const nextMrt = safeStr(meta.mrtImage).trim() || defaultSettings.mrtImage;
        if (nextMrt.startsWith('data:image/') && nextMrt.length > 1200000) {
            hdMrtImageCache = nextMrt;
            await saveHdMrtToIDB(nextMrt).catch(() => {});
            appData.settings.mrtImage = MRT_IDB_MARKER;
        } else {
            hdMrtImageCache = '';
            appData.settings.mrtImage = nextMrt;
        }

        // 還原旅程內容資料
        appData.flights = clone(snap.flights || defaultData.flights);
        appData.hotels = clone(snap.hotels || []);
        appData.itinerary = clone(snap.itinerary || []);
        appData.tickets = clone(snap.tickets || []);
        appData.phrases = (Array.isArray(snap.phrases) && snap.phrases.length) ? clone(snap.phrases) : clone(preset.phrases);
        appData.shoppingCategories = clone(snap.shoppingCategories || []);
        appData.shopping = clone(snap.shopping || []);
        appData.noteCategories = clone(snap.noteCategories || []);
        appData.notes = clone(snap.notes || []);
        appData.emergency = (snap.emergency && Array.isArray(snap.emergency.sections)) ? clone(snap.emergency) : clone(preset.emergency);
        appData.customPages = clone(snap.customPages || {});

        if (appData.currency) {
            const curCode = safeStr(meta.currencyActiveCode).toUpperCase();
            appData.currency.activeCode = CURRENCY_META[curCode] ? curCode : (preset.currencyCode || 'THB');
        }

        currentItineraryDayIndex = 0;
        currentShoppingCategory = '全部';
        currentNoteCategory = '全部';
        currentPhraseCategory = '全部';

        appData = normalizeData(appData);
        if (saveToLocal(true)) {
            applySettings();
            renderEmergencyView();
            renderCountrySwitcherUI();
            renderTripsPage();
            if (devModeOpen) renderDevMode();
            return true;
        }
        return false;
    }

    async function switchToArchivedTrip(tripId) {
        if (!tripId) return;
        if (tripId === appData.activeTripId) {
            switchPage('itinerary');
            showToast('📅 已為您開啟目前使用中的旅程行程！');
            return;
        }
        const targetMeta = (appData.tripCatalog || []).find(t => t.id === tripId);
        if (!targetMeta) return;

        // 切換前強制先將目前旅程完整存回紀錄簿
        await syncActiveTripSnapshotNow(false);

        const snap = await loadTripSnapshotFromIDB(tripId);
        if (!snap) {
            alert('❌ 找不到這筆旅程的完整資料（可能已被瀏覽器清除離線空間），建議由 JSON 備份重新匯入。');
            return;
        }

        const ok = await applyTripSnapshotToActiveApp(tripId, snap);
        if (ok) {
            showToast(`🧳 已切換至「${targetMeta.title}」！可自由瀏覽各分頁`);
            switchPage('itinerary');
        }
    }

    async function createNewTripFromForm() {
        const titleEl = document.getElementById('new-trip-title');
        const subEl = document.getElementById('new-trip-subtitle');
        const countryEl = document.getElementById('new-trip-country');
        const daysEl = document.getElementById('new-trip-days');
        const startEl = document.getElementById('new-trip-start-date');

        const title = safeStr(titleEl && titleEl.value).trim();
        if (!title) {
            alert('請先輸入新旅程名稱（例如：2027 東京親子自由行）！');
            if (titleEl) titleEl.focus();
            return;
        }
        const cCode = (countryEl && COUNTRY_PRESETS[countryEl.value]) ? countryEl.value : 'th';
        const preset = COUNTRY_PRESETS[cCode];
        const days = Math.min(30, Math.max(1, parseInt(daysEl && daysEl.value, 10) || 5));
        const startStr = safeStr(startEl && startEl.value).trim() || new Date().toISOString().slice(0, 10);

        const pad2 = (n) => String(n).padStart(2, '0');
        const startDateObj = new Date(startStr + 'T00:00:00');
        const makeDateStr = (offset) => {
            if (isNaN(startDateObj.getTime())) return '';
            const d = new Date(startDateObj.getTime() + offset * 86400000);
            return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        };

        const itinerary = [];
        for (let i = 0; i < days; i++) {
            const ds = makeDateStr(i);
            const label = i === 0 ? `Day 1｜出發前往${preset.name}` : (i === days - 1 ? `Day ${days}｜滿載而歸返台` : `Day ${i + 1}｜${preset.name}精彩行程`);
            itinerary.push({ date: ds, summary: label, items: [] });
        }

        const firstDate = itinerary[0].date.replace(/-/g, '/');
        const lastDate = itinerary[itinerary.length - 1].date.replace(/-/g, '/');
        const subtitle = safeStr(subEl && subEl.value).trim() || `${firstDate} ～ ${lastDate} ｜ ${preset.name}`;

        // 先自動保存原本正在進行的旅程
        await syncActiveTripSnapshotNow(false);

        const newId = 'trip_' + Date.now();
        const newSnap = {
            schemaVersion: 1,
            exportedAt: Date.now(),
            meta: {
                appTitle: title,
                appSubtitle: subtitle,
                headerEmoji: preset.flagEmoji,
                travelCountry: cCode,
                currencySymbol: preset.currencySymbol,
                targetLangName: preset.targetLangName,
                targetLangCode: preset.targetLangCode,
                googleTranslateTl: preset.googleTranslateTl,
                mapSearchRegion: preset.mapSearchRegion,
                mrtTitle: preset.mrtTitle,
                mrtImage: defaultSettings.mrtImage,
                currencyActiveCode: preset.currencyCode || 'THB'
            },
            flights: {
                outbound: { airline: '', origin: `台北 (TPE) → ${preset.name}`, terminal: '', number: '', date: itinerary[0].date, time: '', boardingTime: '', gate: '', pnr: '', price: '', notes: '', passengers: [{ name: '宸宸', seat: '' }, { name: '星星', seat: '' }] },
                inbound: { airline: '', origin: `${preset.name} → 台北 (TPE)`, terminal: '', number: '', date: itinerary[itinerary.length - 1].date, time: '', boardingTime: '', gate: '', pnr: '', price: '', notes: '', passengers: [{ name: '宸宸', seat: '' }, { name: '星星', seat: '' }] }
            },
            hotels: [],
            itinerary,
            tickets: [],
            phrases: clone(preset.phrases),
            shoppingCategories: ['零食飲料', '藥妝好物', '伴手禮'],
            shopping: [],
            noteCategories: ['行前提醒', '美食口袋名單'],
            notes: [],
            emergency: clone(preset.emergency),
            customPages: {}
        };

        await saveTripSnapshotToIDB(newId, newSnap);
        appData.tripCatalog.unshift({
            id: newId,
            title,
            subtitle,
            country: cCode,
            daysCount: days,
            hotelsCount: 0,
            shoppingCount: 0,
            notesCount: 0,
            note: '',
            savedAt: Date.now(),
            updatedAt: Date.now()
        });

        await applyTripSnapshotToActiveApp(newId, newSnap);

        if (titleEl) titleEl.value = '';
        if (subEl) subEl.value = '';
        const detailsEl = document.getElementById('trip-create-details');
        if (detailsEl) detailsEl.open = false;

        showToast(`✨ 已建立新旅程「${title}」（原本的旅程已自動保存在紀錄簿中）`);
        switchPage('itinerary');
    }

    function handleImportTripToArchive(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                const raw = JSON.parse(e.target.result);
                if (!raw || (!raw.flights && !raw.itinerary && !raw.meta)) {
                    alert('❌ 檔案格式不正確，請選擇本 App 匯出的 JSON 備份檔！');
                    return;
                }
                let snap;
                if (raw.schemaVersion && raw.meta && Array.isArray(raw.itinerary)) {
                    snap = raw;
                } else {
                    const normalized = normalizeData(clone(raw));
                    snap = buildTripSnapshotFromAppData(normalized);
                    // 若為舊版 2026 備份檔（沒有 settings.appTitle），允許使用者補填名稱
                    if (!raw.settings || !raw.settings.appTitle) {
                        const guessName = file.name.replace(/\.json$/i, '') || '匯入的歷史旅程';
                        const customTitle = prompt('請為這份匯入的旅遊紀錄命名（例：2026 宸宸星星曼谷大冒險）：', guessName);
                        if (customTitle && customTitle.trim()) snap.meta.appTitle = customTitle.trim();
                        const firstD = (snap.itinerary[0] && snap.itinerary[0].date) || '';
                        const lastD = (snap.itinerary[snap.itinerary.length - 1] && snap.itinerary[snap.itinerary.length - 1].date) || '';
                        if (firstD && lastD) snap.meta.appSubtitle = `${firstD.replace(/-/g, '/')} ～ ${lastD.replace(/-/g, '/')}`;
                    }
                }

                const newId = 'trip_' + Date.now();
                const ok = await saveTripSnapshotToIDB(newId, snap);
                if (!ok) {
                    alert('⚠️ 儲存空間不足，無法存入紀錄簿');
                    return;
                }
                appData.tripCatalog.unshift({
                    id: newId,
                    title: safeStr(snap.meta.appTitle).trim() || '匯入的旅程',
                    subtitle: safeStr(snap.meta.appSubtitle).trim(),
                    country: COUNTRY_PRESETS[snap.meta.travelCountry] ? snap.meta.travelCountry : 'th',
                    daysCount: (snap.itinerary || []).length,
                    hotelsCount: (snap.hotels || []).length,
                    shoppingCount: (snap.shopping || []).length,
                    notesCount: (snap.notes || []).length,
                    note: '由 JSON 匯入',
                    savedAt: Date.now(),
                    updatedAt: Date.now()
                });
                saveToLocal(true);
                renderTripsPage();
                showToast(`📂 已將「${snap.meta.appTitle}」存入旅遊紀錄簿！`);
            } catch (err) {
                alert('❌ JSON 解析失敗，請確認檔案未損毀。');
            }
        };
        reader.readAsText(file);
        input.value = '';
    }

    async function editArchivedTripInfo(tripId) {
        const entry = (appData.tripCatalog || []).find(t => t.id === tripId);
        if (!entry) return;
        const newTitle = prompt('修改旅程名稱：', entry.title);
        if (newTitle === null) return;
        const cleanTitle = newTitle.trim() || entry.title;
        const newSub = prompt('修改日期／地點副標題：', entry.subtitle || '');
        if (newSub === null) return;
        const newNote = prompt('修改簡短備註（選填）：', entry.note || '');
        if (newNote === null) return;

        entry.title = cleanTitle;
        entry.subtitle = newSub.trim();
        entry.note = newNote.trim();
        entry.updatedAt = Date.now();

        if (tripId === appData.activeTripId) {
            appData.settings.appTitle = cleanTitle;
            appData.settings.appSubtitle = entry.subtitle;
            applySettings();
            await syncActiveTripSnapshotNow(false);
        } else {
            const snap = await loadTripSnapshotFromIDB(tripId);
            if (snap && snap.meta) {
                snap.meta.appTitle = cleanTitle;
                snap.meta.appSubtitle = entry.subtitle;
                await saveTripSnapshotToIDB(tripId, snap);
            }
            saveToLocal(true);
        }
        renderTripsPage();
        showToast('✏️ 已更新旅程資訊！');
    }

    async function deleteArchivedTrip(tripId) {
        const idx = (appData.tripCatalog || []).findIndex(t => t.id === tripId);
        if (idx === -1) return;
        const entry = appData.tripCatalog[idx];
        if (tripId === appData.activeTripId) {
            alert('⚠️ 無法直接刪除「目前使用中」的旅程。\n請先切換到其他旅程，再回來刪除這筆紀錄。');
            return;
        }
        if (!confirm(`確定要從紀錄簿中刪除「${entry.title}」嗎？刪除後無法復原（建議刪除前先匯出 PDF 或 JSON 留存）。`)) return;
        appData.tripCatalog.splice(idx, 1);
        await deleteTripSnapshotFromIDB(tripId);
        saveToLocal(true);
        renderTripsPage();
        showToast(`🗑️ 已刪除旅程紀錄「${entry.title}」`);
    }

    async function exportSingleTripJSON(tripId) {
        let snap;
        if (!tripId || tripId === appData.activeTripId) {
            snap = buildTripSnapshotFromAppData(appData);
        } else {
            snap = await loadTripSnapshotFromIDB(tripId);
        }
        if (!snap) {
            showToast('⚠️ 找不到此趟旅程資料');
            return;
        }
        const safeName = (safeStr(snap.meta && snap.meta.appTitle).trim() || 'trip').replace(/[\\/:*?"<>|]/g, '_');
        downloadTextFile(`旅程備份_${safeName}_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(snap, null, 2), 'application/json;charset=utf-8');
        showToast(`💾 已下載「${safeName}」JSON 備份檔！`);
    }

    function setTripsFilter(filterCode) {
        currentTripsFilter = filterCode;
        renderTripsPage();
    }

    function renderTripsPage() {
        updateActiveTripCatalogMeta(false);
        const list = appData.tripCatalog || [];
        const activeEntry = list.find(t => t.id === appData.activeTripId) || list[0];
        const activeBox = document.getElementById('trips-active-box');
        const activePreset = getActiveCountryPreset();

        if (activeBox && activeEntry) {
            const updatedText = formatFriendlyTime(activeEntry.updatedAt) || '剛剛';
            activeBox.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                    <span class="dev-badge style-own">📍 目前使用中旅程</span>
                    <span style="font-size:0.76rem; color:#607D8B;">最近保存：${escapeHtml(updatedText)}</span>
                </div>
                <div style="font-weight:bold; font-size:1.08rem; color:var(--primary-dark); margin-top:2px;">${activePreset.flagEmoji} ${escapeHtml(activeEntry.title)}</div>
                <div style="font-size:0.82rem; color:#546E7A; margin-top:2px;">${escapeHtml(activeEntry.subtitle || '尚未設定日期與副標題')}</div>
                <div class="trip-stats-row" style="margin-top:8px; margin-bottom:0;">
                    <span class="trip-stat-chip">📅 ${activeEntry.daysCount} 天</span>
                    <span class="trip-stat-chip">🏨 ${activeEntry.hotelsCount} 飯店</span>
                    <span class="trip-stat-chip">🛍️ ${activeEntry.shoppingCount} 必買</span>
                    <span class="trip-stat-chip">📝 ${activeEntry.notesCount} 筆記</span>
                </div>
                <div class="trip-action-grid">
                    <button type="button" class="success" style="padding:8px 10px; font-size:0.82rem; box-shadow:none;" onclick="syncActiveTripSnapshotNow(true)">💾 立即保存此旅程</button>
                    <button type="button" class="secondary" style="padding:8px 10px; font-size:0.82rem; box-shadow:none;" onclick="duplicateCurrentTripAsArchive()">📋 另存為新紀錄</button>
                </div>
            `;
        }

        const badgeEl = document.getElementById('trips-total-badge');
        if (badgeEl) badgeEl.textContent = `共 ${list.length} 趟`;

        const filterBar = document.getElementById('trips-filter-bar');
        if (filterBar) {
            const filters = [
                { code: 'all', label: `全部 (${list.length})` },
                { code: 'th', label: '🇹🇭 泰國' },
                { code: 'jp', label: '🇯🇵 日本' },
                { code: 'kr', label: '🇰🇷 韓國' },
                { code: 'hk', label: '🇭🇰 香港' }
            ];
            filterBar.innerHTML = filters.map(f =>
                `<div class="date-tab ${currentTripsFilter === f.code ? 'active' : ''}" onclick="setTripsFilter('${f.code}')">${escapeHtml(f.label)}</div>`
            ).join('');
        }

        const filtered = list.filter(t => currentTripsFilter === 'all' || t.country === currentTripsFilter);
        const listEl = document.getElementById('trips-archive-list');
        if (!listEl) return;

        if (!filtered.length) {
            listEl.innerHTML = '<div style="text-align:center; padding:20px; color:#78909C; font-size:0.88rem;">此分類尚無旅程紀錄，點上方「➕ 建立一趟全新旅程」或「📂 匯入既有 JSON」即可新增！</div>';
            return;
        }

        listEl.innerHTML = filtered.map(t => {
            const isCur = t.id === appData.activeTripId;
            const p = COUNTRY_PRESETS[t.country] || COUNTRY_PRESETS.th;
            const timeStr = formatFriendlyTime(t.updatedAt);
            return `
                <div class="trip-card ${isCur ? 'is-active' : ''}">
                    <div class="trip-card-head">
                        <div class="trip-card-title">${p.flagEmoji} ${escapeHtml(t.title)}</div>
                        ${isCur ? '<span class="dev-badge style-own" style="flex-shrink:0;">使用中</span>' : `<span class="dev-badge" style="flex-shrink:0;">${escapeHtml(p.name)}</span>`}
                    </div>
                    <div class="trip-card-sub">
                        ${escapeHtml(t.subtitle || '未設定日期')}
                        ${t.note ? `<br>💬 ${escapeHtml(t.note)}` : ''}
                        ${timeStr ? `<br><span style="font-size:0.74rem; opacity:0.8;">更新於 ${escapeHtml(timeStr)}</span>` : ''}
                    </div>
                    <div class="trip-stats-row">
                        <span class="trip-stat-chip">📅 ${t.daysCount} 天</span>
                        <span class="trip-stat-chip">🏨 ${t.hotelsCount} 飯店</span>
                        <span class="trip-stat-chip">🛍️ ${t.shoppingCount} 必買</span>
                        <span class="trip-stat-chip">📝 ${t.notesCount} 筆記</span>
                    </div>
                    <div class="trip-card-btns">
                        ${isCur
                            ? `<button type="button" class="outline" onclick="switchPage('itinerary')">👀 瀏覽行程</button>`
                            : `<button type="button" class="dev-btn" onclick="switchToArchivedTrip('${escapeAttr(t.id)}')">🔄 切換到此旅程</button>`}
                        <button type="button" class="success" onclick="openJournalExportModal('${escapeAttr(t.id)}')">📄 匯出 PDF / 記事</button>
                        <button type="button" class="sort-btn" onclick="exportSingleTripJSON('${escapeAttr(t.id)}')">💾 JSON</button>
                        <button type="button" class="sort-btn" onclick="editArchivedTripInfo('${escapeAttr(t.id)}')">✏️ 改名</button>
                        ${!isCur ? `<button type="button" class="danger" onclick="deleteArchivedTrip('${escapeAttr(t.id)}')">🗑️</button>` : ''}
                    </div>
                </div>`;
        }).join('');
    }

    // --- 📄 旅遊記事檔生成與匯出引擎（PDF 列印＋獨立 HTML 電子書＋純文字／Markdown） ---
    function getJournalExportOptions() {
        const checked = (id) => {
            const el = document.getElementById(id);
            return el ? el.checked : true;
        };
        return {
            flights: checked('jopt-flights'),
            hotels: checked('jopt-hotels'),
            itinerary: checked('jopt-itinerary'),
            tickets: checked('jopt-tickets'),
            shopping: checked('jopt-shopping'),
            notes: checked('jopt-notes'),
            photos: checked('jopt-photos'),
            pageBreaks: checked('jopt-pagebreaks')
        };
    }

    function renderJournalPhotoHtml(val, includePhotos) {
        if (!includePhotos || !val) return '';
        const list = getImageListFromField(val).filter(str =>
            str.startsWith('data:image/') || /^https?:\/\/.+\.(jpeg|jpg|gif|png|webp|bmp|svg)(\?.*)?$/i.test(str)
        );
        if (!list.length) return '';
        if (list.length === 1) {
            return `<img src="${escapeAttr(list[0])}" class="journal-photo" alt="旅遊照片">`;
        }
        return `<div class="journal-photo-grid">${list.map(src => `<img src="${escapeAttr(src)}" class="journal-photo" alt="旅遊照片">`).join('')}</div>`;
    }

    function buildJournalBookletHtml(snap, opts) {
        const m = (snap && snap.meta) ? snap.meta : {};
        const p = COUNTRY_PRESETS[safeStr(m.travelCountry).toLowerCase()] || COUNTRY_PRESETS.th;
        const curSym = safeStr(m.currencySymbol) || p.currencySymbol || '฿';
        const includePhotos = opts.photos !== false;
        const itinerary = Array.isArray(snap.itinerary) ? snap.itinerary : [];
        const hotels = Array.isArray(snap.hotels) ? snap.hotels : [];
        const tickets = Array.isArray(snap.tickets) ? snap.tickets : [];
        const shopping = Array.isArray(snap.shopping) ? snap.shopping : [];
        const notes = Array.isArray(snap.notes) ? snap.notes : [];

        const pbClass = opts.pageBreaks !== false ? ' journal-page-breaks' : '';
        let html = `
            <div class="journal-book${pbClass}">
                <div class="journal-cover">
                    <div class="journal-cover-title">${p.flagEmoji} ${escapeHtml(m.appTitle || '我的旅遊記事')}</div>
                    ${m.appSubtitle ? `<div class="journal-cover-sub">${escapeHtml(m.appSubtitle)}</div>` : ''}
                    <div class="journal-cover-meta">
                        <span class="journal-pill">🌏 ${escapeHtml(p.name)}（${escapeHtml(curSym)}）</span>
                        <span class="journal-pill">📅 ${itinerary.length} 天行程</span>
                        <span class="journal-pill">🏨 ${hotels.length} 間飯店</span>
                        <span class="journal-pill">🛍️ ${shopping.length} 項必買</span>
                        <span class="journal-pill">📝 ${notes.length} 則筆記</span>
                        <span class="journal-pill">匯出日期：${new Date().toISOString().slice(0, 10)}</span>
                    </div>
                </div>
        `;

        // 1. 航班
        if (opts.flights && snap.flights) {
            const renderLeg = (label, leg) => {
                if (!leg) return '';
                const pax = (leg.passengers || []).map(x => `${escapeHtml(x.name || '-')}${x.seat ? ` (${escapeHtml(x.seat)})` : ''}`).join('、');
                return `
                    <div class="journal-card">
                        <div style="font-weight:bold; color:#364B3E; margin-bottom:6px; border-bottom:1px dashed #D5E0D7; padding-bottom:4px;">${label}</div>
                        <div style="font-size:0.86rem;">
                            ${leg.airline || leg.number ? `<div><b>航班：</b>${escapeHtml(leg.airline || '')} ${escapeHtml(leg.number || '')}</div>` : ''}
                            ${leg.origin ? `<div><b>航線：</b>${escapeHtml(leg.origin)}</div>` : ''}
                            ${leg.date || leg.time ? `<div><b>時間：</b>${escapeHtml(leg.date || '')} ${escapeHtml(leg.time || '')}${leg.boardingTime ? `（登機 ${escapeHtml(leg.boardingTime)}）` : ''}</div>` : ''}
                            ${leg.terminal || leg.gate ? `<div><b>航廈／登機門：</b>${escapeHtml(leg.terminal || '-')} ／ ${escapeHtml(leg.gate || '-')}</div>` : ''}
                            ${leg.pnr ? `<div><b>訂位代碼：</b>${escapeHtml(leg.pnr)}</div>` : ''}
                            ${leg.price ? `<div><b>票價：</b>${escapeHtml(leg.price)}</div>` : ''}
                            ${pax ? `<div><b>旅客座位：</b>${pax}</div>` : ''}
                            ${leg.notes ? `<div><b>備註：</b>${escapeHtml(leg.notes)}</div>` : ''}
                        </div>
                    </div>`;
            };
            html += `
                <div class="journal-section journal-section-flights">
                    <h2 class="journal-sec-title">✈️ 航班資訊</h2>
                    <div class="journal-grid-2">
                        ${renderLeg('去程 (Outbound)', snap.flights.outbound)}
                        ${renderLeg('回程 (Inbound)', snap.flights.inbound)}
                    </div>
                </div>`;
        }

        // 2. 飯店
        if (opts.hotels && hotels.length) {
            html += `
                <div class="journal-section">
                    <h2 class="journal-sec-title">🏨 飯店住宿（共 ${hotels.length} 間）</h2>
                    ${hotels.map((h, i) => `
                        <div class="journal-card">
                            <div style="font-weight:bold; color:#364B3E; font-size:0.98rem; margin-bottom:4px;">${i + 1}. ${escapeHtml(h.name || '未命名飯店')}</div>
                            <div style="font-size:0.86rem;">
                                <div><b>入住／退房：</b>${escapeHtml(h.checkin || '-')} ～ ${escapeHtml(h.checkout || '-')}</div>
                                ${h.address ? `<div><b>地址：</b>${escapeHtml(h.address)}</div>` : ''}
                                ${h.transport ? `<div><b>交通：</b>${escapeHtml(h.transport)}</div>` : ''}
                                ${h.surroundings ? `<div><b>週邊環境：</b>${escapeHtml(h.surroundings)}</div>` : ''}
                                ${h.notes ? `<div><b>備註：</b>${escapeHtml(h.notes)}</div>` : ''}
                            </div>
                            ${renderJournalPhotoHtml(h.voucher, includePhotos)}
                            ${renderJournalPhotoHtml(h.photo, includePhotos)}
                        </div>
                    `).join('')}
                </div>`;
        }

        // 3. 每日行程
        if (opts.itinerary && itinerary.length) {
            html += `
                <div class="journal-section">
                    <h2 class="journal-sec-title">📅 每日行程明細（共 ${itinerary.length} 天）</h2>
                    ${itinerary.map((day, dIdx) => `
                        <div class="journal-day-block">
                            <div class="journal-day-header">Day ${dIdx + 1}${day.date ? ` ｜ ${escapeHtml(day.date)}` : ''}${day.summary ? ` ｜ ${escapeHtml(day.summary)}` : ''}</div>
                            ${(day.items && day.items.length) ? day.items.map(it => `
                                <div class="journal-stop-card">
                                    <div class="journal-stop-title">${it.time ? `【${escapeHtml(it.time)}】 ` : ''}${escapeHtml(it.title || '未命名行程')}</div>
                                    ${it.desc ? `<div class="journal-stop-meta">${escapeHtml(it.desc)}</div>` : ''}
                                    <div class="journal-stop-meta">
                                        ${it.transport ? `<div>🚌 <b>交通：</b>${escapeHtml(it.transport)}</div>` : ''}
                                        ${it.hours ? `<div>🕒 <b>營業：</b>${escapeHtml(it.hours)}</div>` : ''}
                                        ${it.mustBuy ? `<div>🛍️ <b>必買：</b>${escapeHtml(it.mustBuy)}</div>` : ''}
                                        ${it.menu ? `<div>🍴 <b>推薦：</b>${escapeHtml(it.menu)}</div>` : ''}
                                        ${it.notes ? `<div>📝 <b>備註：</b>${escapeHtml(it.notes)}</div>` : ''}
                                        ${it.mapUrl ? `<div>📍 <b>地圖：</b><span style="word-break:break-all; color:#4A6E82;">${escapeHtml(it.mapUrl)}</span></div>` : ''}
                                    </div>
                                    ${renderJournalPhotoHtml(it.voucher, includePhotos)}
                                    ${renderJournalPhotoHtml(it.photo, includePhotos)}
                                </div>
                            `).join('') : '<div style="font-size:0.84rem; color:#888; padding:4px 0 8px 12px;">（此日尚未安排行程細項）</div>'}
                        </div>
                    `).join('')}
                </div>`;
        }

        // 4. 票券
        if (opts.tickets && tickets.length) {
            html += `
                <div class="journal-section">
                    <h2 class="journal-sec-title">🎫 票券資訊（共 ${tickets.length} 張）</h2>
                    ${tickets.map(t => `
                        <div class="journal-card">
                            <div style="font-weight:bold; color:#364B3E;">${escapeHtml(t.name || '未命名票券')}</div>
                            <div style="font-size:0.86rem; margin-top:3px;">
                                ${t.date || t.time ? `<div><b>日期時間：</b>${escapeHtml(t.date || '')} ${escapeHtml(t.time || '')}</div>` : ''}
                                ${(t.priceAdult || t.priceChild) ? `<div><b>票價：</b>${t.priceAdult ? `成人 ${escapeHtml(t.priceAdult)}` : ''} ${t.priceChild ? `／ 兒童 ${escapeHtml(t.priceChild)}` : ''}</div>` : ''}
                                ${t.location ? `<div><b>地點：</b>${escapeHtml(t.location)}</div>` : ''}
                                ${t.notes ? `<div><b>備註：</b>${escapeHtml(t.notes)}</div>` : ''}
                            </div>
                            ${renderJournalPhotoHtml(t.image, includePhotos)}
                            ${renderJournalPhotoHtml(t.spotPhoto, includePhotos)}
                        </div>
                    `).join('')}
                </div>`;
        }

        // 5. 必買清單
        if (opts.shopping && shopping.length) {
            html += `
                <div class="journal-section">
                    <h2 class="journal-sec-title">🛍️ 必買清單（共 ${shopping.length} 項）</h2>
                    <table class="journal-table">
                        <thead><tr><th style="width:36px;">狀態</th><th style="width:82px;">分類</th><th>品項與備註</th><th style="width:76px;">預估價</th></tr></thead>
                        <tbody>
                            ${shopping.map(s => `
                                <tr>
                                    <td style="text-align:center;">${s.done ? '☑' : '☐'}</td>
                                    <td>${escapeHtml(s.category || '未分類')}</td>
                                    <td>
                                        <b>${escapeHtml(s.item || '')}</b>
                                        ${s.location ? `<div style="font-size:0.78rem; color:#607D8B;">📍 ${escapeHtml(s.location)}</div>` : ''}
                                        ${s.notes ? `<div style="font-size:0.78rem; color:#555;">📝 ${escapeHtml(s.notes)}</div>` : ''}
                                        ${renderJournalPhotoHtml(s.image, includePhotos)}
                                    </td>
                                    <td>${s.price ? `${escapeHtml(curSym)}${escapeHtml(s.price)}` : '-'}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>`;
        }

        // 6. 筆記
        if (opts.notes && notes.length) {
            const orderedNotes = [...notes.filter(x => x.pinned), ...notes.filter(x => !x.pinned)];
            html += `
                <div class="journal-section">
                    <h2 class="journal-sec-title">📝 旅遊筆記（共 ${orderedNotes.length} 則）</h2>
                    ${orderedNotes.map(n => {
                        const cl = Array.isArray(n.checklist) ? n.checklist : [];
                        return `
                        <div class="journal-card">
                            <div style="font-weight:bold; color:#364B3E;">${n.pinned ? '📌 ' : ''}【${escapeHtml(n.category || '筆記')}】${escapeHtml(n.date || '備忘')}</div>
                            ${n.location ? `<div style="font-size:0.82rem; color:#546E7A; margin-top:2px;">📍 <b>地點：</b>${escapeHtml(n.location)}</div>` : ''}
                            ${n.tags ? `<div style="font-size:0.78rem; color:#607D8B; margin-top:2px;">🏷️ ${escapeHtml(n.tags)}</div>` : ''}
                            ${n.content ? `<div style="font-size:0.88rem; white-space:pre-wrap; margin-top:4px;">${escapeHtml(n.content)}</div>` : ''}
                            ${cl.length ? `<div style="font-size:0.84rem; margin-top:5px; padding-left:6px;">${cl.map(c => `<div>${c.done ? '☑' : '☐'} ${escapeHtml(c.text || '')}</div>`).join('')}</div>` : ''}
                            ${n.mapUrl ? `<div style="font-size:0.8rem; color:#4A6E82; word-break:break-all; margin-top:4px;">🗺️ ${escapeHtml(n.mapUrl)}</div>` : ''}
                            ${n.link ? `<div style="font-size:0.8rem; color:#4A6E82; word-break:break-all; margin-top:4px;">🔗 ${escapeHtml(n.link)}</div>` : ''}
                            ${renderJournalPhotoHtml(n.photo, includePhotos)}
                        </div>`;
                    }).join('')}
                </div>`;
        }

        // 7. 自訂頁面（若有內容）
        if (snap.customPages && typeof snap.customPages === 'object') {
            const cKeys = Object.keys(snap.customPages).filter(k => Array.isArray(snap.customPages[k]) && snap.customPages[k].length);
            cKeys.forEach(cid => {
                const tab = (appData.navConfig || []).find(x => x.id === cid);
                const pageName = tab ? `${tab.emoji || '📌'} ${tab.label}` : '📌 自訂筆記頁';
                html += `
                    <div class="journal-section">
                        <h2 class="journal-sec-title">${escapeHtml(pageName)}</h2>
                        ${snap.customPages[cid].map(it => `
                            <div class="journal-card">
                                <div style="font-weight:bold; color:#364B3E;">${escapeHtml(it.title || '未命名')}</div>
                                <div style="font-size:0.88rem; white-space:pre-wrap; margin-top:3px;">${escapeHtml(it.content || '')}</div>
                                ${it.link ? `<div style="font-size:0.8rem; color:#4A6E82; word-break:break-all; margin-top:3px;">🔗 ${escapeHtml(it.link)}</div>` : ''}
                                ${renderJournalPhotoHtml(it.photo, includePhotos)}
                            </div>
                        `).join('')}
                    </div>`;
            });
        }

        html += `</div>`;
        return html;
    }

    function buildJournalPlainText(snap, opts) {
        const m = (snap && snap.meta) ? snap.meta : {};
        const p = COUNTRY_PRESETS[safeStr(m.travelCountry).toLowerCase()] || COUNTRY_PRESETS.th;
        const curSym = safeStr(m.currencySymbol) || p.currencySymbol || '฿';
        const lines = [];
        lines.push(`========================================`);
        lines.push(`${p.flagEmoji} ${m.appTitle || '我的旅遊記事'}`);
        if (m.appSubtitle) lines.push(`${m.appSubtitle}`);
        lines.push(`國家：${p.name}（幣別 ${curSym}）｜匯出日期：${new Date().toISOString().slice(0, 10)}`);
        lines.push(`========================================\n`);

        if (opts.flights && snap.flights) {
            lines.push(`【✈️ 航班資訊】`);
            [['去程', snap.flights.outbound], ['回程', snap.flights.inbound]].forEach(([lbl, leg]) => {
                if (!leg) return;
                lines.push(`■ ${lbl}：${leg.airline || ''} ${leg.number || ''}｜${leg.origin || ''}`);
                lines.push(`  日期時間：${leg.date || '-'} ${leg.time || ''}${leg.boardingTime ? `（登機 ${leg.boardingTime}）` : ''}｜航廈：${leg.terminal || '-'}｜登機門：${leg.gate || '-'}`);
                if (leg.pnr) lines.push(`  訂位代碼：${leg.pnr}`);
                if (leg.price) lines.push(`  票價：${leg.price}`);
                if (leg.passengers && leg.passengers.length) {
                    lines.push(`  旅客座位：` + leg.passengers.map(x => `${x.name || '-'}(${x.seat || '-'})`).join('、'));
                }
                if (leg.notes) lines.push(`  備註：${leg.notes}`);
            });
            lines.push('');
        }

        if (opts.hotels && snap.hotels && snap.hotels.length) {
            lines.push(`【🏨 飯店住宿】`);
            snap.hotels.forEach((h, i) => {
                lines.push(`${i + 1}. ${h.name || '未命名飯店'}（${h.checkin || '-'} ～ ${h.checkout || '-'}）`);
                if (h.address) lines.push(`   地址：${h.address}`);
                if (h.transport) lines.push(`   交通：${h.transport}`);
                if (h.surroundings) lines.push(`   週邊：${h.surroundings}`);
                if (h.notes) lines.push(`   備註：${h.notes}`);
            });
            lines.push('');
        }

        if (opts.itinerary && snap.itinerary && snap.itinerary.length) {
            lines.push(`【📅 每日行程】`);
            snap.itinerary.forEach((day, idx) => {
                lines.push(`\n--- Day ${idx + 1}｜${day.date || '未定日期'}｜${day.summary || ''} ---`);
                if (!day.items || !day.items.length) {
                    lines.push(`  （尚未安排行程細項）`);
                } else {
                    day.items.forEach(it => {
                        lines.push(`  • ${it.time ? `[${it.time}] ` : ''}${it.title || '未命名行程'}`);
                        if (it.desc) lines.push(`    說明：${it.desc}`);
                        if (it.transport) lines.push(`    交通：${it.transport}`);
                        if (it.hours) lines.push(`    營業：${it.hours}`);
                        if (it.mustBuy) lines.push(`    必買：${it.mustBuy}`);
                        if (it.menu) lines.push(`    推薦：${it.menu}`);
                        if (it.notes) lines.push(`    備註：${it.notes}`);
                        if (it.mapUrl) lines.push(`    地圖：${it.mapUrl}`);
                    });
                }
            });
            lines.push('');
        }

        if (opts.tickets && snap.tickets && snap.tickets.length) {
            lines.push(`【🎫 票券資訊】`);
            snap.tickets.forEach((t, i) => {
                lines.push(`${i + 1}. ${t.name || '未命名票券'}（${t.date || ''} ${t.time || ''}）`);
                if (t.priceAdult || t.priceChild) lines.push(`   票價：成人 ${t.priceAdult || '-'} ／ 兒童 ${t.priceChild || '-'}`);
                if (t.location) lines.push(`   地點：${t.location}`);
                if (t.notes) lines.push(`   備註：${t.notes}`);
            });
            lines.push('');
        }

        if (opts.shopping && snap.shopping && snap.shopping.length) {
            lines.push(`【🛍️ 必買清單】`);
            snap.shopping.forEach(s => {
                lines.push(`  ${s.done ? '[x]' : '[ ]'} [${s.category || '未分類'}] ${s.item || ''}${s.price ? ` (${curSym}${s.price})` : ''}${s.location ? ` @ ${s.location}` : ''}`);
                if (s.notes) lines.push(`      備註：${s.notes}`);
            });
            lines.push('');
        }

        if (opts.notes && snap.notes && snap.notes.length) {
            lines.push(`【📝 旅遊筆記】`);
            const orderedNotes = [...snap.notes.filter(x => x.pinned), ...snap.notes.filter(x => !x.pinned)];
            orderedNotes.forEach(n => {
                lines.push(`■ ${n.pinned ? '[置頂] ' : ''}[${n.category || '筆記'}] ${n.date || '備忘'}`);
                if (n.location) lines.push(`  地點：${n.location}`);
                if (n.tags) lines.push(`  標籤：${n.tags}`);
                if (n.content) lines.push(`  ${n.content}`);
                if (Array.isArray(n.checklist) && n.checklist.length) {
                    n.checklist.forEach(c => lines.push(`  ${c.done ? '[x]' : '[ ]'} ${c.text || ''}`));
                }
                if (n.mapUrl) lines.push(`  地圖：${n.mapUrl}`);
                if (n.link) lines.push(`  連結：${n.link}`);
            });
            lines.push('');
        }

        return lines.join('\n');
    }

    let journalSavedDocTitle = '';

    async function openJournalExportModal(tripId) {
        let snap = null;
        if (!tripId || tripId === appData.activeTripId) {
            snap = buildTripSnapshotFromAppData(appData);
        } else {
            snap = await loadTripSnapshotFromIDB(tripId);
        }
        if (!snap) {
            showToast('⚠️ 找不到此趟旅程資料');
            return;
        }
        journalExportTargetSnapshot = snap;
        refreshJournalPreview();
        const modal = document.getElementById('journal-export-modal');
        const scroller = document.getElementById('journal-preview-scroll');
        if (scroller) scroller.scrollTop = 0;
        if (!journalSavedDocTitle) journalSavedDocTitle = document.title;
        const tripName = safeStr(snap.meta && snap.meta.appTitle).trim() || '旅遊記事';
        document.title = `旅遊記事_${tripName}`;
        document.body.classList.add('journal-modal-open');
        if (modal) {
            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
        }
    }

    function closeJournalExportModal() {
        const modal = document.getElementById('journal-export-modal');
        if (modal) {
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('journal-modal-open');
        if (journalSavedDocTitle) {
            document.title = journalSavedDocTitle;
            journalSavedDocTitle = '';
        }
    }

    function refreshJournalPreview() {
        if (!journalExportTargetSnapshot) return;
        const bodyEl = document.getElementById('journal-preview-body');
        if (!bodyEl) return;
        const opts = getJournalExportOptions();
        bodyEl.innerHTML = buildJournalBookletHtml(journalExportTargetSnapshot, opts);
    }

    function buildStandaloneJournalDoc(snap, opts, autoPrint) {
        const bookletHtml = buildJournalBookletHtml(snap, opts);
        const title = safeStr(snap.meta && snap.meta.appTitle).trim() || '旅遊記事';
        const autoPrintScript = autoPrint
            ? `<script>window.addEventListener('load', function(){ setTimeout(function(){ try { window.print(); } catch(e){} }, 320); });<\/script>`
            : '';
        return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>旅遊記事_${escapeHtml(title)}</title>
<style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #EFF3EF; font-family: 'Noto Sans TC', -apple-system, BlinkMacSystemFont, sans-serif; color: #2E3430; line-height: 1.6; height: auto; overflow: visible; }
    body { padding: 16px; }
    .top-bar { max-width: 780px; margin: 0 auto 12px auto; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .top-tip { font-size: 0.8rem; color: #546E7A; }
    .print-btn { background: #55705F; color: #fff; border: none; border-radius: 12px; padding: 9px 16px; font-size: 0.9rem; font-weight: bold; cursor: pointer; }
    .journal-book { max-width: 780px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 24px 20px; box-shadow: 0 6px 24px rgba(0,0,0,0.08); }
    .journal-cover { background: #F4F7F4; border: 1.5px solid #D5E0D7; border-left: 6px solid #6E8B78; border-radius: 14px; padding: 18px 20px; margin-bottom: 20px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .journal-cover-title { font-size: 1.45rem; font-weight: 700; color: #364B3E; margin: 0 0 6px 0; }
    .journal-cover-sub { font-size: 0.92rem; color: #607067; margin: 0 0 10px 0; }
    .journal-cover-meta { display: block; font-size: 0.78rem; }
    .journal-pill { display: inline-block; background: #fff; border: 1px solid #D5E0D7; color: #455A4D; padding: 3px 9px; border-radius: 10px; font-weight: bold; margin: 0 5px 5px 0; }
    .journal-section { margin-bottom: 22px; }
    .journal-sec-title { font-size: 1.12rem; font-weight: 700; color: #3D5547; border-bottom: 2px solid #DFC99B; padding-bottom: 5px; margin: 0 0 12px 0; }
    .journal-grid-2 { display: table; width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 8px 0; margin: 0 -8px 8px -8px; }
    .journal-grid-2 > .journal-card { display: table-cell; width: 50%; vertical-align: top; }
    @media screen and (max-width: 560px) {
        .journal-grid-2 { display: block; margin: 0; border-spacing: 0; }
        .journal-grid-2 > .journal-card { display: block; width: 100%; }
    }
    .journal-card { border: 1px solid #E3E7E4; border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; background: #FCFDFC; }
    .journal-day-header { background: #FBF5E2; border: 1px solid #E5D6AD; border-left: 5px solid #D4B56A; border-radius: 10px; padding: 8px 12px; font-weight: 700; color: #544634; margin: 14px 0 8px 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .journal-stop-card { border-left: 3px solid #7A9684; padding: 6px 0 6px 12px; margin: 0 0 10px 6px; }
    .journal-stop-title { font-weight: 700; color: #2E4236; font-size: 0.96rem; }
    .journal-stop-meta { font-size: 0.85rem; color: #4E5852; margin-top: 3px; }
    .journal-photo { max-width: 100%; max-height: 240px; border-radius: 8px; border: 1px solid #E2E6E3; margin-top: 7px; display: block; object-fit: contain; }
    .journal-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
    .journal-table th, .journal-table td { border: 1px solid #E2E6E3; padding: 6px 8px; text-align: left; vertical-align: top; }
    .journal-table th { background: #F1F5F2; color: #3D5547; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    @media print {
        @page { size: A4 portrait; margin: 12mm; }
        html, body { display: block !important; position: static !important; width: auto !important; height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; background: #fff !important; padding: 0 !important; margin: 0 !important; }
        .top-bar { display: none !important; }
        .journal-book { max-width: 100% !important; width: 100% !important; box-shadow: none !important; border-radius: 0 !important; padding: 0 !important; margin: 0 !important; }
        .journal-grid-2 { display: table !important; width: 100% !important; table-layout: fixed !important; border-collapse: separate !important; border-spacing: 8px 0 !important; margin: 0 -8px 8px -8px !important; }
        .journal-grid-2 > .journal-card { display: table-cell !important; width: 50% !important; vertical-align: top !important; break-inside: avoid !important; page-break-inside: avoid !important; }
        .journal-book.journal-page-breaks .journal-section:not(.journal-section-flights) { break-before: page !important; page-break-before: always !important; }
        .journal-book.journal-page-breaks .journal-section.journal-section-flights { break-before: auto !important; page-break-before: auto !important; }
        .journal-section, .journal-day-block, .journal-card, .journal-stop-card { break-inside: auto !important; page-break-inside: auto !important; }
        .journal-sec-title, .journal-day-header, .journal-stop-title { break-after: avoid !important; page-break-after: avoid !important; }
        .journal-cover, .journal-day-header, .journal-photo, .journal-table tr { break-inside: avoid !important; page-break-inside: avoid !important; }
        .journal-table thead { display: table-header-group !important; }
        .journal-photo { max-height: 220px !important; }
    }
</style>
</head>
<body>
<div class="top-bar">
    <span class="top-tip">💡 於系統列印畫面將印表機改選「另存為 PDF」即可完整輸出所有分頁</span>
    <button class="print-btn" onclick="window.print()">🖨️ 列印 / 另存為 PDF</button>
</div>
${bookletHtml}
${autoPrintScript}
</body>
</html>`;
    }

    function printJournalToPdf() {
        if (!journalExportTargetSnapshot) return;
        const tripName = safeStr(journalExportTargetSnapshot.meta && journalExportTargetSnapshot.meta.appTitle).trim() || '旅遊記事';
        document.title = `旅遊記事_${tripName}`;

        // 確保捲軸皆回到頂端，避免行動瀏覽器列印時從中段裁切
        const scroller = document.getElementById('journal-preview-scroll');
        if (scroller) scroller.scrollTop = 0;
        window.scrollTo(0, 0);

        // 同步直接呼叫 window.print()（保留觸控手勢授權，且預覽節點全程常駐不會被提前清空）
        try {
            window.print();
        } catch (e) {
            showToast('⚠️ 無法直接啟動列印，將嘗試改開獨立分頁...');
            openCleanPrintTab();
        }
    }

    function openCleanPrintTab() {
        if (!journalExportTargetSnapshot) return;
        const opts = getJournalExportOptions();
        const docHtml = buildStandaloneJournalDoc(journalExportTargetSnapshot, opts, true);
        try {
            const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
            const blobUrl = URL.createObjectURL(blob);
            const win = window.open(blobUrl, '_blank');
            if (!win) {
                URL.revokeObjectURL(blobUrl);
                showToast('⚠️ 瀏覽器封鎖了新分頁，請改點「📖 下載 HTML 記事」開啟後轉存 PDF');
                return;
            }
            setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }, 60000);
        } catch (e) {
            showToast('⚠️ 無法開啟新分頁，請改點「📖 下載 HTML 記事」');
        }
    }

    function downloadJournalHtml() {
        if (!journalExportTargetSnapshot) return;
        const opts = getJournalExportOptions();
        const title = safeStr(journalExportTargetSnapshot.meta && journalExportTargetSnapshot.meta.appTitle).trim() || '旅遊記事';
        const safeName = title.replace(/[\\/:*?"<>|]/g, '_');
        const standaloneDoc = buildStandaloneJournalDoc(journalExportTargetSnapshot, opts, false);
        downloadTextFile(`旅遊記事_${safeName}_${new Date().toISOString().slice(0, 10)}.html`, standaloneDoc, 'text/html;charset=utf-8');
        showToast('📖 已下載獨立 HTML 旅遊記事檔（離線打開即可閱讀或完整轉存多頁 PDF）！');
    }

    function downloadJournalText() {
        if (!journalExportTargetSnapshot) return;
        const opts = getJournalExportOptions();
        const txt = buildJournalPlainText(journalExportTargetSnapshot, opts);
        const title = safeStr(journalExportTargetSnapshot.meta && journalExportTargetSnapshot.meta.appTitle).trim() || '旅遊記事';
        const safeName = title.replace(/[\\/:*?"<>|]/g, '_');
        downloadTextFile(`旅遊記事_${safeName}_${new Date().toISOString().slice(0, 10)}.txt`, txt, 'text/plain;charset=utf-8');
        showToast('📝 已下載純文字旅遊記事檔 (.txt)！');
    }

    function copyJournalText() {
        if (!journalExportTargetSnapshot) return;
        const opts = getJournalExportOptions();
        const txt = buildJournalPlainText(journalExportTargetSnapshot, opts);
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt)
                .then(() => showToast('📋 已複製完整旅遊記事文字（可直接貼入備忘錄或 LINE）！'))
                .catch(() => showToast('⚠️ 複製失敗，請改用「📝 下載純文字」'));
        } else {
            showToast('⚠️ 此瀏覽器不支援自動複製，請改用「📝 下載純文字」');
        }
    }

    function updateDayTabDate(dIdx, newDate) {
        const tabs = document.querySelectorAll('#itinerary-tabs .date-tab');
        if (tabs[dIdx]) {
            const span = tabs[dIdx].querySelector('span');
            if (span) span.textContent = newDate || '未定日期';
        }
    }

    // --- 增刪項目函式 ---
    function addPax(type) { appData.flights[type].passengers.push({ name: '', seat: '' }); renderView('flights'); }
    function removePax(type, idx) { appData.flights[type].passengers.splice(idx, 1); renderView('flights'); }
    function addHotel() { appData.hotels.push({ name: '', address: '', transport: '', checkin: '', checkout: '', voucher: '', photo: '', surroundings: '', notes: '' }); renderView('hotel'); }
    function removeHotel(idx) { if (confirm('確定刪除此飯店？')) { appData.hotels.splice(idx, 1); saveToLocal(); renderView('hotel'); } }
    function addDay() {
        appData.itinerary.push({ date: '', summary: `Day ${appData.itinerary.length + 1}｜新行程`, items: [] });
        currentItineraryDayIndex = appData.itinerary.length - 1;
        saveToLocal();
        renderView('itinerary');
        showToast(`✅ 已新增 Day ${currentItineraryDayIndex + 1}`);
    }
    function removeDay(idx) {
        if (confirm(`確定刪除 Day ${idx + 1} 整天行程嗎？`)) {
            appData.itinerary.splice(idx, 1);
            if (currentItineraryDayIndex >= appData.itinerary.length) currentItineraryDayIndex = Math.max(0, appData.itinerary.length - 1);
            saveToLocal();
            renderView('itinerary');
        }
    }
    function addItm(dIdx) {
        appData.itinerary[dIdx].items.push({ time: '', title: '', desc: '', transport: '', mapUrl: '', hours: '', mustBuy: '', menu: '', voucher: '', photo: '', notes: '' });
        renderView('itinerary');
    }
    function removeItm(dIdx, iIdx, ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        if (confirm('確定刪除此行程項目？')) {
            appData.itinerary[dIdx].items.splice(iIdx, 1);
            saveToLocal();
            renderView('itinerary');
        }
    }
    function addTicket() { appData.tickets.push({ name: '', date: '', time: '', priceAdult: '', priceChild: '', location: '', image: '', spotPhoto: '', notes: '' }); renderView('tickets'); }
    function addPhrase() {
        const defaultCat = currentPhraseCategory === '全部' ? '日常' : currentPhraseCategory;
        appData.phrases.unshift({ category: defaultCat, zh: '', th: '', pron: '' });
        renderView('phrases');
    }
    function addShoppingItem() {
        const defaultCat = currentShoppingCategory === '全部' ? (appData.shoppingCategories[0] || '') : currentShoppingCategory;
        appData.shopping.push({ category: defaultCat, item: '', price: '', location: '', link: '', image: '', notes: '', done: false });
        renderView('shopping');
    }
    function setNoteSearchQuery(val) {
        currentNoteSearchQuery = safeStr(val);
        renderView('notes');
        const inp = document.getElementById('notes-search-input');
        if (inp) {
            inp.focus();
            const len = inp.value.length;
            try { inp.setSelectionRange(len, len); } catch (e) {}
        }
    }

    function setNoteQuickFilter(mode) {
        currentNoteQuickFilter = mode || 'all';
        renderView('notes');
    }

    function toggleNotePin(idx) {
        if (!appData.notes[idx]) return;
        appData.notes[idx].pinned = !appData.notes[idx].pinned;
        if (saveToLocal()) {
            renderView('notes');
            showToast(appData.notes[idx].pinned ? '📌 已將此筆記置頂！' : '已取消置頂');
        }
    }

    function toggleNoteChecklistItem(noteIdx, checkIdx) {
        const n = appData.notes[noteIdx];
        if (!n || !Array.isArray(n.checklist) || !n.checklist[checkIdx]) return;
        n.checklist[checkIdx].done = !n.checklist[checkIdx].done;
        if (saveToLocal()) {
            renderView('notes');
        }
    }

    function addNoteChecklistItem(noteIdx) {
        const n = appData.notes[noteIdx];
        if (!n) return;
        if (!Array.isArray(n.checklist)) n.checklist = [];
        n.checklist.push({ text: '', done: false });
        renderView('notes');
    }

    function removeNoteChecklistItem(noteIdx, checkIdx) {
        const n = appData.notes[noteIdx];
        if (!n || !Array.isArray(n.checklist)) return;
        n.checklist.splice(checkIdx, 1);
        renderView('notes');
    }

    function appendNoteTag(noteIdx, tagText) {
        const n = appData.notes[noteIdx];
        if (!n) return;
        const existing = safeStr(n.tags).split(/[,，、#\s]+/).map(t => t.trim()).filter(Boolean);
        if (!existing.includes(tagText)) {
            existing.push(tagText);
            n.tags = existing.join(', ');
            renderView('notes');
        }
    }

    function copySingleNote(idx) {
        const n = appData.notes[idx];
        if (!n) return;
        const lines = [];
        lines.push(`【${getCategoryLabel(n.category)}】${n.date || '備忘筆記'}`);
        if (n.location) lines.push(`📍 地點：${n.location}`);
        if (n.content) lines.push(n.content);
        if (Array.isArray(n.checklist) && n.checklist.length) {
            lines.push('待辦清單：');
            n.checklist.forEach(c => lines.push(`${c.done ? '☑' : '☐'} ${c.text || ''}`));
        }
        if (n.mapUrl) lines.push(`🗺️ 地圖：${n.mapUrl}`);
        if (n.link) lines.push(`🔗 連結：${n.link}`);
        const text = lines.join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(() => showToast('📋 已複製此則筆記內容！'))
                .catch(() => showToast('⚠️ 無法自動複製，請進入編輯模式全選複製'));
        } else {
            showToast('⚠️ 此瀏覽器不支援一鍵複製');
        }
    }

    function addNoteFromTemplate(tplKey) {
        const defaultCat = currentNoteCategory === '全部' ? (appData.noteCategories[0] || '行前提醒') : currentNoteCategory;
        const templates = {
            packing: {
                category: defaultCat,
                date: '🧳 親子行前打包檢查表',
                location: '',
                mapUrl: '',
                tags: '必帶, 親子友善',
                color: '#FFF9C4',
                pinned: true,
                checklist: [
                    { text: '護照正本（效期 6 個月以上）與電子機票／飯店憑證', done: false },
                    { text: '當地網卡 / eSIM 開通與行動電源（隨身登機）', done: false },
                    { text: '兒童常備藥品、耳溫槍、防蚊液與防曬乳', done: false },
                    { text: '薄外套（機場與百貨冷氣強）、泳衣與備用衣物', done: false }
                ],
                content: '出發前一晚逐項打勾確認，避免遺漏重要證件與兒童用品！',
                link: '',
                photo: ''
            },
            transport: {
                category: defaultCat,
                date: '🚕 當地交通與包車接送備忘',
                location: '',
                mapUrl: '',
                tags: '交通預約',
                color: '#E1F5FE',
                pinned: false,
                checklist: [
                    { text: '確認機場接送舉牌會合地點與司機聯絡方式', done: false },
                    { text: '確認當地交通卡／叫車 App 付款方式', done: false }
                ],
                content: '司機姓名／車牌號碼／聯絡電話：\n會合時間與航廈出口：',
                link: '',
                photo: ''
            },
            food: {
                category: defaultCat,
                date: '🍜 口袋美食與必吃清單',
                location: '',
                mapUrl: '',
                tags: '美食口袋',
                color: '#FCE4EC',
                pinned: false,
                checklist: [
                    { text: '確認營業時間與公休日', done: false },
                    { text: '確認是否需提前訂位或現場抽號碼牌', done: false }
                ],
                content: '必點招牌菜：\n不辣／兒童友善餐點備註：',
                link: '',
                photo: ''
            },
            medical: {
                category: defaultCat,
                date: '💊 隨身常備藥品與醫療備忘',
                location: '',
                mapUrl: '',
                tags: '必帶, 親子友善',
                color: '#E8F5E9',
                pinned: false,
                checklist: [
                    { text: '退燒藥水／塞劑、感冒流鼻水藥', done: false },
                    { text: '腸胃藥、益生菌與口服電解質粉', done: false },
                    { text: 'OK繃、優碘棉片、止癢藥膏', done: false }
                ],
                content: '海外旅遊保險單號與 24 小時緊急救援電話備忘：',
                link: '',
                photo: ''
            }
        };
        const chosen = templates[tplKey] || templates.packing;
        appData.notes.unshift(clone(chosen));
        if (saveToLocal()) {
            currentNoteQuickFilter = 'all';
            currentNoteSearchQuery = '';
            renderView('notes');
            showToast(`✨ 已建立「${chosen.date}」！可直接勾選或點右上角編輯`);
        }
    }

    function addNote() {
        const defaultCat = currentNoteCategory === '全部' ? (appData.noteCategories[0] || '行前提醒') : currentNoteCategory;
        appData.notes.push({
            category: defaultCat,
            date: '',
            location: '',
            mapUrl: '',
            tags: '',
            color: '#FFF9C4',
            pinned: false,
            checklist: [],
            content: '',
            link: '',
            photo: ''
        });
        renderView('notes');
    }

    function removeSingleNote(idx) {
        if (!confirm('確定刪除此則筆記？')) return;
        appData.notes.splice(idx, 1);
        editingNoteIndex = null;
        editingNoteBackup = null;
        editingNoteIsNew = false;
        if (saveToLocal()) {
            showToast('🗑️ 已刪除此則筆記');
            setEditMode('notes', false);
            renderView('notes');
        }
    }
    function removeArr(section, idx) {
        if (confirm('確定刪除此筆資料？')) {
            appData[section].splice(idx, 1);
            saveToLocal();
            renderView(section);
        }
    }
    function toggleShopCheck(idx) {
        appData.shopping[idx].done = !appData.shopping[idx].done;
        saveToLocal();
        renderView('shopping');
    }

    // --- 多重備援高穩定語音朗讀系統（徹底修正日文／韓文／泰文無聲問題：本機語音優先＋OS 自動路由重試＋線上真人音訊備援） ---
    let cachedVoices = [];
    let ttsRequestSeq = 0;
    let activeTtsUtterance = null;
    let ttsWatchdogTimer = null;
    let ttsFallbackAudio = null;

    function loadVoices() {
        try {
            const list = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
            if (list && list.length) cachedVoices = list;
        } catch (e) {}
        return cachedVoices;
    }
    if ('speechSynthesis' in window) {
        loadVoices();
        window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    function normalizeLangTag(tag) {
        return safeStr(tag).trim().replace(/_/g, '-').toLowerCase();
    }

    function isCantoneseTag(lang) {
        const n = normalizeLangTag(lang);
        return n === 'zh-hk' || n === 'yue' || n.startsWith('yue-') || n === 'zh-yue' || n === 'zh-hant-hk';
    }

    function getRankedVoices(lang) {
        const fresh = (window.speechSynthesis && window.speechSynthesis.getVoices) ? window.speechSynthesis.getVoices() : [];
        const voices = (fresh && fresh.length) ? fresh : cachedVoices;
        if (fresh && fresh.length) cachedVoices = fresh;
        if (!voices.length) return [];

        const normTarget = normalizeLangTag(lang);
        const prefix = normTarget.split('-')[0];
        const cantonese = isCantoneseTag(lang);
        const nameRegexMap = {
            ja: /japanese|日本語|にほんご|kyoko|o-ren|otoya|hattori|haruka|ayumi|ichiro|nanami|keita|sayaka/i,
            ko: /korean|한국어|yuna|sora|sunhi|injoon|heami|minsu/i,
            th: /thai|ไทย|kanya|premwadee|niwat|narisa/i,
            yue: /cantonese|hong kong|粵語|廣東話|香港|sin-?ji|tracy|danny|hiumaan|hiugaai|wanlung/i,
            zh: /taiwan|繁體|中文|國語|hsiaochen|meijia|yating|han/i
        };

        let rawPool = [];
        if (cantonese) {
            rawPool = voices.filter(v => {
                const vl = normalizeLangTag(v.lang);
                return vl === 'zh-hk' || vl === 'yue' || vl.startsWith('yue-') || vl === 'zh-yue' || vl === 'zh-hant-hk' || nameRegexMap.yue.test(safeStr(v.name));
            });
        } else {
            const exactMatches = voices.filter(v => normalizeLangTag(v.lang) === normTarget);
            const prefixMatches = voices.filter(v => {
                const vl = normalizeLangTag(v.lang);
                if (prefix === 'zh' && isCantoneseTag(vl)) return false;
                if (vl === prefix || vl.startsWith(prefix + '-')) return true;
                if (prefix === 'ja' && (vl === 'jp' || vl.startsWith('jp-') || vl === 'jpn')) return true;
                if (prefix === 'ko' && (vl === 'kr' || vl.startsWith('kr-') || vl === 'kor')) return true;
                if (prefix === 'th' && vl === 'tha') return true;
                return false;
            });
            const nameMatches = nameRegexMap[prefix] ? voices.filter(v => nameRegexMap[prefix].test(safeStr(v.name))) : [];
            rawPool = exactMatches.length ? exactMatches : (prefixMatches.length ? prefixMatches : nameMatches);
        }
        if (!rawPool.length) return [];

        let priorityPatterns;
        if (cantonese) {
            priorityPatterns = [/sin-?ji.*enhanced|premium|hiumaan|hiugaai|wanlung/i, /neural|natural|enhanced|premium/i, /sin-?ji|tracy|danny/i, /google/i];
        } else if (prefix === 'th') {
            priorityPatterns = [/premwadee|niwat/i, /kanya.*enhanced|premium/i, /neural|natural|enhanced|premium/i, /kanya|narisa/i, /google/i];
        } else if (prefix === 'ja') {
            priorityPatterns = [/kyoko.*enhanced|premium|o-ren|hattori/i, /nanami|keita|haruka|ayumi|sayaka/i, /neural|natural|enhanced|premium/i, /kyoko|otoya|ichiro/i, /google/i];
        } else if (prefix === 'ko') {
            priorityPatterns = [/yuna.*enhanced|premium|sora/i, /sunhi|injoon|heami/i, /neural|natural|enhanced|premium/i, /yuna/i, /google/i];
        } else {
            priorityPatterns = [/hsiaochen|meijia.*enhanced|premium/i, /neural|natural|enhanced|premium/i, /meijia|yating|han/i, /google/i];
        }

        const scoreVoice = (v) => {
            let score = 0;
            // 本機語音（localService）穩定度最高、離線可用，避免 Chrome 遠端語音靜默卡死
            if (v.localService) score += 50;
            if (normalizeLangTag(v.lang) === normTarget) score += 15;
            const idx = priorityPatterns.findIndex(p => p.test(safeStr(v.name)));
            if (idx !== -1) score += (30 - idx * 4);
            return score;
        };

        return rawPool.slice().sort((a, b) => scoreVoice(b) - scoreVoice(a));
    }

    function stopTtsFallbackAudio() {
        if (ttsWatchdogTimer) {
            clearTimeout(ttsWatchdogTimer);
            ttsWatchdogTimer = null;
        }
        if (ttsFallbackAudio) {
            try {
                ttsFallbackAudio.onended = null;
                ttsFallbackAudio.onerror = null;
                ttsFallbackAudio.pause();
                ttsFallbackAudio.currentTime = 0;
            } catch (e) {}
        }
    }

    function getOnlineTtsUrls(lang, text) {
        const norm = normalizeLangTag(lang);
        const prefix = norm.split('-')[0];
        const cantonese = isCantoneseTag(lang);
        const tlMap = { ja: 'ja', ko: 'ko', th: 'th', zh: 'zh-TW', en: 'en' };
        const tl = cantonese ? 'zh-HK' : (tlMap[prefix] || prefix || 'ja');
        const q = encodeURIComponent(text.slice(0, 180));
        const urls = [
            `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${q}`
        ];
        if (cantonese) {
            urls.push(`https://translate.google.com/translate_tts?ie=UTF-8&client=gtx&tl=zh-HK&q=${q}`);
        } else if (prefix === 'ja') {
            urls.push(`https://dict.youdao.com/dictvoice?audio=${q}&le=jap`);
        } else if (prefix === 'ko') {
            urls.push(`https://dict.youdao.com/dictvoice?audio=${q}&le=ko`);
        } else if (prefix === 'en') {
            urls.push(`https://dict.youdao.com/dictvoice?audio=${q}&le=en`);
        }
        return urls;
    }

    function getLangDisplayName(lang) {
        if (isCantoneseTag(lang)) return '粵語';
        const prefix = normalizeLangTag(lang).split('-')[0];
        if (prefix === 'ja') return '日文';
        if (prefix === 'ko') return '韓文';
        if (prefix === 'th') return '泰文';
        if (prefix === 'zh') return '中文';
        return (appData.settings && appData.settings.targetLangName) || '外語';
    }

    function playOnlineTtsAudio(lang, text, reqSeq, onAllFailed) {
        if (reqSeq !== ttsRequestSeq) return;
        if (navigator.onLine === false) {
            if (typeof onAllFailed === 'function') onAllFailed();
            return;
        }
        const urls = getOnlineTtsUrls(lang, text);
        if (!ttsFallbackAudio) {
            ttsFallbackAudio = new Audio();
            ttsFallbackAudio.preload = 'none';
        }
        const rate = Number(appData.settings && appData.settings.speechRate) || 0.85;
        let idx = 0;

        const tryPlayUrl = () => {
            if (reqSeq !== ttsRequestSeq) return;
            if (idx >= urls.length) {
                if (typeof onAllFailed === 'function') onAllFailed();
                return;
            }
            const audio = ttsFallbackAudio;
            audio.onended = null;
            audio.onerror = () => {
                if (reqSeq !== ttsRequestSeq) return;
                idx += 1;
                tryPlayUrl();
            };
            audio.src = urls[idx];
            audio.playbackRate = Math.min(1.25, Math.max(0.75, rate));
            audio.volume = 1.0;
            const p = audio.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => {
                    if (reqSeq !== ttsRequestSeq) return;
                    idx += 1;
                    tryPlayUrl();
                });
            }
        };
        tryPlayUrl();
    }

    function speak(lang, inputId, directText) {
        const text = directText !== undefined && directText !== null
            ? safeStr(directText).trim()
            : (document.getElementById(inputId) ? document.getElementById(inputId).value.trim() : '');
        if (!text) {
            showToast('請先輸入文字再播放');
            return;
        }

        stopTtsFallbackAudio();
        const reqSeq = ++ttsRequestSeq;
        const langLabel = getLangDisplayName(lang);
        const rate = Math.min(1.5, Math.max(0.5, Number(appData.settings && appData.settings.speechRate) || 0.85));

        const showMissingVoiceHelp = () => {
            if (reqSeq !== ttsRequestSeq) return;
            showToast(`⚠️ 此裝置尚未安裝${langLabel}語音包，請至手機「設定 → 文字轉語音」下載${langLabel}語音，或於連網時點擊播放`);
        };

        if (!('speechSynthesis' in window)) {
            playOnlineTtsAudio(lang, text, reqSeq, showMissingVoiceHelp);
            return;
        }

        const allVoices = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || cachedVoices || [];
        const candidates = getRankedVoices(lang);

        // 若裝置已完成語音清單載入、確認沒有安裝此語系語音包，且目前有網路：於點擊當下同步啟動線上真人語音（確保 iOS/Android 不被阻擋且零等待）
        if (allVoices.length > 0 && candidates.length === 0 && navigator.onLine !== false) {
            playOnlineTtsAudio(lang, text, reqSeq, () => {
                // 若線上語音亦失敗，仍嘗試一次系統預設朗讀
                try {
                    const bare = new SpeechSynthesisUtterance(text);
                    bare.lang = lang;
                    bare.rate = rate;
                    bare.onerror = showMissingVoiceHelp;
                    activeTtsUtterance = bare;
                    window.speechSynthesis.speak(bare);
                } catch (e) {
                    showMissingVoiceHelp();
                }
            });
            return;
        }

        // 建立本機語音分階段嘗試清單：優先最佳本機語音 → 次佳本機語音 → 不強制指定 voice（交給系統 TTS 路由）
        const attempts = [];
        if (candidates[0]) attempts.push(candidates[0]);
        if (candidates[1] && candidates[1] !== candidates[0]) attempts.push(candidates[1]);
        attempts.push(null);

        const runNativeAttempt = (attemptIdx) => {
            if (reqSeq !== ttsRequestSeq) return;
            if (attemptIdx >= attempts.length) {
                playOnlineTtsAudio(lang, text, reqSeq, showMissingVoiceHelp);
                return;
            }
            try {
                if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
                    window.speechSynthesis.cancel();
                }
                if (window.speechSynthesis.paused) {
                    window.speechSynthesis.resume();
                }
            } catch (e) {}

            const msg = new SpeechSynthesisUtterance(text);
            msg.lang = lang;
            const chosenVoice = attempts[attemptIdx];
            if (chosenVoice) {
                msg.voice = chosenVoice;
                if (chosenVoice.lang) msg.lang = chosenVoice.lang;
            }
            msg.rate = rate;
            msg.pitch = 1.0;
            msg.volume = 1.0;
            activeTtsUtterance = msg;

            let started = false;
            let settled = false;

            const moveNext = () => {
                if (settled || reqSeq !== ttsRequestSeq) return;
                settled = true;
                if (ttsWatchdogTimer) {
                    clearTimeout(ttsWatchdogTimer);
                    ttsWatchdogTimer = null;
                }
                runNativeAttempt(attemptIdx + 1);
            };

            msg.onstart = () => {
                if (reqSeq !== ttsRequestSeq) return;
                started = true;
                if (ttsWatchdogTimer) {
                    clearTimeout(ttsWatchdogTimer);
                    ttsWatchdogTimer = null;
                }
            };
            msg.onend = () => {
                settled = true;
                if (ttsWatchdogTimer) {
                    clearTimeout(ttsWatchdogTimer);
                    ttsWatchdogTimer = null;
                }
                if (activeTtsUtterance === msg) activeTtsUtterance = null;
            };
            msg.onerror = (ev) => {
                const errType = ev && ev.error;
                if (errType === 'canceled' || errType === 'interrupted') return;
                moveNext();
            };

            try {
                window.speechSynthesis.speak(msg);
                if (window.speechSynthesis.paused) {
                    window.speechSynthesis.resume();
                }
            } catch (e) {
                moveNext();
                return;
            }

            // 900ms 監看計時器：若該語音引擎靜默無反應（Chrome/Android 常見靜默失敗），自動切換下一組語音或線上發音
            ttsWatchdogTimer = setTimeout(() => {
                if (!started && !settled && reqSeq === ttsRequestSeq) {
                    moveNext();
                }
            }, 900);
        };

        runNativeAttempt(0);
    }

    function speakTarget(inputId, directText) {
        const lang = (appData.settings && appData.settings.targetLangCode) || 'th-TH';
        speak(lang, inputId, directText);
    }

    function mockTranslate() {
        const text = document.getElementById('trans-input').value.trim();
        if (!text) { alert('請先輸入中文！'); return; }
        if (navigator.onLine === false) {
            const langLbl = (appData.settings && appData.settings.targetLangName) || '當地語言';
            showToast(`✈️ 目前為離線模式，無法連線 Google 翻譯（可先使用「${langLbl}」頁離線常用語）`);
            return;
        }
        const tl = (appData.settings && appData.settings.googleTranslateTl) || 'th';
        window.open(`https://translate.google.com/?sl=zh-TW&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(text)}&op=translate`, '_blank');
    }

    // --- 捷運地圖高解析度縮放、中心鎖定、雙指縮放與全螢幕瀏覽 ---
    let lightboxScale = 100;

    function getMaxMapScale(containerEl, imgEl) {
        if (!containerEl || !imgEl || !imgEl.naturalWidth || !containerEl.clientWidth) return 600;
        const nativePct = Math.ceil((imgEl.naturalWidth / containerEl.clientWidth) * 150);
        return Math.min(1000, Math.max(600, nativePct));
    }

    function applyZoomPreservingCenter(containerEl, imgEl, nextScale) {
        if (!containerEl || !imgEl) return;
        const maxScale = getMaxMapScale(containerEl, imgEl);
        const clamped = Math.round(Math.min(maxScale, Math.max(100, nextScale)));

        const prevScrollW = containerEl.scrollWidth || containerEl.clientWidth || 1;
        const prevScrollH = containerEl.scrollHeight || containerEl.clientHeight || 1;
        const centerXRatio = (containerEl.scrollLeft + containerEl.clientWidth / 2) / prevScrollW;
        const centerYRatio = (containerEl.scrollTop + containerEl.clientHeight / 2) / prevScrollH;

        imgEl.style.width = clamped + '%';

        if (clamped <= 100) {
            containerEl.scrollLeft = 0;
            containerEl.scrollTop = 0;
        } else {
            const newScrollW = containerEl.scrollWidth || containerEl.clientWidth;
            const newScrollH = containerEl.scrollHeight || containerEl.clientHeight;
            containerEl.scrollLeft = Math.max(0, centerXRatio * newScrollW - containerEl.clientWidth / 2);
            containerEl.scrollTop = Math.max(0, centerYRatio * newScrollH - containerEl.clientHeight / 2);
        }
        return clamped;
    }

    function updateMrtMetaUI() {
        const label = document.getElementById('mrt-zoom-label');
        if (label) label.textContent = mapScale + '%';
        const metaBar = document.getElementById('mrt-meta-bar');
        if (metaBar) {
            const resInfo = (hdMrtNaturalMeta.width && hdMrtNaturalMeta.height)
                ? ` ｜ 原始解析度：<b>${hdMrtNaturalMeta.width} × ${hdMrtNaturalMeta.height} px</b>`
                : '';
            metaBar.innerHTML = `目前縮放：<b id="mrt-zoom-label">${mapScale}%</b>${resInfo}<br>💡 支援雙指縮放、雙擊放大與全螢幕瀏覽`;
        }
        document.querySelectorAll('.mrt-quick-chip').forEach(btn => {
            btn.classList.toggle('active', Number(btn.dataset.zoom) === mapScale);
        });
    }

    function onMrtImageLoaded(imgEl) {
        if (!imgEl || !imgEl.naturalWidth) return;
        hdMrtNaturalMeta = { width: imgEl.naturalWidth, height: imgEl.naturalHeight };
        updateMrtMetaUI();
    }

    function setMapScale(targetScale) {
        const container = document.getElementById('mrt-container');
        const img = document.getElementById('mrt-img');
        mapScale = applyZoomPreservingCenter(container, img, targetScale) || 100;
        updateMrtMetaUI();
    }

    function zoomMap(delta) {
        if (delta === 0) setMapScale(100);
        else setMapScale(mapScale + delta);
    }

    function zoomMapNative() {
        const container = document.getElementById('mrt-container');
        const img = document.getElementById('mrt-img');
        if (!container || !img || !img.naturalWidth || !container.clientWidth) {
            setMapScale(300);
            return;
        }
        const nativePct = Math.max(100, Math.round((img.naturalWidth / container.clientWidth) * 100));
        setMapScale(nativePct);
        showToast(`🔍 已切換至 1:1 原始像素 (${nativePct}%)`);
    }

    function setLightboxMapScale(targetScale) {
        const body = document.getElementById('mrt-lightbox-body');
        const img = document.getElementById('mrt-lightbox-img');
        lightboxScale = applyZoomPreservingCenter(body, img, targetScale) || 100;
        const lbLabel = document.getElementById('mrt-lb-zoom-label');
        if (lbLabel) lbLabel.textContent = lightboxScale + '%';
    }

    function zoomLightboxMap(delta) {
        setLightboxMapScale(lightboxScale + delta);
    }

    function zoomLightboxNative() {
        const body = document.getElementById('mrt-lightbox-body');
        const img = document.getElementById('mrt-lightbox-img');
        if (!body || !img || !img.naturalWidth || !body.clientWidth) {
            setLightboxMapScale(250);
            return;
        }
        const nativePct = Math.max(100, Math.round((img.naturalWidth / body.clientWidth) * 100));
        setLightboxMapScale(nativePct);
    }

    function openMrtLightbox() {
        const lb = document.getElementById('mrt-lightbox');
        const lbImg = document.getElementById('mrt-lightbox-img');
        const mainImg = document.getElementById('mrt-img');
        if (!lb || !lbImg) return;
        lbImg.src = (mainImg && mainImg.src) ? mainImg.src : getResolvedMrtImageSrc();
        lb.classList.add('open');
        lb.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        setTimeout(() => setLightboxMapScale(Math.max(100, mapScale)), 30);
    }

    function closeMrtLightbox() {
        const lb = document.getElementById('mrt-lightbox');
        if (!lb) return;
        lb.classList.remove('open');
        lb.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    function bindMapTouchZoom(containerId, getScaleFn, setScaleFn) {
        const el = document.getElementById(containerId);
        if (!el) return;
        let pinchStartDist = 0;
        let pinchStartScale = 100;
        let lastTapTime = 0;

        const getDist = (t1, t2) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

        el.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) {
                pinchStartDist = getDist(e.touches[0], e.touches[1]);
                pinchStartScale = getScaleFn();
            } else if (e.touches.length === 1) {
                const now = Date.now();
                if (now - lastTapTime < 280) {
                    e.preventDefault();
                    const cur = getScaleFn();
                    setScaleFn(cur < 220 ? 280 : 100);
                    lastTapTime = 0;
                } else {
                    lastTapTime = now;
                }
            }
        }, { passive: false });

        el.addEventListener('touchmove', (e) => {
            if (e.touches.length === 2 && pinchStartDist > 0) {
                e.preventDefault();
                const dist = getDist(e.touches[0], e.touches[1]);
                const ratio = dist / pinchStartDist;
                setScaleFn(pinchStartScale * ratio);
            }
        }, { passive: false });

        el.addEventListener('touchend', (e) => {
            if (e.touches.length < 2) pinchStartDist = 0;
        });
    }

    // 立即同步套用最後一次儲存之風格設定（不等外部字體下載完成，開啟瞬間即呈現正確風格）
    try { applySettings(); } catch (e) {}
    window.addEventListener('pageshow', () => {
        try { applySettings(); } catch (e) {}
    });

    document.addEventListener('DOMContentLoaded', () => {
        applySettings();
        initAudio();
        renderEmergencyView();
        renderView('itinerary');
        updateOnlineOfflineUI(false);
        bindMapTouchZoom('mrt-container', () => mapScale, setMapScale);
        bindMapTouchZoom('mrt-lightbox-body', () => lightboxScale, setLightboxMapScale);

        loadAllHdAssetsFromIDB().then((allAssets) => {
            const keys = Object.keys(allAssets || {});
            let needsStyleRefresh = false;

            // 若 IndexedDB 存有更新的風格設定快照（例如 localStorage 曾受空間清理），自動還原最新風格設定
            if (allAssets && allAssets[LAST_STYLE_IDB_KEY]) {
                if (mergeSavedStyleSnapshot(appData, allAssets[LAST_STYLE_IDB_KEY])) {
                    appData = normalizeData(appData);
                    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(appData)); } catch (e) {}
                    try { localStorage.setItem(LAST_STYLE_STORAGE_KEY, JSON.stringify(allAssets[LAST_STYLE_IDB_KEY])); } catch (e) {}
                    needsStyleRefresh = true;
                }
            }

            keys.forEach(k => {
                if (!k.startsWith(TRIP_IDB_PREFIX) && k !== LAST_STYLE_IDB_KEY) {
                    hdAssetCache[k] = allAssets[k];
                    needsStyleRefresh = true;
                }
            });
            if (allAssets && allAssets[MRT_IDB_KEY]) {
                hdMrtImageCache = allAssets[MRT_IDB_KEY];
                needsStyleRefresh = true;
            }
            if (needsStyleRefresh) {
                applySettings();
                if (devModeOpen) renderDevMode();
            }
            // 確保目前使用中的旅程已於 IndexedDB 建立初始快照
            if (appData && appData.activeTripId && !(allAssets && allAssets[TRIP_IDB_PREFIX + appData.activeTripId])) {
                syncActiveTripSnapshotNow(false);
            }
        });
    });
