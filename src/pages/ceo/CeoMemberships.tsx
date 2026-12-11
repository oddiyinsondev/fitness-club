import React, { useState } from 'react';
import {
  CalendarPlus,
  CreditCard,
  Edit3,
  Gift,
  Plus,
  Shuffle,
  Snowflake,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import type { MembershipPlan, PlanType } from '../../types/fitness';
import { formatCurrency, formatDateTimeUz, getRemainingDays } from '../../utils/analytics';

const PLAN_TYPE_UZ: Record<PlanType, string> = {
  monthly: 'Oylik',
  '3_months': '3 oylik',
  '6_months': '6 oylik',
  annual: 'Yillik',
  single_visit: 'Bir martalik',
  personal_training: 'Personal trening',
};

export const CeoMemberships: React.FC = () => {
  const {
    db,
    addMembershipPlan,
    updateMembershipPlan,
    deleteMembershipPlan,
    extendMembership,
    freezeMembership,
    unfreezeMembership,
    settleMembershipBalance,
    addPromoCode,
    togglePromoCode,
    deletePromoCode,
    awardPromoWinner,
  } = useFitness();

  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<PlanType>('monthly');
  const [durationDays, setDurationDays] = useState(30);
  const [price, setPrice] = useState(550000);
  const [visitsLimit, setVisitsLimit] = useState('');
  const [ptSessions, setPtSessions] = useState(0);
  const [description, setDescription] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'frozen' | 'expired'>('all');

  // Promo code form
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(15);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');

  // Winner Draw form
  const [winnerCustomerId, setWinnerCustomerId] = useState(db.customers[0]?.id || '');
  const [winnerPromoTitle, setWinnerPromoTitle] = useState('Oylik Faol A’zo Tanlovi');
  const [winnerRewardLabel, setWinnerRewardLabel] = useState('+14 kun bepul bonus');
  const [winnerBonusDays, setWinnerBonusDays] = useState(14);
  const [feedback, setFeedback] = useState<string | null>(null);

  const openCreatePlan = () => {
    setEditingPlan(null);
    setName('');
    setType('monthly');
    setDurationDays(30);
    setPrice(550000);
    setVisitsLimit('');
    setPtSessions(0);
    setDescription('');
    setShowPlanModal(true);
  };

  const openEditPlan = (p: MembershipPlan) => {
    setEditingPlan(p);
    setName(p.name);
    setType(p.type);
    setDurationDays(p.durationDays);
    setPrice(p.price);
    setVisitsLimit(p.visitsLimit === null ? '' : String(p.visitsLimit));
    setPtSessions(p.ptSessionsIncluded);
    setDescription(p.description);
    setShowPlanModal(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name,
      type,
      durationDays: Number(durationDays),
      price: Number(price),
      visitsLimit: visitsLimit ? Number(visitsLimit) : null,
      ptSessionsIncluded: Number(ptSessions),
      description,
      isActive: editingPlan ? editingPlan.isActive : true,
    };
    if (editingPlan) {
      updateMembershipPlan(editingPlan.id, payload);
      setFeedback(`"${name}" tarifi yangilandi (${formatCurrency(payload.price)} / ${payload.durationDays} kun).`);
    } else {
      addMembershipPlan(payload);
      setFeedback(`Yangi "${name}" tarifi qo‘shildi.`);
    }
    setShowPlanModal(false);
    setEditingPlan(null);
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addPromoCode({
      code: promoCode,
      title: promoTitle,
      description: promoDesc,
      discountPercent: Number(promoDiscount),
      isActive: true,
    });
    if (!res.ok) {
      setFeedback(res.error || 'Promo-kod xatosi');
      return;
    }
    setPromoCode('');
    setPromoTitle('');
    setPromoDesc('');
    setFeedback(`"${res.data?.code}" aksiyasi yaratildi va Telegram Mini App ga chiqdi.`);
  };

  const handleRandomPickWinner = () => {
    const activePool = db.customers.filter((c) => c.accountStatus === 'active');
    if (activePool.length === 0) return;
    const chosen = activePool[Math.floor(Math.random() * activePool.length)];
    setWinnerCustomerId(chosen.id);
    setFeedback(`Tasodifiy nomzod tanlandi: ${chosen.fullName} (${chosen.id}). Taqdirlashni tasdiqlang.`);
  };

  const handleAwardWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!winnerCustomerId) return;
    const res = await awardPromoWinner({
      customerId: winnerCustomerId,
      promoTitle: winnerPromoTitle,
      rewardLabel: winnerRewardLabel,
      bonusDays: Number(winnerBonusDays),
    });
    if (res.ok) {
      const cust = db.customers.find((c) => c.id === winnerCustomerId);
      setFeedback(
        `🏆 ${cust?.fullName} aksiya g‘olibi deb e’lon qilindi! +${winnerBonusDays} kun qo‘shildi va Telegram tabrik yuborildi.`
      );
    } else {
      setFeedback(res.error || 'Xatolik yuz berdi');
    }
  };

  const filteredMemberships = db.memberships.filter((m) =>
    statusFilter === 'all' ? true : m.status === statusFilter
  );

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-500">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-xs underline">
            Yopish
          </button>
        </div>
      )}

      {/* 1. CEO Tariflar nazorati (Qancha to'lov -> Qancha kun) */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold">
            Tariflar Nazorati (Narx va Kunlar)
          </h2>
          <p className="text-xs text-slate-500">
            Mijoz qancha to‘lov qilsa necha kun/tashrif kelishini tahrirlang — o‘zgarishlar Mini App da darhol aks etadi
          </p>
        </div>
        <button
          onClick={openCreatePlan}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" /> Yangi tarif
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {db.plans.map((p) => (
          <div
            key={p.id}
            className={`flex flex-col justify-between rounded-2xl border bg-white p-5 dark:bg-slate-900/80 ${
              p.isActive
                ? 'border-slate-200 dark:border-slate-800'
                : 'border-dashed border-slate-300 opacity-60 dark:border-slate-700'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Badge tone="emerald">{PLAN_TYPE_UZ[p.type]}</Badge>
                  {!p.isActive && <Badge tone="slate">Yashirilgan</Badge>}
                </div>
                <span className="font-display text-lg font-bold text-emerald-500">
                  {formatCurrency(p.price)}
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">{p.name}</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{p.description}</p>
            </div>
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span>
                  <strong>{p.durationDays} kun</strong> amal qiladi
                </span>
                <span>
                  {p.visitsLimit === null ? 'Cheksiz tashrif' : `${p.visitsLimit} ta tashrif`} ·{' '}
                  {p.ptSessionsIncluded} PT
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  onClick={() => openEditPlan(p)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-slate-100 py-1.5 font-semibold text-slate-700 hover:bg-emerald-500/20 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Tahrirlash
                </button>
                <button
                  onClick={() => updateMembershipPlan(p.id, { isActive: !p.isActive })}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold dark:border-slate-700"
                >
                  {p.isActive ? 'O‘chirish' : 'Yoqish'}
                </button>
                <button
                  onClick={() => deleteMembershipPlan(p.id)}
                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/15"
                  title="O‘chirish"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 2. CEO Aksiyalar, Promo-kodlar va Aksiya G'olibi Nazorati */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Promo Codes Manager */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-amber-500" />
            <h3 className="font-display text-base font-bold">
              Aksiyalar va Promo-kodlar (Mini App)
            </h3>
          </div>

          <form onSubmit={handleCreatePromo} className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/50">
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Kod (NAVRUZ25)"
                className="col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono uppercase dark:border-slate-700 dark:bg-slate-900"
              />
              <NumberInput
                min={1}
                max={100}
                required
                value={promoDiscount}
                onValueChange={setPromoDiscount}
                placeholder="Chegirma %"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <input
              required
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              placeholder="Aksiya nomi (masalan: 25% Bahorgi Chegirma)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              required
              value={promoDesc}
              onChange={(e) => setPromoDesc(e.target.value)}
              placeholder="Qisqa shartlari..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-950 hover:bg-amber-400"
            >
              + Aksiya / Promo-kod qo‘shish
            </button>
          </form>

          <div className="space-y-2">
            {db.promoCodes.map((pc) => (
              <div
                key={pc.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-amber-500/20 px-2 py-0.5 font-mono font-bold text-amber-500">
                      {pc.code} (-{pc.discountPercent}%)
                    </span>
                    <span className="font-semibold">{pc.title}</span>
                  </div>
                  <div className="mt-1 text-slate-400">
                    {pc.description} · Ishlatilgan: {pc.usageCount} marta
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => togglePromoCode(pc.id)}
                    className={`rounded-lg px-2.5 py-1 font-semibold ${
                      pc.isActive
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-slate-200 text-slate-500 dark:bg-slate-800'
                    }`}
                  >
                    {pc.isActive ? 'Faol' : 'To‘xtatilgan'}
                  </button>
                  <button
                    onClick={() => deletePromoCode(pc.id)}
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Aksiya G'olibi (Winner Picker & Bonus Award) */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-base font-bold">
                Aksiya G‘olibini Aniqlash va Sovg‘a Berish
              </h3>
            </div>
            <button
              type="button"
              onClick={handleRandomPickWinner}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-500 hover:bg-emerald-500/20"
            >
              <Shuffle className="h-3.5 w-3.5" /> Tasodifiy tanlash
            </button>
          </div>

          <form
            onSubmit={handleAwardWinner}
            className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/50"
          >
            <div>
              <label className="mb-1 block font-semibold">G‘olib mijoz</label>
              <select
                value={winnerCustomerId}
                onChange={(e) => setWinnerCustomerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.id})
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={winnerPromoTitle}
              onChange={(e) => setWinnerPromoTitle(e.target.value)}
              placeholder="Aksiya / Tanlov nomi"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={winnerRewardLabel}
                onChange={(e) => setWinnerRewardLabel(e.target.value)}
                placeholder="Sovg‘a nomi (masalan: +14 kun VIP)"
                className="col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <NumberInput
                min={0}
                value={winnerBonusDays}
                onValueChange={setWinnerBonusDays}
                placeholder="Bonus kun"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Gift className="h-4 w-4" /> G‘olibni e’lon qilish va Bonus kun berish
            </button>
          </form>

          <div className="max-h-48 space-y-2 overflow-y-auto">
            {db.promoWinners.map((w) => {
              const cust = db.customers.find((c) => c.id === w.customerId);
              return (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      🏆 {cust?.fullName || w.customerId} — {w.promoTitle}
                    </div>
                    <div className="text-slate-400">
                      Sovg‘a: {w.rewardLabel} · {formatDateTimeUz(w.awardedAt)}
                    </div>
                  </div>
                  {w.bonusDays > 0 && <Badge tone="emerald">+{w.bonusDays} kun</Badge>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Abonementlar tarixi va boshqaruvi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold">Abonementlar tarixi va boshqaruvi</h3>
          <div className="flex gap-1.5">
            {(
              [
                ['all', 'Barchasi'],
                ['active', 'Faol'],
                ['frozen', 'Muzlatilgan'],
                ['expired', 'Muddati tugagan'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                onClick={() => setStatusFilter(val)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === val
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2.5">Mijoz</th>
                <th className="py-2.5">Tarif</th>
                <th className="py-2.5">Muddat va qoldiq</th>
                <th className="py-2.5">To‘lov</th>
                <th className="py-2.5">Holat</th>
                <th className="py-2.5 text-right">Boshqarish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMemberships.map((m) => {
                const cust = db.customers.find((c) => c.id === m.customerId);
                const plan = db.plans.find((p) => p.id === m.planId);
                const rem = getRemainingDays(m);
                const balance = m.totalAmount - m.amountPaid;
                return (
                  <tr key={m.id}>
                    <td className="py-3 font-semibold">{cust?.fullName || m.customerId}</td>
                    <td className="py-3">{plan?.name || m.planId}</td>
                    <td className="py-3">
                      <div>
                        {m.startDate} → {m.endDate}
                      </div>
                      <div className="text-slate-400">
                        {rem} kun qoldi · Muzlatish: {m.freezeDaysUsed}k
                      </div>
                    </td>
                    <td className="py-3">
                      <Badge
                        tone={
                          m.paymentStatus === 'paid'
                            ? 'emerald'
                            : m.paymentStatus === 'partial'
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        {m.paymentStatus === 'paid'
                          ? 'To‘langan'
                          : m.paymentStatus === 'partial'
                            ? 'Qisman'
                            : 'To‘lanmagan'}{' '}
                        ({formatCurrency(m.amountPaid)})
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Badge
                        tone={
                          m.status === 'active'
                            ? 'emerald'
                            : m.status === 'frozen'
                              ? 'sky'
                              : 'rose'
                        }
                      >
                        {m.status === 'active'
                          ? 'Faol'
                          : m.status === 'frozen'
                            ? 'Muzlatilgan'
                            : 'Tugagan'}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => extendMembership(m.id, 7)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-semibold hover:bg-emerald-500/20 dark:bg-slate-800"
                        >
                          <CalendarPlus className="h-3 w-3" /> +7k
                        </button>
                        {m.status === 'active' ? (
                          <button
                            onClick={() => freezeMembership(m.id, 7)}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1 font-semibold text-sky-500"
                          >
                            <Snowflake className="h-3 w-3" /> Muzlatish
                          </button>
                        ) : m.status === 'frozen' ? (
                          <button
                            onClick={() => unfreezeMembership(m.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-500"
                          >
                            <Sparkles className="h-3 w-3" /> Ochish
                          </button>
                        ) : null}
                        {balance > 0 && m.status !== 'cancelled' && (
                          <button
                            onClick={() => settleMembershipBalance(m.id, balance, 'card')}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 font-semibold text-amber-500"
                          >
                            <CreditCard className="h-3 w-3" /> {formatCurrency(balance)}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Membership Plan Modal */}
      <Modal
        open={showPlanModal}
        onClose={() => {
          setShowPlanModal(false);
          setEditingPlan(null);
        }}
        title={editingPlan ? `"${editingPlan.name}" tarifini tahrirlash` : 'Yangi tarif yaratish'}
      >
        <form onSubmit={handleSavePlan} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold">Tarif nomi *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="masalan: Biznes 6 Oylik"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Turi</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PlanType)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="monthly">Oylik</option>
                <option value="3_months">3 oylik</option>
                <option value="6_months">6 oylik</option>
                <option value="annual">Yillik</option>
                <option value="single_visit">Bir martalik</option>
                <option value="personal_training">Personal trening</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Narxi (so‘m)</label>
              <NumberInput
                min={0}
                required
                value={price}
                onValueChange={setPrice}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Muddat (kun)</label>
              <NumberInput
                min={1}
                required
                value={durationDays}
                onValueChange={setDurationDays}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tashrif limiti</label>
              <input
                type="text"
                inputMode="numeric"
                value={visitsLimit}
                onChange={(e) =>
                  setVisitsLimit(e.target.value.replace(/\D+/g, '').replace(/^0+(?=\d)/, ''))
                }
                placeholder="Cheksiz"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">PT darslar</label>
              <NumberInput
                min={0}
                value={ptSessions}
                onValueChange={setPtSessions}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Tavsif</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowPlanModal(false);
                setEditingPlan(null);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Saqlash
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
