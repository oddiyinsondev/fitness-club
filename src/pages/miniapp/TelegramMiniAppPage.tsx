import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  ArrowLeft,
  Award,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Gift,
  HelpCircle,
  Home,
  Megaphone,
  Moon,
  QrCode,
  RefreshCw,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Tag,
  Trophy,
  User,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useFitness } from '../../store/fitnessStore';
import type { Trainer } from '../../types/fitness';
import {
  formatCurrency,
  formatDateShort,
  getCustomerAttendanceStats,
  getCustomerStoreDebt,
  getLatestMembership,
  getRemainingDays,
  getTrainerRatingStats,
  isMembershipCurrentlyValid,
  toLocalDateKey,
} from '../../utils/analytics';
import { generateRotatingQrToken } from '../../utils/qrSecurity';
import { getTelegramUserFromWebApp, getTelegramWebApp } from '../../utils/telegram';

type MiniTab = 'home' | 'pass' | 'trainers' | 'payments' | 'support';

const UZ_MONTHS = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
];

export const TelegramMiniAppPage: React.FC = () => {
  const {
    db,
    theme,
    toggleTheme,
    miniAppCustomerId,
    setMiniAppCustomerId,
    addCustomer,
    activateOrRenewMembership,
    settleMembershipBalance,
    settleStoreDebt,
    scheduleTrainingSession,
    submitTrainerReview,
    submitSupportTicket,
  } = useFitness();

  const [tab, setTab] = useState<MiniTab>('home');
  const [qrTick, setQrTick] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(db.activityRules.qrTokenTtlSeconds);
  const [copiedToken, setCopiedToken] = useState(false);
  const [todayDate] = useState(() => new Date());

  // Modals
  const [showRegister, setShowRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('+998 ');
  const [regTgUser, setRegTgUser] = useState('');
  const [regBirthday, setRegBirthday] = useState('');

  // Fit To'lovlar state
  const [buyPlanId, setBuyPlanId] = useState(db.plans[1]?.id || db.plans[0]?.id || '');
  const [payProvider, setPayProvider] = useState<'Payme' | 'Click' | 'Uzum' | 'Telegram Pay'>('Payme');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [paySuccessMsg, setPaySuccessMsg] = useState<string | null>(null);

  // Inline Quick Review on Home
  const [homeRating, setHomeRating] = useState(5);
  const [homeComment, setHomeComment] = useState('');
  const [homeReviewStatus, setHomeReviewStatus] = useState<string | null>(null);

  // Trainers modal state
  const [selectedTrainer, setSelectedTrainer] = useState<Trainer | null>(null);
  const [trainerModalTab, setTrainerModalTab] = useState<'book' | 'review'>('review');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSessionId, setReviewSessionId] = useState('');
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const [bookDate, setBookDate] = useState(() => toLocalDateKey(new Date()));
  const [bookSlot, setBookSlot] = useState('18:00 - 19:00');
  const [bookMsg, setBookMsg] = useState<string | null>(null);

  const [supportSubject, setSupportSubject] = useState('');
  const [supportBody, setSupportBody] = useState('');
  const [supportSent, setSupportSent] = useState(false);

  const tgUser = useMemo(() => getTelegramUserFromWebApp(), []);
  useEffect(() => {
    const tg = getTelegramWebApp();
    if (tg) {
      tg.ready?.();
      tg.expand?.();
    }
  }, []);

  const customer = useMemo(() => {
    if (tgUser) {
      const matched = db.customers.find((c) => c.telegramId === String(tgUser.id));
      if (matched) return matched;
    }
    return db.customers.find((c) => c.id === miniAppCustomerId) ?? db.customers[0];
  }, [db.customers, miniAppCustomerId, tgUser]);

  const qrState = useMemo(() => {
    void qrTick;
    const cid = customer?.id || miniAppCustomerId;
    return generateRotatingQrToken(cid, db.activityRules.qrTokenTtlSeconds);
  }, [customer?.id, miniAppCustomerId, db.activityRules.qrTokenTtlSeconds, qrTick]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setQrTick((t) => t + 1);
          return db.activityRules.qrTokenTtlSeconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [db.activityRules.qrTokenTtlSeconds]);

  const membership = customer ? getLatestMembership(customer.id, db.memberships) : undefined;
  const plan = membership ? db.plans.find((p) => p.id === membership.planId) : undefined;
  const remainingDays = getRemainingDays(membership);
  const remainingPct = plan
    ? Math.min(100, Math.round((remainingDays / Math.max(1, plan.durationDays)) * 100))
    : 0;
  const isValid = isMembershipCurrentlyValid(membership);
  const attStats = customer
    ? getCustomerAttendanceStats(customer.id, db.attendance)
    : { totalVisits: 0, lastVisit: undefined, daysSinceLastVisit: null };
  const storeDebtInfo = customer
    ? getCustomerStoreDebt(customer.id, db.sales)
    : { totalDebt: 0, debtSales: [] };

  const sortedTrainers = useMemo(() => {
    return [...db.trainers].sort((a, b) => {
      const ra = getTrainerRatingStats(a.id, db.reviews).avgRating;
      const rb = getTrainerRatingStats(b.id, db.reviews).avgRating;
      return rb - ra;
    });
  }, [db.trainers, db.reviews]);

  const topCoach = sortedTrainers[0];
  const topCoachStats = topCoach ? getTrainerRatingStats(topCoach.id, db.reviews) : null;
  const topCoachEligibleSession = useMemo(() => {
    if (!customer || !topCoach) return undefined;
    return db.sessions.find(
      (s) =>
        s.customerId === customer.id &&
        s.trainerId === topCoach.id &&
        s.status === 'completed' &&
        !db.reviews.some((r) => r.sessionId === s.id)
    );
  }, [customer, topCoach, db.sessions, db.reviews]);

  const calendarDays = useMemo(() => {
    const year = todayDate.getFullYear();
    const month = todayDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const visitedSet = new Set(
      db.attendance
        .filter((a) => {
          if (!customer || a.customerId !== customer.id || a.decision !== 'approved') return false;
          const d = new Date(a.timestamp);
          return d.getFullYear() === year && d.getMonth() === month;
        })
        .map((a) => new Date(a.timestamp).getDate())
    );
    return Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      visited: visitedSet.has(i + 1),
      isToday: i + 1 === todayDate.getDate(),
    }));
  }, [db.attendance, customer, todayDate]);

  const eligibleSessionsForTrainer = useMemo(() => {
    if (!customer || !selectedTrainer) return [];
    return db.sessions.filter(
      (s) =>
        s.customerId === customer.id &&
        s.trainerId === selectedTrainer.id &&
        s.status === 'completed' &&
        !db.reviews.some((r) => r.sessionId === s.id)
    );
  }, [customer, selectedTrainer, db.sessions, db.reviews]);

  const activePlans = useMemo(() => db.plans.filter((p) => p.isActive), [db.plans]);
  const activePromos = useMemo(() => db.promoCodes.filter((p) => p.isActive), [db.promoCodes]);
  const selectedPlanObj =
    activePlans.find((p) => p.id === buyPlanId) || activePlans[0] || db.plans[0];
  const appliedPromo = activePromos.find(
    (p) => p.code.toUpperCase() === promoCodeInput.trim().toUpperCase()
  );
  const discountedPrice = selectedPlanObj
    ? appliedPromo
      ? Math.round(selectedPlanObj.price * (1 - appliedPromo.discountPercent / 100))
      : selectedPlanObj.price
    : 0;
  const myWins = useMemo(
    () => (customer ? db.promoWinners.filter((w) => w.customerId === customer.id) : []),
    [db.promoWinners, customer]
  );

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addCustomer({
      fullName: regName,
      phone: regPhone,
      telegramId: tgUser ? String(tgUser.id) : '',
      telegramUsername: regTgUser || (tgUser?.username ? `@${tgUser.username}` : ''),
      birthday: regBirthday || undefined,
    });
    if (res.ok && res.data) {
      setMiniAppCustomerId(res.data.id);
      setSecondsLeft(db.activityRules.qrTokenTtlSeconds);
      setQrTick((t) => t + 1);
      setShowRegister(false);
      setRegName('');
      setRegPhone('+998 ');
    }
  };

  const handlePayMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !selectedPlanObj) return;
    const methodMap = {
      Payme: 'card',
      Click: 'card',
      Uzum: 'transfer',
      'Telegram Pay': 'telegram_pay',
    } as const;

    const res = await activateOrRenewMembership({
      customerId: customer.id,
      planId: selectedPlanObj.id,
      amountPaid: discountedPrice,
      method: methodMap[payProvider],
      promoCode: appliedPromo?.code,
      note: `${payProvider} orqali "${selectedPlanObj.name}" to‘lovi${
        appliedPromo ? ` (${appliedPromo.code} -${appliedPromo.discountPercent}%)` : ''
      }`,
    });
    if (res.ok) {
      setPaySuccessMsg(
        `✅ ${payProvider} orqali "${selectedPlanObj.name}" muvaffaqiyatli faollashtirildi!`
      );
      setPromoCodeInput('');
    } else {
      setPaySuccessMsg(res.error || 'To‘lovda xatolik');
    }
  };

  const handleSettleDebt = async () => {
    if (!membership) return;
    const due = membership.totalAmount - membership.amountPaid;
    if (due <= 0) return;
    const res = await settleMembershipBalance(membership.id, due, 'telegram_pay');
    if (res.ok) {
      setPaySuccessMsg(`✅ ${formatCurrency(due)} qarz to‘liq yopildi!`);
    }
  };

  const handleCopyToken = async () => {
    try {
      await navigator.clipboard.writeText(qrState.encoded);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      // ignore
    }
  };

  const openTrainerModal = (t: Trainer, mode: 'book' | 'review') => {
    setSelectedTrainer(t);
    setTrainerModalTab(mode);
    setReviewMsg(null);
    setBookMsg(null);
    setReviewComment('');
    if (customer) {
      const firstEligible = db.sessions.find(
        (s) =>
          s.customerId === customer.id &&
          s.trainerId === t.id &&
          s.status === 'completed' &&
          !db.reviews.some((r) => r.sessionId === s.id)
      );
      setReviewSessionId(firstEligible?.id || '');
    }
  };

  const handleInlineHomeReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !topCoach) return;
    if (!topCoachEligibleSession) {
      setHomeReviewStatus(
        `${topCoach.name} bilan yakunlangan va hali baholanmagan mashg‘ulot kerak (yoki Trenerlar bo‘limidan tanlang).`
      );
      return;
    }
    const res = submitTrainerReview({
      trainerId: topCoach.id,
      customerId: customer.id,
      sessionId: topCoachEligibleSession.id,
      rating: homeRating,
      comment: homeComment,
    });
    if (res.ok) {
      setHomeReviewStatus('Rahmat! Bahoingiz saqlandi.');
      setHomeComment('');
    } else {
      setHomeReviewStatus(res.error || 'Xatolik');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 py-0 sm:py-6 dark:bg-[#05080B]">
      {/* Desktop Preview Bar */}
      <div className="mx-auto mb-3 hidden max-w-[430px] items-center justify-between px-2 text-xs sm:flex">
        <Link
          to="/"
          className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-emerald-500"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Portalga qaytish
        </Link>
        <div className="flex items-center gap-2">
          <select
            value={customer?.id || ''}
            onChange={(e) => {
              setMiniAppCustomerId(e.target.value);
              setSecondsLeft(db.activityRules.qrTokenTtlSeconds);
              setQrTick((t) => t + 1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium dark:border-white/10 dark:bg-[#10171E]"
          >
            {db.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} ({c.id})
              </option>
            ))}
          </select>
          <button
            onClick={toggleTheme}
            className="rounded-lg border border-slate-200 bg-white p-1.5 dark:border-white/10 dark:bg-[#10171E]"
            title="Mavzuni almashtirish"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile-First Telegram Mini App Shell */}
      <div className="mx-auto flex min-h-screen max-w-[430px] flex-col justify-between bg-slate-50 shadow-2xl sm:min-h-[820px] sm:rounded-[34px] sm:border sm:border-slate-200 dark:bg-[#0B1116] sm:dark:border-white/12">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-white/8">
          <BrandLogo
            variant="mini"
            subtitle={tgUser ? `@${tgUser.username || tgUser.first_name}` : 'Mini App'}
          />
          <button
            onClick={() => setShowRegister(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-500"
          >
            <UserPlus className="h-3.5 w-3.5" /> A’zo bo‘lish
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-24">
          {!customer ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Mijoz profili tanlanmagan. Yuqoridagi «A’zo bo‘lish» tugmasini bosing!
            </div>
          ) : (
            <>
              {tab === 'home' && (
                <div className="space-y-4">
                  {/* Top Greeting + Status Pill (Matches Mockup Image 2) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={customer.avatar}
                        alt={customer.fullName}
                        className="h-10 w-10 rounded-full border border-emerald-500/40 object-cover"
                      />
                      <div>
                        <div className="text-sm font-bold leading-tight">
                          Salom, {customer.fullName}! 👋
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          ID: #{customer.id}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-[10px] font-bold tracking-wide ${
                        isValid
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                          : 'border-rose-500/50 bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {isValid ? 'Abonement: FAOL' : 'FAOL EMAS'}
                    </span>
                  </div>

                  {/* Store Debt Warning if any */}
                  {storeDebtInfo.totalDebt > 0 && (
                    <button
                      onClick={() => setTab('payments')}
                      className="flex w-full items-center justify-between rounded-2xl border border-rose-500/50 bg-rose-500/10 p-3 text-left"
                    >
                      <div>
                        <div className="text-xs font-bold text-rose-400">
                          Do‘kon qarzi: {formatCurrency(storeDebtInfo.totalDebt)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Oylik to‘lovdan oldin to‘lanishi shart
                        </div>
                      </div>
                      <span className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white">
                        To‘lash
                      </span>
                    </button>
                  )}

                  {/* Glowing QR Pass Card right on Asosiy (Matches Mockup Image 2!) */}
                  <div className="khan-glow-card rounded-3xl border bg-white p-4 text-center dark:bg-gradient-to-b dark:from-[#102024] dark:to-[#0D141A]">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                      ZALGA KIRISH UCHUN SKANERLANG
                    </div>

                    <div className="mx-auto my-3.5 inline-flex flex-col items-center rounded-2xl bg-white p-3 shadow-xl">
                      <QRCodeCanvas value={qrState.encoded} size={136} level="M" />
                      {/* Sleek barcode representation */}
                      <div className="mt-2 flex h-5 w-32 items-end justify-between gap-[1.5px] px-1">
                        {Array.from({ length: 28 }, (_, idx) => (
                          <span
                            key={idx}
                            className="h-full bg-slate-900"
                            style={{ width: idx % 3 === 0 ? '2.5px' : '1px' }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400">
                      Skanerlanganda tashrif avtomatik qayd etiladi
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-white">
                      Jami tashriflaringiz: <strong>{attStats.totalVisits} marta</strong> ·{' '}
                      <span className="font-mono text-emerald-400">{secondsLeft}s</span>
                    </div>
                    <div className="mt-2.5 flex justify-center gap-2">
                      <button
                        onClick={handleCopyToken}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-400"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedToken ? 'Nusxalandi!' : 'Tokenni nusxalash'}
                      </button>
                      <button
                        onClick={() => setTab('pass')}
                        className="rounded-xl border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-300"
                      >
                        Kattalashtirish
                      </button>
                    </div>
                  </div>

                  {/* Abonement Ma'lumotlari Card (Matches Mockup Image 2) */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-white/10 dark:bg-[#11181F]">
                    <div className="mb-2.5 font-display text-sm font-bold">
                      Abonement ma’lumotlari
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Tarif:</span>
                      <span className="font-semibold">{plan?.name || 'Tanlanmagan'}</span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Qolgan kun:</span>
                      <span className="font-bold text-emerald-400">{remainingDays} kun</span>
                    </div>
                    <div className="my-2 flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                          style={{ width: `${remainingPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">{remainingPct}%</span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Tugash sanasi:</span>
                      <span className="font-mono font-semibold">{membership?.endDate || '—'}</span>
                    </div>
                    <div className="mt-2.5 rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] text-amber-400">
                      ⚠️ To‘lovga 2 kun qolganda botdan eslatma xabari boradi
                    </div>
                  </div>

                  {/* Murabbiylar va Reyting Inline Card (Matches Mockup Image 2) */}
                  {topCoach && topCoachStats && (
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        MURABBIYLAR VA REYTING
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#11181F]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <img
                              src={topCoach.photo}
                              alt={topCoach.name}
                              className="h-11 w-11 rounded-full border border-emerald-500/40 object-cover"
                            />
                            <div>
                              <div className="text-sm font-bold">{topCoach.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {topCoach.specialization}
                              </div>
                            </div>
                          </div>
                          <div className="text-right text-xs">
                            <div className="font-bold text-amber-400">
                              ★ {topCoachStats.avgRating > 0 ? topCoachStats.avgRating : 'Yangi'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              ({topCoachStats.totalReviews} baho)
                            </div>
                          </div>
                        </div>

                        <form onSubmit={handleInlineHomeReview} className="mt-3 space-y-2.5">
                          <div className="flex justify-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setHomeRating(star)}
                                className="p-0.5 transition hover:scale-110"
                              >
                                <Star
                                  className={`h-6 w-6 ${
                                    homeRating >= star
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          <input
                            required
                            value={homeComment}
                            onChange={(e) => setHomeComment(e.target.value)}
                            placeholder="Izoh (Feedback) qoldiring..."
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-[#090E12]"
                          />
                          <button
                            type="submit"
                            className="khan-btn-glow w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                          >
                            Baholash va yuborish
                          </button>
                          {homeReviewStatus && (
                            <div className="text-center text-[11px] font-semibold text-emerald-400">
                              {homeReviewStatus}
                            </div>
                          )}
                        </form>
                      </div>

                      {/* 2 Runner-up Coach Chips */}
                      <div className="grid grid-cols-2 gap-2">
                        {sortedTrainers.slice(1, 3).map((t) => {
                          const st = getTrainerRatingStats(t.id, db.reviews);
                          return (
                            <button
                              key={t.id}
                              onClick={() => openTrainerModal(t, 'review')}
                              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-left dark:border-white/10 dark:bg-[#11181F]"
                            >
                              <img
                                src={t.photo}
                                alt={t.name}
                                className="h-8 w-8 rounded-full object-cover"
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-bold">{t.name}</div>
                                <div className="text-[11px] text-amber-400">
                                  ★ {st.avgRating > 0 ? st.avgRating : 'Yangi'}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3 Quick Shortcut Cards above bottom bar */}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[11px] font-semibold">
                    <button
                      onClick={() => setTab('payments')}
                      className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#11181F]"
                    >
                      <ShoppingBag className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
                      Aksiyalar
                    </button>
                    <button
                      onClick={() => setTab('pass')}
                      className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#11181F]"
                    >
                      <CalendarIcon className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
                      Tashriflar
                    </button>
                    <button
                      onClick={() => setTab('payments')}
                      className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#11181F]"
                    >
                      <CreditCard className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
                      To‘lovlar
                    </button>
                  </div>
                </div>
              )}

              {tab === 'pass' && (
                <div className="space-y-4">
                  <div className="khan-glow-card rounded-3xl border bg-white p-5 text-center dark:bg-[#11181F]">
                    <Badge tone={isValid ? 'emerald' : 'rose'}>
                      {isValid ? 'KIRISHGA TAYYOR' : 'NOFAOL / MUDDATI TUGAGAN'}
                    </Badge>
                    <h2 className="mt-2 font-display text-lg font-bold">{customer.fullName}</h2>
                    <p className="font-mono text-xs text-slate-400">
                      {customer.id} · {plan?.name || 'Tarif yo‘q'}
                    </p>

                    <div className="mx-auto my-5 inline-flex rounded-3xl bg-white p-4 shadow-md ring-1 ring-slate-200">
                      <QRCodeCanvas value={qrState.encoded} size={200} level="M" />
                    </div>

                    <div className="mx-auto max-w-[240px]">
                      <div className="mb-1.5 flex items-center justify-center gap-1.5 font-mono text-xs font-semibold text-emerald-400">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>{secondsLeft} soniyadan so‘ng yangilanadi</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-1000"
                          style={{
                            width: `${Math.round(
                              (secondsLeft / db.activityRules.qrTokenTtlSeconds) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button
                        onClick={() => {
                          setQrTick((t) => t + 1);
                          setSecondsLeft(db.activityRules.qrTokenTtlSeconds);
                        }}
                        className="flex-1 rounded-xl border border-slate-200 py-2 text-xs font-semibold dark:border-white/10"
                      >
                        Kodni yangilash
                      </button>
                      <button
                        onClick={handleCopyToken}
                        className="khan-btn-glow inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedToken ? 'Nusxalandi!' : 'Tokenni nusxalash'}
                      </button>
                    </div>
                  </div>

                  {/* Attendance Calendar */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#11181F]">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 font-display text-sm font-bold">
                        <CalendarIcon className="h-4 w-4 text-emerald-500" />
                        {UZ_MONTHS[todayDate.getMonth()]} {todayDate.getFullYear()}
                      </h3>
                      <span className="text-xs text-slate-400">
                        Bu oy {calendarDays.filter((d) => d.visited).length} kun
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
                      {calendarDays.map((d) => (
                        <div
                          key={d.day}
                          className={`flex h-8 items-center justify-center rounded-xl font-semibold ${
                            d.visited
                              ? 'bg-emerald-500 text-slate-950'
                              : d.isToday
                                ? 'border border-emerald-500 text-emerald-400'
                                : 'bg-slate-100 text-slate-500 dark:bg-white/5'
                          }`}
                        >
                          {d.day}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'trainers' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-base font-bold">Professional Murabbiylar</h2>
                      <p className="text-[11px] text-slate-400">
                        Reyting bo‘yicha eng yuqoridan saralangan
                      </p>
                    </div>
                    <Badge tone="amber">
                      <Award className="h-3 w-3" /> Top Reyting
                    </Badge>
                  </div>

                  {sortedTrainers.map((t, index) => {
                    const stats = getTrainerRatingStats(t.id, db.reviews);
                    const isTop = index === 0;
                    return (
                      <div
                        key={t.id}
                        className={`relative overflow-hidden rounded-3xl border p-4 transition ${
                          isTop
                            ? 'khan-glow-card bg-gradient-to-br from-emerald-500/15 via-white to-white dark:via-[#11181F] dark:to-[#11181F]'
                            : 'border-slate-200 bg-white dark:border-white/10 dark:bg-[#11181F]'
                        }`}
                      >
                        {isTop && (
                          <div className="mb-2.5 inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-400">
                            <Sparkles className="h-3 w-3" /> #1 ENG YAXSHI MURABBIY
                          </div>
                        )}

                        <div className="flex items-start gap-3.5">
                          <img
                            src={t.photo}
                            alt={t.name}
                            className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-emerald-500/40"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-display text-base font-bold leading-tight">
                                  {t.name}
                                </div>
                                <div className="text-xs font-semibold text-emerald-400">
                                  {t.specialization}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-400">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                {stats.avgRating > 0 ? stats.avgRating : 'Yangi'}
                              </div>
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                              <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600 dark:bg-white/5 dark:text-slate-300">
                                {t.experienceYears} yil tajriba
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-slate-600 dark:bg-white/5 dark:text-slate-300">
                                <Clock className="h-3 w-3 text-emerald-400" />
                                {t.workSchedule}
                              </span>
                            </div>
                          </div>
                        </div>

                        <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {t.bio}
                        </p>

                        <div className="mt-3.5 grid grid-cols-2 gap-2">
                          <button
                            onClick={() => openTrainerModal(t, 'book')}
                            className="khan-btn-glow rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950"
                          >
                            Yozilish
                          </button>
                          <button
                            onClick={() => openTrainerModal(t, 'review')}
                            className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                          >
                            Baholash ({stats.totalReviews})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === 'payments' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-base font-bold">
                        Fit To‘lovlar va Aksiyalar
                      </h2>
                      <p className="text-[11px] text-slate-400">
                        Abonement to‘lash, qarzni yopish va chegirmalar
                      </p>
                    </div>
                    <Badge tone="emerald">
                      <Wallet className="h-3 w-3" /> Onlayn to‘lov
                    </Badge>
                  </div>

                  {paySuccessMsg && (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400">
                      {paySuccessMsg}
                    </div>
                  )}

                  {storeDebtInfo.totalDebt > 0 && (
                    <div className="space-y-2.5 rounded-2xl border border-rose-500/50 bg-rose-500/10 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-rose-400">
                            Do‘kon qarzi (Oylikdan oldin to‘lash shart!)
                          </div>
                          <div className="font-display text-lg font-bold">
                            {formatCurrency(storeDebtInfo.totalDebt)}
                          </div>
                        </div>
                        <Badge tone="rose">Majburiy</Badge>
                      </div>
                      <div className="space-y-1.5">
                        {storeDebtInfo.debtSales.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between rounded-xl bg-white/80 p-2.5 text-[11px] dark:bg-black/40"
                          >
                            <div>
                              <div className="font-mono font-bold">{s.receiptNumber}</div>
                              <div className="text-slate-400">
                                {s.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                void settleStoreDebt(s.id, 'telegram_pay');
                                setPaySuccessMsg(
                                  `✅ ${formatCurrency(s.debtAmount)} do‘kon qarzi to‘landi!`
                                );
                              }}
                              className="rounded-lg bg-rose-500 px-2.5 py-1.5 font-bold text-white"
                            >
                              To‘lash ({formatCurrency(s.debtAmount)})
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {membership && membership.totalAmount > membership.amountPaid && (
                    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-amber-400">
                            Joriy abonement qarz qoldig‘i
                          </div>
                          <div className="font-display text-lg font-bold">
                            {formatCurrency(membership.totalAmount - membership.amountPaid)}
                          </div>
                        </div>
                        <button
                          onClick={handleSettleDebt}
                          className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950"
                        >
                          Qarzni to‘lash
                        </button>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handlePayMembership}
                    className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#11181F]"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <CreditCard className="h-4 w-4 text-emerald-500" />
                      Abonement / Fit to‘lovini amalga oshirish
                    </div>

                    <div className="space-y-2">
                      {activePlans.map((p) => (
                        <label
                          key={p.id}
                          className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3 transition ${
                            selectedPlanObj?.id === p.id
                              ? 'border-emerald-500 bg-emerald-500/10'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="fit_plan"
                              checked={selectedPlanObj?.id === p.id}
                              onChange={() => setBuyPlanId(p.id)}
                            />
                            <div>
                              <div className="text-xs font-bold">{p.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {p.durationDays} kun ·{' '}
                                {p.visitsLimit ? `${p.visitsLimit} tashrif` : 'Cheksiz'}
                              </div>
                            </div>
                          </div>
                          <span className="font-display text-xs font-bold text-emerald-400">
                            {formatCurrency(p.price)}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                        To‘lov tizimini tanlang
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                        {(['Payme', 'Click', 'Uzum', 'Telegram Pay'] as const).map((prov) => (
                          <button
                            type="button"
                            key={prov}
                            onClick={() => setPayProvider(prov)}
                            className={`rounded-xl border py-2 font-bold transition ${
                              payProvider === prov
                                ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                            }`}
                          >
                            {prov}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="absolute left-3 top-2.5 h-3.5 w-3.5 text-amber-500" />
                        <input
                          value={promoCodeInput}
                          onChange={(e) => setPromoCodeInput(e.target.value)}
                          placeholder="Promo-kod (masalan: FIT20)"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 font-mono text-xs uppercase dark:border-white/10 dark:bg-[#090E12]"
                        />
                      </div>
                      {appliedPromo && (
                        <Badge tone="amber">-{appliedPromo.discountPercent}% qo‘llandi</Badge>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={storeDebtInfo.totalDebt > 0}
                      className="khan-btn-glow w-full rounded-xl bg-emerald-500 py-3 text-xs font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {storeDebtInfo.totalDebt > 0
                        ? 'Avval yuqoridagi do‘kon qarzini to‘lang'
                        : `${payProvider} orqali to‘lash · ${formatCurrency(discountedPrice)}`}
                    </button>
                  </form>

                  {myWins.length > 0 && (
                    <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-emerald-500/10 to-transparent p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                        <Trophy className="h-4 w-4" />
                        TABRIKLAYMIZ! SIZ AKSIYA G‘OLIBISIZ!
                      </div>
                      {myWins.map((w) => (
                        <div key={w.id} className="mt-1.5 text-xs">
                          <div className="font-bold">{w.promoTitle}</div>
                          <div className="text-emerald-400">
                            Sovg‘angiz: <strong>{w.rewardLabel}</strong>{' '}
                            {w.bonusDays > 0 ? `(+${w.bonusDays} kun qo‘shildi)` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                      <Gift className="h-3.5 w-3.5" />
                      Faol Aksiyalar va Chegirmalar
                    </div>
                    {activePromos.map((pc) => (
                      <div
                        key={pc.id}
                        className="flex items-center justify-between rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 to-transparent p-3.5"
                      >
                        <div>
                          <div className="text-xs font-bold">{pc.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{pc.description}</div>
                        </div>
                        <button
                          onClick={() => setPromoCodeInput(pc.code)}
                          className="shrink-0 rounded-xl bg-amber-500 px-3 py-1.5 font-mono text-[11px] font-bold text-slate-950"
                        >
                          {pc.code}
                        </button>
                      </div>
                    ))}
                    {db.promoWinners.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-white/10 dark:bg-[#11181F]">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-400">
                          <Trophy className="h-3.5 w-3.5" />
                          Oxirgi Aksiya G‘oliblari
                        </div>
                        <div className="space-y-1.5 text-[11px]">
                          {db.promoWinners.slice(0, 3).map((w) => {
                            const winnerCust = db.customers.find((c) => c.id === w.customerId);
                            return (
                              <div key={w.id} className="flex justify-between">
                                <span className="font-semibold">
                                  🏆 {winnerCust?.fullName || w.customerId}
                                </span>
                                <span className="text-emerald-400">{w.rewardLabel}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {db.announcements
                      .filter((a) => a.isActive)
                      .map((a) => (
                        <div
                          key={a.id}
                          className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-white/10 dark:bg-[#11181F]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs font-bold">
                              <Megaphone className="h-3.5 w-3.5 text-emerald-400" />
                              {a.title}
                            </span>
                            <Badge tone={a.tag === 'promotion' ? 'amber' : 'sky'}>
                              {a.tag === 'promotion' ? 'Aksiya' : 'Tadbir'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{a.body}</p>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {tab === 'support' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#11181F]">
                    <div className="flex items-center gap-3">
                      <img
                        src={customer.avatar}
                        alt={customer.fullName}
                        className="h-12 w-12 rounded-full border border-emerald-500/40 object-cover"
                      />
                      <div>
                        <div className="font-bold">{customer.fullName}</div>
                        <div className="text-xs text-slate-400">
                          {customer.phone} · {customer.telegramUsername || customer.telegramId}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#11181F]">
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-bold">
                      <HelpCircle className="h-4 w-4 text-emerald-500" />
                      Klub bilan bog‘lanish
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Har kuni 06:00 – 23:00 · +998 71 200 11 22
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitSupportTicket({
                          customerId: customer.id,
                          subject: supportSubject,
                          message: supportBody,
                        });
                        setSupportSubject('');
                        setSupportBody('');
                        setSupportSent(true);
                      }}
                      className="mt-3 space-y-2.5 text-xs"
                    >
                      <input
                        required
                        value={supportSubject}
                        onChange={(e) => setSupportSubject(e.target.value)}
                        placeholder="Mavzu (masalan: Muzlatish, PT dars)"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
                      />
                      <textarea
                        required
                        rows={3}
                        value={supportBody}
                        onChange={(e) => setSupportBody(e.target.value)}
                        placeholder="Resepshn uchun xabaringiz..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
                      />
                      <button
                        type="submit"
                        className="khan-btn-glow inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950"
                      >
                        <Send className="h-3.5 w-3.5" /> Xabar yuborish
                      </button>
                    </form>
                    {supportSent && (
                      <div className="mt-2 flex items-center gap-1 text-xs text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Murojaatingiz resepshnga yuborildi!
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#11181F]">
                    <h3 className="mb-2.5 font-display text-sm font-bold">To‘lovlar tarixim</h3>
                    <div className="space-y-2">
                      {db.payments
                        .filter((p) => p.customerId === customer.id)
                        .map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-white/8"
                          >
                            <div>
                              <div className="font-semibold">{p.note || p.category}</div>
                              <div className="text-[11px] text-slate-400">
                                {formatDateShort(p.timestamp)} · {p.method.toUpperCase()}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-emerald-400">
                              {formatCurrency(p.amount)}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom 5-Tab Navigation */}
        <nav className="sticky bottom-0 grid grid-cols-5 border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md sm:rounded-b-[34px] dark:border-white/10 dark:bg-[#0B1015]/95">
          {[
            { id: 'home', label: 'Asosiy', icon: <Home className="h-4 w-4" /> },
            { id: 'pass', label: 'QR-kod', icon: <QrCode className="h-4 w-4" /> },
            { id: 'trainers', label: 'Murabbiylar', icon: <Users className="h-4 w-4" /> },
            { id: 'payments', label: 'To‘lovlar', icon: <Wallet className="h-4 w-4" /> },
            { id: 'support', label: 'Profil', icon: <User className="h-4 w-4" /> },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as MiniTab)}
                className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition ${
                  active ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Registration Modal */}
      <Modal
        open={showRegister}
        onClose={() => setShowRegister(false)}
        title="KHAN FIT ga a’zo bo‘lish"
      >
        <form onSubmit={handleRegister} className="space-y-3 text-sm">
          <input
            required
            value={regName}
            onChange={(e) => setRegName(e.target.value)}
            placeholder="Ism-sharif"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
          />
          <input
            required
            value={regPhone}
            onChange={(e) => setRegPhone(e.target.value)}
            placeholder="Telefon (+998 ...)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
          />
          <input
            value={regTgUser}
            onChange={(e) => setRegTgUser(e.target.value)}
            placeholder="Telegram @username"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
          />
          <input
            type="date"
            value={regBirthday}
            onChange={(e) => setRegBirthday(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
          />
          <button
            type="submit"
            className="khan-btn-glow w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950"
          >
            Ro‘yxatdan o‘tish
          </button>
        </form>
      </Modal>

      {/* Trainer Profile Modal */}
      <Modal
        open={selectedTrainer !== null}
        onClose={() => setSelectedTrainer(null)}
        title={selectedTrainer?.name || ''}
        subtitle={selectedTrainer?.specialization}
      >
        {selectedTrainer && customer && (
          <div className="space-y-4 text-xs">
            <div className="flex gap-2 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
              <button
                onClick={() => setTrainerModalTab('book')}
                className={`flex-1 rounded-lg py-1.5 font-bold ${
                  trainerModalTab === 'book'
                    ? 'bg-white text-emerald-500 shadow-xs dark:bg-[#090E12]'
                    : 'text-slate-500'
                }`}
              >
                Mashg‘ulotga yozilish
              </button>
              <button
                onClick={() => setTrainerModalTab('review')}
                className={`flex-1 rounded-lg py-1.5 font-bold ${
                  trainerModalTab === 'review'
                    ? 'bg-white text-emerald-500 shadow-xs dark:bg-[#090E12]'
                    : 'text-slate-500'
                }`}
              >
                Sharhlar va Baholash
              </button>
            </div>

            {trainerModalTab === 'book' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  scheduleTrainingSession({
                    trainerId: selectedTrainer.id,
                    customerId: customer.id,
                    date: bookDate,
                    timeSlot: bookSlot,
                    notes: 'Mini App orqali band qilingan',
                  });
                  setBookMsg(`Mashg‘ulot ${bookDate} (${bookSlot}) ga band qilindi!`);
                }}
                className="space-y-3"
              >
                <p className="text-slate-500 dark:text-slate-400">{selectedTrainer.bio}</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={bookDate}
                    onChange={(e) => setBookDate(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-white/10 dark:bg-[#090E12]"
                  />
                  <input
                    value={bookSlot}
                    onChange={(e) => setBookSlot(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-white/10 dark:bg-[#090E12]"
                  />
                </div>
                <button
                  type="submit"
                  className="khan-btn-glow w-full rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950"
                >
                  Band qilish ({formatCurrency(selectedTrainer.hourlyRate)}/soat)
                </button>
                {bookMsg && <div className="font-semibold text-emerald-400">{bookMsg}</div>}
              </form>
            ) : (
              <div className="space-y-4">
                <div className="max-h-36 space-y-2 overflow-y-auto">
                  {db.reviews
                    .filter((r) => r.trainerId === selectedTrainer.id)
                    .map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl border border-slate-100 p-2.5 dark:border-white/8"
                      >
                        <div className="flex justify-between font-semibold">
                          <span className="text-amber-400">{'★'.repeat(r.rating)}</span>
                          <span className="text-slate-400">{formatDateShort(r.createdAt)}</span>
                        </div>
                        <p className="mt-1">{r.comment}</p>
                      </div>
                    ))}
                </div>

                <div className="border-t border-slate-100 pt-3 dark:border-white/8">
                  <h4 className="mb-2 font-bold">Mashg‘ulotni baholash</h4>
                  {eligibleSessionsForTrainer.length === 0 ? (
                    <div className="rounded-xl bg-amber-500/10 p-3 text-amber-400">
                      Faqat {selectedTrainer.name} bilan <strong>yakunlangan</strong> va hali
                      baholanmagan mashg‘ulotga ega mijoz sharh qoldira oladi.
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const res = submitTrainerReview({
                          trainerId: selectedTrainer.id,
                          customerId: customer.id,
                          sessionId: reviewSessionId,
                          rating: reviewRating,
                          comment: reviewComment,
                        });
                        setReviewMsg(
                          res.ok
                            ? 'Rahmat! Tasdiqlangan bahoingiz e’lon qilindi.'
                            : res.error || 'Bloklandi'
                        );
                        if (res.ok) setReviewComment('');
                      }}
                      className="space-y-2.5"
                    >
                      <select
                        value={reviewSessionId}
                        onChange={(e) => setReviewSessionId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
                      >
                        {eligibleSessionsForTrainer.map((s) => (
                          <option key={s.id} value={s.id}>
                            Dars {s.date} ({s.timeSlot})
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            onClick={() => setReviewRating(star)}
                            className={`rounded-lg px-2.5 py-1 font-bold ${
                              reviewRating >= star
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-100 dark:bg-white/5'
                            }`}
                          >
                            {star} ★
                          </button>
                        ))}
                      </div>
                      <textarea
                        required
                        rows={2}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Fikringizni yozing..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#090E12]"
                      />
                      <button
                        type="submit"
                        className="khan-btn-glow w-full rounded-xl bg-emerald-500 py-2 font-bold text-slate-950"
                      >
                        Bahoni yuborish
                      </button>
                    </form>
                  )}
                  {reviewMsg && (
                    <div className="mt-2 font-semibold text-emerald-400">{reviewMsg}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
