import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  X,
  TrendingUp,
  Coins,
  Newspaper,
  Landmark,
  Contact,
  PhoneCall,
  MapPin,
  Headphones,
  Copy,
  Check,
  ShieldCheck,
  RefreshCw,
  Share2,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import BrandLogo from './BrandLogo.jsx';
import TrendModal from './TrendModal.jsx';

const formatINR = (num) => {
  const n = Math.round(Number(num) || 0);
  return `₹${n.toLocaleString('en-IN')}`;
};

const formatPlain = (num, decimals = 0) => {
  const n = Number(num) || 0;
  return decimals > 0 ? n.toFixed(decimals) : String(Math.round(n));
};

const todayISO = () => new Date().toISOString().slice(0, 10);
const daysAgoISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

export default function StorefrontApp({ onOpenAdmin }) {
  const [activeTab, setActiveTab] = useState('liverate');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [trendOpen, setTrendOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);

  const [settings, setSettings] = useState({
    brandName: 'BHOLA',
    brandSubtitle: 'JEWELLERS',
    monogram: 'BJ',
    city: 'agra',
    topTicker: 'GST AS PER GOVERNMENT NORMS APPLICABLE. WE DO NOT SELL BULLION. RATES CUTS ONLY/-',
    bottomTicker:
      'Bhola Jewellers Live Rates provides Gold & Silver prices obtained from various sources believed to be reliable, but we do not guarantee their accuracy.',
    noticeText:
      'विशेष ~ आपकी सेवा में हमने एक नई कड़ी और जोड़ दी है। सोने के 20K / 18K Hallmark जेवर व चांदी की ज्वेलरी, पायल, मूर्ति, बर्तन, सिक्के संपूर्ण रेंज एवं विशाल संग्रह के साथ उपलब्ध हैं।',
    workingHours: 'Working Hours: 11:30 AM - 08:00 PM',
    branchNote: 'We Do Not have Any Other Branch.',
  });

  const [market, setMarket] = useState({
    city: 'agra',
    source: 'loading',
    fetchedAt: null,
  });
  const [board, setBoard] = useState({
    products: [],
    futures: [],
    spots: [],
    coins: [],
  });
  const [rawCoins, setRawCoins] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [banners, setBanners] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);

  // Updates date filter
  const [fromDate, setFromDate] = useState(daysAgoISO(30));
  const [toDate, setToDate] = useState(todayISO());
  const [appliedRange, setAppliedRange] = useState({
    from: daysAgoISO(30),
    to: todayISO(),
  });

  // Track subtle flash ticks
  const prevBoardRef = useRef({});
  const [flashMap, setFlashMap] = useState({});

  const applyFlashChanges = (nextBoard) => {
    const nextFlash = {};
    const prev = prevBoardRef.current;
    (nextBoard?.products || []).forEach((p) => {
      if (prev[p.id] !== undefined && prev[p.id] !== p.price) {
        nextFlash[p.id] = p.price > prev[p.id] ? 'up' : 'down';
      }
      prev[p.id] = p.price;
    });
    (nextBoard?.futures || []).forEach((f) => {
      if (prev[`${f.id}_ask`] !== undefined && prev[`${f.id}_ask`] !== f.ask) {
        nextFlash[`${f.id}_ask`] = f.ask > prev[`${f.id}_ask`] ? 'up' : 'down';
      }
      prev[`${f.id}_ask`] = f.ask;
    });
    if (Object.keys(nextFlash).length > 0) {
      setFlashMap(nextFlash);
      setTimeout(() => setFlashMap({}), 1200);
    }
  };

  const fetchBootstrap = async () => {
    try {
      const res = await fetch('/api/public/bootstrap');
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      if (data.market) setMarket(data.market);
      if (data.board) {
        applyFlashChanges(data.board);
        setBoard(data.board);
      }
      if (Array.isArray(data.updates)) setUpdates(data.updates);
      if (Array.isArray(data.banners)) setBanners(data.banners);
      if (Array.isArray(data.bankAccounts)) setBankAccounts(data.bankAccounts);
      if (Array.isArray(data.contacts)) setContacts(data.contacts);
    } catch (err) {
      console.error('Bootstrap load error:', err);
    }
  };

  const refreshRatesOnly = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetch('/api/public/rates');
      if (!res.ok) return;
      const data = await res.json();
      if (data.market) setMarket(data.market);
      if (data.board) {
        applyFlashChanges(data.board);
        setBoard(data.board);
      }
    } catch (err) {
      console.error('Rates refresh error:', err);
    } finally {
      if (manual) setTimeout(() => setRefreshing(false), 400);
    }
  };

  // Initial load + 60s live spot refresh (API Mitra cached 24h server-side)
  useEffect(() => {
    fetchBootstrap();
    const interval = setInterval(() => refreshRatesOnly(false), 60000);
    return () => clearInterval(interval);
  }, []);

  // Realtime Firestore listeners so Admin edits reflect instantaneously on open storefronts
  useEffect(() => {
    const unsubs = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'public_settings', 'store'),
        (snap) => {
          if (snap.exists()) {
            setSettings(snap.data());
            refreshRatesOnly(false);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'public_settings/store')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'updates'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.date).localeCompare(String(a.date)));
          setUpdates(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'updates')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'banners'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((b) => b.active !== false)
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          setBanners(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'banners')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'bank_accounts'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          setBankAccounts(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bank_accounts')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'contacts'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          setContacts(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'contacts')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'coins'),
        (snap) => {
          setRawCoins(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          refreshRatesOnly(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'coins')
      )
    );

    return () => unsubs.forEach((u) => u && u());
  }, []);

  // Auto-advance promotional banner carousel
  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 4500);
    return () => clearInterval(t);
  }, [banners.length]);

  const topProducts = useMemo(
    () => (board.products || []).filter((p) => p.section !== 'bottom'),
    [board.products]
  );
  const bottomProducts = useMemo(
    () => (board.products || []).filter((p) => p.section === 'bottom'),
    [board.products]
  );

  const phoneContacts = useMemo(
    () => contacts.filter((c) => c.type === 'phone'),
    [contacts]
  );
  const addressContacts = useMemo(
    () => contacts.filter((c) => c.type !== 'phone'),
    [contacts]
  );

  const filteredUpdates = useMemo(() => {
    return updates.filter((u) => {
      if (!u.date) return true;
      if (appliedRange.from && u.date < appliedRange.from) return false;
      if (appliedRange.to && u.date > appliedRange.to) return false;
      return true;
    });
  }, [updates, appliedRange]);

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: `${settings.brandName} ${settings.brandSubtitle} — Live Rates`,
      text: `Check live Gold & Silver bullion rates for ${settings.brandName} ${settings.brandSubtitle} (${settings.city || 'Agra'}).`,
      url: window.location.origin,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        // User cancelled share
      }
    } else {
      handleCopy(window.location.origin, 'share');
    }
    setDrawerOpen(false);
  };

  const activeBanner = banners.length ? banners[bannerIndex % banners.length] : null;
  const formattedTime = market.fetchedAt
    ? new Date(market.fetchedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const getPillClass = (id, trend) => {
    const f = flashMap[id];
    if (f === 'up') return 'rate-pill rate-pill--green is-flashing';
    if (f === 'down') return 'rate-pill rate-pill--red is-flashing';
    if (trend === 'up') return 'rate-pill rate-pill--green';
    if (trend === 'down') return 'rate-pill rate-pill--red';
    return 'rate-pill rate-pill--neutral';
  };

  return (
    <div className="app-backdrop">
      <div className="mobile-shell">
        {/* Top App Bar */}
        <header className="app-header">
          <button
            id="btn-menu-drawer"
            className="app-header__menu"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={26} strokeWidth={2.2} />
          </button>

          <BrandLogo
            brandName={settings.brandName}
            brandSubtitle={settings.brandSubtitle}
            monogram={settings.monogram}
          />

          <button
            id="btn-quick-refresh"
            className="app-header__refresh"
            onClick={() => refreshRatesOnly(true)}
            aria-label="Refresh live rates"
            title={`Last updated ${formattedTime}`}
          >
            <RefreshCw size={18} className={refreshing ? 'spin' : ''} />
          </button>
        </header>

        {/* Top Scrolling Gold Ticker */}
        <div className="marquee-bar" role="region" aria-label="Rate ticker">
          <div className="marquee-track">
            <span>{settings.topTicker}</span>
            <span aria-hidden="true">{settings.topTicker}</span>
          </div>
        </div>

        {/* Main Scrollable Screen Content */}
        <main className="app-main">
          {activeTab === 'liverate' && (
            <div className="screen-fade">
              {/* Live status micro-bar */}
              <div className="status-strip">
                <span className="status-strip__city">
                  <span
                    className={`live-dot ${
                      market.source === 'apimitra_live' ? 'is-live' : 'is-cache'
                    }`}
                  />
                  {String(settings.city || 'Agra').toUpperCase()} LIVE
                </span>
                <button
                  className="status-strip__chart"
                  onClick={() => setTrendOpen(true)}
                >
                  <TrendingUp size={13} />
                  <span>10D Chart</span>
                </button>
                {formattedTime && (
                  <span className="status-strip__time">
                    <Clock size={12} /> {formattedTime}
                  </span>
                )}
              </div>

              {/* PRODUCT (Top) */}
              <section className="rate-section" aria-label="Product Sell Rates">
                <div className="gold-table-head gold-table-head--product">
                  <span>PRODUCT</span>
                  <span className="text-center">SELL</span>
                </div>
                <div className="rate-list">
                  {topProducts.map((p) => (
                    <div key={p.id} className="rate-row rate-row--product">
                      <span className="rate-row__name">{p.name}</span>
                      <span className={getPillClass(p.id, p.trend || 'up')}>
                        {formatPlain(p.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* FUTURE */}
              <section className="rate-section" aria-label="Future Rates">
                <div className="gold-table-head gold-table-head--quad">
                  <span>FUTURE</span>
                  <span className="text-center">BID</span>
                  <span className="text-center">ASK</span>
                  <span className="text-right">H/L</span>
                </div>
                <div className="rate-list">
                  {(board.futures || []).map((f) => (
                    <div key={f.id} className="rate-row rate-row--quad">
                      <span className="rate-row__name">{f.name}</span>
                      <span className="rate-val">{formatPlain(f.bid)}</span>
                      <span
                        className={
                          f.trend === 'up' || flashMap[`${f.id}_ask`] === 'up'
                            ? 'rate-pill rate-pill--sm rate-pill--green'
                            : f.trend === 'down' || flashMap[`${f.id}_ask`] === 'down'
                            ? 'rate-pill rate-pill--sm rate-pill--red'
                            : 'rate-val'
                        }
                      >
                        {formatPlain(f.ask)}
                      </span>
                      <div className="rate-hl">
                        <span>{formatPlain(f.high)}</span>
                        <span>{formatPlain(f.low)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* SPOT */}
              <section className="rate-section" aria-label="Spot Rates">
                <div className="gold-table-head gold-table-head--quad">
                  <span>SPOT</span>
                  <span className="text-center">BID</span>
                  <span className="text-center">ASK</span>
                  <span className="text-right">H/L</span>
                </div>
                <div className="rate-list">
                  {(board.spots || []).map((s) => (
                    <div key={s.id} className="rate-row rate-row--quad">
                      <span className="rate-row__name">{s.name}</span>
                      <span
                        className={
                          s.trend === 'down'
                            ? 'rate-pill rate-pill--sm rate-pill--red'
                            : s.trend === 'up'
                            ? 'rate-pill rate-pill--sm rate-pill--green'
                            : 'rate-val'
                        }
                      >
                        {formatPlain(s.bid, 2)}
                      </span>
                      <span
                        className={
                          s.trend === 'down'
                            ? 'rate-pill rate-pill--sm rate-pill--red'
                            : s.trend === 'up'
                            ? 'rate-pill rate-pill--sm rate-pill--green'
                            : 'rate-val'
                        }
                      >
                        {formatPlain(s.ask, 2)}
                      </span>
                      <div className="rate-hl">
                        <span>{formatPlain(s.high, 2)}</span>
                        <span>{formatPlain(s.low, 2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* PRODUCT (Bottom GST) */}
              {bottomProducts.length > 0 && (
                <section className="rate-section" aria-label="Product Rates with GST">
                  <div className="gold-table-head gold-table-head--product">
                    <span>PRODUCT</span>
                    <span className="text-center">SELL</span>
                  </div>
                  <div className="rate-list">
                    {bottomProducts.map((p) => (
                      <div key={p.id} className="rate-row rate-row--product">
                        <span className="rate-row__name">{p.name}</span>
                        <span className={getPillClass(p.id, p.trend || 'up')}>
                          {formatPlain(p.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Promotional Banner Carousel */}
              {activeBanner && (
                <section className="banner-carousel" aria-label="Store promotions">
                  <div
                    className="banner-slide"
                    style={{ backgroundImage: `url(${activeBanner.imageUrl})` }}
                  >
                    <div className="banner-slide__overlay">
                      {activeBanner.eyebrow && (
                        <span className="banner-slide__eyebrow">{activeBanner.eyebrow}</span>
                      )}
                      <h2 className="banner-slide__title">{activeBanner.title}</h2>
                      {activeBanner.subtitle && (
                        <span className="banner-slide__sub">{activeBanner.subtitle}</span>
                      )}
                    </div>
                  </div>
                  {banners.length > 1 && (
                    <div className="banner-dots">
                      {banners.map((b, idx) => (
                        <button
                          key={b.id || idx}
                          className={`banner-dot ${
                            idx === bannerIndex % banners.length ? 'is-active' : ''
                          }`}
                          onClick={() => setBannerIndex(idx)}
                          aria-label={`View banner ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {activeTab === 'coins' && (
            <div className="screen-fade">
              <section className="rate-section" aria-label="Coin Rates">
                <div className="gold-table-head gold-table-head--coin">
                  <span>Gold Coin</span>
                  <span className="text-center">RATE(₹)</span>
                </div>
                <div className="rate-list rate-list--coins">
                  {(board.coins || []).map((c) => (
                    <div key={c.id} className="coin-row">
                      <div className="coin-row__left">
                        <img
                          src="/images/gold-coin.jpg"
                          alt=""
                          className="coin-row__img"
                          loading="lazy"
                        />
                        <span className="coin-row__name">{c.name}</span>
                      </div>
                      <span className="coin-row__price">{formatINR(c.price)}</span>
                    </div>
                  ))}
                  {!board.coins?.length && (
                    <div className="empty-state">
                      No coins configured yet ({rawCoins.length} total).
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'updates' && (
            <div className="screen-fade">
              {/* Date Filter Pill Bar */}
              <div className="date-filter-bar">
                <label className="date-filter-bar__field">
                  <span>From</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </label>
                <label className="date-filter-bar__field">
                  <span>To</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </label>
                <button
                  className="date-filter-bar__btn"
                  onClick={() => setAppliedRange({ from: fromDate, to: toDate })}
                >
                  Search
                </button>
              </div>

              {/* Pinned Hindi Notice Box */}
              <div className="notice-card">
                <p className="notice-card__text">{settings.noticeText}</p>
                {settings.workingHours && (
                  <p className="notice-card__meta">{settings.workingHours}</p>
                )}
                {settings.branchNote && (
                  <p className="notice-card__meta">{settings.branchNote}</p>
                )}
              </div>

              {/* Updates Feed */}
              {filteredUpdates.length === 0 ? (
                <div className="empty-state empty-state--lg">
                  No Updates Available on Selected Dates
                </div>
              ) : (
                <div className="updates-list">
                  {filteredUpdates.map((u) => (
                    <article key={u.id} className="update-item">
                      <div className="update-item__head">
                        <span className="update-item__tag">{u.category || 'Notice'}</span>
                        <span className="update-item__date">{u.date}</span>
                      </div>
                      <h3 className="update-item__title">{u.title}</h3>
                      <p className="update-item__body">{u.body}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'bank' && (
            <div className="screen-fade bank-screen">
              {bankAccounts.map((bk) => (
                <div key={bk.id} className="bank-card">
                  <div className="bank-card__brand">
                    <div className="bank-emblem">
                      <Landmark size={26} />
                    </div>
                    <span className="bank-emblem-name">{bk.bankName}</span>
                  </div>
                  <div className="bank-rows">
                    <div className="bank-row">
                      <span className="bank-row__label">Bank Name</span>
                      <span className="bank-row__val">:: {bk.bankName}</span>
                    </div>
                    <div className="bank-row">
                      <span className="bank-row__label">A/c Name</span>
                      <span className="bank-row__val">:: {bk.accountName}</span>
                    </div>
                    <div className="bank-row">
                      <span className="bank-row__label">A/c No</span>
                      <span className="bank-row__val bank-row__val--copy">
                        :: {bk.accountNumber}
                        <button
                          className="copy-mini"
                          onClick={() => handleCopy(bk.accountNumber, `acc_${bk.id}`)}
                          aria-label="Copy account number"
                        >
                          {copiedKey === `acc_${bk.id}` ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </span>
                    </div>
                    <div className="bank-row">
                      <span className="bank-row__label">IFSC Code</span>
                      <span className="bank-row__val bank-row__val--copy">
                        :: {bk.ifscCode}
                        <button
                          className="copy-mini"
                          onClick={() => handleCopy(bk.ifscCode, `ifsc_${bk.id}`)}
                          aria-label="Copy IFSC code"
                        >
                          {copiedKey === `ifsc_${bk.id}` ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </span>
                    </div>
                    <div className="bank-row">
                      <span className="bank-row__label">Branch Name</span>
                      <span className="bank-row__val">:: {bk.branchName}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'contact' && (
            <div className="screen-fade contact-screen">
              <div className="notice-card">
                <p className="notice-card__text">{settings.noticeText}</p>
                {settings.workingHours && (
                  <p className="notice-card__meta">{settings.workingHours}</p>
                )}
                {settings.branchNote && (
                  <p className="notice-card__meta">{settings.branchNote}</p>
                )}
              </div>

              {addressContacts.map((addr) => (
                <div key={addr.id} className="info-card">
                  <div className="info-card__badge">
                    <MapPin size={30} strokeWidth={1.7} />
                  </div>
                  <h3 className="info-card__heading">ADDRESS</h3>
                  <p className="info-card__title">{addr.label}</p>
                  <p className="info-card__text">{addr.value}</p>
                </div>
              ))}

              <div className="info-card">
                <div className="info-card__badge">
                  <Headphones size={30} strokeWidth={1.7} />
                </div>
                <h3 className="info-card__heading">CONTACT NUMBER</h3>
                <div className="contact-phones">
                  {phoneContacts.map((ph) => (
                    <a
                      key={ph.id}
                      href={`tel:${String(ph.value).replace(/[^0-9+]/g, '')}`}
                      className="contact-phone-link"
                    >
                      <strong>{ph.label}</strong> - {ph.value}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Floating Call Button */}
        <button
          id="btn-floating-call"
          className="fab-call"
          onClick={() => setCallOpen(true)}
          aria-label="Call store desk"
        >
          <PhoneCall size={24} strokeWidth={2} />
        </button>

        {/* Bottom Disclaimer Marquee */}
        <div className="marquee-bar marquee-bar--bottom" role="region" aria-label="Disclaimer ticker">
          <div className="marquee-track marquee-track--slow">
            <span>{settings.bottomTicker}</span>
            <span aria-hidden="true">{settings.bottomTicker}</span>
          </div>
        </div>

        {/* Bottom 5-Tab Navigation Bar */}
        <nav className="bottom-nav" aria-label="Primary navigation">
          {[
            { id: 'liverate', label: 'Liverate', Icon: TrendingUp },
            { id: 'coins', label: 'Coin Rates', Icon: Coins },
            { id: 'updates', label: 'Updates', Icon: Newspaper },
            { id: 'bank', label: 'Bank Details', Icon: Landmark },
            { id: 'contact', label: 'Contact', Icon: Contact },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              id={`tab-${id}`}
              className={`bottom-nav__item ${activeTab === id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={22} strokeWidth={activeTab === id ? 2.1 : 1.7} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Slide-Out Drawer */}
        {drawerOpen && (
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
            <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
              <div className="drawer-panel__head">
                <BrandLogo
                  brandName={settings.brandName}
                  brandSubtitle={settings.brandSubtitle}
                  monogram={settings.monogram}
                  compact
                />
                <button
                  className="icon-btn"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                >
                  <X size={22} />
                </button>
              </div>
              <div className="drawer-city-pill">
                <MapPin size={14} /> Default City: <strong>{String(settings.city || 'Agra').toUpperCase()}</strong>
              </div>
              <div className="drawer-menu">
                <button
                  className="drawer-menu__item"
                  onClick={() => {
                    setDrawerOpen(false);
                    setActiveTab('liverate');
                  }}
                >
                  <TrendingUp size={18} />
                  <span>Live Bullion Rates</span>
                  <ChevronRight size={16} className="ml-auto" />
                </button>
                <button
                  className="drawer-menu__item"
                  onClick={() => {
                    setDrawerOpen(false);
                    setTrendOpen(true);
                  }}
                >
                  <TrendingUp size={18} />
                  <span>10-Day Price Chart</span>
                  <ChevronRight size={16} className="ml-auto" />
                </button>
                <button
                  className="drawer-menu__item"
                  onClick={() => {
                    setDrawerOpen(false);
                    refreshRatesOnly(true);
                  }}
                >
                  <RefreshCw size={18} />
                  <span>Refresh Live Rates</span>
                  <ChevronRight size={16} className="ml-auto" />
                </button>
                <button className="drawer-menu__item" onClick={handleShare}>
                  <Share2 size={18} />
                  <span>Share Live Rates App</span>
                  <ChevronRight size={16} className="ml-auto" />
                </button>
                <hr className="drawer-divider" />
                <button
                  id="btn-open-admin"
                  className="drawer-menu__item drawer-menu__item--admin"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenAdmin();
                  }}
                >
                  <ShieldCheck size={18} />
                  <span>Admin Panel</span>
                  <ChevronRight size={16} className="ml-auto" />
                </button>
              </div>
              <div className="drawer-footer">
                {settings.workingHours}
              </div>
            </aside>
          </div>
        )}

        {/* Quick Call Desk Sheet */}
        {callOpen && (
          <div className="modal-backdrop" onClick={() => setCallOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-card__head">
                <div className="modal-card__title">
                  <PhoneCall size={18} />
                  <span>Call {settings.brandName} {settings.brandSubtitle}</span>
                </div>
                <button className="icon-btn" onClick={() => setCallOpen(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="call-sheet-list">
                {phoneContacts.map((ph) => (
                  <a
                    key={ph.id}
                    href={`tel:${String(ph.value).replace(/[^0-9+]/g, '')}`}
                    className="call-sheet-btn"
                  >
                    <PhoneCall size={18} />
                    <div>
                      <div className="call-sheet-btn__label">{ph.label}</div>
                      <div className="call-sheet-btn__num">{ph.value}</div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Trend Chart Modal */}
        <TrendModal open={trendOpen} onClose={() => setTrendOpen(false)} city={settings.city} />
      </div>
    </div>
  );
}
