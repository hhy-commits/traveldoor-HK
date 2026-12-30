// Real Open-Data Terrain & Slope Analyzer for Hong Kong walking segments
// Uses Open-Meteo Elevation API (free, no key, up to 100 coords/request)
(() => {
  "use strict";

  const ELEV_API = "https://api.open-meteo.com/v1/elevation";
  const cache = new Map(); // "lat4,lng4" -> meters (number)

  function coordKey(lat, lng) {
    return `${lat.toFixed(4)},${lng.toFixed(4)}`;
  }

  // Batch fetch elevations for an array of { lat, lng } points (with cache)
  async function fetchElevations(points) {
    const uniqueMissing = [];
    const missingKeys = new Set();

    for (const p of points) {
      if (!p || Number.isNaN(p.lat) || Number.isNaN(p.lng)) continue;
      const k = coordKey(p.lat, p.lng);
      if (!cache.has(k) && !missingKeys.has(k)) {
        missingKeys.add(k);
        uniqueMissing.push({ key: k, lat: p.lat, lng: p.lng });
      }
    }

    // Fetch in chunks of 90 coordinates
    const chunkSize = 90;
    for (let i = 0; i < uniqueMissing.length; i += chunkSize) {
      const slice = uniqueMissing.slice(i, i + chunkSize);
      const lats = slice.map(p => p.lat.toFixed(5)).join(",");
      const lngs = slice.map(p => p.lng.toFixed(5)).join(",");
      try {
        const res = await fetch(`${ELEV_API}?latitude=${lats}&longitude=${lngs}`);
        if (!res.ok) continue;
        const json = await res.json();
        const elevs = json?.elevation;
        if (Array.isArray(elevs)) {
          slice.forEach((p, idx) => {
            const val = Number(elevs[idx]);
            if (!Number.isNaN(val)) cache.set(p.key, val);
          });
        }
      } catch {
        // Silently degrade if elevation API is temporarily unreachable
      }
    }

    return points.map(p => {
      if (!p) return null;
      return cache.has(coordKey(p.lat, p.lng)) ? cache.get(coordKey(p.lat, p.lng)) : null;
    });
  }

  // Analyze slope between two coordinates given distance in meters
  function analyzeWalkSlope(fromPoint, toPoint, distMeters) {
    const fromElev = fromPoint ? cache.get(coordKey(fromPoint.lat, fromPoint.lng)) : undefined;
    const toElev = toPoint ? cache.get(coordKey(toPoint.lat, toPoint.lng)) : undefined;
    if (fromElev == null || toElev == null) {
      return null;
    }

    const elevDiff = Math.round(toElev - fromElev);
    const absDiff = Math.abs(elevDiff);
    const effDist = Math.max(distMeters || 0, 25);
    const gradePct = Math.round((elevDiff / effDist) * 1000) / 10; // 1 decimal

    let level = "flat";
    let label = "平路";
    let shortTag = "平路";
    let icon = "🟢";

    if (elevDiff <= -4 && gradePct <= -3) {
      level = "downhill";
      label = `落斜 ${elevDiff} 米（省力）`;
      shortTag = `落斜 ${elevDiff}m`;
      icon = "↘️";
    } else if (elevDiff >= 12 || (elevDiff >= 6 && gradePct >= 6)) {
      level = "steep";
      label = `較斜上坡 +${elevDiff} 米（約 ${gradePct}%）`;
      shortTag = `上斜 +${elevDiff}m`;
      icon = "⛰️";
    } else if (elevDiff >= 4 && gradePct >= 3) {
      level = "gentle";
      label = `微上斜 +${elevDiff} 米（約 ${gradePct}%）`;
      shortTag = `微斜 +${elevDiff}m`;
      icon = "↗️";
    } else if (absDiff >= 1) {
      shortTag = `平路 ${elevDiff > 0 ? `+${elevDiff}` : elevDiff}m`;
      label = `大致平路（${elevDiff > 0 ? `+${elevDiff}` : elevDiff} 米）`;
    }

    return {
      fromElev: Math.round(fromElev),
      toElev: Math.round(toElev),
      elevDiff,
      uphillM: Math.max(0, elevDiff),
      gradePct,
      level,
      label,
      shortTag,
      icon
    };
  }

  // Enrich computed routes with real elevation & slope metrics
  async function enrichRoutes(origin, dest, routes) {
    if (!origin || !dest || !routes.length) return routes;

    const top = routes.slice(0, 24);
    const points = [origin, dest];
    for (const r of top) {
      const leg0 = r.legs[0];
      const legLast = r.legs[r.legs.length - 1];
      points.push(leg0.boardStop, legLast.alightStop);
    }

    await fetchElevations(points);

    for (const r of top) {
      const leg0 = r.legs[0];
      const legLast = r.legs[r.legs.length - 1];
      const walkToSlope = analyzeWalkSlope(origin, leg0.boardStop, r.walkToDist);
      const walkFromSlope = analyzeWalkSlope(legLast.alightStop, dest, r.walkFromDist);

      if (walkToSlope || walkFromSlope) {
        const totalUphillM = (walkToSlope?.uphillM || 0) + (walkFromSlope?.uphillM || 0);
        const maxGradePct = Math.max(walkToSlope?.gradePct || 0, walkFromSlope?.gradePct || 0);

        let overall = "flat";
        if (walkToSlope?.level === "steep" || walkFromSlope?.level === "steep" || totalUphillM >= 15) {
          overall = "steep";
        } else if (walkToSlope?.level === "gentle" || walkFromSlope?.level === "gentle" || totalUphillM >= 6) {
          overall = "gentle";
        } else if ((walkToSlope?.elevDiff || 0) + (walkFromSlope?.elevDiff || 0) <= -5) {
          overall = "downhill";
        }

        const badgeText =
          overall === "steep"
            ? `較斜上坡 +${totalUphillM}m`
            : overall === "gentle"
              ? `微上斜 +${totalUphillM}m`
              : overall === "downhill"
                ? `主要落斜/平路`
                : `大致平路`;

        r.terrain = {
          walkToSlope,
          walkFromSlope,
          totalUphillM,
          maxGradePct,
          overall,
          badgeText
        };
      }
    }

    return routes;
  }

  window.HKTerrain = {
    fetchElevations,
    analyzeWalkSlope,
    enrichRoutes
  };
})();
