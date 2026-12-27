import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  LogOut,
  Activity,
  Sliders,
  Coins,
  Newspaper,
  Image as ImageIcon,
  Landmark,
  KeyRound,
  RefreshCw,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase.js';
import BrandLogo from './BrandLogo.jsx';

const TABS = [
  { id: 'overview', label: 'Live Feed', Icon: Activity },
  { id: 'rates', label: 'Products & Margins', Icon: Sliders },
  { id: 'coins', label: 'Coin Rates', Icon: Coins },
  { id: 'updates', label: 'Updates & Notice', Icon: Newspaper },
  { id: 'banners', label: 'Banners & Tickers', Icon: ImageIcon },
  { id: 'bank', label: 'Bank & Contact', Icon: Landmark },
  { id: 'api', label: 'API & Admins', Icon: KeyRound },
];

export default function AdminPanel({ onBackToStore }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showBrowserLink, setShowBrowserLink] = useState(false);

  const [tab, setTab] = useState('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState(null);

  const [settings, setSettings] = useState(null);
  const [market, setMarket] = useState(null);
  const [coins, setCoins] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [banners, setBanners] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [apiInfo, setApiInfo] = useState({ configured: false, masked: '', source: 'none' });

  // Form drafts
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [testingApi, setTestingApi] = useState(false);
  const [newCoin, setNewCoin] = useState({
    name: '',
    metal: 'gold',
    purity: '22k',
    weightGrams: 1,
    makingPerUnit: 250,
    includeGst: true,
    mode: 'auto',
    manualPrice: 0,
    sortOrder: 15,
    active: true,
  });
  const [newUpdate, setNewUpdate] = useState({
    title: '',
    body: '',
    date: new Date().toISOString().slice(0, 10),
    category: 'Notice',
  });
  const [newBanner, setNewBanner] = useState({
    eyebrow: 'HALLMARK GOLD JEWELLERY',
    title: 'Special Offer',
    subtitle: 'BHOLA JEWELLERS, AGRA',
    imageUrl: '/images/dhanteras-banner.jpg',
    sortOrder: 3,
    active: true,
  });
  const [newBank, setNewBank] = useState({
    bankName: '',
    accountName: 'Bhola Jewellers',
    accountNumber: '',
    ifscCode: '',
    branchName: 'Agra',
    sortOrder: 2,
  });
  const [newContact, setNewContact] = useState({
    type: 'phone',
    label: '',
    value: '',
    sortOrder: 4,
  });
  const [newAdminEmail, setNewAdminEmail] = useState('');

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return;
    }
    if (window.self !== window.top) {
      setShowBrowserLink(true);
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        loadAdminBootstrap(u);
      }
    });
    return () => unsub();
  }, []);

  const authFetch = async (url, options = {}, currentUser = user) => {
    const u = currentUser || auth.currentUser;
    if (!u) throw new Error('Not signed in');
    const token = await u.getIdToken();
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || `Request failed (${res.status})`);
    }
    return json;
  };

  const loadAdminBootstrap = async (u) => {
    setLoadingData(true);
    setAuthError('');
    try {
      const data = await authFetch('/api/admin/bootstrap', {}, u);
      setSettings(data.settings);
      setMarket(data.market);
      setCoins(data.coins || []);
      setUpdates(data.updates || []);
      setBanners(data.banners || []);
      setBankAccounts(data.bankAccounts || []);
      setContacts(data.contacts || []);
      setAdmins(data.admins || []);
      setApiInfo({
        configured: data.apiKeyConfigured,
        masked: data.apiKeyMasked,
        source: data.apiKeySource,
      });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setLoadingData(false);
    }
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user) {
        loadAdminBootstrap(res.user);
      }
    } catch (err) {
      const code = err?.code || '';
      if (
        [
          'auth/popup-blocked',
          'auth/popup-closed-by-user',
          'auth/cancelled-popup-request',
          'auth/unauthorized-domain',
        ].includes(code)
      ) {
        setShowBrowserLink(true);
      }
      setAuthError(err.message || 'Sign in failed');
    }
  };

  const handleSaveSettings = async () => {
    try {
      await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      showToast('Store settings saved live!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRefreshLiveRates = async () => {
    try {
      const data = await authFetch('/api/admin/refresh-rates', { method: 'POST' });
      setMarket(data.market);
      showToast(`Rates refreshed (${data.market.source})`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveApiKey = async () => {
    try {
      const data = await authFetch('/api/admin/api-key', {
        method: 'POST',
        body: JSON.stringify({ apiMitraKey: apiKeyInput }),
      });
      setApiInfo({ configured: true, masked: data.apiKeyMasked, source: 'firestore' });
      setApiKeyInput('');
      showToast('API Mitra key saved securely server-side!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleTestApi = async () => {
    setTestingApi(true);
    setTestResult(null);
    try {
      const data = await authFetch('/api/admin/test-api', {
        method: 'POST',
        body: JSON.stringify({ city: settings?.city || 'agra', apiMitraKey: apiKeyInput || undefined }),
      });
      setTestResult(data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setTestingApi(false);
    }
  };

  const handleAddCoin = async (e) => {
    e.preventDefault();
    try {
      const data = await authFetch('/api/admin/coins', {
        method: 'POST',
        body: JSON.stringify(newCoin),
      });
      setCoins((prev) => [...prev, data.coin].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)));
      setNewCoin({ ...newCoin, name: '', manualPrice: 0 });
      showToast('Coin added!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateCoin = async (coin) => {
    try {
      await authFetch(`/api/admin/coins/${coin.id}`, {
        method: 'PUT',
        body: JSON.stringify(coin),
      });
      showToast(`Saved ${coin.name}`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteCoin = async (id) => {
    try {
      await authFetch(`/api/admin/coins/${id}`, { method: 'DELETE' });
      setCoins((prev) => prev.filter((c) => c.id !== id));
      showToast('Coin removed');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddUpdate = async (e) => {
    e.preventDefault();
    try {
      const data = await authFetch('/api/admin/updates', {
        method: 'POST',
        body: JSON.stringify(newUpdate),
      });
      setUpdates((prev) => [data.update, ...prev]);
      setNewUpdate({ ...newUpdate, title: '', body: '' });
      showToast('Update posted live!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteUpdate = async (id) => {
    try {
      await authFetch(`/api/admin/updates/${id}`, { method: 'DELETE' });
      setUpdates((prev) => prev.filter((u) => u.id !== id));
      showToast('Update deleted');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddBanner = async (e) => {
    e.preventDefault();
    try {
      const data = await authFetch('/api/admin/banners', {
        method: 'POST',
        body: JSON.stringify(newBanner),
      });
      setBanners((prev) => [...prev, data.banner]);
      showToast('Banner added!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteBanner = async (id) => {
    try {
      await authFetch(`/api/admin/banners/${id}`, { method: 'DELETE' });
      setBanners((prev) => prev.filter((b) => b.id !== id));
      showToast('Banner deleted');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveBank = async (bank) => {
    try {
      const data = await authFetch('/api/admin/banks', {
        method: 'POST',
        body: JSON.stringify(bank),
      });
      setBankAccounts((prev) => {
        const exists = prev.some((b) => b.id === data.bank.id);
        return exists ? prev.map((b) => (b.id === data.bank.id ? data.bank : b)) : [...prev, data.bank];
      });
      showToast('Bank card saved!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteBank = async (id) => {
    try {
      await authFetch(`/api/admin/banks/${id}`, { method: 'DELETE' });
      setBankAccounts((prev) => prev.filter((b) => b.id !== id));
      showToast('Bank card deleted');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveContact = async (ct) => {
    try {
      const data = await authFetch('/api/admin/contacts', {
        method: 'POST',
        body: JSON.stringify(ct),
      });
      setContacts((prev) => {
        const exists = prev.some((c) => c.id === data.contact.id);
        return exists
          ? prev.map((c) => (c.id === data.contact.id ? data.contact : c))
          : [...prev, data.contact];
      });
      showToast('Contact saved!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteContact = async (id) => {
    try {
      await authFetch(`/api/admin/contacts/${id}`, { method: 'DELETE' });
      setContacts((prev) => prev.filter((c) => c.id !== id));
      showToast('Contact deleted');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    try {
      const data = await authFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({ email: newAdminEmail }),
      });
      setAdmins((prev) => [...prev.filter((a) => a.id !== data.admin.id), data.admin]);
      setNewAdminEmail('');
      showToast('Admin email authorized');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteAdmin = async (id) => {
    try {
      await authFetch(`/api/admin/admins/${id}`, { method: 'DELETE' });
      setAdmins((prev) => prev.filter((a) => a.id !== id));
      showToast('Admin removed');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!authReady) {
    return (
      <div className="admin-auth-page">
        <div className="admin-auth-card">
          <RefreshCw size={26} className="spin" />
          <p>Loading Admin Console...</p>
        </div>
      </div>
    );
  }

  if (!user || (authError && !settings)) {
    return (
      <div className="admin-auth-page">
        <div className="admin-auth-card">
          <BrandLogo compact />
          <div className="admin-auth-badge">
            <ShieldCheck size={16} /> Store Owner &amp; Admin Panel
          </div>
          <p className="admin-auth-desc">
            Sign in with your authorized Google account to manage live gold/silver margins, coin rates, banners, updates, bank details, and API settings.
          </p>
          {authError && (
            <div className="admin-alert admin-alert--error">
              <AlertCircle size={16} />
              <span>{authError}</span>
            </div>
          )}
          <div className="admin-auth-actions">
            {!user ? (
              <button id="btn-google-signin" className="btn-gold btn-lg" onClick={handleSignIn}>
                Sign in with Google
              </button>
            ) : (
              <button className="btn-outline" onClick={() => signOut(auth)}>
                Sign out ({user.email})
              </button>
            )}
            {showBrowserLink && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
              >
                <ExternalLink size={15} /> Open in Browser to Sign In
              </a>
            )}
            <button className="btn-ghost" onClick={onBackToStore}>
              <ArrowLeft size={16} /> Back to Live Rates
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      {toast && (
        <div className={`admin-toast admin-toast--${toast.type}`}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Top Admin Header */}
      <header className="admin-topbar">
        <div className="admin-topbar__left">
          <button className="btn-ghost btn-sm" onClick={onBackToStore}>
            <ArrowLeft size={16} /> Live App
          </button>
          <span className="admin-topbar__title">Bhola Jewellers — Admin Panel</span>
        </div>
        <div className="admin-topbar__right">
          <span className="admin-user-pill">{user.email}</span>
          <button className="btn-outline btn-sm" onClick={() => signOut(auth)}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </header>

      <div className="admin-layout">
        {/* Sidebar Tabs */}
        <nav className="admin-sidebar" aria-label="Admin sections">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`admin-nav-btn ${tab === id ? 'is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Workspace Content */}
        <main className="admin-main">
          {loadingData || !settings ? (
            <div className="admin-card">
              <RefreshCw size={22} className="spin" /> Loading store configuration...
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="admin-stack">
                  <div className="admin-page-head">
                    <div>
                      <h1>Live Market Feed &amp; Overview</h1>
                      <p>City: <strong>{String(settings.city).toUpperCase()}</strong> • Real-time updates sync instantly to customers</p>
                    </div>
                    <button className="btn-gold" onClick={handleRefreshLiveRates}>
                      <RefreshCw size={16} /> Refresh Live Rates
                    </button>
                  </div>

                  <div className="admin-stats-grid">
                    <div className="stat-card">
                      <span className="stat-card__label">Feed Source</span>
                      <span className={`stat-card__value ${market?.source === 'apimitra_live' ? 'text-green' : 'text-gold'}`}>
                        {market?.source === 'apimitra_live' ? 'API Mitra Live' : market?.source === 'cached' ? 'Cached Snapshot' : 'Fallback Demo'}
                      </span>
                      <span className="stat-card__sub">
                        {market?.apiUpdatedAt
                          ? `API Updated: ${new Date(market.apiUpdatedAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })} IST`
                          : `Key: ${apiInfo.configured ? apiInfo.masked : 'Not configured yet'}`}
                      </span>
                    </div>
                    <div className="stat-card">
                      <span className="stat-card__label">Raw Gold 24K (10 Gm)</span>
                      <span className="stat-card__value">
                        ₹{Math.round((market?.gold24kPerGram || 0) * 10).toLocaleString('en-IN')}
                      </span>
                      <span className="stat-card__sub">
                        22K: ₹{Math.round((market?.gold22kPerGram || 0) * 10).toLocaleString('en-IN')} • 18K: ₹{Math.round((market?.gold18kPerGram || 0) * 10).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="stat-card">
                      <span className="stat-card__label">Raw Silver (1 Kg)</span>
                      <span className="stat-card__value">
                        ₹{Math.round(market?.silverPerKg || 0).toLocaleString('en-IN')}
                      </span>
                      <span className="stat-card__sub">USD/INR: {Number(market?.usdInr || 0).toFixed(2)}</span>
                    </div>
                    <div className="stat-card">
                      <span className="stat-card__label">
                        Live Spot ({market?.spotSource === 'gold_api_live' ? 'XAU/XAG Live' : 'Est.'})
                      </span>
                      <span className="stat-card__value">
                        ${Number(market?.goldUsd || 0).toFixed(2)}
                      </span>
                      <span className="stat-card__sub">
                        Silver $: {Number(market?.silverUsd || 0).toFixed(2)} • {coins.length} Coins
                      </span>
                    </div>
                  </div>

                  {!apiInfo.configured && (
                    <div className="admin-alert admin-alert--warn">
                      <KeyRound size={18} />
                      <span>
                        Paste your <strong>API Mitra key</strong> in the <strong>API &amp; Admins</strong> tab to switch from reference fallback rates to live Agra city rates.
                      </span>
                      <button className="btn-gold btn-sm" onClick={() => setTab('api')}>
                        Configure API Key
                      </button>
                    </div>
                  )}

                  {market?.apiErrorCode === 'quota_exceeded' && (
                    <div className="admin-alert admin-alert--error">
                      <AlertCircle size={18} />
                      <span>
                        <strong>API Mitra monthly quota (100 calls/month on Free Plan) reached.</strong>{' '}
                        Caching has been increased to <strong>24 hours</strong> so future months stay safely under 100 calls. Your latest Agra rates stay cached on the app until the quota resets on the 1st (or upgrade at apimitra.in/app/billing).
                      </span>
                    </div>
                  )}

                  <div className="admin-card">
                    <h3>Branding &amp; Default City</h3>
                    <div className="form-grid">
                      <label className="form-field">
                        <span>Brand Name</span>
                        <input
                          value={settings.brandName}
                          onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Subtitle</span>
                        <input
                          value={settings.brandSubtitle}
                          onChange={(e) => setSettings({ ...settings, brandSubtitle: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Monogram (2–3 letters)</span>
                        <input
                          maxLength={4}
                          value={settings.monogram}
                          onChange={(e) => setSettings({ ...settings, monogram: e.target.value.toUpperCase() })}
                        />
                      </label>
                      <label className="form-field">
                        <span>API Mitra City</span>
                        <input
                          value={settings.city}
                          onChange={(e) => setSettings({ ...settings, city: e.target.value.toLowerCase() })}
                          placeholder="agra"
                        />
                      </label>
                    </div>
                    <div className="admin-card__foot">
                      <button className="btn-gold" onClick={handleSaveSettings}>
                        <Save size={16} /> Save Branding &amp; City
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'rates' && (
                <div className="admin-stack">
                  <div className="admin-page-head">
                    <div>
                      <h1>Products, Margins &amp; Overrides</h1>
                      <p>Switch any row between <strong>Auto</strong> (derived from live Agra rates + margin) or <strong>Manual</strong> fixed override.</p>
                    </div>
                    <button className="btn-gold" onClick={handleSaveSettings}>
                      <Save size={16} /> Save All Rates
                    </button>
                  </div>

                  <div className="admin-card">
                    <h3>Global Margins &amp; GST</h3>
                    <div className="form-grid">
                      <label className="form-field">
                        <span>GST %</span>
                        <input
                          type="number"
                          step="0.1"
                          value={settings.gstPercent}
                          onChange={(e) => setSettings({ ...settings, gstPercent: Number(e.target.value) })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Gold 99.50 Margin (₹/10g)</span>
                        <input
                          type="number"
                          value={settings.gold9950Margin}
                          onChange={(e) => setSettings({ ...settings, gold9950Margin: Number(e.target.value) })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Gold 99.99 Margin (₹/10g)</span>
                        <input
                          type="number"
                          value={settings.gold9999Margin}
                          onChange={(e) => setSettings({ ...settings, gold9999Margin: Number(e.target.value) })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Silver 99.99 Margin (₹/kg)</span>
                        <input
                          type="number"
                          value={settings.silver9999Margin}
                          onChange={(e) => setSettings({ ...settings, silver9999Margin: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="admin-card">
                    <h3>PRODUCT Rows</h3>
                    <div className="admin-rows">
                      {(settings.products || []).map((p, idx) => (
                        <div key={p.id} className="admin-row-editor">
                          <input
                            value={p.name}
                            onChange={(e) => {
                              const next = [...settings.products];
                              next[idx] = { ...p, name: e.target.value };
                              setSettings({ ...settings, products: next });
                            }}
                          />
                          <select
                            value={p.mode}
                            onChange={(e) => {
                              const next = [...settings.products];
                              next[idx] = { ...p, mode: e.target.value };
                              setSettings({ ...settings, products: next });
                            }}
                          >
                            <option value="auto">Auto Formula</option>
                            <option value="manual">Manual Override</option>
                          </select>
                          {p.mode === 'manual' ? (
                            <input
                              type="number"
                              placeholder="Manual ₹"
                              value={p.manualPrice}
                              onChange={(e) => {
                                const next = [...settings.products];
                                next[idx] = { ...p, manualPrice: Number(e.target.value) };
                                setSettings({ ...settings, products: next });
                              }}
                            />
                          ) : (
                            <input
                              type="number"
                              placeholder="Row Margin ₹"
                              value={p.margin}
                              onChange={(e) => {
                                const next = [...settings.products];
                                next[idx] = { ...p, margin: Number(e.target.value) };
                                setSettings({ ...settings, products: next });
                              }}
                            />
                          )}
                          <label className="inline-check">
                            <input
                              type="checkbox"
                              checked={Boolean(p.includeGst)}
                              onChange={(e) => {
                                const next = [...settings.products];
                                next[idx] = { ...p, includeGst: e.target.checked };
                                setSettings({ ...settings, products: next });
                              }}
                            />
                            GST
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="admin-card">
                    <h3>FUTURE Rows (BID / ASK / H / L)</h3>
                    <div className="admin-rows">
                      {(settings.futures || []).map((f, idx) => (
                        <div key={f.id} className="admin-row-editor admin-row-editor--wide">
                          <input
                            value={f.name}
                            onChange={(e) => {
                              const next = [...settings.futures];
                              next[idx] = { ...f, name: e.target.value };
                              setSettings({ ...settings, futures: next });
                            }}
                          />
                          <select
                            value={f.mode}
                            onChange={(e) => {
                              const next = [...settings.futures];
                              next[idx] = { ...f, mode: e.target.value };
                              setSettings({ ...settings, futures: next });
                            }}
                          >
                            <option value="auto">Auto</option>
                            <option value="manual">Manual</option>
                          </select>
                          {f.mode === 'manual' ? (
                            <>
                              <input
                                type="number"
                                placeholder="BID"
                                value={f.bid}
                                onChange={(e) => {
                                  const next = [...settings.futures];
                                  next[idx] = { ...f, bid: Number(e.target.value) };
                                  setSettings({ ...settings, futures: next });
                                }}
                              />
                              <input
                                type="number"
                                placeholder="ASK"
                                value={f.ask}
                                onChange={(e) => {
                                  const next = [...settings.futures];
                                  next[idx] = { ...f, ask: Number(e.target.value) };
                                  setSettings({ ...settings, futures: next });
                                }}
                              />
                              <input
                                type="number"
                                placeholder="High"
                                value={f.high}
                                onChange={(e) => {
                                  const next = [...settings.futures];
                                  next[idx] = { ...f, high: Number(e.target.value) };
                                  setSettings({ ...settings, futures: next });
                                }}
                              />
                              <input
                                type="number"
                                placeholder="Low"
                                value={f.low}
                                onChange={(e) => {
                                  const next = [...settings.futures];
                                  next[idx] = { ...f, low: Number(e.target.value) };
                                  setSettings({ ...settings, futures: next });
                                }}
                              />
                            </>
                          ) : (
                            <>
                              <input
                                type="number"
                                placeholder="Offset"
                                value={f.offset}
                                onChange={(e) => {
                                  const next = [...settings.futures];
                                  next[idx] = { ...f, offset: Number(e.target.value) };
                                  setSettings({ ...settings, futures: next });
                                }}
                              />
                              <input
                                type="number"
                                placeholder="Spread"
                                value={f.spread}
                                onChange={(e) => {
                                  const next = [...settings.futures];
                                  next[idx] = { ...f, spread: Number(e.target.value) };
                                  setSettings({ ...settings, futures: next });
                                }}
                              />
                            </>
                          )}
                          <select
                            value={f.trend || 'flat'}
                            onChange={(e) => {
                              const next = [...settings.futures];
                              next[idx] = { ...f, trend: e.target.value };
                              setSettings({ ...settings, futures: next });
                            }}
                          >
                            <option value="up">Green (Up)</option>
                            <option value="down">Red (Down)</option>
                            <option value="flat">Neutral</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'coins' && (
                <div className="admin-stack">
                  <div className="admin-page-head">
                    <div>
                      <h1>Coin Rates Manager</h1>
                      <p>Auto coins recalculate whenever live Agra gold/silver rates update.</p>
                    </div>
                  </div>

                  <form className="admin-card" onSubmit={handleAddCoin}>
                    <h3>Add New Coin / Purity Row</h3>
                    <div className="form-grid">
                      <label className="form-field">
                        <span>Display Name</span>
                        <input
                          required
                          placeholder="Ginni 10 Gm 22K With GST"
                          value={newCoin.name}
                          onChange={(e) => setNewCoin({ ...newCoin, name: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Purity</span>
                        <select
                          value={newCoin.purity}
                          onChange={(e) => setNewCoin({ ...newCoin, purity: e.target.value })}
                        >
                          <option value="9999">24K / 99.99</option>
                          <option value="9950">24K / 99.50</option>
                          <option value="22k">22K</option>
                          <option value="20k">20K</option>
                          <option value="18k">18K</option>
                          <option value="silver">Silver</option>
                        </select>
                      </label>
                      <label className="form-field">
                        <span>Weight (Grams)</span>
                        <input
                          type="number"
                          step="0.01"
                          value={newCoin.weightGrams}
                          onChange={(e) => setNewCoin({ ...newCoin, weightGrams: Number(e.target.value) })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Making / Premium (₹)</span>
                        <input
                          type="number"
                          value={newCoin.makingPerUnit}
                          onChange={(e) => setNewCoin({ ...newCoin, makingPerUnit: Number(e.target.value) })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Mode</span>
                        <select
                          value={newCoin.mode}
                          onChange={(e) => setNewCoin({ ...newCoin, mode: e.target.value })}
                        >
                          <option value="auto">Auto Formula</option>
                          <option value="manual">Manual Fixed Price</option>
                        </select>
                      </label>
                      {newCoin.mode === 'manual' && (
                        <label className="form-field">
                          <span>Manual Price (₹)</span>
                          <input
                            type="number"
                            value={newCoin.manualPrice}
                            onChange={(e) => setNewCoin({ ...newCoin, manualPrice: Number(e.target.value) })}
                          />
                        </label>
                      )}
                    </div>
                    <div className="admin-card__foot">
                      <label className="inline-check">
                        <input
                          type="checkbox"
                          checked={newCoin.includeGst}
                          onChange={(e) => setNewCoin({ ...newCoin, includeGst: e.target.checked })}
                        />
                        Include GST
                      </label>
                      <button type="submit" className="btn-gold">
                        <Plus size={16} /> Add Coin
                      </button>
                    </div>
                  </form>

                  <div className="admin-card">
                    <h3>Existing Coins ({coins.length})</h3>
                    <div className="admin-rows">
                      {coins.map((c, idx) => (
                        <div key={c.id} className="admin-row-editor admin-row-editor--wide">
                          <input
                            value={c.name}
                            onChange={(e) => {
                              const next = [...coins];
                              next[idx] = { ...c, name: e.target.value };
                              setCoins(next);
                            }}
                          />
                          <select
                            value={c.mode}
                            onChange={(e) => {
                              const next = [...coins];
                              next[idx] = { ...c, mode: e.target.value };
                              setCoins(next);
                            }}
                          >
                            <option value="auto">Auto</option>
                            <option value="manual">Manual</option>
                          </select>
                          {c.mode === 'manual' ? (
                            <input
                              type="number"
                              value={c.manualPrice}
                              onChange={(e) => {
                                const next = [...coins];
                                next[idx] = { ...c, manualPrice: Number(e.target.value) };
                                setCoins(next);
                              }}
                            />
                          ) : (
                            <input
                              type="number"
                              title="Making / Premium INR"
                              value={c.makingPerUnit}
                              onChange={(e) => {
                                const next = [...coins];
                                next[idx] = { ...c, makingPerUnit: Number(e.target.value) };
                                setCoins(next);
                              }}
                            />
                          )}
                          <button className="btn-outline btn-sm" onClick={() => handleUpdateCoin(coins[idx])}>
                            <Save size={14} /> Save
                          </button>
                          <button className="btn-danger btn-sm" onClick={() => handleDeleteCoin(c.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'updates' && (
                <div className="admin-stack">
                  <div className="admin-card">
                    <h3>Pinned Notice Box (Updates &amp; Contact Screens)</h3>
                    <div className="form-grid form-grid--1">
                      <label className="form-field">
                        <span>Hindi / English Notice Text</span>
                        <textarea
                          rows={4}
                          value={settings.noticeText}
                          onChange={(e) => setSettings({ ...settings, noticeText: e.target.value })}
                        />
                      </label>
                      <div className="form-grid">
                        <label className="form-field">
                          <span>Working Hours</span>
                          <input
                            value={settings.workingHours}
                            onChange={(e) => setSettings({ ...settings, workingHours: e.target.value })}
                          />
                        </label>
                        <label className="form-field">
                          <span>Branch Note</span>
                          <input
                            value={settings.branchNote}
                            onChange={(e) => setSettings({ ...settings, branchNote: e.target.value })}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="admin-card__foot">
                      <button className="btn-gold" onClick={handleSaveSettings}>
                        <Save size={16} /> Save Notice
                      </button>
                    </div>
                  </div>

                  <form className="admin-card" onSubmit={handleAddUpdate}>
                    <h3>Post Date-Stamped Update</h3>
                    <div className="form-grid">
                      <label className="form-field">
                        <span>Title</span>
                        <input
                          required
                          placeholder="Market Open Update"
                          value={newUpdate.title}
                          onChange={(e) => setNewUpdate({ ...newUpdate, title: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Date</span>
                        <input
                          type="date"
                          value={newUpdate.date}
                          onChange={(e) => setNewUpdate({ ...newUpdate, date: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Category</span>
                        <select
                          value={newUpdate.category}
                          onChange={(e) => setNewUpdate({ ...newUpdate, category: e.target.value })}
                        >
                          <option value="Notice">Notice</option>
                          <option value="Market">Market</option>
                          <option value="Offer">Offer</option>
                          <option value="Holiday">Holiday</option>
                        </select>
                      </label>
                    </div>
                    <label className="form-field mt-sm">
                      <span>Message</span>
                      <textarea
                        required
                        rows={3}
                        placeholder="Write announcement..."
                        value={newUpdate.body}
                        onChange={(e) => setNewUpdate({ ...newUpdate, body: e.target.value })}
                      />
                    </label>
                    <div className="admin-card__foot">
                      <button type="submit" className="btn-gold">
                        <Plus size={16} /> Post Update
                      </button>
                    </div>
                  </form>

                  <div className="admin-card">
                    <h3>Published Updates ({updates.length})</h3>
                    {updates.length === 0 ? (
                      <p className="muted">No updates posted yet.</p>
                    ) : (
                      <div className="admin-rows">
                        {updates.map((u) => (
                          <div key={u.id} className="admin-list-item">
                            <div>
                              <strong>{u.title}</strong>
                              <span className="muted"> — {u.date} • {u.category}</span>
                              <p className="small-copy">{u.body}</p>
                            </div>
                            <button className="btn-danger btn-sm" onClick={() => handleDeleteUpdate(u.id)}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'banners' && (
                <div className="admin-stack">
                  <div className="admin-card">
                    <h3>Scrolling Marquee Tickers</h3>
                    <label className="form-field">
                      <span>Top Gold Ticker</span>
                      <textarea
                        rows={2}
                        value={settings.topTicker}
                        onChange={(e) => setSettings({ ...settings, topTicker: e.target.value })}
                      />
                    </label>
                    <label className="form-field mt-sm">
                      <span>Bottom Disclaimer Ticker</span>
                      <textarea
                        rows={3}
                        value={settings.bottomTicker}
                        onChange={(e) => setSettings({ ...settings, bottomTicker: e.target.value })}
                      />
                    </label>
                    <div className="admin-card__foot">
                      <button className="btn-gold" onClick={handleSaveSettings}>
                        <Save size={16} /> Save Tickers
                      </button>
                    </div>
                  </div>

                  <form className="admin-card" onSubmit={handleAddBanner}>
                    <h3>Add Promotional Banner Slide</h3>
                    <div className="form-grid">
                      <label className="form-field">
                        <span>Top Label</span>
                        <input
                          value={newBanner.eyebrow}
                          onChange={(e) => setNewBanner({ ...newBanner, eyebrow: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Main Title</span>
                        <input
                          required
                          value={newBanner.title}
                          onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Subtitle</span>
                        <input
                          value={newBanner.subtitle}
                          onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Image URL (or built-in)</span>
                        <input
                          required
                          value={newBanner.imageUrl}
                          onChange={(e) => setNewBanner({ ...newBanner, imageUrl: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="preset-chips">
                      <button
                        type="button"
                        className="chip"
                        onClick={() => setNewBanner({ ...newBanner, imageUrl: '/images/dhanteras-banner.jpg' })}
                      >
                        Preset: Festive Gold
                      </button>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => setNewBanner({ ...newBanner, imageUrl: '/images/coins-banner.jpg' })}
                      >
                        Preset: Bullion &amp; Bangles
                      </button>
                    </div>
                    <div className="admin-card__foot">
                      <button type="submit" className="btn-gold">
                        <Plus size={16} /> Add Banner
                      </button>
                    </div>
                  </form>

                  <div className="admin-card">
                    <h3>Active Banners ({banners.length})</h3>
                    <div className="banner-admin-grid">
                      {banners.map((b) => (
                        <div key={b.id} className="banner-admin-card">
                          <img src={b.imageUrl} alt={b.title} />
                          <div className="banner-admin-card__info">
                            <strong>{b.title}</strong>
                            <span className="muted">{b.subtitle}</span>
                          </div>
                          <button className="btn-danger btn-sm" onClick={() => handleDeleteBanner(b.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'bank' && (
                <div className="admin-stack">
                  <div className="admin-card">
                    <h3>Bank Accounts</h3>
                    <div className="admin-rows">
                      {bankAccounts.map((bk, idx) => (
                        <div key={bk.id} className="sub-card">
                          <div className="form-grid">
                            <label className="form-field">
                              <span>Bank Name</span>
                              <input
                                value={bk.bankName}
                                onChange={(e) => {
                                  const next = [...bankAccounts];
                                  next[idx] = { ...bk, bankName: e.target.value };
                                  setBankAccounts(next);
                                }}
                              />
                            </label>
                            <label className="form-field">
                              <span>Account Name</span>
                              <input
                                value={bk.accountName}
                                onChange={(e) => {
                                  const next = [...bankAccounts];
                                  next[idx] = { ...bk, accountName: e.target.value };
                                  setBankAccounts(next);
                                }}
                              />
                            </label>
                            <label className="form-field">
                              <span>Account Number</span>
                              <input
                                value={bk.accountNumber}
                                onChange={(e) => {
                                  const next = [...bankAccounts];
                                  next[idx] = { ...bk, accountNumber: e.target.value };
                                  setBankAccounts(next);
                                }}
                              />
                            </label>
                            <label className="form-field">
                              <span>IFSC Code</span>
                              <input
                                value={bk.ifscCode}
                                onChange={(e) => {
                                  const next = [...bankAccounts];
                                  next[idx] = { ...bk, ifscCode: e.target.value.toUpperCase() };
                                  setBankAccounts(next);
                                }}
                              />
                            </label>
                            <label className="form-field">
                              <span>Branch Name</span>
                              <input
                                value={bk.branchName}
                                onChange={(e) => {
                                  const next = [...bankAccounts];
                                  next[idx] = { ...bk, branchName: e.target.value };
                                  setBankAccounts(next);
                                }}
                              />
                            </label>
                          </div>
                          <div className="admin-card__foot">
                            <button className="btn-danger btn-sm" onClick={() => handleDeleteBank(bk.id)}>
                              <Trash2 size={14} /> Delete
                            </button>
                            <button className="btn-gold btn-sm" onClick={() => handleSaveBank(bankAccounts[idx])}>
                              <Save size={14} /> Save Bank
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="sub-card mt-sm">
                      <h4>Add Another Bank</h4>
                      <div className="form-grid">
                        <input
                          placeholder="Bank Name (e.g. HDFC Bank)"
                          value={newBank.bankName}
                          onChange={(e) => setNewBank({ ...newBank, bankName: e.target.value })}
                        />
                        <input
                          placeholder="Account Name"
                          value={newBank.accountName}
                          onChange={(e) => setNewBank({ ...newBank, accountName: e.target.value })}
                        />
                        <input
                          placeholder="Account Number"
                          value={newBank.accountNumber}
                          onChange={(e) => setNewBank({ ...newBank, accountNumber: e.target.value })}
                        />
                        <input
                          placeholder="IFSC Code"
                          value={newBank.ifscCode}
                          onChange={(e) => setNewBank({ ...newBank, ifscCode: e.target.value.toUpperCase() })}
                        />
                        <input
                          placeholder="Branch Name"
                          value={newBank.branchName}
                          onChange={(e) => setNewBank({ ...newBank, branchName: e.target.value })}
                        />
                      </div>
                      <div className="admin-card__foot">
                        <button
                          className="btn-outline btn-sm"
                          onClick={() => {
                            handleSaveBank(newBank);
                            setNewBank({ ...newBank, bankName: '', accountNumber: '', ifscCode: '' });
                          }}
                        >
                          <Plus size={14} /> Add Bank
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="admin-card">
                    <h3>Addresses &amp; Phone Numbers</h3>
                    <div className="admin-rows">
                      {contacts.map((ct, idx) => (
                        <div key={ct.id} className="admin-row-editor admin-row-editor--wide">
                          <select
                            value={ct.type}
                            onChange={(e) => {
                              const next = [...contacts];
                              next[idx] = { ...ct, type: e.target.value };
                              setContacts(next);
                            }}
                          >
                            <option value="address">Address</option>
                            <option value="phone">Phone</option>
                          </select>
                          <input
                            value={ct.label}
                            onChange={(e) => {
                              const next = [...contacts];
                              next[idx] = { ...ct, label: e.target.value };
                              setContacts(next);
                            }}
                          />
                          <input
                            value={ct.value}
                            onChange={(e) => {
                              const next = [...contacts];
                              next[idx] = { ...ct, value: e.target.value };
                              setContacts(next);
                            }}
                          />
                          <button className="btn-outline btn-sm" onClick={() => handleSaveContact(contacts[idx])}>
                            <Save size={14} /> Save
                          </button>
                          <button className="btn-danger btn-sm" onClick={() => handleDeleteContact(ct.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="admin-row-editor admin-row-editor--wide mt-sm">
                      <select
                        value={newContact.type}
                        onChange={(e) => setNewContact({ ...newContact, type: e.target.value })}
                      >
                        <option value="phone">Phone</option>
                        <option value="address">Address</option>
                      </select>
                      <input
                        placeholder="Label (e.g. Booking Desk)"
                        value={newContact.label}
                        onChange={(e) => setNewContact({ ...newContact, label: e.target.value })}
                      />
                      <input
                        placeholder="Number or Address"
                        value={newContact.value}
                        onChange={(e) => setNewContact({ ...newContact, value: e.target.value })}
                      />
                      <button
                        className="btn-gold btn-sm"
                        onClick={() => {
                          handleSaveContact(newContact);
                          setNewContact({ ...newContact, label: '', value: '' });
                        }}
                      >
                        <Plus size={14} /> Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'api' && (
                <div className="admin-stack">
                  <div className="admin-card">
                    <h3>API Mitra Live Key (Server-Side Only)</h3>
                    <p className="muted mb-sm">
                      Stored securely in a locked server-only record — never sent to customer browsers. Endpoints used:{' '}
                      <code>/commodities?metal=gold&amp;city={settings.city}</code>,{' '}
                      <code>/commodities?metal=silver&amp;city={settings.city}</code>, and{' '}
                      <code>/forex</code>.
                    </p>
                    <div className="api-status-line">
                      <span>Current Status:</span>
                      <strong className={apiInfo.configured ? 'text-green' : 'text-gold'}>
                        {apiInfo.configured ? `Configured (${apiInfo.masked})` : 'Not set yet'}
                      </strong>
                    </div>
                    <div className="form-grid mt-sm">
                      <label className="form-field">
                        <span>Paste API Mitra Key</span>
                        <input
                          type="password"
                          autoComplete="off"
                          placeholder="apk_..."
                          value={apiKeyInput}
                          onChange={(e) => setApiKeyInput(e.target.value)}
                        />
                      </label>
                      <label className="form-field">
                        <span>City</span>
                        <input
                          value={settings.city}
                          onChange={(e) => setSettings({ ...settings, city: e.target.value.toLowerCase() })}
                        />
                      </label>
                    </div>
                    <div className="admin-card__foot">
                      <button className="btn-outline" onClick={handleTestApi} disabled={testingApi}>
                        <RefreshCw size={15} className={testingApi ? 'spin' : ''} /> Test Live Connection
                      </button>
                      <button className="btn-gold" onClick={handleSaveApiKey}>
                        <Save size={15} /> Save API Key
                      </button>
                    </div>

                    {testResult && (
                      <pre className="json-preview">{JSON.stringify(testResult, null, 2)}</pre>
                    )}
                  </div>

                  <div className="admin-card">
                    <h3>Authorized Admin Emails</h3>
                    <form className="inline-add-form" onSubmit={handleAddAdmin}>
                      <input
                        type="email"
                        required
                        placeholder="colleague@gmail.com"
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                      />
                      <button type="submit" className="btn-gold">
                        <Plus size={16} /> Add Admin
                      </button>
                    </form>
                    <div className="admin-rows mt-sm">
                      {admins.map((a) => (
                        <div key={a.id} className="admin-list-item">
                          <div>
                            <strong>{a.email}</strong> <span className="chip">{a.role}</span>
                          </div>
                          {a.role !== 'owner' && (
                            <button className="btn-danger btn-sm" onClick={() => handleDeleteAdmin(a.id)}>
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
