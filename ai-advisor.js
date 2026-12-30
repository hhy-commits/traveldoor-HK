// Real Gemini AI LLM Conversational Transit Advisor
// Uses Gemini REST API (default model: gemini-3.8-flash)
(() => {
  "use strict";

  const KEY_STORAGE = "hk_transit_gemini_key";
  const MODEL_STORAGE = "hk_transit_gemini_model";
  const DEFAULT_MODEL = "gemini-3.8-flash";

  const SYSTEM_PROMPT = `你係「隨意門出行 AI 助手」，一位熟悉香港交通（港鐵 MTR、九巴/龍運 KMB/LWB、城巴 CTB、綠色專線小巴 GMB）嘅友善本地出行顧問。
請用自然、簡潔、有幫助嘅香港繁體中文（可適度夾雜親切廣東話，唔好太長篇大論）回答用戶問題。

你會收到：
- 現在香港時間
- 用戶目前起點同目的地
- 目前篩選偏好（輪椅友善、最少步行、目標到達時間）
- 系統即時計算到嘅真實路線列表（含車程分鐘、步行米數、站數、轉車次數、無障礙資訊、到達時間建議）

請嚴格以 JSON 格式回覆（唔好加 markdown code fence）：
{
  "reply": "你對用戶嘅直接回覆（可用 <strong> 強調重點，限 2-4 句，清楚解釋點解推薦該路線，包括時間、步行或無障礙考量）",
  "actions": {
    "wheelchair": true | false | null,
    "minWalk": true | false | null,
    "avoidUphill": true | false | null,
    "arriveBy": "HH:MM" | "" | null,
    "sortMode": "smart" | "mtr" | "bus" | "ctb" | "minibus" | "walk" | "time" | "direct" | null
  }
}

注意：
- 若用戶提到輪椅/BB車/推車/行動不便/無障礙，將 actions.wheelchair 設為 true，並優先推薦港鐵或低地台巴士，提醒避免一般非低地台小巴。
- 若用戶提到唔想行太遠/最近步行，將 actions.minWalk 設為 true 及 sortMode 設為 "walk"。
- 若用戶提到上斜/斜路/長者/膝頭/唔好行咁斜/平路，將 actions.avoidUphill 設為 true，並根據各路線嘅 totalUphillM 及 slope 數據推薦最平路/少上斜方案。
- 若用戶提到幾點到達（例如「15:30前到」「3點半」「半個鐘後」），換算成 24 小時制 HH:MM 填入 actions.arriveBy。
- 若用戶問邊種交通最合適或做追問（例如「帶大件行李點好」「落雨點搭最好」「如果唔趕時間呢」），根據實時路線數據自由作答，無需要改嘅 action 欄位設為 null。`;

  const state = {
    history: [] // [{ role: "user"|"model", text }]
  };

  function getApiKey() {
    return (localStorage.getItem(KEY_STORAGE) || "").trim();
  }

  function setApiKey(key) {
    const clean = (key || "").trim();
    if (clean) localStorage.setItem(KEY_STORAGE, clean);
    else localStorage.removeItem(KEY_STORAGE);
  }

  function getModel() {
    return localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL;
  }

  function setModel(model) {
    localStorage.setItem(MODEL_STORAGE, model || DEFAULT_MODEL);
  }

  function isConfigured() {
    return getApiKey().length > 10;
  }

  function resetHistory() {
    state.history = [];
  }

  async function callGemini(apiKey, model, payload) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    return await res.json();
  }

  async function testConnection(tempKey, tempModel) {
    const key = (tempKey || getApiKey()).trim();
    const model = tempModel || getModel();
    if (!key) throw new Error("請先輸入 Gemini API Key");

    const data = await callGemini(key, model, {
      contents: [{ role: "user", parts: [{ text: "請只回覆：OK" }] }],
      generationConfig: { maxOutputTokens: 16 }
    });
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    return { ok: true, model, sample: text.trim() };
  }

  async function ask({ userMessage, origin, dest, prefs, routes }) {
    const apiKey = getApiKey();
    if (!apiKey) {
      return { usedLlm: false, error: "NO_KEY" };
    }

    const model = getModel();
    const now = new Date();
    const nowStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const compactRoutes = (routes || []).slice(0, 12).map(r => ({
      mode: r.mode,
      route: r.legs.map(l => l.routeInfo.route).join(" 轉 "),
      type: r.type,
      estMin: r.totalEstMin,
      walkMeters: r.totalWalkDist,
      totalUphillM: r.terrain?.totalUphillM ?? null,
      slope: r.terrain?.badgeText ?? null,
      stops: r.totalStops,
      wheelchairOk: r.wheelchairOk,
      fromStop: r.legs[0].boardStop.name_tc,
      toStop: r.legs[r.legs.length - 1].alightStop.name_tc
    }));

    const contextBlock = JSON.stringify({
      hkTimeNow: nowStr,
      origin: origin ? origin.name : null,
      destination: dest ? dest.name : null,
      currentPrefs: prefs,
      availableRoutes: compactRoutes
    });

    const contents = [
      ...state.history.slice(-6).map(h => ({
        role: h.role,
        parts: [{ text: h.text }]
      })),
      {
        role: "user",
        parts: [{ text: `【即時交通狀況】${contextBlock}\n\n【用戶提問】${userMessage}` }]
      }
    ];

    const data = await callGemini(apiKey, model, {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 512,
        responseMimeType: "application/json"
      }
    });

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    let parsed;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = { reply: rawText || "未能解析 AI 回覆，請再試一次。", actions: {} };
    }

    // Save short conversational history
    state.history.push({ role: "user", text: userMessage });
    state.history.push({ role: "model", text: parsed.reply || "" });
    if (state.history.length > 12) state.history = state.history.slice(-12);

    return {
      usedLlm: true,
      model,
      reply: parsed.reply || "",
      actions: parsed.actions || {}
    };
  }

  window.HKAIAdvisor = {
    getApiKey,
    setApiKey,
    getModel,
    setModel,
    isConfigured,
    resetHistory,
    testConnection,
    ask,
    getHistory: () => state.history
  };
})();
