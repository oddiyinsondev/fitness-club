import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  Search,
  Snowflake,
  UserPlus,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Drawer } from '../../components/ui/Drawer';
import { Modal } from '../../components/ui/Modal';
import { useFitness } from '../../store/fitnessStore';
import type { ActivityClassification, Customer } from '../../types/fitness';
import {
  CLASSIFICATION_LABELS_UZ,
  classifyCustomer,
  formatCurrency,
  formatDateShort,
  formatDateTimeUz,
  getCustomerAttendanceStats,
  getCustomerStoreDebt,
  getLatestMembership,
} from '../../utils/analytics';
import { exportToExcel } from '../../utils/exports';

export const CeoCustomers: React.FC = () => {
  const {
    db,
    addCustomer,
    updateCustomer,
    setCustomerAccountStatus,
    activateOrRenewMembership,
    freezeMembership,
    unfreezeMembership,
    extendMembership,
    settleMembershipBalance,
    settleStoreDebt,
  } = useFitness();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'ALL' | ActivityClassification>('ALL');
  const [inactivityFilter, setInactivityFilter] = useState<'all' | '7' | '14' | '30'>('all');
  const [storeDebtOnly, setStoreDebtOnly] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [renewTargetId, setRenewTargetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formTgId, setFormTgId] = useState('');
  const [formTgUser, setFormTgUser] = useState('');
  const [formBirthday, setFormBirthday] = useState('');
  const [formTrainer, setFormTrainer] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const [renewPlanId, setRenewPlanId] = useState(db.plans[1]?.id || db.plans[0]?.id || '');
  const [renewPaid, setRenewPaid] = useState('');
  const [renewMethod, setRenewMethod] = useState<'cash' | 'card' | 'transfer' | 'telegram_pay'>('card');

  const rows = useMemo(() => {
    return db.customers
      .map((c) => {
        const classification = classifyCustomer(c, db);
        const latestMembership = getLatestMembership(c.id, db.memberships);
        const plan = latestMembership
          ? db.plans.find((p) => p.id === latestMembership.planId)
          : undefined;
        const att = getCustomerAttendanceStats(c.id, db.attendance);
        const trainer = db.trainers.find((t) => t.id === c.assignedTrainerId);
        const storeDebt = getCustomerStoreDebt(c.id, db.sales);
        return { customer: c, classification, latestMembership, plan, att, trainer, storeDebt };
      })
      .filter((r) => {
        const q = search.toLowerCase();
        const matchSearch =
          r.customer.fullName.toLowerCase().includes(q) ||
          r.customer.id.toLowerCase().includes(q) ||
          r.customer.phone.toLowerCase().includes(q) ||
          (r.customer.telegramUsername || '').toLowerCase().includes(q);
        if (!matchSearch) return false;
        if (classFilter !== 'ALL' && r.classification !== classFilter) return false;
        if (storeDebtOnly && r.storeDebt.totalDebt <= 0) return false;
        if (inactivityFilter !== 'all') {
          const minDays = Number(inactivityFilter);
          if (r.att.daysSinceLastVisit === null || r.att.daysSinceLastVisit < minDays) return false;
        }
        return true;
      });
  }, [db, search, classFilter, inactivityFilter, storeDebtOnly]);

  const selectedRow = useMemo(
    () => rows.find((r) => r.customer.id === selectedCustomerId) || null,
    [rows, selectedCustomerId]
  );

  const openAdd = () => {
    setFormName('');
    setFormPhone('+998 ');
    setFormTgId('');
    setFormTgUser('');
    setFormBirthday('');
    setFormTrainer('');
    setFormNotes('');
    setShowAddModal(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setFormName(c.fullName);
    setFormPhone(c.phone);
    setFormTgId(c.telegramId);
    setFormTgUser(c.telegramUsername || '');
    setFormBirthday(c.birthday || '');
    setFormTrainer(c.assignedTrainerId || '');
    setFormNotes(c.notes || '');
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCustomer) {
      updateCustomer(editingCustomer.id, {
        fullName: formName,
        phone: formPhone,
        telegramId: formTgId,
        telegramUsername: formTgUser,
        birthday: formBirthday || undefined,
        assignedTrainerId: formTrainer || undefined,
        notes: formNotes,
      });
      setEditingCustomer(null);
      setFeedback('Mijoz profili yangilandi.');
    } else {
      const res = addCustomer({
        fullName: formName,
        phone: formPhone,
        telegramId: formTgId,
        telegramUsername: formTgUser,
        birthday: formBirthday || undefined,
        assignedTrainerId: formTrainer || undefined,
        notes: formNotes,
      });
      if (!res.ok) {
        setFeedback(res.error || 'Xatolik');
        return;
      }
      setShowAddModal(false);
      setFeedback(`Mijoz ro‘yxatga olindi: ${res.data?.fullName} (${res.data?.id}).`);
    }
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTargetId) return;
    const plan = db.plans.find((p) => p.id === renewPlanId);
    const paidNum = renewPaid === '' ? plan?.price || 0 : Number(renewPaid);
    const res = await activateOrRenewMembership({
      customerId: renewTargetId,
      planId: renewPlanId,
      amountPaid: paidNum,
      method: renewMethod,
    });
    if (!res.ok) {
      setFeedback(res.error || 'Xatolik yuz berdi');
      return;
    }
    setRenewTargetId(null);
    setFeedback('Abonement faollashtirildi va Telegram xabarnomasi yuborildi.');
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-xs underline">
            Yopish
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[230px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ism, ID (FC-1001), telefon, @telegram..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'ALL' | ActivityClassification)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">Barcha toifalar</option>
            <option value="New">Yangi</option>
            <option value="Active">Faol</option>
            <option value="Inactive">Nofaol</option>
            <option value="Frozen">Muzlatilgan</option>
            <option value="Expired">Muddati tugagan</option>
            <option value="Potential">Potensial</option>
          </select>
          <select
            value={inactivityFilter}
            onChange={(e) => setInactivityFilter(e.target.value as 'all' | '7' | '14' | '30')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">Har qanday tashrif</option>
            <option value="7">≥ 7 kun kelmagan</option>
            <option value="14">≥ 14 kun kelmagan</option>
            <option value="30">≥ 30 kun kelmagan</option>
          </select>
          <button
            onClick={() => setStoreDebtOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              storeDebtOnly
                ? 'border-rose-500 bg-rose-500 text-white'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Do‘kon qarzi borlar
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              exportToExcel(
                'mijozlar-bazasi',
                'Mijozlar',
                rows.map((r) => ({
                  ID: r.customer.id,
                  Ism: r.customer.fullName,
                  Telefon: r.customer.phone,
                  TelegramID: r.customer.telegramId,
                  Toifa: CLASSIFICATION_LABELS_UZ[r.classification],
                  Holat: r.customer.accountStatus,
                  Tarif: r.plan?.name || 'Yoq',
                  Tugash: r.latestMembership?.endDate || '-',
                  Tashriflar: r.att.totalVisits,
                }))
              )
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Excel eksport
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <UserPlus className="h-4 w-4" />
            Yangi mijoz
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3">Mijoz</th>
              <th className="px-4 py-3">Telegram / Telefon</th>
              <th className="px-4 py-3">Abonement va Muddat</th>
              <th className="px-4 py-3">Tashriflar</th>
              <th className="px-4 py-3">Faollik / Holat</th>
              <th className="px-4 py-3 text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(({ customer, classification, latestMembership, plan, att, trainer, storeDebt }) => (
              <tr
                key={customer.id}
                className={
                  storeDebt.totalDebt > 0
                    ? 'bg-rose-500/5 hover:bg-rose-500/10'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                }
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={customer.avatar}
                      alt={customer.fullName}
                      className="h-9 w-9 rounded-full bg-slate-200"
                    />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {customer.fullName}
                      </div>
                      <div className="font-mono text-xs text-slate-400">
                        {customer.id} {trainer ? `· Trener ${trainer.name.split(' ')[0]}` : ''}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div>{customer.phone}</div>
                  <div className="font-mono text-slate-400">
                    TG: {customer.telegramUsername || customer.telegramId}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="font-semibold">{plan?.name || 'Tarif yo‘q'}</div>
                  <div className="text-slate-400">
                    {latestMembership
                      ? `${latestMembership.startDate} → ${latestMembership.endDate}`
                      : 'Faollashtirilmagan'}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="font-semibold">{att.totalVisits} marta</div>
                  <div className="text-slate-400">Oxirgi: {formatDateShort(att.lastVisit)}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      tone={
                        classification === 'Active'
                          ? 'emerald'
                          : classification === 'New'
                            ? 'sky'
                            : classification === 'Frozen'
                              ? 'sky'
                              : classification === 'Inactive'
                                ? 'amber'
                                : classification === 'Potential'
                                  ? 'violet'
                                  : 'rose'
                      }
                    >
                      {CLASSIFICATION_LABELS_UZ[classification]}
                    </Badge>
                    {storeDebt.totalDebt > 0 && (
                      <Badge tone="rose">
                        Do‘kon qarzi: {formatCurrency(storeDebt.totalDebt)}
                      </Badge>
                    )}
                    {customer.accountStatus !== 'active' && (
                      <Badge tone="rose">
                        {customer.accountStatus === 'blocked' ? 'Bloklangan' : 'Arxiv'}
                      </Badge>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={() => setSelectedCustomerId(customer.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-500 dark:hover:bg-slate-800"
                      title="To‘liq profil"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => openEdit(customer)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-500 dark:hover:bg-slate-800"
                      title="Tahrirlash"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => {
                        setRenewTargetId(customer.id);
                        setRenewPaid('');
                      }}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-500 dark:hover:bg-slate-800"
                      title="Abonement berish / yangilash"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">
            Qidiruv va filtrlarga mos mijoz topilmadi.
          </div>
        )}
      </div>

      {/* Full Customer Profile Drawer */}
      <Drawer
        open={selectedRow !== null}
        onClose={() => setSelectedCustomerId(null)}
        title={selectedRow ? `${selectedRow.customer.fullName} (${selectedRow.customer.id})` : ''}
        subtitle="Mijoz profili, abonementlar, to‘lovlar va tashriflar tarixi"
      >
        {selectedRow && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <img
                  src={selectedRow.customer.avatar}
                  alt={selectedRow.customer.fullName}
                  className="h-14 w-14 rounded-full bg-slate-200"
                />
                <div>
                  <div className="text-base font-bold">{selectedRow.customer.fullName}</div>
                  <div className="text-xs text-slate-500">
                    Ro‘yxatdan o‘tgan: {formatDateShort(selectedRow.customer.registrationDate)} ·
                    TG ID: <span className="font-mono">{selectedRow.customer.telegramId}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedRow.customer.accountStatus === 'active' ? (
                  <button
                    onClick={() => setCustomerAccountStatus(selectedRow.customer.id, 'blocked')}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/25"
                  >
                    <Ban className="h-3.5 w-3.5" /> Bloklash
                  </button>
                ) : (
                  <button
                    onClick={() => setCustomerAccountStatus(selectedRow.customer.id, 'active')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-500"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Faollashtirish
                  </button>
                )}
                <button
                  onClick={() => setCustomerAccountStatus(selectedRow.customer.id, 'archived')}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-500/15 px-3 py-1.5 text-xs font-semibold text-slate-500"
                >
                  <Archive className="h-3.5 w-3.5" /> Arxivlash
                </button>
              </div>
            </div>

            {selectedRow.latestMembership && (
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-bold">
                    Joriy tarif: {selectedRow.plan?.name}
                  </span>
                  <Badge
                    tone={
                      selectedRow.latestMembership.status === 'active'
                        ? 'emerald'
                        : selectedRow.latestMembership.status === 'frozen'
                          ? 'sky'
                          : 'rose'
                    }
                  >
                    {selectedRow.latestMembership.status === 'active'
                      ? 'Faol'
                      : selectedRow.latestMembership.status === 'frozen'
                        ? 'Muzlatilgan'
                        : 'Muddati tugagan'}
                  </Badge>
                </div>
                <div className="text-xs text-slate-500">
                  {selectedRow.latestMembership.startDate} → {selectedRow.latestMembership.endDate}{' '}
                  · To‘langan: {formatCurrency(selectedRow.latestMembership.amountPaid)} /{' '}
                  {formatCurrency(selectedRow.latestMembership.totalAmount)}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => extendMembership(selectedRow.latestMembership!.id, 7)}
                    className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-500"
                  >
                    +7 kun uzaytirish
                  </button>
                  {selectedRow.latestMembership.status === 'active' ? (
                    <button
                      onClick={() => freezeMembership(selectedRow.latestMembership!.id, 7)}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-500"
                    >
                      <Snowflake className="h-3.5 w-3.5" /> 7 kunga muzlatish
                    </button>
                  ) : selectedRow.latestMembership.status === 'frozen' ? (
                    <button
                      onClick={() => unfreezeMembership(selectedRow.latestMembership!.id)}
                      className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-500"
                    >
                      Muzdan chiqarish
                    </button>
                  ) : null}
                  {selectedRow.latestMembership.amountPaid <
                    selectedRow.latestMembership.totalAmount && (
                    <button
                      onClick={() =>
                        settleMembershipBalance(
                          selectedRow.latestMembership!.id,
                          selectedRow.latestMembership!.totalAmount -
                            selectedRow.latestMembership!.amountPaid,
                          'card'
                        )
                      }
                      className="rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-500"
                    >
                      Qarzni yopish:{' '}
                      {formatCurrency(
                        selectedRow.latestMembership.totalAmount -
                          selectedRow.latestMembership.amountPaid
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-sm font-bold">To‘lovlar tarixi</h4>
              <div className="space-y-2">
                {db.payments
                  .filter((p) => p.customerId === selectedRow.customer.id)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                    >
                      <div>
                        <div className="font-semibold">{p.note || p.category}</div>
                        <div className="text-slate-400">
                          {formatDateShort(p.timestamp)} · {p.method.toUpperCase()}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-emerald-500">
                        {formatCurrency(p.amount)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-sm font-bold">
                Tashriflar tarixi ({selectedRow.att.totalVisits} ta tasdiqlangan)
              </h4>
              <div className="space-y-2">
                {db.attendance
                  .filter((a) => a.customerId === selectedRow.customer.id)
                  .map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                    >
                      <div>
                        <div>{formatDateTimeUz(a.timestamp)}</div>
                        <div className="text-slate-400">
                          Usul: {a.checkInMethod.toUpperCase()}
                          {a.rejectionReason ? ` · ${a.rejectionReason}` : ''}
                        </div>
                      </div>
                      <Badge tone={a.decision === 'approved' ? 'emerald' : 'rose'}>
                        {a.decision === 'approved' ? 'Ruxsat' : 'Rad etilgan'}
                      </Badge>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Customer Modal */}
      <Modal
        open={showAddModal || editingCustomer !== null}
        onClose={() => {
          setShowAddModal(false);
          setEditingCustomer(null);
        }}
        title={
          editingCustomer ? `${editingCustomer.fullName}ni tahrirlash` : 'Yangi mijoz qo‘shish'
        }
      >
        <form onSubmit={handleSaveCustomer} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold">Ism-sharif *</label>
            <input
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Telefon raqami *</label>
              <input
                required
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Telegram Chat ID</label>
              <input
                value={formTgId}
                onChange={(e) => setFormTgId(e.target.value)}
                placeholder="masalan: 509182731"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Telegram Username</label>
              <input
                value={formTgUser}
                onChange={(e) => setFormTgUser(e.target.value)}
                placeholder="@username"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tug‘ilgan sana</label>
              <input
                type="date"
                value={formBirthday}
                onChange={(e) => setFormBirthday(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Biriktirilgan trener</label>
            <select
              value={formTrainer}
              onChange={(e) => setFormTrainer(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Trener biriktirilmagan</option>
              {db.trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {t.specialization}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Izoh</label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowAddModal(false);
                setEditingCustomer(null);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Saqlash
            </button>
          </div>
        </form>
      </Modal>

      {/* Activate / Renew Membership Modal with Store Debt Gate */}
      <Modal
        open={renewTargetId !== null}
        onClose={() => setRenewTargetId(null)}
        title="Abonementni faollashtirish / yangilash"
      >
        {(() => {
          const targetDebt = renewTargetId
            ? getCustomerStoreDebt(renewTargetId, db.sales)
            : { totalDebt: 0, debtSales: [] };
          if (targetDebt.totalDebt > 0) {
            return (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-500">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Oylik / Yangi abonementdan oldin do‘kon qarzini to‘lash shart!
                  </div>
                  <p className="mt-1.5">
                    Ushbu mijozda do‘kondan jami{' '}
                    <strong>{formatCurrency(targetDebt.totalDebt)}</strong> to‘lanmagan qarz
                    mavjud. Qarz yopilmaguncha abonement to‘lovi qabul qilinmaydi.
                  </p>
                </div>
                <div className="space-y-2">
                  {targetDebt.debtSales.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div>
                        <div className="font-mono font-bold">{s.receiptNumber}</div>
                        <div className="text-slate-400">
                          {s.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                        </div>
                      </div>
                      <button
                        onClick={() => void settleStoreDebt(s.id, 'card')}
                        className="rounded-xl bg-emerald-500 px-3 py-1.5 font-bold text-slate-950"
                      >
                        Yopish: {formatCurrency(s.debtAmount)}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          }
          return (
            <form onSubmit={handleRenewSubmit} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold">Tarif rejasi</label>
                <select
                  value={renewPlanId}
                  onChange={(e) => {
                    setRenewPlanId(e.target.value);
                    const p = db.plans.find((x) => x.id === e.target.value);
                    if (p) setRenewPaid(String(p.price));
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {db.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatCurrency(p.price)} ({p.durationDays} kun)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">To‘langan summa (so‘m)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={renewPaid}
                    onChange={(e) =>
                      setRenewPaid(e.target.value.replace(/\D+/g, '').replace(/^0+(?=\d)/, ''))
                    }
                    placeholder={String(db.plans.find((x) => x.id === renewPlanId)?.price || 0)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">To‘lov usuli</label>
                  <select
                    value={renewMethod}
                    onChange={(e) =>
                      setRenewMethod(
                        e.target.value as 'cash' | 'card' | 'transfer' | 'telegram_pay'
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="card">Plastik karta</option>
                    <option value="cash">Naqd pul</option>
                    <option value="transfer">Bank o‘tkazmasi</option>
                    <option value="telegram_pay">Telegram Pay</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRenewTargetId(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
                >
                  Tasdiqlash va xabar yuborish
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
};
