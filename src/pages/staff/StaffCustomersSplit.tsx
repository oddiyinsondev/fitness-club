import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Dumbbell, Search, ShoppingBag } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useFitness } from '../../store/fitnessStore';
import {
  formatCurrency,
  formatDateShort,
  formatDateTimeUz,
  getCustomerAttendanceStats,
  getCustomerStoreDebt,
  getLatestMembership,
  getRemainingDays,
  isMembershipCurrentlyValid,
} from '../../utils/analytics';

export const StaffCustomersSplit: React.FC = () => {
  const { db, commitAttendanceDecision, settleStoreDebt } = useFitness();
  const [section, setSection] = useState<'gym' | 'store'>('gym');
  const [debtOnly, setDebtOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const gymAttendees = useMemo(() => {
    const q = search.toLowerCase();
    return db.customers
      .map((c) => {
        const latest = getLatestMembership(c.id, db.memberships);
        const plan = latest ? db.plans.find((p) => p.id === latest.planId) : undefined;
        const att = getCustomerAttendanceStats(c.id, db.attendance);
        const valid = isMembershipCurrentlyValid(latest);
        const { totalDebt } = getCustomerStoreDebt(c.id, db.sales);
        return { customer: c, latest, plan, att, valid, totalDebt };
      })
      .filter((x) => x.valid || x.att.totalVisits > 0)
      .filter((x) => (debtOnly ? x.totalDebt > 0 : true))
      .filter(
        (x) =>
          x.customer.fullName.toLowerCase().includes(q) ||
          x.customer.id.toLowerCase().includes(q) ||
          x.customer.phone.toLowerCase().includes(q)
      )
      .sort((a, b) => b.totalDebt - a.totalDebt || b.att.totalVisits - a.att.totalVisits);
  }, [db, search, debtOnly]);

  const storeBuyers = useMemo(() => {
    const q = search.toLowerCase();
    return db.sales
      .filter((s) => s.status === 'completed')
      .filter((s) => (debtOnly ? s.debtAmount > 0 : true))
      .map((s) => {
        const cust = db.customers.find((c) => c.id === s.customerId);
        const staff = db.staff.find((st) => st.id === s.staffId);
        const totalQty = s.items.reduce((sum, i) => sum + i.quantity, 0);
        return { sale: s, cust, staff, totalQty };
      })
      .filter((x) => {
        const name = (x.cust?.fullName || 'Tashqi xaridor').toLowerCase();
        const itemsText = x.sale.items.map((i) => i.productName.toLowerCase()).join(' ');
        return (
          name.includes(q) ||
          x.sale.receiptNumber.toLowerCase().includes(q) ||
          itemsText.includes(q)
        );
      });
  }, [db.sales, db.customers, db.staff, search, debtOnly]);

  const totalDebtCount = useMemo(
    () => db.sales.filter((s) => s.status === 'completed' && s.debtAmount > 0).length,
    [db.sales]
  );

  const handleQuickCheckIn = (customerId: string, fullName: string, membershipId?: string) => {
    const res = commitAttendanceDecision({
      customerId,
      membershipId,
      decision: 'approved',
      checkInMethod: 'manual',
    });
    if (res.ok) {
      setNotice(`${fullName} zalga kelganligi qayd etildi.`);
    } else {
      setNotice(res.error || 'Xatolik yuz berdi.');
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-500">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-xs underline">
            Yopish
          </button>
        </div>
      )}

      {/* 2-way Segmented Switch + Store Debt Filter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSection('gym')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              section === 'gym'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Dumbbell className="h-4 w-4" />
            1. Zalga kelib yurganlar ({gymAttendees.length})
          </button>
          <button
            onClick={() => setSection('store')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              section === 'store'
                ? 'bg-sky-500 text-white'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            2. Do‘kon mijozlari / Sotuv ({storeBuyers.length})
          </button>

          <button
            onClick={() => setDebtOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              debtOnly
                ? 'border-rose-500 bg-rose-500 text-white'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Do‘kon qarzi borlar ({totalDebtCount})
          </button>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ism, chek yoki mahsulot qidirish..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
      </div>

      {section === 'gym' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr>
                <th className="px-4 py-3">Mijoz</th>
                <th className="px-4 py-3">Tarif va qolgan muddat</th>
                <th className="px-4 py-3">Jami tashrif</th>
                <th className="px-4 py-3">Holat / Do‘kon qarzi</th>
                <th className="px-4 py-3 text-right">Tezkor kirish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {gymAttendees.map(({ customer, latest, plan, att, valid, totalDebt }) => (
                <tr
                  key={customer.id}
                  className={
                    totalDebt > 0
                      ? 'bg-rose-500/5 hover:bg-rose-500/10'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={customer.avatar}
                        alt={customer.fullName}
                        className="h-9 w-9 rounded-full bg-slate-200 object-cover"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {customer.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {customer.id} · {customer.phone}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{plan?.name || 'Tarif yo‘q'}</div>
                    <div className="text-slate-400">
                      {latest ? `${getRemainingDays(latest)} kun qoldi (${latest.endDate})` : '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold">{att.totalVisits} marta</div>
                    <div className="text-slate-400">Oxirgi: {formatDateShort(att.lastVisit)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={valid ? 'emerald' : 'rose'}>
                        {valid ? 'Faol a’zo' : 'Muddati tugagan'}
                      </Badge>
                      {totalDebt > 0 && (
                        <Badge tone="rose">Do‘kon qarzi: {formatCurrency(totalDebt)}</Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      disabled={!valid}
                      onClick={() => handleQuickCheckIn(customer.id, customer.fullName, latest?.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Keldi
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {gymAttendees.length === 0 && (
            <p className="py-10 text-center text-xs text-slate-500">
              Zalga kelayotgan mijozlar topilmadi.
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr>
                <th className="px-4 py-3">Chek / Sana</th>
                <th className="px-4 py-3">Do‘kon mijozi</th>
                <th className="px-4 py-3">Sotilgan mahsulotlar</th>
                <th className="px-4 py-3">Soni</th>
                <th className="px-4 py-3">To‘lov / Qarz</th>
                <th className="px-4 py-3 text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {storeBuyers.map(({ sale, cust, staff, totalQty }) => {
                const isDebt = sale.debtAmount > 0;
                return (
                  <tr
                    key={sale.id}
                    className={
                      isDebt
                        ? 'bg-rose-500/10 hover:bg-rose-500/15'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold">{sale.receiptNumber}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatDateTimeUz(sale.timestamp)} · {staff?.fullName || sale.staffId}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {cust ? `${cust.fullName} (${cust.id})` : 'Tashqi xaridor (Mehmon)'}
                    </td>
                    <td className="px-4 py-3">
                      {sale.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">{totalQty} dona</td>
                    <td className="px-4 py-3">
                      {isDebt ? (
                        <Badge tone="rose">QARZ: {formatCurrency(sale.debtAmount)}</Badge>
                      ) : (
                        <Badge tone="emerald">To‘langan: {formatCurrency(sale.totalAmount)}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isDebt ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => {
                              void settleStoreDebt(sale.id, 'cash');
                              setNotice(`${cust?.fullName || 'Mijoz'} qarzi (Naqd) yopildi.`);
                            }}
                            className="rounded-lg bg-emerald-500 px-2.5 py-1.5 font-bold text-slate-950"
                          >
                            Naqd yopish
                          </button>
                          <button
                            onClick={() => {
                              void settleStoreDebt(sale.id, 'card');
                              setNotice(`${cust?.fullName || 'Mijoz'} qarzi (Karta) yopildi.`);
                            }}
                            className="rounded-lg bg-sky-500 px-2.5 py-1.5 font-bold text-white"
                          >
                            Karta yopish
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {storeBuyers.length === 0 && (
            <p className="py-10 text-center text-xs text-slate-500">
              Tanlangan filtr bo‘yicha do‘kon xaridlari topilmadi.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
