// ==========================================
// 24/7 Multi-Coin Cloud Sync + Telegram Alert Bot
// วางโค้ดนี้ใน Google Sheets -> Extensions -> Apps Script (ไฟล์ Code.gs)
// ==========================================
const GLOBAL_CONFIG = {
  SHEET_ID: '1y4kGr0ZdOBDr2pO5bc8UBh_vksoORCq42mjUzIm-_6s',
  STATE_SHEET: 'App_State',
  COOLDOWN_MINUTES: 15,
  TELEGRAM_TOKEN: '9079213237:AAHPIDc2Ms2JDtDjts0a-8n1eHdEtG-3pAw',
  CHAT_ID: '7652865323'
};

// ค่าเริ่มต้น (หากยังไม่ได้ซิงก์จากหน้าเว็บ GitHub Pages)
const DEFAULT_COINS = [
  {
    symbol: 'XAUT/USDT',
    okxId: 'XAUT-USDT',
    compactSym: 'XAUTUSDT',
    mode: 'grid',
    anchorPrice: 3577.0,
    targetValue: 50,
    tpPct: 3.0,
    buyDropPct: 3.0,
    preAlertPct: 0.5
  },
  {
    symbol: 'WTI/USD',
    okxId: 'WTI-USD',
    compactSym: 'WTIUSD',
    mode: 'grid',
    anchorPrice: 80.93,
    targetValue: 50,
    tpPct: 3.0,
    buyDropPct: 3.0,
    preAlertPct: 0.5
  },
  {
    symbol: 'XAG/USDT',
    okxId: 'XAG-USDT',
    compactSym: 'XAGUSDT',
    mode: 'grid',
    anchorPrice: 42.60,
    targetValue: 50,
    tpPct: 3.0,
    buyDropPct: 3.0,
    preAlertPct: 0.5
  }
];

// --- 1. Web App API: ดึงข้อมูลพอร์ตข้ามเครื่อง ---
function doGet(e) {
  try {
    const ss = SpreadsheetApp.openById(GLOBAL_CONFIG.SHEET_ID);
    const sh = ss.getSheetByName(GLOBAL_CONFIG.STATE_SHEET);
    const raw = sh ? sh.getRange('A1').getValue() : '';
    const data = raw ? JSON.parse(raw) : null;
    return jsonResponse_({ ok: true, data: data });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

// --- 2. Web App API: บันทึกข้อมูลพอร์ตจาก GitHub Pages ลง Google Sheets ---
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (body.action === 'save' && body.data) {
      const ss = SpreadsheetApp.openById(GLOBAL_CONFIG.SHEET_ID);
      let sh = ss.getSheetByName(GLOBAL_CONFIG.STATE_SHEET);
      if (!sh) sh = ss.insertSheet(GLOBAL_CONFIG.STATE_SHEET);
      sh.getRange('A1').setValue(JSON.stringify(body.data));
      sh.getRange('A2').setValue('Last Synced: ' + (body.updatedAt || new Date().toISOString()));
      return jsonResponse_({ ok: true });
    }
    return jsonResponse_({ ok: false, error: 'Invalid payload' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// --- 3. บอทเฝ้าราคา 24/7 (อ่านเหรียญล่าสุดจากแท็บ App_State อัตโนมัติ) ---
function getActiveCoins_() {
  try {
    const ss = SpreadsheetApp.openById(GLOBAL_CONFIG.SHEET_ID);
    const sh = ss.getSheetByName(GLOBAL_CONFIG.STATE_SHEET);
    const raw = sh ? sh.getRange('A1').getValue() : '';
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.coins) && parsed.coins.length) {
        return parsed.coins.map((c) => {
          const lastTrade = (c.trades && c.trades.length) ? c.trades[c.trades.length - 1].price : c.livePrice;
          const sym = (c.symbol || 'XAUT/USDT').toUpperCase();
          return {
            symbol: sym,
            okxId: sym.indexOf('/') >= 0 ? sym.replace('/', '-') : sym + '-USDT',
            compactSym: sym.replace('/', ''),
            mode: c.mode || 'grid',
            anchorPrice: c.anchorMode === 'custom' ? Number(c.customAnchor || lastTrade) : Number(lastTrade || c.livePrice),
            targetValue: Number(c.targetValue || 50),
            tpPct: Number(c.tpPct || 3),
            buyDropPct: Number(c.buyDropPct || 3),
            preAlertPct: Number(c.preAlertPct || 0.5)
          };
        });
      }
    }
  } catch (e) {}
  return DEFAULT_COINS;
}

function checkAllCoinsAndAlert() {
  const props = PropertiesService.getScriptProperties();
  const now = Date.now();
  const coins = getActiveCoins_();

  coins.forEach((c, idx) => {
    const price = fetchLivePrice_(c.okxId, c.compactSym);
    if (!price) return;

    // อัปเดตราคาเหรียญแรก (XAUT/USDT) ลง Dashboard ช่อง C8
    if (idx === 0) {
      try {
        const ss = SpreadsheetApp.openById(GLOBAL_CONFIG.SHEET_ID);
        const dash = ss.getSheetByName('Dashboard & Rebalance');
        if (dash) dash.getRange('C8').setValue(price);
      } catch (e) {}
    }

    const sellPrice = c.anchorPrice * (1 + c.tpPct / 100);
    const buyPrice  = c.anchorPrice * (1 - c.buyDropPct / 100);
    const preSell   = sellPrice * (1 - c.preAlertPct / 100);
    const preBuy    = buyPrice * (1 + c.preAlertPct / 100);

    let signal = '';
    let title = '';
    if (price >= sellPrice) {
      signal = 'SELL_NOW';
      title = '🔴 ถึงจุดขาย TP แล้ว! (' + c.symbol + ')';
    } else if (price >= preSell) {
      signal = 'PRE_SELL';
      title = '🟠 ใกล้ถึงจุดขาย TP (' + c.symbol + ')';
    } else if (price <= buyPrice) {
      signal = 'BUY_NOW';
      title = '🟢 ถึงจุดซื้อไม้ถัดไปแล้ว! (' + c.symbol + ')';
    } else if (price <= preBuy) {
      signal = 'PRE_BUY';
      title = '🟡 ใกล้ถึงจุดซื้อไม้ถัดไป (' + c.symbol + ')';
    }

    if (!signal) return;

    const sigKey = 'SIG_' + c.compactSym;
    const tsKey = 'TS_' + c.compactSym;
    const lastSig = props.getProperty(sigKey) || '';
    const lastTs = Number(props.getProperty(tsKey) || 0);
    if (lastSig === signal && (now - lastTs) < GLOBAL_CONFIG.COOLDOWN_MINUTES * 60000) {
      return;
    }

    const sellOrderUsdt = c.mode === 'rebalance'
      ? (c.targetValue * c.tpPct / 100)
      : (c.targetValue * (1 + c.tpPct / 100));
    const buyOrderUsdt = c.mode === 'rebalance'
      ? (c.targetValue * c.buyDropPct / 100)
      : c.targetValue;

    const msg = [
      '<b>' + title + '</b>',
      'ราคาล่าสุด: <b>' + price.toFixed(2) + ' USDT</b>',
      'จุดขาย TP (+' + c.tpPct + '%): <b>' + sellPrice.toFixed(2) + '</b> (~' + sellOrderUsdt.toFixed(2) + ' USDT)',
      'จุดซื้อถัดไป (-' + c.buyDropPct + '%): <b>' + buyPrice.toFixed(2) + '</b> (~' + buyOrderUsdt.toFixed(2) + ' USDT)',
      'เข้า Bitunix กดออเดอร์ได้เลยครับ'
    ].join('\n');

    sendTelegram_(msg);
    props.setProperty(sigKey, signal);
    props.setProperty(tsKey, String(now));
  });
}

function fetchLivePrice_(okxId, compactSym) {
  const endpoints = [];
  if (compactSym.indexOf('GOLD') === 0 || compactSym.indexOf('XAU') === 0) {
    endpoints.push({ url: 'https://api.gold-api.com/price/XAU', parse: (j) => Number(j.price) });
    endpoints.push({ url: 'https://www.okx.com/api/v5/market/ticker?instId=XAUT-USDT', parse: (j) => Number(j.data[0].last) });
  } else if (compactSym.indexOf('XAG') === 0 || compactSym.indexOf('SILVER') === 0) {
    endpoints.push({ url: 'https://api.gold-api.com/price/XAG', parse: (j) => Number(j.price) });
    endpoints.push({ url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=XAGUSDT', parse: (j) => Number(j.data[0].lastPrice) });
  } else if (compactSym.indexOf('WTI') === 0 || compactSym.indexOf('USOIL') === 0) {
    endpoints.push({ url: 'https://query1.finance.yahoo.com/v8/finance/chart/CL=F?interval=1m&range=1d', parse: (j) => Number(j.chart.result[0].meta.regularMarketPrice) });
    endpoints.push({ url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=USOILUSDT,WTIUSDT', parse: (j) => Number(j.data[0].lastPrice) });
  }
  endpoints.push(
    { url: 'https://www.okx.com/api/v5/market/ticker?instId=' + okxId, parse: (j) => Number(j.data[0].last) },
    { url: 'https://api.bybit.com/v5/market/tickers?category=spot&symbol=' + compactSym, parse: (j) => Number(j.result.list[0].lastPrice) },
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=' + compactSym, parse: (j) => Number(j.data[0].lastPrice) }
  );
  for (let i = 0; i < endpoints.length; i++) {
    try {
      const res = UrlFetchApp.fetch(endpoints[i].url, { muteHttpExceptions: true });
      const json = JSON.parse(res.getContentText());
      const p = endpoints[i].parse(json);
      if (p && !isNaN(p) && p > 0) return p;
    } catch (e) {}
  }
  return null;
}

function sendTelegram_(htmlText) {
  if (!GLOBAL_CONFIG.TELEGRAM_TOKEN || GLOBAL_CONFIG.TELEGRAM_TOKEN.indexOf('ใส่_') === 0) return;
  const url = 'https://api.telegram.org/bot' + GLOBAL_CONFIG.TELEGRAM_TOKEN + '/sendMessage';
  UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      chat_id: GLOBAL_CONFIG.CHAT_ID,
      text: htmlText,
      parse_mode: 'HTML'
    }),
    muteHttpExceptions: true
  });
}

// --- 4. ฟังก์ชันทดสอบส่งข้อความเข้า Telegram ทันที ---
function testTelegram() {
  sendTelegram_('✅ <b>เชื่อมต่อบอท Manual Rebalance 24/7 สำเร็จแล้ว!</b>\nพร้อมเฝ้าราคา XAUT, WTI, XAG และเหรียญอื่นๆ ในพอร์ตครับ');
}
