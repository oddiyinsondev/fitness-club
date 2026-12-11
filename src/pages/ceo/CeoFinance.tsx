import React, { useMemo, useState } from 'react';
import { CreditCard, Download, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import type { ExpenseCategory } from '../../types/fitness';
import { formatCurrency, formatDateShort, toLocalDateKey } from '../../utils/analytics';
import { exportTableToPdf, exportToExcel } from '../../utils/exports';

const EXPENSE_CAT_UZ: Record<ExpenseCategory, string> = {
  salaries: 'Ish haqi',
  rent: 'Ijara',
  utilities: 'Kommunal',
  equipment: 'Jihozlar',
  marketing: 'Marketing',
  maintenance: 'Ta’mirlash',
  other: 'Boshqa',
};

export const CeoFinance: React.FC = () => {
  const { db, addExpense, settleMembershipBalance, settleStoreDebt } = useFitness();
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('salaries');
  const [amount, setAmount] = useState(500000);
  const [vendor, setVendor] = useState('');
  const [date, setDate] = useState(() => toLocalDateKey(new Date()));
  const [notes, setNotes] = useState('');

  const summary = useMemo(() => {
    const completed = db.payments.filter((p) => p.status === 'completed');
    const membershipIncome = completed
      .filter((p) => p.category === 'membership')
      .reduce((s, p) => s + p.amount, 0);
    const productIncome = completed
      .filter((p) => p.category === 'product_sale')
      .reduce((s, p) => s + p.amount, 0);
    const serviceIncome = completed
      .filter((p) => p.category === 'additional_service')
      .reduce((s, p) => s + p.amount, 0);
    const grossRevenue = membershipIncome + productIncome + serviceIncome;

    const cogs = db.sales
      .filter((s) => s.status === 'completed')
      .reduce(
        (sum, sale) =>
          sum + sale.items.reduce((isum, i) => isum + i.unitCost * i.quantity, 0),
        0
      );

    const operatingExpenses = db.expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossRevenue - cogs - operatingExpenses;

    const outstandingList = db.memberships.filter(
      (m) => m.amountPaid < m.totalAmount && m.status !== 'cancelled'
    );
    const storeDebtSales = db.sales.filter((s) => s.status === 'completed' && s.debtAmount > 0);
    const storeDebtTotal = storeDebtSales.reduce((s, sale) => s + sale.debtAmount, 0);
    const outstandingTotal =
      outstandingList.reduce((s, m) => s + (m.totalAmount - m.amountPaid), 0) + storeDebtTotal;

    return {
      membershipIncome,
      productIncome,
      serviceIncome,
      grossRevenue,
      cogs,
      operatingExpenses,
      netProfit,
      outstandingList,
      storeDebtSales,
      storeDebtTotal,
      outstandingTotal,
    };
  }, [db]);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    addExpense({
      title,
      category,
      amount: Number(amount),
      date,
      vendor,
      notes,
    });
    setShowExpenseModal(false);
    setTitle('');
    setVendor('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">Moliyaviy Boshqaruv (Foyda va Zarar)</h2>
          <p className="text-xs text-slate-500">
            Yalpi tushum, mahsulot tannarxi (COGS), operatsion xarajatlar va sof foydaning aniq ajratilishi
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportToExcel(
                'moliyaviy-tranzaksiyalar',
                'Tranzaksiyalar',
                db.payments.map((p) => ({
                  ID: p.id,
                  Sana: p.timestamp,
                  Turi: p.category,
                  Usul: p.method,
                  Summa: p.amount,
                  Izoh: p.note || '',
                }))
              )
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            Excel eksport
          </button>
          <button
            onClick={() =>
              exportTableToPdf(
                'moliyaviy-hisobot',
                'Moliyaviy P&L Hisobot',
                `Yalpi tushum: ${formatCurrency(summary.grossRevenue)} | Sof foyda: ${formatCurrency(
                  summary.netProfit
                )}`,
                ['Modda', 'Summa'],
                [
                  ['Abonement tushumi', formatCurrency(summary.membershipIncome)],
                  ['Mahsulot sotuvi tushumi', formatCurrency(summary.productIncome)],
                  ["Qo'shimcha xizmatlar", formatCurrency(summary.serviceIncome)],
                  ['Jami yalpi tushum', formatCurrency(summary.grossRevenue)],
                  ['Mahsulot tannarxi (COGS)', `-${formatCurrency(summary.cogs)}`],
                  ['Operatsion xarajatlar', `-${formatCurrency(summary.operatingExpenses)}`],
                  ['Sof foyda', formatCurrency(summary.netProfit)],
                  ['Kutilayotgan qarzlar', formatCurrency(summary.outstandingTotal)],
                ]
              )
            }
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> PDF hisobot
          </button>
          <button
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400"
          >
            <Plus className="h-4 w-4" /> Xarajat kiritish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-emerald-500/25 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Yalpi tushum (Barcha oqimlar)</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-emerald-500">
            {formatCurrency(summary.grossRevenue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Abonement: {formatCurrency(summary.membershipIncome)} · POS:{' '}
            {formatCurrency(summary.productIncome)}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-500/25 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Xarajatlar + Tannarx (COGS)</span>
            <TrendingDown className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-rose-500">
            {formatCurrency(summary.operatingExpenses + summary.cogs)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            OpEx: {formatCurrency(summary.operatingExpenses)} · COGS: {formatCurrency(summary.cogs)}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-500/25 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sof foyda (Haqiqiy natija)</span>
            <Wallet className="h-4 w-4 text-sky-500" />
          </div>
          <div
            className={`mt-2 font-display text-xl font-bold ${
              summary.netProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            {formatCurrency(summary.netProfit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Tushum − Tannarx − Xarajatlar</div>
        </div>

        <div className="rounded-2xl border border-amber-500/25 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kutilayotgan qarzlar</span>
            <CreditCard className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-amber-500">
            {formatCurrency(summary.outstandingTotal)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {summary.outstandingList.length} ta qarzdor abonement
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <h3 className="mb-3 font-display text-base font-bold">Qarzdorliklar</h3>
          <div className="space-y-2.5">
            {summary.outstandingList.map((m) => {
              const cust = db.customers.find((c) => c.id === m.customerId);
              const due = m.totalAmount - m.amountPaid;
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="font-semibold">{cust?.fullName || m.customerId}</div>
                    <div className="text-slate-400">
                      To‘langan: {formatCurrency(m.amountPaid)} / {formatCurrency(m.totalAmount)}
                    </div>
                  </div>
                  <button
                    onClick={() => settleMembershipBalance(m.id, due, 'card')}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Undirish: {formatCurrency(due)}
                  </button>
                </div>
              );
            })}
            {summary.storeDebtSales.map((sale) => {
              const cust = db.customers.find((c) => c.id === sale.customerId);
              return (
                <div
                  key={sale.id}
                  className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/5 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>{cust?.fullName || sale.customerId}</span>
                      <Badge tone="rose">Do‘kon qarzi</Badge>
                    </div>
                    <div className="text-slate-400">
                      {sale.receiptNumber} ·{' '}
                      {sale.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                    </div>
                  </div>
                  <button
                    onClick={() => void settleStoreDebt(sale.id, 'card')}
                    className="rounded-lg bg-rose-500 px-3 py-1.5 font-bold text-white hover:bg-rose-400"
                  >
                    Undirish: {formatCurrency(sale.debtAmount)}
                  </button>
                </div>
              );
            })}
            {summary.outstandingList.length === 0 && summary.storeDebtSales.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">Barcha qarzlar yopilgan!</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <h3 className="mb-3 font-display text-base font-bold">Operatsion xarajatlar</h3>
          <div className="max-h-72 space-y-2.5 overflow-y-auto">
            {db.expenses.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="font-semibold">{e.title}</div>
                  <div className="text-slate-400">
                    <Badge tone="rose">{EXPENSE_CAT_UZ[e.category]}</Badge> · {e.vendor} · {e.date}
                  </div>
                </div>
                <div className="font-mono font-bold text-rose-500">-{formatCurrency(e.amount)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
        <h3 className="mb-3 font-display text-base font-bold">Kirim tranzaksiyalari tarixi</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Sana</th>
                <th className="py-2">Mijoz / Izoh</th>
                <th className="py-2">Oqim turi</th>
                <th className="py-2">Usul</th>
                <th className="py-2 text-right">Summa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.payments.map((p) => {
                const cust = db.customers.find((c) => c.id === p.customerId);
                return (
                  <tr key={p.id}>
                    <td className="py-2.5 text-slate-400">{formatDateShort(p.timestamp)}</td>
                    <td className="py-2.5">
                      <span className="font-semibold">{cust?.fullName || 'Mehmon'}</span> ·{' '}
                      <span className="text-slate-400">{p.note}</span>
                    </td>
                    <td className="py-2.5">
                      <Badge tone="sky">
                        {p.category === 'membership'
                          ? 'Abonement'
                          : p.category === 'product_sale'
                            ? 'POS sotuv'
                            : 'Qo‘shimcha xizmat'}
                      </Badge>
                    </td>
                    <td className="py-2.5 uppercase">{p.method}</td>
                    <td className="py-2.5 text-right font-mono font-bold text-emerald-500">
                      +{formatCurrency(p.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showExpenseModal} onClose={() => setShowExpenseModal(false)} title="Xarajat kiritish">
        <form onSubmit={handleAddExpense} className="space-y-3 text-sm">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Xarajat nomi (masalan: Oylik ijara)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {(Object.keys(EXPENSE_CAT_UZ) as ExpenseCategory[]).map((k) => (
                <option key={k} value={k}>
                  {EXPENSE_CAT_UZ[k]}
                </option>
              ))}
            </select>
            <NumberInput
              min={0}
              required
              value={amount}
              onValueChange={setAmount}
              placeholder="Summa (so‘m)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Qabul qiluvchi / Tashkilot"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Izoh"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowExpenseModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white"
            >
              Saqlash
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
