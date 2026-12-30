// Hong Kong MTR Open Network Data + Dijkstra Router + Live Next Train API
// Live ETA endpoint: https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php?line={LINE}&sta={STA}&lang=TC
(() => {
  "use strict";

  const MTR_API = "https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php";

  const LINES = {
    ISL: { code: "ISL", name_tc: "港島綫", name_en: "Island Line", color: "#007DC5" },
    TWL: { code: "TWL", name_tc: "荃灣綫", name_en: "Tsuen Wan Line", color: "#ED1D24" },
    KTL: { code: "KTL", name_tc: "觀塘綫", name_en: "Kwun Tong Line", color: "#00AB4E" },
    TKL: { code: "TKL", name_tc: "將軍澳綫", name_en: "Tseung Kwan O Line", color: "#7D499D" },
    TML: { code: "TML", name_tc: "屯馬綫", name_en: "Tuen Ma Line", color: "#923011" },
    EAL: { code: "EAL", name_tc: "東鐵綫", name_en: "East Rail Line", color: "#53B7E8" },
    TCL: { code: "TCL", name_tc: "東涌綫", name_en: "Tung Chung Line", color: "#F7943E" },
    AEL: { code: "AEL", name_tc: "機場快綫", name_en: "Airport Express", color: "#00888A" },
    SIL: { code: "SIL", name_tc: "南港島綫", name_en: "South Island Line", color: "#BAC429" },
    DRL: { code: "DRL", name_tc: "迪士尼綫", name_en: "Disneyland Resort Line", color: "#F173AC" }
  };

  // Station code -> [name_tc, name_en, lat, lng, wheelchairLiftTip]
  const STATIONS = {
    // Island Line (ISL)
    KET: ["堅尼地城", "Kennedy Town", 22.2814, 114.1286],
    HKU: ["香港大學", "HKU", 22.2840, 114.1356],
    SYP: ["西營盤", "Sai Ying Pun", 22.2859, 114.1426],
    SHW: ["上環", "Sheung Wan", 22.2869, 114.1518],
    CEN: ["中環", "Central", 22.2819, 114.1583],
    ADM: ["金鐘", "Admiralty", 22.2790, 114.1655],
    WAC: ["灣仔", "Wan Chai", 22.2775, 114.1731],
    CAB: ["銅鑼灣", "Causeway Bay", 22.2802, 114.1850],
    TIH: ["天后", "Tin Hau", 22.2827, 114.1917],
    FOH: ["炮台山", "Fortress Hill", 22.2877, 114.1939],
    NOP: ["北角", "North Point", 22.2908, 114.2007],
    QUB: ["鰂魚涌", "Quarry Bay", 22.2879, 114.2096],
    TAK: ["太古", "Tai Koo", 22.2846, 114.2165],
    SWH: ["西灣河", "Sai Wan Ho", 22.2821, 114.2221],
    SKW: ["筲箕灣", "Shau Kei Wan", 22.2791, 114.2286],
    HFC: ["杏花邨", "Heng Fa Chuen", 22.2768, 114.2395],
    CHW: ["柴灣", "Chai Wan", 22.2647, 114.2371],

    // Tsuen Wan Line (TWL)
    TST: ["尖沙咀", "Tsim Sha Tsui", 22.2979, 114.1722],
    JOR: ["佐敦", "Jordan", 22.3049, 114.1717],
    YMT: ["油麻地", "Yau Ma Tei", 22.3132, 114.1707],
    MOK: ["旺角", "Mong Kok", 22.3193, 114.1694],
    PRE: ["太子", "Prince Edward", 22.3245, 114.1683],
    SSP: ["深水埗", "Sham Shui Po", 22.3309, 114.1622],
    CSW: ["長沙灣", "Cheung Sha Wan", 22.3355, 114.1563],
    LCK: ["荔枝角", "Lai Chi Kok", 22.3374, 114.1483],
    MEF: ["美孚", "Mei Foo", 22.3377, 114.1376],
    LAK: ["荔景", "Lai King", 22.3484, 114.1261],
    KWF: ["葵芳", "Kwai Fong", 22.3570, 114.1279],
    KWH: ["葵興", "Kwai Hing", 22.3633, 114.1312],
    TWH: ["大窩口", "Tai Wo Hau", 22.3709, 114.1251],
    TSW: ["荃灣", "Tsuen Wan", 22.3736, 114.1178],

    // Kwun Tong Line (KTL)
    WHA: ["黃埔", "Whampoa", 22.3052, 114.1897],
    HOM: ["何文田", "Ho Man Tin", 22.3092, 114.1827],
    SKM: ["石硤尾", "Shek Kip Mei", 22.3321, 114.1687],
    KOT: ["九龍塘", "Kowloon Tong", 22.3369, 114.1761],
    LOF: ["樂富", "Lok Fu", 22.3381, 114.1872],
    WTS: ["黃大仙", "Wong Tai Sin", 22.3418, 114.1939],
    DIH: ["鑽石山", "Diamond Hill", 22.3401, 114.2016],
    CHH: ["彩虹", "Choi Hung", 22.3350, 114.2089],
    KOB: ["九龍灣", "Kowloon Bay", 22.3235, 114.2143],
    NTK: ["牛頭角", "Ngau Tau Kok", 22.3154, 114.2191],
    KWT: ["觀塘", "Kwun Tong", 22.3122, 114.2264],
    LAT: ["藍田", "Lam Tin", 22.3067, 114.2332],
    YAT: ["油塘", "Yau Tong", 22.2977, 114.2374],
    TIK: ["調景嶺", "Tiu Keng Leng", 22.3042, 114.2525],

    // Tseung Kwan O Line (TKL)
    TKO: ["將軍澳", "Tseung Kwan O", 22.3075, 114.2600],
    HAH: ["坑口", "Hang Hau", 22.3157, 114.2644],
    POA: ["寶琳", "Po Lam", 22.3225, 114.2581],
    LHP: ["康城", "LOHAS Park", 22.2957, 114.2688],

    // Tuen Ma Line (TML)
    WKS: ["烏溪沙", "Wu Kai Sha", 22.4291, 114.2438],
    MOS: ["馬鞍山", "Ma On Shan", 22.4248, 114.2316],
    HEO: ["恆安", "Heng On", 22.4178, 114.2259],
    TSH: ["大水坑", "Tai Shui Hang", 22.4088, 114.2232],
    SHM: ["石門", "Shek Mun", 22.3879, 114.2084],
    CIO: ["第一城", "City One", 22.3827, 114.2036],
    STW: ["沙田圍", "Sha Tin Wai", 22.3771, 114.1950],
    CKT: ["車公廟", "Che Kung Temple", 22.3749, 114.1862],
    TAW: ["大圍", "Tai Wai", 22.3730, 114.1786],
    HIK: ["顯徑", "Hin Keng", 22.3645, 114.1707],
    KAT: ["啟德", "Kai Tak", 22.3304, 114.1984],
    SUW: ["宋皇臺", "Sung Wong Toi", 22.3257, 114.1912],
    TKW: ["土瓜灣", "To Kwa Wan", 22.3170, 114.1873],
    HUH: ["紅磡", "Hung Hom", 22.3030, 114.1816],
    ETS: ["尖東", "East Tsim Sha Tsui", 22.2956, 114.1753],
    AUS: ["柯士甸", "Austin", 22.3046, 114.1665],
    NAC: ["南昌", "Nam Cheong", 22.3267, 114.1534],
    TWW: ["荃灣西", "Tsuen Wan West", 22.3687, 114.1099],
    KSR: ["錦上路", "Kam Sheung Road", 22.4348, 114.0634],
    YUL: ["元朗", "Yuen Long", 22.4461, 114.0352],
    LOP: ["朗屏", "Long Ping", 22.4478, 114.0253],
    TIS: ["天水圍", "Tin Shui Wai", 22.4480, 114.0041],
    SIH: ["兆康", "Siu Hong", 22.4119, 113.9788],
    TUM: ["屯門", "Tuen Mun", 22.3953, 113.9731],

    // East Rail Line (EAL)
    EXC: ["會展", "Exhibition Centre", 22.2816, 114.1751],
    MKK: ["旺角東", "Mong Kok East", 22.3222, 114.1729],
    SHT: ["沙田", "Sha Tin", 22.3827, 114.1875],
    FOT: ["火炭", "Fo Tan", 22.3952, 114.1983],
    UNI: ["大學", "University", 22.4133, 114.2102],
    TAP: ["大埔墟", "Tai Po Market", 22.4446, 114.1704],
    TWO: ["太和", "Tai Wo", 22.4511, 114.1613],
    FAN: ["粉嶺", "Fanling", 22.4922, 114.1387],
    SHS: ["上水", "Sheung Shui", 22.5011, 114.1280],
    LOW: ["羅湖", "Lo Wu", 22.5284, 114.1133],
    LMC: ["落馬洲", "Lok Ma Chau", 22.5146, 114.0656],

    // Tung Chung Line (TCL) & Airport Express (AEL)
    HOK: ["香港", "Hong Kong", 22.2849, 114.1582],
    KOW: ["九龍", "Kowloon", 22.3049, 114.1615],
    OLY: ["奧運", "Olympic", 22.3178, 114.1603],
    TSY: ["青衣", "Tsing Yi", 22.3585, 114.1069],
    SUN: ["欣澳", "Sunny Bay", 22.3318, 114.0289],
    TUC: ["東涌", "Tung Chung", 22.2892, 113.9416],
    AIR: ["機場", "Airport", 22.3156, 113.9367],
    AWE: ["博覽館", "AsiaWorld-Expo", 22.3215, 113.9411],

    // South Island Line (SIL)
    OCP: ["海洋公園", "Ocean Park", 22.2484, 114.1743],
    WCH: ["黃竹坑", "Wong Chuk Hang", 22.2482, 114.1682],
    LET: ["利東", "Lei Tung", 22.2423, 114.1558],
    SOH: ["海怡半島", "South Horizons", 22.2426, 114.1492],

    // Disneyland Resort Line (DRL)
    DIS: ["迪士尼", "Disneyland Resort", 22.3156, 114.0450]
  };

  // Ordered sequences for each line
  const LINE_SEQUENCES = {
    ISL: ["KET", "HKU", "SYP", "SHW", "CEN", "ADM", "WAC", "CAB", "TIH", "FOH", "NOP", "QUB", "TAK", "SWH", "SKW", "HFC", "CHW"],
    TWL: ["CEN", "ADM", "TST", "JOR", "YMT", "MOK", "PRE", "SSP", "CSW", "LCK", "MEF", "LAK", "KWF", "KWH", "TWH", "TSW"],
    KTL: ["WHA", "HOM", "YMT", "MOK", "PRE", "SKM", "KOT", "LOF", "WTS", "DIH", "CHH", "KOB", "NTK", "KWT", "LAT", "YAT", "TIK"],
    TKL: ["NOP", "QUB", "YAT", "TIK", "TKO", "HAH", "POA"],
    TKL_LHP: ["NOP", "QUB", "YAT", "TIK", "TKO", "LHP"],
    TML: ["WKS", "MOS", "HEO", "TSH", "SHM", "CIO", "STW", "CKT", "TAW", "HIK", "DIH", "KAT", "SUW", "TKW", "HOM", "HUH", "ETS", "AUS", "NAC", "MEF", "TWW", "KSR", "YUL", "LOP", "TIS", "SIH", "TUM"],
    EAL: ["ADM", "EXC", "HUH", "MKK", "KOT", "TAW", "SHT", "FOT", "UNI", "TAP", "TWO", "FAN", "SHS", "LOW"],
    EAL_LMC: ["ADM", "EXC", "HUH", "MKK", "KOT", "TAW", "SHT", "FOT", "UNI", "TAP", "TWO", "FAN", "SHS", "LMC"],
    TCL: ["HOK", "KOW", "OLY", "NAC", "LAK", "TSY", "SUN", "TUC"],
    AEL: ["HOK", "KOW", "TSY", "AIR", "AWE"],
    SIL: ["ADM", "OCP", "WCH", "LET", "SOH"],
    DRL: ["SUN", "DIS"]
  };

  // Walking interchange links between differently-coded stations [staA, staB, walkMin]
  const WALK_TRANSFERS = [
    ["CEN", "HOK", 5],
    ["TST", "ETS", 5],
    ["MOK", "MKK", 8]
  ];

  // Build adjacency graph keyed by `${line}|${sta}`
  const graph = new Map();
  const stationLines = new Map(); // sta -> [lineCode]

  function ensureNode(key) {
    if (!graph.has(key)) graph.set(key, []);
  }

  function addEdge(from, to, min, type, line) {
    ensureNode(from);
    graph.get(from).push({ to, min, type, line });
  }

  for (const [seqKey, seq] of Object.entries(LINE_SEQUENCES)) {
    const line = seqKey.split("_")[0];
    for (let i = 0; i < seq.length; i++) {
      const sta = seq[i];
      if (!stationLines.has(sta)) stationLines.set(sta, new Set());
      stationLines.get(sta).add(line);

      const node = `${line}|${sta}`;
      ensureNode(node);

      if (i > 0) {
        const prev = seq[i - 1];
        const prevNode = `${line}|${prev}`;
        // Express legs on AEL take longer per hop
        const hopMin = line === "AEL" ? 7 : line === "TCL" && ((prev === "TSY" && sta === "SUN") || (prev === "SUN" && sta === "TUC")) ? 7 : 2.3;
        addEdge(prevNode, node, hopMin, "ride", line);
        addEdge(node, prevNode, hopMin, "ride", line);
      }
    }
  }

  // Same-station transfers
  for (const [sta, lineSet] of stationLines.entries()) {
    const arr = Array.from(lineSet);
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const a = `${arr[i]}|${sta}`;
        const b = `${arr[j]}|${sta}`;
        addEdge(a, b, 3.5, "transfer", null);
        addEdge(b, a, 3.5, "transfer", null);
      }
    }
  }

  // Pedestrian tunnel interchanges
  for (const [staA, staB, walkMin] of WALK_TRANSFERS) {
    const linesA = Array.from(stationLines.get(staA) || []);
    const linesB = Array.from(stationLines.get(staB) || []);
    for (const la of linesA) {
      for (const lb of linesB) {
        addEdge(`${la}|${staA}`, `${lb}|${staB}`, walkMin, "walk_transfer", null);
        addEdge(`${lb}|${staB}`, `${la}|${staA}`, walkMin, "walk_transfer", null);
      }
    }
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findNearestStations(lat, lng, maxDist = 1800, limit = 3) {
    const list = [];
    for (const [code, info] of Object.entries(STATIONS)) {
      const dist = haversineMeters(lat, lng, info[2], info[3]);
      if (dist <= maxDist) {
        list.push({
          code,
          name_tc: info[0],
          name_en: info[1],
          lat: info[2],
          lng: info[3],
          dist,
          lines: Array.from(stationLines.get(code) || [])
        });
      }
    }
    list.sort((a, b) => a.dist - b.dist);
    return list.slice(0, limit);
  }

  function runDijkstra(startSta, endSta) {
    if (startSta === endSta) return null;
    const startLines = Array.from(stationLines.get(startSta) || []);
    const endLines = new Set(stationLines.get(endSta) || []);
    if (!startLines.length || !endLines.size) return null;

    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    const pq = [];

    for (const l of startLines) {
      const node = `${l}|${startSta}`;
      dist.set(node, 0);
      pq.push({ node, cost: 0 });
    }

    let goalNode = null;
    while (pq.length) {
      pq.sort((a, b) => a.cost - b.cost);
      const { node, cost } = pq.shift();
      if (visited.has(node)) continue;
      visited.add(node);

      const [, sta] = node.split("|");
      if (sta === endSta) {
        goalNode = node;
        break;
      }

      for (const edge of graph.get(node) || []) {
        if (visited.has(edge.to)) continue;
        const newCost = cost + edge.min;
        if (newCost < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, newCost);
          prev.set(edge.to, { from: node, edge });
          pq.push({ node: edge.to, cost: newCost });
        }
      }
    }

    if (!goalNode) return null;

    // Reconstruct path into legs
    const pathEdges = [];
    let curr = goalNode;
    while (prev.has(curr)) {
      const p = prev.get(curr);
      pathEdges.unshift({ from: p.from, to: curr, edge: p.edge });
      curr = p.from;
    }

    const legs = [];
    let currentLeg = null;
    let totalRideMin = 0;

    for (const step of pathEdges) {
      const [fromLine, fromSta] = step.from.split("|");
      const [toLine, toSta] = step.to.split("|");

      if (step.edge.type === "ride") {
        if (!currentLeg || currentLeg.line !== fromLine) {
          currentLeg = {
            line: fromLine,
            lineInfo: LINES[fromLine],
            stops: [makeStaObj(fromSta)],
            estMin: 0
          };
          legs.push(currentLeg);
        }
        currentLeg.stops.push(makeStaObj(toSta));
        currentLeg.estMin += step.edge.min;
        totalRideMin += step.edge.min;
      } else {
        currentLeg = null;
        totalRideMin += step.edge.min;
      }
    }

    for (const leg of legs) {
      leg.boardStop = leg.stops[0];
      leg.alightStop = leg.stops[leg.stops.length - 1];
      leg.numStops = Math.max(1, leg.stops.length - 1);
      leg.busEstMin = Math.max(2, Math.round(leg.estMin));
    }

    return {
      legs,
      rideMin: Math.round(totalRideMin)
    };
  }

  function makeStaObj(code) {
    const info = STATIONS[code];
    return {
      id: `MTR_${code}`,
      code,
      name_tc: `${info[0]}站`,
      name_en: `${info[1]} Station`,
      lat: info[2],
      lng: info[3]
    };
  }

  function computeMtrRoutes(origin, dest) {
    const startStas = findNearestStations(origin.lat, origin.lng, 1600, 2);
    const destStas = findNearestStations(dest.lat, dest.lng, 1600, 2);
    if (!startStas.length || !destStas.length) return [];

    const candidates = new Map();

    for (const s of startStas) {
      for (const d of destStas) {
        if (s.code === d.code) continue;
        const res = runDijkstra(s.code, d.code);
        if (!res || !res.legs.length) continue;

        const walkToDist = Math.round(s.dist);
        const walkFromDist = Math.round(d.dist);
        const walkToMin = Math.max(1, Math.round(walkToDist / 72));
        const walkFromMin = Math.max(1, Math.round(walkFromDist / 72));
        const totalEstMin = walkToMin + res.rideMin + walkFromMin;
        const totalStops = res.legs.reduce((sum, l) => sum + l.numStops, 0);
        const transferCount = res.legs.length - 1;
        const sig = res.legs.map(l => `${l.line}:${l.boardStop.code}-${l.alightStop.code}`).join(">");

        const item = {
          id: `MTR|${sig}`,
          mode: "mtr",
          type: transferCount === 0 ? "direct" : "transfer",
          wheelchairOk: true,
          wheelchairNote: "港鐵站均設有無障礙升降機及輪椅空間",
          legs: res.legs.map(l => ({
            routeInfo: {
              route: l.lineInfo.name_tc,
              shortCode: l.lineInfo.code,
              color: l.lineInfo.color,
              dest_tc: l.alightStop.name_tc,
              isMtr: true
            },
            boardStop: l.boardStop,
            alightStop: l.alightStop,
            stops: l.stops,
            numStops: l.numStops,
            busEstMin: l.busEstMin
          })),
          walkToDist,
          walkFromDist,
          transferWalkDist: 0,
          totalWalkDist: walkToDist + walkFromDist,
          totalStops,
          totalEstMin,
          smartScore: totalEstMin * 10 + ((walkToDist + walkFromDist) / 50) * 3.8 + transferCount * 22
        };

        const prev = candidates.get(sig);
        if (!prev || item.smartScore < prev.smartScore) {
          candidates.set(sig, item);
        }
      }
    }

    return Array.from(candidates.values())
      .sort((a, b) => a.smartScore - b.smartScore)
      .slice(0, 3);
  }

  async function fetchMtrEta(line, sta) {
    try {
      const res = await fetch(`${MTR_API}?line=${encodeURIComponent(line)}&sta=${encodeURIComponent(sta)}&lang=TC`);
      if (!res.ok) return [];
      const json = await res.json();
      const key = `${line}-${sta}`;
      const block = json?.data?.[key];
      if (!block) return [];

      const now = Date.now();
      const merged = [...(block.UP || []), ...(block.DOWN || [])]
        .filter(t => t.time)
        .map(t => {
          const min = Math.max(0, Math.round((new Date(t.time.replace(" ", "T") + "+08:00").getTime() - now) / 60000));
          return { min, dest: t.dest, plat: t.plat };
        })
        .filter(t => t.min <= 60)
        .sort((a, b) => a.min - b.min)
        .slice(0, 3);

      return merged;
    } catch {
      return [];
    }
  }

  window.HKMTR = {
    LINES,
    STATIONS,
    findNearestStations,
    computeMtrRoutes,
    fetchMtrEta
  };
})();
