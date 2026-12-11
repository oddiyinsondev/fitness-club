# FITNESS CLUB OS — React + TypeScript + Telegram Mini App

A complete, Vercel-ready **Fitness Club Operating System** built purely in **React 19 + TypeScript + Tailwind CSS + Vite**, unifying three interconnected applications over one centralized reactive store (`localStorage` + `BroadcastChannel` cross-tab sync):

1. **CEO Admin Dashboard (`/ceo`)**: 15 clickable executive KPIs with detailed drill-down drawers, Daily/Weekly/Monthly/Quarterly/Yearly reports, Excel (`.xlsx`) & PDF exports, P&L Financial Ledger, Customer Activity Analytics (`New`, `Active`, `Inactive`, `Expired`, `Potential`, 7/14/30-day inactivity cohorts), Trainer Performance comparison, Inventory & Stock Movements, 7-role RBAC matrix, Audit Logs, and Telegram Automation Engine.
2. **Staff Management Panel (`/staff`)**: Live browser-camera QR Attendance Scanner (`html5-qrcode`) + rotating 60s signed QR token verification (prevents replay attacks & duplicate check-ins), Point-of-Sale (POS) terminal with barcode lookup, role-limited discounts, automatic stock deduction, and downloadable PDF receipts.
3. **Client Telegram Mini App (`/mini-app`)**: Mobile-first Telegram WebApp (`telegram-web-app.js`) with client registration, personal rotating QR pass, remaining days meter, monthly attendance calendar, payment history, trainer directory with verified session-only reviews, announcements/promotions, and support tickets.

## Local Development

```bash
npm install
npm run dev
```

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket (`.env.local` is gitignored).
2. Import the project in Vercel:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variable in Vercel Project Settings:
   - `VITE_TELEGRAM_BOT_TOKEN` = `<your-telegram-bot-token>`
   *(Alternatively, configure the token at runtime inside **CEO Dashboard → Staff, Bot & Audit → Telegram Bot & Automations**).*
4. `vercel.json` is preconfigured with SPA rewrites so `/ceo`, `/staff`, and `/mini-app` work on direct load.

## Connecting Your Telegram Bot Mini App

In `@BotFather`:
1. Select your bot and run `/setmenubutton` or `/newapp`.
2. Set the Mini App Web URL to `https://<your-vercel-domain>.vercel.app/mini-app`.
3. In **CEO Dashboard → Staff, Bot & Audit → Telegram Bot & Automations**, click **Verify Live Bot (getMe)** and send a test notification to your numeric Telegram Chat ID.
