import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  LayoutDashboard,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Badge } from '../components/ui/Badge';
import { useFitness } from '../store/fitnessStore';
import { formatCurrency, isMembershipCurrentlyValid, toLocalDateKey } from '../utils/analytics';
import { ROLE_LABELS_UZ } from '../utils/rbac';

export const PortalHome: React.FC = () => {
  const { db, currentUser, theme, toggleTheme, loginWithPin } = useFitness();
  const navigate = useNavigate();
  const [selectedStaffId, setSelectedStaffId] = useState(currentUser.id);
  const [pin, setPin] = useState(currentUser.pinCode);
  const [loginError, setLoginError] = useState<string | null>(null);

  const handleStaffAuth = (targetRoute: '/ceo' | '/staff') => {
    const res = loginWithPin(selectedStaffId, pin);
    if (!res.ok) {
      setLoginError(res.error || 'Kirishda xatolik.');
      return;
    }
    setLoginError(null);
    navigate(targetRoute);
  };

  const activeMemCount = db.memberships.filter((m) => isMembershipCurrentlyValid(m)).length;
  const todayCheckIns = db.attendance.filter(
    (a) => a.decision === 'approved' && toLocalDateKey(a.timestamp) === toLocalDateKey()
  ).length;
  const totalRev = db.payments
    .filter((p) => p.status === 'completed')
    .reduce((s, p) => s + p.amount, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-black dark:text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <BrandLogo variant="header" subtitle="Fitnes Klub Ekotizimi · CEO, Xodimlar va Mini App" />
        <div className="flex items-center gap-2">
          <Badge tone={db.environment === 'demo' ? 'amber' : 'emerald'}>
            {db.environment === 'demo' ? 'DEMO MA’LUMOTLAR' : 'ISHCHI REJIM'}
          </Badge>
          <button
            onClick={toggleTheme}
            className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
            title="Tungi / Kunduzgi mavzu"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 pb-16 pt-2">
        {/* Hero + Live Snapshot */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <Badge tone="emerald">3 ta o‘zaro bog‘langan ilova · Jonli sinxronizatsiya</Badge>
              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Fitnes Klub Boshqaruv Operatsion Tizimi
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                <strong>CEO Boshqaruv Paneli</strong>, <strong>Xodimlar (QR + POS) Paneli</strong>{' '}
                va <strong>Mijoz Telegram Mini App</strong> yagona ma’lumotlar bazasida ishlaydi.
                Har bir amal — QR kirish, POS savdo, abonement va xabarnomalar — real vaqtda
                barcha oynalarda yangilanadi.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center dark:border-slate-800 dark:bg-slate-950/60">
              <div>
                <div className="font-display text-xl font-bold text-emerald-500">
                  {activeMemCount}
                </div>
                <div className="text-[11px] text-slate-500">Faol a’zolar</div>
              </div>
              <div>
                <div className="font-display text-xl font-bold text-sky-500">{todayCheckIns}</div>
                <div className="text-[11px] text-slate-500">Bugungi kirish</div>
              </div>
              <div>
                <div className="font-display text-sm font-bold text-lime-500 sm:text-base">
                  {formatCurrency(totalRev)}
                </div>
                <div className="text-[11px] text-slate-500">Jami tushum</div>
              </div>
            </div>
          </div>

          {/* Quick Role Auth Bar */}
          <div className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="min-w-[240px] flex-1">
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Xodim va rolini tanlang (RBAC)
              </label>
              <select
                value={selectedStaffId}
                onChange={(e) => {
                  const s = db.staff.find((x) => x.id === e.target.value);
                  setSelectedStaffId(e.target.value);
                  if (s) setPin(s.pinCode);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              >
                {db.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {ROLE_LABELS_UZ[s.role]} (PIN: {s.pinCode})
                  </option>
                ))}
              </select>
            </div>
            <div className="w-36">
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Lock className="h-3.5 w-3.5" /> PIN Kod
              </label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            {loginError && <div className="text-xs font-semibold text-rose-500">{loginError}</div>}
          </div>
        </section>

        {/* 3 Application Launch Cards */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-emerald-500/60 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900/80">
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <LayoutDashboard className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold">1. CEO Boshqaruv Paneli</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Barcha statistika bosiladigan executive panel: foyda va xarajatlar (P&L), mijozlar
                faolligi (7/14/30 kun), trenerlar reytingi, ombor ogohlantirishlari, RBAC va
                Excel/PDF eksport.
              </p>
            </div>
            <button
              onClick={() => handleStaffAuth('/ceo')}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              CEO Panelini ochish <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-sky-500/60 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900/80">
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-500">
                <UserCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold">2. Xodimlar Paneli</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Brauzer kamerasi orqali QR kod skaneri (qayta kirish va soxta tokenlardan himoya),
                shtrix-kodli POS kassa, chek chop etish, abonement va ombor boshqaruvi.
              </p>
            </div>
            <button
              onClick={() => handleStaffAuth('/staff')}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-white hover:bg-sky-400"
            >
              Xodimlar Panelini ochish <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-lime-500/60 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900/80">
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-500/15 text-lime-500">
                <Smartphone className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold">3. Telegram Mini App</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Mobilga moslashtirilgan mijoz ilovasi: shaxsiy dinamik QR ruxsatnoma, qolgan kunlar,
                tashriflar kalendari, tarif sotib olish, trenerga yozilish va tasdiqlangan baholash.
              </p>
            </div>
            <button
              onClick={() => navigate('/mini-app')}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-lime-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-lime-300"
            >
              Mini App-ni ochish <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
