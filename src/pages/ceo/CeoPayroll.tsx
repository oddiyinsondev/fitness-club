import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import type { StaffUser } from '../../types/fitness';
import {
  calculateStaffPayrollForMonth,
  formatCurrency,
  formatDateTimeUz,
  toLocalDateKey,
} from '../../utils/analytics';
import { exportTableToPdf, exportToExcel } from '../../utils/exports';
import { ROLE_LABELS_UZ } from '../../utils/rbac';

export const CeoPayroll: React.FC = () => {
  const { db, payStaffSalary, updateStaffUser } = useFitness();
  const [month, setMonth] = useState(() => toLocalDateKey(new Date()).slice(0, 7));
  const [bonuses, setBonuses] = useState<Record<string, number>>({});
  const [deductions, setDeductions] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [editBase, setEditBase] = useState(0);
  const [editComm, setEditComm] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const rows = useMemo(() => {
    return db.staff.map((s) => {
      const preview = calculateStaffPayrollForMonth(s, month, db);
      const paidRecord = db.payrollRecords.find(
        (r) => r.staffId === s.id && r.month === month
      );
      const manualBonus = paidRecord ? paidRecord.manualBonus : bonuses[s.id] ?? 0;
      const deduction = paidRecord ? paidRecord.deductions : deductions[s.id] ?? 0;
      const netSalary = paidRecord
        ? paidRecord.netSalary
        : Math.max(0, preview.calculatedTotal + manualBonus - deduction);
      return {
        staff: s,
        preview,
        paidRecord,
        manualBonus,
        deduction,
        netSalary,
      };
    });
  }, [db, month, bonuses, deductions]);

  const totals = useMemo(() => {
    const totalCalculated = rows.reduce((s, r) => s + r.netSalary, 0);
    const totalPaid = rows
      .filter((r) => r.paidRecord)
      .reduce((s, r) => s + r.netSalary, 0);
    const totalPending = totalCalculated - totalPaid;
    const totalVariable = rows.reduce(
      (s, r) => s + r.preview.commissionAmount + r.preview.sessionBonus + r.manualBonus,
      0
    );
    return { totalCalculated, totalPaid, totalPending, totalVariable };
  }, [rows]);

  const handlePay = (staffId: string) => {
    const res = payStaffSalary({
      staffId,
      month,
      manualBonus: bonuses[staffId] ?? 0,
      deductions: deductions[staffId] ?? 0,
      note: notes[staffId],
    });
    if (!res.ok) {
      setFeedback(res.error || 'Xatolik yuz berdi.');
      return;
    }
    const target = db.staff.find((s) => s.id === staffId);
    setFeedback(
      `${target?.fullName} uchun ${month} oyi ish haqi (${formatCurrency(
        res.data?.netSalary || 0
      )}) to‘landi va Moliya xarajatlariga qo‘shildi.`
    );
  };

  const openEditSalaryConfig = (s: StaffUser) => {
    setEditingStaff(s);
    setEditBase(s.baseSalary);
    setEditComm(s.commissionPercent);
  };

  const handleSaveSalaryConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    const res = updateStaffUser(editingStaff.id, {
      baseSalary: Number(editBase),
      commissionPercent: Number(editComm),
    });
    if (!res.ok) {
      setFeedback(res.error || 'Saqlashda xatolik');
      return;
    }
    setFeedback(`${editingStaff.fullName} maosh stavkasi yangilandi.`);
    setEditingStaff(null);
  };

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

      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div>
          <h2 className="font-display text-lg font-bold">
            Xodimlar Oylik Ish Haqi Hisob-Kitobi (Payroll)
          </h2>
          <p className="text-xs text-slate-500">
            Asosiy oylik + POS sotuv/yig‘im bonusi + Trener darslari haqi − Ushlanmalar → Moliya P&L ga avtomatik yoziladi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            onClick={() =>
              exportToExcel(
                `oylik-vedomost-${month}`,
                'Oyliklar',
                rows.map((r) => ({
                  Xodim: r.staff.fullName,
                  Lavozim: ROLE_LABELS_UZ[r.staff.role],
                  AsosiyOylik: r.preview.baseSalary,
                  SotuvKPIBonus: r.preview.commissionAmount,
                  TrenerDarsBonus: r.preview.sessionBonus,
                  QoshimchaMukofot: r.manualBonus,
                  Ushlanma: r.deduction,
                  JamiOylik: r.netSalary,
                  Holat: r.paidRecord ? "To'langan" : 'Hisoblangan',
                }))
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" /> Excel
          </button>
          <button
            onClick={() =>
              exportTableToPdf(
                `oylik-vedomost-${month}`,
                `Oylik Vedomost (${month})`,
                `Jami fond: ${formatCurrency(totals.totalCalculated)}`,
                ['Xodim', 'Lavozim', 'Asosiy', 'KPI/Dars Bonus', 'Ushlanma', 'Jami', 'Holat'],
                rows.map((r) => [
                  r.staff.fullName,
                  ROLE_LABELS_UZ[r.staff.role],
                  formatCurrency(r.preview.baseSalary),
                  formatCurrency(r.preview.commissionAmount + r.preview.sessionBonus + r.manualBonus),
                  formatCurrency(r.deduction),
                  formatCurrency(r.netSalary),
                  r.paidRecord ? "To'langan" : 'Kutilmoqda',
                ])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
          >
            <Download className="h-4 w-4" /> PDF Vedomost
          </button>
        </div>
      </div>

      {/* Payroll KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Jami oylik fondi ({month})</span>
            <Calculator className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold">
            {formatCurrency(totals.totalCalculated)}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>To‘lab berilgan</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-emerald-500">
            {formatCurrency(totals.totalPaid)}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-500/30 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>To‘lanishi kerak</span>
            <Banknote className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-amber-500">
            {formatCurrency(totals.totalPending)}
          </div>
        </div>
        <div className="rounded-2xl border border-sky-500/30 bg-white p-4 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>KPI va dars bonuslari</span>
            <Users className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-sky-500">
            {formatCurrency(totals.totalVariable)}
          </div>
        </div>
      </div>

      {/* Payroll Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3">Xodim / Lavozim</th>
              <th className="px-4 py-3">Asosiy oylik</th>
              <th className="px-4 py-3">KPI / Dars bonusi</th>
              <th className="px-4 py-3">Mukofot (+)</th>
              <th className="px-4 py-3">Ushlanma (−)</th>
              <th className="px-4 py-3">Jami (Qo‘lga)</th>
              <th className="px-4 py-3 text-right">Holat / To‘lov</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(({ staff, preview, paidRecord, manualBonus, deduction, netSalary }) => (
              <tr key={staff.id} className={paidRecord ? 'bg-emerald-500/5' : ''}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={staff.avatar}
                      alt={staff.fullName}
                      className="h-9 w-9 rounded-full object-cover"
                    />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {staff.fullName}
                      </div>
                      <div className="text-[11px] text-emerald-500">
                        {ROLE_LABELS_UZ[staff.role]} · {staff.commissionPercent}% KPI
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5 font-mono font-semibold">
                    <span>{formatCurrency(preview.baseSalary)}</span>
                    <button
                      onClick={() => openEditSalaryConfig(staff)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-emerald-500 dark:hover:bg-slate-800"
                      title="Stavkani tahrirlash"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3">
                  {preview.sessionsCount > 0 ? (
                    <div>
                      <div className="font-mono font-bold text-sky-500">
                        +{formatCurrency(preview.sessionBonus)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {preview.sessionsCount} ta yakunlangan dars
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="font-mono font-bold text-sky-500">
                        +{formatCurrency(preview.commissionAmount)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Sotuv/yig‘im: {formatCurrency(preview.salesTotal)}
                      </div>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  {paidRecord ? (
                    <span className="font-mono text-emerald-500">
                      +{formatCurrency(manualBonus)}
                    </span>
                  ) : (
                    <NumberInput
                      min={0}
                      value={manualBonus}
                      onValueChange={(val) =>
                        setBonuses((prev) => ({
                          ...prev,
                          [staff.id]: Math.max(0, val),
                        }))
                      }
                      className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                </td>
                <td className="px-4 py-3">
                  {paidRecord ? (
                    <span className="font-mono text-rose-500">-{formatCurrency(deduction)}</span>
                  ) : (
                    <NumberInput
                      min={0}
                      value={deduction}
                      onValueChange={(val) =>
                        setDeductions((prev) => ({
                          ...prev,
                          [staff.id]: Math.max(0, val),
                        }))
                      }
                      className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-sm font-bold text-emerald-500">
                  {formatCurrency(netSalary)}
                </td>
                <td className="px-4 py-3 text-right">
                  {paidRecord ? (
                    <div>
                      <Badge tone="emerald">To‘langan</Badge>
                      <div className="mt-1 text-[10px] text-slate-400">
                        {formatDateTimeUz(paidRecord.paidAt)}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-1.5">
                      <input
                        value={notes[staff.id] || ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [staff.id]: e.target.value }))
                        }
                        placeholder="Izoh..."
                        className="hidden w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] xl:block dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        onClick={() => handlePay(staff.id)}
                        className="rounded-xl bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        Oylik to‘lash
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Paid Payroll History */}
      {db.payrollRecords.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <h3 className="mb-3 font-display text-base font-bold">
            To‘langan ish haqi tarixi ({db.payrollRecords.length})
          </h3>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {db.payrollRecords.map((r) => {
              const st = db.staff.find((x) => x.id === r.staffId);
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="font-bold">
                      {st?.fullName || r.staffId} · {r.month}
                    </div>
                    <div className="text-slate-400">
                      Asosiy: {formatCurrency(r.baseSalary)} · Bonus:{' '}
                      {formatCurrency(r.commissionAmount + r.sessionBonus + r.manualBonus)} ·{' '}
                      {formatDateTimeUz(r.paidAt)}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-emerald-500">
                    {formatCurrency(r.netSalary)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit Staff Base Salary & Commission Modal */}
      <Modal
        open={editingStaff !== null}
        onClose={() => setEditingStaff(null)}
        title={editingStaff ? `${editingStaff.fullName} — Maosh stavkasi` : ''}
      >
        <form onSubmit={handleSaveSalaryConfig} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold">Asosiy oylik maosh (so‘m)</label>
            <NumberInput
              min={0}
              required
              value={editBase}
              onValueChange={setEditBase}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              KPI / Sotuv / Dars komissiyasi (%)
            </label>
            <NumberInput
              min={0}
              max={100}
              required
              value={editComm}
              onValueChange={setEditComm}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingStaff(null)}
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
