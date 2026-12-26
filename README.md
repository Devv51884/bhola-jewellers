# Bhola Jewellers — Live Gold & Silver Rates App

A luxury gold & silver bullion live rates web app (default city: **Agra**) with a real-time **Admin Panel**, built with **React + Vite**, **Express (`node server.js`)**, **Firebase Auth**, **Firestore**, and deployed on **Google Cloud Run**.

## Live URLs
- **Customer App:** https://bhola-jewellers.cloud.run
- **Admin Panel:** https://bhola-jewellers.cloud.run/admin

## Features
- **Liverate Board**: `PRODUCT` (`Gold 99.50`, `Silver 99.99`, `Gold 99.99 With GST`), `FUTURE` (`GOLD`, `SILVER`, `GOLD Next`, `SILVER Next`), `SPOT` (`GOLD $`, `SILVER $`, `INR $`) with live tick flash pills, 10-day price trend chart modal, marquee tickers, and promotional banner carousel.
- **Coin Rates**: Auto-calculated or manual fixed prices for Ginni 22K, 24K/99.50, 24K/99.99 (Kundan), 18K, and 20K coins.
- **Updates**: Date-range filter (`From`/`To`/`Search`), pinned Hindi notice box, working hours, branch note, and dated announcements.
- **Bank Details**: One-tap copy for Account Number and IFSC code (supports multiple bank accounts).
- **Contact**: Multiple address cards, phone desk numbers, and quick-call floating button.
- **Admin Panel (`/admin`)**: Google Sign-In protected console to manage branding, default city, global & row-wise margins/GST/overrides, coins, updates, banners, marquee tickers, bank/contact cards, server-side API Mitra key, and authorized admin emails.

## API Integration
The backend (`server.js`) proxies [API Mitra](https://apimitra.in) endpoints server-side so your key is never exposed to browsers:
- `GET https://api.apimitra.in/commodities?metal=gold&city=agra`
- `GET https://api.apimitra.in/commodities?metal=silver&city=agra`
- `GET https://api.apimitra.in/forex?base=USD`
- `GET https://api.apimitra.in/commodities/history?metal=gold&city=agra&days=10`

Configure your key via:
- Admin Panel → **API & Admins** tab (stored in locked server-only Firestore doc `private_config/api`), **or**
- Environment variable `APIMITRA_API_KEY`.

## Local Development
```bash
npm install
npm run build
npm start
```
The server starts on `http://localhost:8080`.

## Security
- All Firestore client writes are denied in `firestore.rules`; every mutation goes through Express routes verified with Firebase Admin SDK `verifyIdToken` and verified admin email checks.
- `private_config/*` is locked with `allow read, write: if false;`.
- `.env*` files are excluded from Git and Cloud Run uploads.
