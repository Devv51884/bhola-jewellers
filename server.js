import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const OWNER_EMAIL = 'kandid5412@gmail.com';
const API_MITRA_BASE = 'https://api.apimitra.in';
// API Mitra free plan allows 100 calls/month & updates once daily (~3 calls/day = 90/month)
const APIMITRA_TTL_MS = 24 * 60 * 60 * 1000;
const SPOT_TTL_MS = 60 * 1000;

let memoryCache = {
  snapshot: null,
  fetchedAtMs: 0,
  spotFetchedAtMs: 0,
  city: null,
};

let seedPromise = null;

function sanitizeString(val, maxLen = 300) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeNumber(val, fallback = 0, min = -1e9, max = 1e9) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isSafeImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 400) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function emailToDocId(email) {
  return encodeURIComponent(email.toLowerCase().trim());
}

const DEFAULT_SETTINGS = {
  brandName: 'BHOLA',
  brandSubtitle: 'JEWELLERS',
  monogram: 'BJ',
  city: 'agra',
  topTicker:
    'GST AS PER GOVERNMENT NORMS APPLICABLE. WE DO NOT SELL BULLION. RATES CUTS ONLY/-   •   BHOLA JEWELLERS, AGRA — TRUSTED HALLMARK GOLD & SILVER RATES   •   ',
  bottomTicker:
    'Bhola Jewellers Live Rates provides Gold & Silver prices obtained from various sources believed to be reliable, but we do not guarantee their accuracy. Our gold & silver price data are provided without warranty.   •   ',
  noticeText:
    'विशेष ~ आपकी सेवा में हमने एक नई कड़ी और जोड़ दी है। सोने के 20K / 18K Hallmark जेवर व चांदी की ज्वेलरी, पायल, मूर्ति, बर्तन, सिक्के संपूर्ण रेंज एवं विशाल संग्रह के साथ (बहुत ही उचित मूल्य पर) उपलब्ध हैं। हमेशा की तरह आपके साथ और सहयोग की कामना करते हैं।',
  workingHours: 'Working Hours: 11:30 AM - 08:00 PM',
  branchNote: 'We Do Not have Any Other Branch.',
  gstPercent: 3,
  gold9950Margin: 0,
  gold9999Margin: 0,
  silver9999Margin: 0,
  products: [
    {
      id: 'gold_9950',
      name: 'Gold 99.50',
      section: 'top',
      metal: 'gold',
      purity: '9950',
      includeGst: false,
      margin: 0,
      mode: 'auto',
      manualPrice: 127723,
    },
    {
      id: 'silver_9999',
      name: 'Silver 99.99',
      section: 'top',
      metal: 'silver',
      purity: '9999',
      includeGst: false,
      margin: 0,
      mode: 'auto',
      manualPrice: 148987,
    },
    {
      id: 'gold_9999_gst',
      name: 'Gold 99.99 With GST',
      section: 'bottom',
      metal: 'gold',
      purity: '9999',
      includeGst: true,
      margin: 0,
      mode: 'auto',
      manualPrice: 128365,
    },
  ],
  futures: [
    {
      id: 'fut_gold',
      name: 'GOLD',
      metal: 'gold',
      offset: -3525,
      spread: 25,
      highOffset: 508,
      lowOffset: -512,
      mode: 'auto',
      bid: 124198,
      ask: 124223,
      high: 124731,
      low: 123711,
      trend: 'up',
    },
    {
      id: 'fut_silver',
      name: 'SILVER',
      metal: 'silver',
      offset: -2635,
      spread: 35,
      highOffset: 907,
      lowOffset: -996,
      mode: 'auto',
      bid: 146352,
      ask: 146387,
      high: 147294,
      low: 145391,
      trend: 'up',
    },
    {
      id: 'fut_gold_next',
      name: 'GOLD Next',
      metal: 'gold',
      offset: -2026,
      spread: 51,
      highOffset: 181,
      lowOffset: -503,
      mode: 'auto',
      bid: 125697,
      ask: 125748,
      high: 125929,
      low: 125245,
      trend: 'flat',
    },
    {
      id: 'fut_silver_next',
      name: 'SILVER Next',
      metal: 'silver',
      offset: 204,
      spread: 133,
      highOffset: 663,
      lowOffset: -1075,
      mode: 'auto',
      bid: 149191,
      ask: 149324,
      high: 149987,
      low: 148249,
      trend: 'flat',
    },
  ],
  spots: [
    {
      id: 'spot_gold',
      name: 'GOLD $',
      type: 'gold_usd',
      spread: 0.22,
      mode: 'auto',
      bid: 3603.69,
      ask: 3603.91,
      high: 3612.19,
      low: 3582.81,
      trend: 'down',
    },
    {
      id: 'spot_silver',
      name: 'SILVER $',
      type: 'silver_usd',
      spread: 0.02,
      mode: 'auto',
      bid: 41.26,
      ask: 41.28,
      high: 41.81,
      low: 40.86,
      trend: 'flat',
    },
    {
      id: 'spot_inr',
      name: 'INR $',
      type: 'usd_inr',
      spread: 0.01,
      mode: 'auto',
      bid: 86.45,
      ask: 86.46,
      high: 86.62,
      low: 86.28,
      trend: 'flat',
    },
  ],
  updatedAt: new Date().toISOString(),
};

const DEFAULT_COINS = [
  { id: 'ginni-1g-22k', name: 'Ginni 1 Gm 22K With GST', metal: 'gold', purity: '22k', weightGrams: 1, makingPerUnit: 250, includeGst: true, mode: 'auto', manualPrice: 12323, sortOrder: 1, active: true },
  { id: 'ginni-2g-22k', name: 'Ginni 2 Gm 22K With GST', metal: 'gold', purity: '22k', weightGrams: 2, makingPerUnit: 420, includeGst: true, mode: 'auto', manualPrice: 24647, sortOrder: 2, active: true },
  { id: 'ginni-4g-22k', name: 'Ginni 4 Gm 22K With GST', metal: 'gold', purity: '22k', weightGrams: 4, makingPerUnit: 750, includeGst: true, mode: 'auto', manualPrice: 48266, sortOrder: 3, active: true },
  { id: 'ginni-8g-22k', name: 'Ginni 8 Gm 22K With GST', metal: 'gold', purity: '22k', weightGrams: 8, makingPerUnit: 1300, includeGst: true, mode: 'auto', manualPrice: 95763, sortOrder: 4, active: true },
  { id: 'coin-1g-24k-9950', name: 'Coin 1 Gm 24K/99.50 With GST', metal: 'gold', purity: '9950', weightGrams: 1, makingPerUnit: 220, includeGst: true, mode: 'auto', manualPrice: 13029, sortOrder: 5, active: true },
  { id: 'coin-2g-24k-9950', name: 'Coin 2 Gm 24K/99.50 With GST', metal: 'gold', purity: '9950', weightGrams: 2, makingPerUnit: 380, includeGst: true, mode: 'auto', manualPrice: 26059, sortOrder: 6, active: true },
  { id: 'coin-5g-24k-9950', name: 'Coin 5 Gm 24K/99.50 With GST', metal: 'gold', purity: '9950', weightGrams: 5, makingPerUnit: 650, includeGst: true, mode: 'auto', manualPrice: 64505, sortOrder: 7, active: true },
  { id: 'coin-10g-24k-9950', name: 'Coin 10 Gm 24K/99.50 With GST', metal: 'gold', purity: '9950', weightGrams: 10, makingPerUnit: 950, includeGst: true, mode: 'auto', manualPrice: 129010, sortOrder: 8, active: true },
  { id: 'coin-5g-kundan', name: 'Coin 5 Gm 24K/99.99 (Kundan) With GST', metal: 'gold', purity: '9999', weightGrams: 5, makingPerUnit: 900, includeGst: true, mode: 'auto', manualPrice: 65784, sortOrder: 9, active: true },
  { id: 'coin-10g-kundan', name: 'Coin 10 Gm 24K/99.99 (Kundan) With GST', metal: 'gold', purity: '9999', weightGrams: 10, makingPerUnit: 1400, includeGst: true, mode: 'auto', manualPrice: 130168, sortOrder: 10, active: true },
  { id: 'gold-18k-10g', name: 'Gold 18K/75 + GST (10 Gm)', metal: 'gold', purity: '18k', weightGrams: 10, makingPerUnit: 0, includeGst: false, mode: 'auto', manualPrice: 93472, sortOrder: 11, active: true },
  { id: 'gold-20k-10g', name: 'Gold 20K/84 + GST (10 Gm)', metal: 'gold', purity: '20k', weightGrams: 10, makingPerUnit: 0, includeGst: false, mode: 'auto', manualPrice: 104712, sortOrder: 12, active: true },
];

const DEFAULT_BANNERS = [
  {
    id: 'banner-festive',
    eyebrow: 'GOLD JEWELLERY AVAILABLE',
    title: 'Festival Special',
    subtitle: 'UNBEATABLE WHOLESALE RATES',
    imageUrl: '/images/dhanteras-banner.jpg',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'banner-coins',
    eyebrow: '24K & 22K HALLMARK CERTIFIED',
    title: 'Bhola Jewellers',
    subtitle: 'GINNI • COINS • BRIDAL COLLECTION',
    imageUrl: '/images/coins-banner.jpg',
    sortOrder: 2,
    active: true,
  },
];

const DEFAULT_BANKS = [
  {
    id: 'bank-primary',
    bankName: 'ICICI Bank',
    accountName: 'Bhola Jewellers',
    accountNumber: 'Update in Admin Panel',
    ifscCode: 'ICIC0000000',
    branchName: 'Agra, Uttar Pradesh',
    sortOrder: 1,
  },
];

const DEFAULT_CONTACTS = [
  {
    id: 'addr-main',
    type: 'address',
    label: 'Bhola Jewellers',
    value: 'Kinari Bazar, Namak Ki Mandi,\nAgra, Uttar Pradesh, India - 282002',
    sortOrder: 1,
  },
  {
    id: 'phone-gold',
    type: 'phone',
    label: 'Gold Desk',
    value: '+91 90000 00000',
    sortOrder: 2,
  },
  {
    id: 'phone-silver',
    type: 'phone',
    label: 'Silver & Coin Desk',
    value: '+91 90000 00001',
    sortOrder: 3,
  },
];

const DEFAULT_FALLBACK_MARKET = {
  city: 'agra',
  gold24kPerGram: 12772.3,
  gold22kPerGram: 11708.0,
  gold18kPerGram: 9579.2,
  silverPerKg: 148987,
  usdInr: 86.45,
  goldChangePct: 0.42,
  silverChangePct: 0.65,
  source: 'fallback',
  fetchedAt: new Date().toISOString(),
};

async function ensureSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const settingsRef = db.collection('public_settings').doc('store');
    const snap = await settingsRef.get();
    if (!snap.exists) {
      const batch = db.batch();
      batch.set(settingsRef, DEFAULT_SETTINGS);
      for (const coin of DEFAULT_COINS) {
        const { id, ...data } = coin;
        batch.set(db.collection('coins').doc(id), data);
      }
      for (const b of DEFAULT_BANNERS) {
        const { id, ...data } = b;
        batch.set(db.collection('banners').doc(id), data);
      }
      for (const bk of DEFAULT_BANKS) {
        const { id, ...data } = bk;
        batch.set(db.collection('bank_accounts').doc(id), data);
      }
      for (const ct of DEFAULT_CONTACTS) {
        const { id, ...data } = ct;
        batch.set(db.collection('contacts').doc(id), data);
      }
      batch.set(db.collection('admins').doc(emailToDocId(OWNER_EMAIL)), {
        email: OWNER_EMAIL,
        role: 'owner',
        addedAt: new Date().toISOString(),
      });
      batch.set(db.collection('market_rates').doc('latest'), DEFAULT_FALLBACK_MARKET);
      await batch.commit();
    } else {
      const existing = snap.data() || {};
      if (!existing.marginResetV1 && Number(existing.gold9999Margin) === 642) {
        await settingsRef.set(
          {
            gold9999Margin: 0,
            marginResetV1: true,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }
    }
  })().catch((err) => {
    console.error('Seed check error:', err.message);
    seedPromise = null;
  });
  return seedPromise;
}

async function getApiMitraKey() {
  if (process.env.APIMITRA_API_KEY && process.env.APIMITRA_API_KEY.trim()) {
    return process.env.APIMITRA_API_KEY.trim();
  }
  try {
    const docSnap = await db.collection('private_config').doc('api').get();
    if (docSnap.exists) {
      const k = docSnap.data()?.apiMitraKey;
      if (typeof k === 'string' && k.trim()) return k.trim();
    }
  } catch (err) {
    console.error('Error loading API key from private_config:', err.message);
  }
  return '';
}

function maskApiKey(key) {
  if (!key) return '';
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text.slice(0, 300) };
    }
    return { ok: res.ok, status: res.status, data: json };
  } finally {
    clearTimeout(timer);
  }
}

function parseSilverPerKg(row) {
  const price = Number(row?.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  const unit = String(row?.unit || '').toLowerCase();
  if (unit.includes('per_kg') || unit.includes('kg')) return price;
  if (unit.includes('per_10g') || unit.includes('10g')) return price * 100;
  if (unit.includes('per_gram') || unit.includes('gram') || unit.includes('1g')) return price * 1000;
  return price < 1000 ? price * 1000 : price < 10000 ? price * 100 : price;
}

function parseUsdInr(forexJson) {
  const d = forexJson?.data || forexJson?.rates || forexJson;
  if (!d) return null;
  if (Array.isArray(d)) {
    const row = d.find(
      (item) =>
        String(item?.code || item?.currency || item?.target || '').toUpperCase() === 'USD' ||
        String(item?.pair || '').toUpperCase().includes('USD/INR')
    );
    const val = Number(row?.rate || row?.price || row?.value || row?.inr_rate);
    if (Number.isFinite(val) && val > 50 && val < 150) return val;
    if (Number.isFinite(val) && val > 0 && val < 0.05) return Number((1 / val).toFixed(2));
  }
  if (typeof d === 'object') {
    const inrDirect = Number(d.INR || d.inr || d.USD_INR || d.usd_inr || d.rate);
    if (Number.isFinite(inrDirect) && inrDirect > 50 && inrDirect < 150) return inrDirect;
    const usdPerInr = Number(d.USD || d.usd);
    if (Number.isFinite(usdPerInr) && usdPerInr > 0 && usdPerInr < 0.05) {
      return Number((1 / usdPerInr).toFixed(2));
    }
  }
  return null;
}

async function appendDailyHistory(city, metal, pricePerUnit, dateIso) {
  if (!Number.isFinite(pricePerUnit) || pricePerUnit <= 0) return;
  const dateKey = String(dateIso || new Date().toISOString()).slice(0, 10);
  const docRef = db.collection('market_rates').doc(`daily_${city}_${metal}`);
  try {
    const snap = await docRef.get();
    const existing = snap.exists && Array.isArray(snap.data()?.points) ? snap.data().points : [];
    const map = new Map(existing.map((p) => [p.date, p.price]));
    map.set(dateKey, Math.round(pricePerUnit));
    const points = Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-30)
      .map(([date, price]) => ({ date, price }));
    await docRef.set({ city, metal, points, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (err) {
    console.error('Save daily history error:', err.message);
  }
}

async function fetchLiveMarketRates(city, force = false) {
  const normalizedCity = sanitizeString(city || 'agra', 60).toLowerCase() || 'agra';
  const now = Date.now();

  if (
    !force &&
    memoryCache.snapshot &&
    memoryCache.city === normalizedCity &&
    now - memoryCache.spotFetchedAtMs < SPOT_TTL_MS &&
    now - memoryCache.fetchedAtMs < APIMITRA_TTL_MS
  ) {
    return memoryCache.snapshot;
  }

  let cachedDoc = null;
  try {
    const snap = await db.collection('market_rates').doc('latest').get();
    if (snap.exists) cachedDoc = snap.data();
  } catch (err) {
    console.error('Read market_rates cache error:', err.message);
  }

  const cachedApiMs = Date.parse(cachedDoc?.apiFetchedAt || cachedDoc?.fetchedAt || '') || 0;
  const cacheSameCity = !cachedDoc?.city || cachedDoc.city === normalizedCity;
  const apiCacheFresh =
    !force &&
    cacheSameCity &&
    cachedDoc?.source === 'apimitra_live' &&
    now - cachedApiMs < APIMITRA_TTL_MS;

  const baseFallback = cachedDoc || DEFAULT_FALLBACK_MARKET;
  const apiKey = await getApiMitraKey();
  const headers = apiKey ? { 'x-api-key': apiKey } : {};

  const shouldCallApiMitra = Boolean(apiKey) && !apiCacheFresh;
  const shouldCallSpot = force || now - memoryCache.spotFetchedAtMs >= SPOT_TTL_MS;

  let gold24kPerGram = null;
  let gold22kPerGram = null;
  let gold18kPerGram = null;
  let goldChangePct = baseFallback.goldChangePct || 0;
  let silverPerKg = null;
  let silverChangePct = baseFallback.silverChangePct || 0;
  let usdInr = null;
  let apiUpdatedAt = null;
  let apiErrorCode = null;
  let goldUsd = null;
  let silverUsd = null;
  let anyLive = false;

  try {
    const tasks = {
      gold: shouldCallApiMitra
        ? fetchJsonWithTimeout(`${API_MITRA_BASE}/commodities?metal=gold&city=${encodeURIComponent(normalizedCity)}`, headers)
        : Promise.resolve(null),
      silver: shouldCallApiMitra
        ? fetchJsonWithTimeout(`${API_MITRA_BASE}/commodities?metal=silver&city=${encodeURIComponent(normalizedCity)}`, headers)
        : Promise.resolve(null),
      forex: shouldCallApiMitra
        ? fetchJsonWithTimeout(`${API_MITRA_BASE}/forex?base=USD`, headers)
        : Promise.resolve(null),
      xau: shouldCallSpot
        ? fetchJsonWithTimeout('https://api.gold-api.com/price/XAU', {}, 6000)
        : Promise.resolve(null),
      xag: shouldCallSpot
        ? fetchJsonWithTimeout('https://api.gold-api.com/price/XAG', {}, 6000)
        : Promise.resolve(null),
    };

    const [goldRes, silverRes, forexRes, xauRes, xagRes] = await Promise.allSettled([
      tasks.gold,
      tasks.silver,
      tasks.forex,
      tasks.xau,
      tasks.xag,
    ]);

    if (goldRes.status === 'fulfilled' && goldRes.value) {
      if (goldRes.value.ok && Array.isArray(goldRes.value.data?.data) && goldRes.value.data.data[0]) {
        const row = goldRes.value.data.data[0];
        const p24 = Number(row.price);
        if (Number.isFinite(p24) && p24 > 0) {
          gold24kPerGram = p24;
          gold22kPerGram = Number(row.details?.price_22k) || Number((p24 * 0.9167).toFixed(2));
          gold18kPerGram = Number(row.details?.price_18k) || Number((p24 * 0.75).toFixed(2));
          goldChangePct = Number(row.change_pct) || 0;
          apiUpdatedAt = row.updated_at || null;
          anyLive = true;
        }
      } else if (goldRes.value.status === 429 || goldRes.value.data?.code === 'quota_exceeded') {
        apiErrorCode = 'quota_exceeded';
      } else if (goldRes.value.data?.code === 'service_not_activated') {
        apiErrorCode = 'service_not_activated';
      }
    }

    if (silverRes.status === 'fulfilled' && silverRes.value) {
      if (silverRes.value.ok && Array.isArray(silverRes.value.data?.data) && silverRes.value.data.data[0]) {
        const row = silverRes.value.data.data[0];
        const parsedSilver = parseSilverPerKg(row);
        if (parsedSilver) {
          silverPerKg = parsedSilver;
          silverChangePct = Number(row.change_pct) || 0;
          if (!apiUpdatedAt && row.updated_at) apiUpdatedAt = row.updated_at;
          anyLive = true;
        }
      } else if (!apiErrorCode && (silverRes.value.status === 429 || silverRes.value.data?.code === 'quota_exceeded')) {
        apiErrorCode = 'quota_exceeded';
      }
    }

    if (forexRes.status === 'fulfilled' && forexRes.value && forexRes.value.ok) {
      const parsedFx = parseUsdInr(forexRes.value.data);
      if (parsedFx) usdInr = parsedFx;
    }

    if (xauRes.status === 'fulfilled' && xauRes.value && xauRes.value.ok) {
      const px = Number(xauRes.value.data?.price);
      if (Number.isFinite(px) && px > 0) goldUsd = Number(px.toFixed(2));
    }

    if (xagRes.status === 'fulfilled' && xagRes.value && xagRes.value.ok) {
      const px = Number(xagRes.value.data?.price);
      if (Number.isFinite(px) && px > 0) silverUsd = Number(px.toFixed(2));
    }
  } catch (err) {
    console.error('Market rates fetch failed:', err.message);
  }

  const spotLive = goldUsd !== null || silverUsd !== null;
  const nowIso = new Date().toISOString();
  const snapshot = anyLive
    ? {
        city: normalizedCity,
        gold24kPerGram: gold24kPerGram ?? baseFallback.gold24kPerGram,
        gold22kPerGram: gold22kPerGram ?? baseFallback.gold22kPerGram,
        gold18kPerGram: gold18kPerGram ?? baseFallback.gold18kPerGram,
        silverPerKg: silverPerKg ?? baseFallback.silverPerKg,
        usdInr: usdInr ?? baseFallback.usdInr ?? 86.45,
        goldUsd: goldUsd ?? baseFallback.goldUsd ?? null,
        silverUsd: silverUsd ?? baseFallback.silverUsd ?? null,
        spotSource: spotLive ? 'gold_api_live' : baseFallback.spotSource || 'estimated',
        apiUpdatedAt: apiUpdatedAt ?? baseFallback.apiUpdatedAt ?? null,
        apiFetchedAt: nowIso,
        apiErrorCode: null,
        goldChangePct,
        silverChangePct,
        source: 'apimitra_live',
        fetchedAt: nowIso,
      }
    : {
        ...baseFallback,
        city: normalizedCity,
        goldUsd: goldUsd ?? baseFallback.goldUsd ?? null,
        silverUsd: silverUsd ?? baseFallback.silverUsd ?? null,
        spotSource: spotLive ? 'gold_api_live' : baseFallback.spotSource || 'estimated',
        apiErrorCode: apiErrorCode ?? (apiCacheFresh ? null : baseFallback.apiErrorCode ?? null),
        source: apiCacheFresh ? 'apimitra_live' : cachedDoc?.source === 'apimitra_live' ? 'cached' : 'fallback',
        fetchedAt: cachedDoc?.fetchedAt || nowIso,
      };

  memoryCache = {
    snapshot,
    fetchedAtMs: anyLive ? now : apiCacheFresh ? cachedApiMs : now,
    spotFetchedAtMs: shouldCallSpot ? now : memoryCache.spotFetchedAtMs,
    city: normalizedCity,
  };

  if (anyLive) {
    try {
      await db.collection('market_rates').doc('latest').set(snapshot);
      await Promise.all([
        appendDailyHistory(normalizedCity, 'gold', snapshot.gold24kPerGram * 10, snapshot.apiUpdatedAt || nowIso),
        appendDailyHistory(normalizedCity, 'silver', snapshot.silverPerKg, snapshot.apiUpdatedAt || nowIso),
      ]);
    } catch (err) {
      console.error('Save market_rates cache error:', err.message);
    }
  } else if (spotLive || apiErrorCode) {
    try {
      await db.collection('market_rates').doc('latest').set(
        {
          goldUsd: snapshot.goldUsd,
          silverUsd: snapshot.silverUsd,
          spotSource: snapshot.spotSource,
          apiErrorCode: snapshot.apiErrorCode,
        },
        { merge: true }
      );
      if (snapshot.gold24kPerGram && snapshot.silverPerKg) {
        await Promise.all([
          appendDailyHistory(normalizedCity, 'gold', snapshot.gold24kPerGram * 10, snapshot.apiUpdatedAt || snapshot.fetchedAt),
          appendDailyHistory(normalizedCity, 'silver', snapshot.silverPerKg, snapshot.apiUpdatedAt || snapshot.fetchedAt),
        ]);
      }
    } catch (err) {
      console.error('Merge spot snapshot error:', err.message);
    }
  }
  return snapshot;
}

function getBaseGramRate(market, purity) {
  const g24 = Number(market?.gold24kPerGram) || 12772.3;
  const g22 = Number(market?.gold22kPerGram) || g24 * 0.9167;
  const g18 = Number(market?.gold18kPerGram) || g24 * 0.75;
  switch (String(purity || '24k').toLowerCase()) {
    case '9999':
      return g24;
    case '9950':
    case '24k':
      return g24 * 0.995;
    case '22k':
      return g22;
    case '20k':
      return g24 * (20 / 24);
    case '18k':
      return g18;
    case 'silver':
      return (Number(market?.silverPerKg) || 148987) / 1000;
    default:
      return g24;
  }
}

function computeBoard(settings, market, coins) {
  const gst = sanitizeNumber(settings?.gstPercent, 3, 0, 28);
  const g24TenGram = (Number(market?.gold24kPerGram) || 12772.3) * 10;
  const silverKg = Number(market?.silverPerKg) || 148987;
  const usdInr = Number(market?.usdInr) || 86.45;
  const g9950Base = Math.round(g24TenGram * 0.995 + sanitizeNumber(settings?.gold9950Margin, 0));
  const g9999Base = Math.round(g24TenGram + sanitizeNumber(settings?.gold9999Margin, 0));
  const silverBase = Math.round(silverKg + sanitizeNumber(settings?.silver9999Margin, 0));

  const productsRaw = Array.isArray(settings?.products) && settings.products.length
    ? settings.products
    : DEFAULT_SETTINGS.products;

  const products = productsRaw.map((p) => {
    let price = Number(p.manualPrice) || 0;
    if (p.mode !== 'manual') {
      let base = p.metal === 'silver' ? silverBase : p.purity === '9999' ? g9999Base : g9950Base;
      base += sanitizeNumber(p.margin, 0);
      if (p.includeGst) base = base * (1 + gst / 100);
      price = Math.round(base);
    }
    return {
      ...p,
      price,
      trend: p.metal === 'silver'
        ? (market.silverChangePct > 0 ? 'up' : market.silverChangePct < 0 ? 'down' : 'flat')
        : (market.goldChangePct > 0 ? 'up' : market.goldChangePct < 0 ? 'down' : 'flat'),
    };
  });

  const futuresRaw = Array.isArray(settings?.futures) && settings.futures.length
    ? settings.futures
    : DEFAULT_SETTINGS.futures;

  const futures = futuresRaw.map((f) => {
    if (f.mode === 'manual') return f;
    const base = f.metal === 'silver' ? silverBase : g9950Base;
    const bid = Math.round(base + sanitizeNumber(f.offset, 0));
    const ask = Math.round(bid + Math.max(0, sanitizeNumber(f.spread, 25)));
    const high = Math.round(ask + Math.max(0, sanitizeNumber(f.highOffset, 450)));
    const low = Math.round(bid + Math.min(0, sanitizeNumber(f.lowOffset, -450)));
    return {
      ...f,
      bid,
      ask,
      high,
      low,
      trend: f.trend || (f.metal === 'silver'
        ? (market.silverChangePct > 0 ? 'up' : market.silverChangePct < 0 ? 'down' : 'flat')
        : (market.goldChangePct > 0 ? 'up' : market.goldChangePct < 0 ? 'down' : 'flat')),
    };
  });

  const spotsRaw = Array.isArray(settings?.spots) && settings.spots.length
    ? settings.spots
    : DEFAULT_SETTINGS.spots;

  // Use live XAU/XAG spot USD when available; fall back to INR parity estimate only if feed unreachable
  const goldUsdEst =
    Number(market?.goldUsd) > 0
      ? Number(Number(market.goldUsd).toFixed(2))
      : Number((((Number(market?.gold24kPerGram) || 12772.3) * 31.1035) / usdInr * 0.90).toFixed(2));
  const silverUsdEst =
    Number(market?.silverUsd) > 0
      ? Number(Number(market.silverUsd).toFixed(2))
      : Number((((silverKg / 1000) * 31.1035) / usdInr * 0.88).toFixed(2));

  const spots = spotsRaw.map((s) => {
    if (s.mode === 'manual') return s;
    const spread = Math.max(0.01, sanitizeNumber(s.spread, 0.2));
    if (s.type === 'usd_inr') {
      const bid = Number(usdInr.toFixed(2));
      return {
        ...s,
        bid,
        ask: Number((bid + spread).toFixed(2)),
        high: Number((bid + 0.16).toFixed(2)),
        low: Number((bid - 0.18).toFixed(2)),
      };
    }
    if (s.type === 'silver_usd') {
      return {
        ...s,
        bid: silverUsdEst,
        ask: Number((silverUsdEst + spread).toFixed(2)),
        high: Number((silverUsdEst + 0.55).toFixed(2)),
        low: Number((silverUsdEst - 0.42).toFixed(2)),
      };
    }
    return {
      ...s,
      bid: goldUsdEst,
      ask: Number((goldUsdEst + spread).toFixed(2)),
      high: Number((goldUsdEst + 8.5).toFixed(2)),
      low: Number((goldUsdEst - 12.4).toFixed(2)),
    };
  });

  const computedCoins = (coins || [])
    .filter((c) => c.active !== false)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((c) => {
      if (c.mode === 'manual') {
        return { ...c, price: Math.round(Number(c.manualPrice) || 0) };
      }
      const gramRate = getBaseGramRate(market, c.purity);
      const wt = sanitizeNumber(c.weightGrams, 1, 0.01, 5000);
      let price = gramRate * wt + sanitizeNumber(c.makingPerUnit, 0);
      if (c.includeGst) price *= 1 + gst / 100;
      return { ...c, price: Math.round(price) };
    });

  return { products, futures, spots, coins: computedCoins };
}

async function isEmailAdmin(email) {
  if (!email) return false;
  const normalized = email.toLowerCase().trim();
  if (normalized === OWNER_EMAIL) return true;
  const docSnap = await db.collection('admins').doc(emailToDocId(normalized)).get();
  return docSnap.exists;
}

async function requireAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing Authorization token' });
    }
    const idToken = authHeader.slice(7).trim();
    if (!idToken) return res.status(401).json({ error: 'Empty token' });

    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      return res.status(403).json({ error: 'Verified Google email required' });
    }
    const allowed = await isEmailAdmin(decoded.email);
    if (!allowed) {
      return res.status(403).json({ error: 'This account is not authorized as an admin' });
    }
    req.adminUser = { uid: decoded.uid, email: decoded.email.toLowerCase() };
    next();
  } catch (err) {
    console.error('Admin auth error:', err.message);
    return res.status(401).json({ error: 'Invalid or expired sign-in token' });
  }
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Public bootstrap (all storefront data + computed rates)
app.get('/api/public/bootstrap', async (req, res) => {
  try {
    await ensureSeeded();
    const [settingsSnap, coinsSnap, updatesSnap, bannersSnap, banksSnap, contactsSnap] =
      await Promise.all([
        db.collection('public_settings').doc('store').get(),
        db.collection('coins').get(),
        db.collection('updates').get(),
        db.collection('banners').get(),
        db.collection('bank_accounts').get(),
        db.collection('contacts').get(),
      ]);

    const settings = settingsSnap.exists ? settingsSnap.data() : DEFAULT_SETTINGS;
    const coins = coinsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const updates = updatesSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const banners = bannersSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((b) => b.active !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const bankAccounts = banksSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const contacts = contactsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    const market = await fetchLiveMarketRates(settings.city || 'agra');
    const board = computeBoard(settings, market, coins);

    res.json({
      settings,
      market,
      board,
      updates,
      banners,
      bankAccounts,
      contacts,
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load store data' });
  }
});

// Public live rates refresh endpoint
app.get('/api/public/rates', async (req, res) => {
  try {
    await ensureSeeded();
    const [settingsSnap, coinsSnap] = await Promise.all([
      db.collection('public_settings').doc('store').get(),
      db.collection('coins').get(),
    ]);
    const settings = settingsSnap.exists ? settingsSnap.data() : DEFAULT_SETTINGS;
    const coins = coinsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const market = await fetchLiveMarketRates(settings.city || 'agra');
    const board = computeBoard(settings, market, coins);
    res.json({ market, board, city: settings.city || 'agra' });
  } catch (err) {
    console.error('Rates error:', err);
    res.status(500).json({ error: 'Failed to fetch live rates' });
  }
});

// Public price history proxy for Trend Chart modal (24h Firestore cached + daily snapshot fallback)
app.get('/api/public/history', async (req, res) => {
  try {
    await ensureSeeded();
    const metal = ['gold', 'silver', 'platinum'].includes(req.query.metal) ? req.query.metal : 'gold';
    const days = Math.max(1, Math.min(30, Number(req.query.days) || 10));
    const settingsSnap = await db.collection('public_settings').doc('store').get();
    const city = sanitizeString(settingsSnap.exists ? settingsSnap.data().city || 'agra' : 'agra', 60).toLowerCase();

    const cacheRef = db.collection('market_rates').doc(`history_${city}_${metal}`);
    const dailyRef = db.collection('market_rates').doc(`daily_${city}_${metal}`);
    const [cacheSnap, dailySnap] = await Promise.all([cacheRef.get(), dailyRef.get()]);

    const cached = cacheSnap.exists ? cacheSnap.data() : null;
    const cachedMs = Date.parse(cached?.fetchedAt || '') || 0;
    if (cached && Array.isArray(cached.data) && cached.data.length > 0 && Date.now() - cachedMs < APIMITRA_TTL_MS) {
      return res.json({ status: 'ok', source: 'apimitra', city, metal, data: cached.data });
    }

    const apiKey = await getApiMitraKey();
    let reason = apiKey ? 'unavailable' : 'no_key';

    if (apiKey) {
      const resp = await fetchJsonWithTimeout(
        `${API_MITRA_BASE}/commodities/history?metal=${encodeURIComponent(metal)}&city=${encodeURIComponent(city)}&days=${days}`,
        { 'x-api-key': apiKey }
      );
      if (resp.ok && Array.isArray(resp.data?.data) && resp.data.data.length > 0) {
        await cacheRef.set({
          city,
          metal,
          data: resp.data.data,
          fetchedAt: new Date().toISOString(),
        });
        return res.json({ status: 'ok', source: 'apimitra', city, metal, data: resp.data.data });
      }
      if (resp.status === 429 || resp.data?.code === 'quota_exceeded') {
        reason = 'quota_exceeded';
      } else if (resp.data?.code === 'service_not_activated') {
        reason = 'service_not_activated';
      }
    }

    // If API Mitra history hit quota/unavailable, use previously cached history or saved daily snapshots
    if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
      return res.json({ status: 'ok', source: 'apimitra', city, metal, data: cached.data });
    }

    const dailyPoints = dailySnap.exists && Array.isArray(dailySnap.data()?.points) ? dailySnap.data().points : [];
    if (dailyPoints.length >= 2) {
      return res.json({
        status: 'ok',
        source: 'daily_cache',
        city,
        metal,
        data: dailyPoints.slice(-days),
      });
    }

    return res.json({ status: 'unavailable', reason, city, metal, data: [] });
  } catch (err) {
    res.json({ status: 'unavailable', reason: 'unavailable', data: [], error: err.message });
  }
});

// --- Admin API Routes (all strictly verified by Firebase Admin SDK) ---

app.get('/api/admin/bootstrap', requireAdmin, async (req, res) => {
  try {
    await ensureSeeded();
    const [
      settingsSnap,
      coinsSnap,
      updatesSnap,
      bannersSnap,
      banksSnap,
      contactsSnap,
      adminsSnap,
      marketSnap,
    ] = await Promise.all([
      db.collection('public_settings').doc('store').get(),
      db.collection('coins').get(),
      db.collection('updates').get(),
      db.collection('banners').get(),
      db.collection('bank_accounts').get(),
      db.collection('contacts').get(),
      db.collection('admins').get(),
      db.collection('market_rates').doc('latest').get(),
    ]);

    const apiKey = await getApiMitraKey();
    res.json({
      admin: req.adminUser,
      apiKeyConfigured: Boolean(apiKey),
      apiKeyMasked: maskApiKey(apiKey),
      apiKeySource: process.env.APIMITRA_API_KEY ? 'env' : apiKey ? 'firestore' : 'none',
      settings: settingsSnap.exists ? settingsSnap.data() : DEFAULT_SETTINGS,
      market: marketSnap.exists ? marketSnap.data() : DEFAULT_FALLBACK_MARKET,
      coins: coinsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
      updates: updatesSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date))),
      banners: bannersSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
      bankAccounts: banksSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
      contacts: contactsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
      admins: adminsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    });
  } catch (err) {
    console.error('Admin bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load admin data' });
  }
});

app.post('/api/admin/refresh-rates', requireAdmin, async (req, res) => {
  try {
    const settingsSnap = await db.collection('public_settings').doc('store').get();
    const city = settingsSnap.exists ? settingsSnap.data().city || 'agra' : 'agra';
    const market = await fetchLiveMarketRates(city, true);
    res.json({ ok: true, market });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/api-key', requireAdmin, async (req, res) => {
  try {
    const apiMitraKey = sanitizeString(req.body?.apiMitraKey, 200);
    if (!apiMitraKey || apiMitraKey.length < 10) {
      return res.status(400).json({ error: 'Please enter a valid API Mitra key' });
    }
    await db.collection('private_config').doc('api').set(
      { apiMitraKey, updatedAt: new Date().toISOString(), updatedBy: req.adminUser.email },
      { merge: true }
    );
    memoryCache = { snapshot: null, fetchedAtMs: 0, city: null };
    res.json({ ok: true, apiKeyMasked: maskApiKey(apiMitraKey) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save API key' });
  }
});

app.post('/api/admin/test-api', requireAdmin, async (req, res) => {
  try {
    const settingsSnap = await db.collection('public_settings').doc('store').get();
    const city = sanitizeString(req.body?.city || settingsSnap.data()?.city || 'agra', 60).toLowerCase();
    const overrideKey = sanitizeString(req.body?.apiMitraKey, 200);
    const keyToUse = overrideKey || (await getApiMitraKey());
    const headers = keyToUse ? { 'x-api-key': keyToUse } : {};

    const [gold, silver, forex, xau, xag] = await Promise.all([
      fetchJsonWithTimeout(`${API_MITRA_BASE}/commodities?metal=gold&city=${encodeURIComponent(city)}`, headers),
      fetchJsonWithTimeout(`${API_MITRA_BASE}/commodities?metal=silver&city=${encodeURIComponent(city)}`, headers),
      fetchJsonWithTimeout(`${API_MITRA_BASE}/forex?base=USD`, headers),
      fetchJsonWithTimeout('https://api.gold-api.com/price/XAU', {}, 6000),
      fetchJsonWithTimeout('https://api.gold-api.com/price/XAG', {}, 6000),
    ]);

    res.json({
      city,
      usingKey: Boolean(keyToUse),
      gold: { ok: gold.ok, status: gold.status, sample: gold.data?.data?.[0] || gold.data },
      silver: { ok: silver.ok, status: silver.status, sample: silver.data?.data?.[0] || silver.data },
      forex: { ok: forex.ok, status: forex.status, parsedUsdInr: parseUsdInr(forex.data) },
      spotUsd: {
        xau: xau.ok ? Number(xau.data?.price) : null,
        xag: xag.ok ? Number(xag.data?.price) : null,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const update = {
      brandName: sanitizeString(b.brandName || 'BHOLA', 80),
      brandSubtitle: sanitizeString(b.brandSubtitle || 'JEWELLERS', 40),
      monogram: sanitizeString(b.monogram || 'BJ', 4).toUpperCase(),
      city: sanitizeString(b.city || 'agra', 60).toLowerCase(),
      topTicker: sanitizeString(b.topTicker, 400),
      bottomTicker: sanitizeString(b.bottomTicker, 600),
      noticeText: sanitizeString(b.noticeText, 1200),
      workingHours: sanitizeString(b.workingHours, 120),
      branchNote: sanitizeString(b.branchNote, 160),
      gstPercent: sanitizeNumber(b.gstPercent, 3, 0, 28),
      gold9950Margin: sanitizeNumber(b.gold9950Margin, 0, -50000, 50000),
      gold9999Margin: sanitizeNumber(b.gold9999Margin, 0, -50000, 50000),
      silver9999Margin: sanitizeNumber(b.silver9999Margin, 0, -100000, 100000),
      updatedAt: new Date().toISOString(),
    };

    if (Array.isArray(b.products)) {
      update.products = b.products.slice(0, 20).map((p, idx) => ({
        id: sanitizeString(p.id || `prod_${idx}`, 40),
        name: sanitizeString(p.name, 80),
        section: p.section === 'bottom' ? 'bottom' : 'top',
        metal: p.metal === 'silver' ? 'silver' : 'gold',
        purity: sanitizeString(p.purity || '9950', 20),
        includeGst: Boolean(p.includeGst),
        margin: sanitizeNumber(p.margin, 0, -100000, 100000),
        mode: p.mode === 'manual' ? 'manual' : 'auto',
        manualPrice: sanitizeNumber(p.manualPrice, 0, 0, 10000000),
      }));
    }

    if (Array.isArray(b.futures)) {
      update.futures = b.futures.slice(0, 12).map((f, idx) => ({
        id: sanitizeString(f.id || `fut_${idx}`, 40),
        name: sanitizeString(f.name, 60),
        metal: f.metal === 'silver' ? 'silver' : 'gold',
        offset: sanitizeNumber(f.offset, 0, -100000, 100000),
        spread: sanitizeNumber(f.spread, 25, 0, 10000),
        highOffset: sanitizeNumber(f.highOffset, 400, 0, 50000),
        lowOffset: sanitizeNumber(f.lowOffset, -400, -50000, 0),
        mode: f.mode === 'manual' ? 'manual' : 'auto',
        bid: sanitizeNumber(f.bid, 0, 0, 10000000),
        ask: sanitizeNumber(f.ask, 0, 0, 10000000),
        high: sanitizeNumber(f.high, 0, 0, 10000000),
        low: sanitizeNumber(f.low, 0, 0, 10000000),
        trend: ['up', 'down', 'flat'].includes(f.trend) ? f.trend : 'flat',
      }));
    }

    if (Array.isArray(b.spots)) {
      update.spots = b.spots.slice(0, 8).map((s, idx) => ({
        id: sanitizeString(s.id || `spot_${idx}`, 40),
        name: sanitizeString(s.name, 40),
        type: ['gold_usd', 'silver_usd', 'usd_inr'].includes(s.type) ? s.type : 'gold_usd',
        spread: sanitizeNumber(s.spread, 0.2, 0, 100),
        mode: s.mode === 'manual' ? 'manual' : 'auto',
        bid: sanitizeNumber(s.bid, 0, 0, 1000000),
        ask: sanitizeNumber(s.ask, 0, 0, 1000000),
        high: sanitizeNumber(s.high, 0, 0, 1000000),
        low: sanitizeNumber(s.low, 0, 0, 1000000),
        trend: ['up', 'down', 'flat'].includes(s.trend) ? s.trend : 'flat',
      }));
    }

    await db.collection('public_settings').doc('store').set(update, { merge: true });
    memoryCache = { snapshot: null, fetchedAtMs: 0, city: null };
    res.json({ ok: true, settings: update });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// Coins CRUD
app.post('/api/admin/coins', requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const doc = {
      name: sanitizeString(b.name, 120),
      metal: b.metal === 'silver' ? 'silver' : 'gold',
      purity: sanitizeString(b.purity || '22k', 20),
      weightGrams: sanitizeNumber(b.weightGrams, 1, 0.01, 5000),
      makingPerUnit: sanitizeNumber(b.makingPerUnit, 0, -50000, 100000),
      includeGst: Boolean(b.includeGst),
      mode: b.mode === 'manual' ? 'manual' : 'auto',
      manualPrice: sanitizeNumber(b.manualPrice, 0, 0, 10000000),
      sortOrder: sanitizeNumber(b.sortOrder, 99, 0, 9999),
      active: b.active !== false,
    };
    if (!doc.name) return res.status(400).json({ error: 'Coin name is required' });
    const ref = await db.collection('coins').add(doc);
    res.json({ ok: true, id: ref.id, coin: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/coins/:id', requireAdmin, async (req, res) => {
  try {
    const id = sanitizeString(req.params.id, 80);
    const b = req.body || {};
    const doc = {
      name: sanitizeString(b.name, 120),
      metal: b.metal === 'silver' ? 'silver' : 'gold',
      purity: sanitizeString(b.purity || '22k', 20),
      weightGrams: sanitizeNumber(b.weightGrams, 1, 0.01, 5000),
      makingPerUnit: sanitizeNumber(b.makingPerUnit, 0, -50000, 100000),
      includeGst: Boolean(b.includeGst),
      mode: b.mode === 'manual' ? 'manual' : 'auto',
      manualPrice: sanitizeNumber(b.manualPrice, 0, 0, 10000000),
      sortOrder: sanitizeNumber(b.sortOrder, 99, 0, 9999),
      active: b.active !== false,
    };
    if (!doc.name) return res.status(400).json({ error: 'Coin name is required' });
    await db.collection('coins').doc(id).set(doc, { merge: true });
    res.json({ ok: true, coin: { id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/coins/:id', requireAdmin, async (req, res) => {
  try {
    await db.collection('coins').doc(sanitizeString(req.params.id, 80)).delete();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Updates CRUD
app.post('/api/admin/updates', requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const doc = {
      title: sanitizeString(b.title, 160),
      body: sanitizeString(b.body, 1500),
      date: sanitizeString(b.date || new Date().toISOString().slice(0, 10), 20),
      category: sanitizeString(b.category || 'Notice', 40),
      createdAt: new Date().toISOString(),
    };
    if (!doc.title || !doc.body) {
      return res.status(400).json({ error: 'Title and message are required' });
    }
    const ref = await db.collection('updates').add(doc);
    res.json({ ok: true, id: ref.id, update: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/updates/:id', requireAdmin, async (req, res) => {
  try {
    await db.collection('updates').doc(sanitizeString(req.params.id, 80)).delete();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Banners CRUD
app.post('/api/admin/banners', requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const imageUrl = sanitizeString(b.imageUrl, 400);
    if (!isSafeImageUrl(imageUrl)) {
      return res.status(400).json({ error: 'Valid image URL (https:// or /images/...) required' });
    }
    const doc = {
      eyebrow: sanitizeString(b.eyebrow, 60),
      title: sanitizeString(b.title, 80),
      subtitle: sanitizeString(b.subtitle, 80),
      imageUrl,
      sortOrder: sanitizeNumber(b.sortOrder, 10, 0, 999),
      active: b.active !== false,
    };
    if (!doc.title) return res.status(400).json({ error: 'Banner title is required' });
    const ref = await db.collection('banners').add(doc);
    res.json({ ok: true, id: ref.id, banner: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/banners/:id', requireAdmin, async (req, res) => {
  try {
    await db.collection('banners').doc(sanitizeString(req.params.id, 80)).delete();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bank Accounts CRUD
app.post('/api/admin/banks', requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const doc = {
      bankName: sanitizeString(b.bankName, 80),
      accountName: sanitizeString(b.accountName, 120),
      accountNumber: sanitizeString(b.accountNumber, 40),
      ifscCode: sanitizeString(b.ifscCode, 20).toUpperCase(),
      branchName: sanitizeString(b.branchName, 120),
      sortOrder: sanitizeNumber(b.sortOrder, 1, 0, 99),
    };
    if (!doc.bankName || !doc.accountNumber) {
      return res.status(400).json({ error: 'Bank name and account number required' });
    }
    const id = sanitizeString(b.id, 80);
    if (id) {
      await db.collection('bank_accounts').doc(id).set(doc, { merge: true });
      return res.json({ ok: true, bank: { id, ...doc } });
    }
    const ref = await db.collection('bank_accounts').add(doc);
    res.json({ ok: true, bank: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/banks/:id', requireAdmin, async (req, res) => {
  try {
    await db.collection('bank_accounts').doc(sanitizeString(req.params.id, 80)).delete();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Contacts CRUD
app.post('/api/admin/contacts', requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const doc = {
      type: b.type === 'phone' ? 'phone' : 'address',
      label: sanitizeString(b.label, 80),
      value: sanitizeString(b.value, 300),
      sortOrder: sanitizeNumber(b.sortOrder, 1, 0, 99),
    };
    if (!doc.label || !doc.value) {
      return res.status(400).json({ error: 'Label and value are required' });
    }
    const id = sanitizeString(b.id, 80);
    if (id) {
      await db.collection('contacts').doc(id).set(doc, { merge: true });
      return res.json({ ok: true, contact: { id, ...doc } });
    }
    const ref = await db.collection('contacts').add(doc);
    res.json({ ok: true, contact: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/contacts/:id', requireAdmin, async (req, res) => {
  try {
    await db.collection('contacts').doc(sanitizeString(req.params.id, 80)).delete();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin whitelist CRUD
app.post('/api/admin/admins', requireAdmin, async (req, res) => {
  try {
    const email = sanitizeString(req.body?.email, 160).toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid Google email is required' });
    }
    const id = emailToDocId(email);
    const doc = { email, role: 'admin', addedAt: new Date().toISOString() };
    await db.collection('admins').doc(id).set(doc);
    res.json({ ok: true, admin: { id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/admins/:id', requireAdmin, async (req, res) => {
  try {
    const id = sanitizeString(req.params.id, 200);
    const snap = await db.collection('admins').doc(id).get();
    if (snap.exists && snap.data()?.email === OWNER_EMAIL) {
      return res.status(400).json({ error: 'Cannot remove primary owner account' });
    }
    await db.collection('admins').doc(id).delete();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Static assets from Vite build
const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.use('/images', express.static(path.join(__dirname, 'public', 'images')));

// SPA fallback
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  const indexFile = path.join(distDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    return res.sendFile(indexFile);
  }
  res.status(503).send('Application build not found. Run npm run build first.');
});

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`Bhola Jewellers live server running at http://localhost:${PORT}`);
});
