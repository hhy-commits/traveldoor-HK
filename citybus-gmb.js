// Full Hong Kong Citybus (CTB) & Green Minibus (GMB) Open Data Module
// Sources:
// - Citybus: https://rt.data.gov.hk/v2/transport/citybus/
// - GMB:     https://data.etagmb.gov.hk/
(() => {
  "use strict";

  const CTB_API = "https://rt.data.gov.hk/v2/transport/citybus";
  const GMB_API = "https://data.etagmb.gov.hk";
  const CACHE_DB = "hk_ctb_gmb_cache_v1";
  const CACHE_STORE = "data";
  const TTL = 24 * 60 * 60 * 1000;

  const state = {
    ready: false,
    ctbRoutes: [],              // [{ route, orig_tc, orig_en, dest_tc, dest_en }]
    gmbRoutes: { HKI: [], KLN: [], NT: [] }, // array of route code strings per region
    ctbStopCache: new Map(),    // stopId -> { id, name_tc, name_en, lat, lng }
    gmbStopCache: new Map(),    // stopId -> { id, name_tc, name_en, lat, lng }
    gmbMetaCache: new Map()     // `${region}|${route}` -> route detail array
  };

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(CACHE_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(CACHE_STORE)) {
          req.result.createObjectStore(CACHE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return await new Promise(resolve => {
        const req = db.transaction(CACHE_STORE, "readonly").objectStore(CACHE_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function idbSet(key, val) {
    try {
      const db = await openDB();
      await new Promise(resolve => {
        const tx = db.transaction(CACHE_STORE, "readwrite");
        tx.objectStore(CACHE_STORE).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore quota errors
    }
  }

  async function init() {
    try {
      const cached = await idbGet("directory");
      if (cached && Date.now() - cached.savedAt < TTL && cached.ctbRoutes?.length) {
        state.ctbRoutes = cached.ctbRoutes;
        state.gmbRoutes = cached.gmbRoutes || state.gmbRoutes;
        state.ready = true;
        return getSummary();
      }

      const [ctbRes, hkiRes, klnRes, ntRes] = await Promise.allSettled([
        fetch(`${CTB_API}/route/ctb`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/HKI`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/KLN`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/NT`).then(r => (r.ok ? r.json() : null))
      ]);

      if (ctbRes.status === "fulfilled" && Array.isArray(ctbRes.value?.data)) {
        state.ctbRoutes = ctbRes.value.data.map(r => ({
          co: "CTB",
          route: r.route,
          orig_tc: r.orig_tc || "",
          orig_en: r.orig_en || "",
          dest_tc: r.dest_tc || "",
          dest_en: r.dest_en || ""
        }));
      }
      if (hkiRes.status === "fulfilled" && hkiRes.value?.data?.routes) {
        state.gmbRoutes.HKI = hkiRes.value.data.routes;
      }
      if (klnRes.status === "fulfilled" && klnRes.value?.data?.routes) {
        state.gmbRoutes.KLN = klnRes.value.data.routes;
      }
      if (ntRes.status === "fulfilled" && ntRes.value?.data?.routes) {
        state.gmbRoutes.NT = ntRes.value.data.routes;
      }

      idbSet("directory", {
        savedAt: Date.now(),
        ctbRoutes: state.ctbRoutes,
        gmbRoutes: state.gmbRoutes
      });

      state.ready = true;
    } catch (err) {
      console.warn("CTB/GMB init error:", err);
    }
    return getSummary();
  }

  function getSummary() {
    const gmbTotal =
      (state.gmbRoutes.HKI?.length || 0) +
      (state.gmbRoutes.KLN?.length || 0) +
      (state.gmbRoutes.NT?.length || 0);
    return {
      ctbCount: state.ctbRoutes.length,
      gmbCount: gmbTotal,
      gmbByRegion: {
        HKI: state.gmbRoutes.HKI.length,
        KLN: state.gmbRoutes.KLN.length,
        NT: state.gmbRoutes.NT.length
      }
    };
  }

  // Search ALL Citybus & GMB routes by route code or destination text
  function searchDirectory(query, operatorFilter = "all") {
    const q = (query || "").trim().toLowerCase();
    const results = [];

    if (operatorFilter === "all" || operatorFilter === "ctb") {
      for (const r of state.ctbRoutes) {
        if (
          !q ||
          r.route.toLowerCase().includes(q) ||
          r.orig_tc.toLowerCase().includes(q) ||
          r.dest_tc.toLowerCase().includes(q) ||
          r.orig_en.toLowerCase().includes(q) ||
          r.dest_en.toLowerCase().includes(q)
        ) {
          results.push({
            type: "ctb",
            badge: r.route,
            title: `${r.orig_tc} ⇄ ${r.dest_tc}`,
            sub: `${r.orig_en} - ${r.dest_en}`,
            raw: r
          });
          if (results.length >= 45 && operatorFilter === "ctb") break;
        }
      }
    }

    if (operatorFilter === "all" || operatorFilter === "gmb") {
      const regionNames = { HKI: "港島", KLN: "九龍", NT: "新界" };
      for (const region of ["HKI", "KLN", "NT"]) {
        for (const code of state.gmbRoutes[region] || []) {
          if (!q || code.toLowerCase().includes(q) || region.toLowerCase().includes(q) || regionNames[region].includes(q)) {
            results.push({
              type: "gmb",
              region,
              badge: code,
              title: `${regionNames[region]}專線小巴 ${code}`,
              sub: `區域：${region} · 點擊載入實時路線及車站`,
              raw: { region, route: code }
            });
            if (results.length >= 90) break;
          }
        }
      }
    }

    return results.slice(0, 60);
  }

  // Fetch Citybus stop detail with cache
  async function fetchCtbStop(stopId) {
    if (state.ctbStopCache.has(stopId)) return state.ctbStopCache.get(stopId);
    try {
      const res = await fetch(`${CTB_API}/stop/${encodeURIComponent(stopId)}`);
      if (!res.ok) return null;
      const json = await res.json();
      const d = json?.data;
      if (!d) return null;
      const obj = {
        id: stopId,
        name_tc: d.name_tc || stopId,
        name_en: d.name_en || "",
        lat: parseFloat(d.lat),
        lng: parseFloat(d.long)
      };
      if (Number.isNaN(obj.lat) || Number.isNaN(obj.lng)) return null;
      state.ctbStopCache.set(stopId, obj);
      return obj;
    } catch {
      return null;
    }
  }

  // Load FULL real stop sequence for ANY Citybus route
  async function loadCtbRouteStops(route, direction = "outbound") {
    const res = await fetch(`${CTB_API}/route-stop/ctb/${encodeURIComponent(route)}/${direction}`);
    if (!res.ok) return [];
    const json = await res.json();
    const list = json?.data || [];
    if (!list.length) return [];

    // Fetch stop details in controlled parallel batches (max 8 concurrent)
    const stops = new Array(list.length);
    const batchSize = 8;
    for (let i = 0; i < list.length; i += batchSize) {
      const slice = list.slice(i, i + batchSize);
      const fetched = await Promise.all(slice.map(item => fetchCtbStop(item.stop)));
      fetched.forEach((s, j) => {
        if (s) stops[i + j] = { ...s, seq: Number(slice[j].seq) };
      });
    }
    return stops.filter(Boolean);
  }

  async function fetchCtbEta(stopId, route) {
    try {
      const res = await fetch(`${CTB_API}/eta/ctb/${encodeURIComponent(stopId)}/${encodeURIComponent(route)}`);
      if (!res.ok) return [];
      const json = await res.json();
      const now = Date.now();
      return (json?.data || [])
        .filter(d => d.eta)
        .map(d => ({
          min: Math.max(0, Math.round((new Date(d.eta).getTime() - now) / 60000)),
          dest_tc: d.dest_tc || "",
          rmk_tc: d.rmk_tc || ""
        }))
        .filter(d => d.min <= 90)
        .slice(0, 3);
    } catch {
      return [];
    }
  }

  // Load FULL real route metadata & stop coordinates for ANY Green Minibus (GMB) route
  async function loadGmbRouteDetail(region, routeCode) {
    const key = `${region}|${routeCode}`;
    let meta = state.gmbMetaCache.get(key);
    if (!meta) {
      const res = await fetch(`${GMB_API}/route/${encodeURIComponent(region)}/${encodeURIComponent(routeCode)}`);
      if (!res.ok) return null;
      const json = await res.json();
      meta = json?.data || [];
      state.gmbMetaCache.set(key, meta);
    }
    if (!meta.length) return null;

    const first = meta[0];
    const dir = first.directions?.[0];
    if (!dir) return null;

    const rsRes = await fetch(`${GMB_API}/route-stop/${first.route_id}/${dir.route_seq}`);
    if (!rsRes.ok) return null;
    const rsJson = await rsRes.json();
    const rsList = rsJson?.data?.route_stops || [];

    const stops = new Array(rsList.length);
    const batchSize = 8;
    for (let i = 0; i < rsList.length; i += batchSize) {
      const slice = rsList.slice(i, i + batchSize);
      const fetched = await Promise.all(
        slice.map(async item => {
          const cached = state.gmbStopCache.get(item.stop_id);
          if (cached) return { ...cached, seq: item.stop_seq, name_tc: item.name_tc || cached.name_tc, name_en: item.name_en || cached.name_en };
          try {
            const sr = await fetch(`${GMB_API}/stop/${item.stop_id}`);
            if (!sr.ok) return null;
            const sj = await sr.json();
            const w = sj?.data?.coordinates?.wgs84;
            if (!w) return null;
            const obj = {
              id: item.stop_id,
              seq: item.stop_seq,
              name_tc: item.name_tc || `站 ${item.stop_seq}`,
              name_en: item.name_en || "",
              lat: Number(w.latitude),
              lng: Number(w.longitude)
            };
            state.gmbStopCache.set(item.stop_id, obj);
            return obj;
          } catch {
            return null;
          }
        })
      );
      fetched.forEach((s, j) => {
        if (s) stops[i + j] = s;
      });
    }

    return {
      routeId: first.route_id,
      routeSeq: dir.route_seq,
      route: routeCode,
      region,
      orig_tc: dir.orig_tc || "",
      dest_tc: dir.dest_tc || "",
      orig_en: dir.orig_en || "",
      dest_en: dir.dest_en || "",
      description_tc: first.description_tc || "",
      stops: stops.filter(Boolean)
    };
  }

  async function fetchGmbEta(routeId, routeSeq, stopSeq) {
    try {
      const res = await fetch(`${GMB_API}/eta/route-stop/${routeId}/${routeSeq}/${stopSeq}`);
      if (!res.ok) return [];
      const json = await res.json();
      const items = json?.data?.eta || [];
      return items
        .filter(e => e.diff != null && e.diff >= 0 && e.diff <= 90)
        .map(e => ({ min: Math.round(e.diff), rmk_tc: e.remarks_tc || "" }))
        .slice(0, 3);
    } catch {
      return [];
    }
  }

  // Keyword matching to surface relevant real Citybus (CTB) routes during trip planning
  function matchCtbForTrip(originName, destName) {
    if (!state.ctbRoutes.length || !originName || !destName) return [];
    const norm = s => (s || "").replace(/(站|碼頭|廣場|總站|百貨|商場|邨|苑|中心|大廈)/g, "").slice(0, 2);
    const oKey = norm(originName);
    const dKey = norm(destName);
    if (oKey.length < 2 || dKey.length < 2) return [];

    const out = [];
    for (const r of state.ctbRoutes) {
      const hitFwd = r.orig_tc.includes(oKey) && r.dest_tc.includes(dKey);
      const hitRev = r.orig_tc.includes(dKey) && r.dest_tc.includes(oKey);
      if (hitFwd || hitRev) {
        out.push({
          ...r,
          direction: hitFwd ? "outbound" : "inbound",
          displayOrig: hitFwd ? r.orig_tc : r.dest_tc,
          displayDest: hitFwd ? r.dest_tc : r.orig_tc
        });
      }
      if (out.length >= 6) break;
    }
    return out;
  }

  window.HKCTBGMB = {
    state,
    init,
    getSummary,
    searchDirectory,
    loadCtbRouteStops,
    fetchCtbEta,
    loadGmbRouteDetail,
    fetchGmbEta,
    matchCtbForTrip
  };
})();
