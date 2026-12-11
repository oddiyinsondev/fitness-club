import React, { useMemo, useState } from 'react';
import {
  Bell,
  Bot,
  CheckCircle2,
  Database,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import type { UserRole } from '../../types/fitness';
import { formatDateTimeUz } from '../../utils/analytics';
import {
  ALL_ROLES,
  PERMISSION_LABELS,
  ROLE_LABELS_UZ,
  ROLE_PERMISSIONS,
  hasPermission,
} from '../../utils/rbac';
import {
  getConfiguredBotToken,
  maskBotToken,
  saveBotTokenOverride,
  sendTelegramBotMessage,
  verifyTelegramBotConnection,
} from '../../utils/telegram';

export const CeoStaffAudit: React.FC = () => {
  const {
    db,
    currentUser,
    addStaffUser,
    updateStaffUser,
    runScheduledNotifications,
    sendPromotionalCampaign,
    addAnnouncement,
    resolveSupportTicket,
    updateActivityRules,
    updateTelegramConfig,
    resetDemoDatabase,
    switchToProductionBlankSlate,
  } = useFitness();

  const [subTab, setSubTab] = useState<'rbac' | 'telegram' | 'audit' | 'env'>('rbac');
  const [showPins, setShowPins] = useState(false);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [sName, setSName] = useState('');
  const [sRole, setSRole] = useState<UserRole>('Receptionist');
  const [sEmail, setSEmail] = useState('');
  const [sPhone, setSPhone] = useState('+998 ');
  const [sPin, setSPin] = useState('4444');
  const [sBaseSalary, setSBaseSalary] = useState(4000000);
  const [sCommPct, setSCommPct] = useState(5);

  const [botTokenInput, setBotTokenInput] = useState(getConfiguredBotToken());
  const [botStatus, setBotStatus] = useState<string | null>(null);
  const [testChatId, setTestChatId] = useState(db.telegramConfig.defaultTestChatId);
  const [campTitle, setCampTitle] = useState('');
  const [campMsg, setCampMsg] = useState('');
  const [campAudience, setCampAudience] = useState<'all' | 'active' | 'expired' | 'inactive'>('all');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTag, setAnnTag] = useState<'announcement' | 'promotion' | 'event'>('promotion');
  const [notice, setNotice] = useState<string | null>(null);

  // Audit search & severity
  const [auditQuery, setAuditQuery] = useState('');
  const [auditSeverity, setAuditSeverity] = useState<'all' | 'info' | 'warning' | 'critical'>('all');

  // Activity rules state
  const [ruleNewDays, setRuleNewDays] = useState(db.activityRules.newCustomerDays);
  const [ruleInactiveDays, setRuleInactiveDays] = useState(db.activityRules.inactiveAfterDays);
  const [ruleCooldownMins, setRuleCooldownMins] = useState(db.activityRules.checkInCooldownMinutes);
  const [ruleQrTtl, setRuleQrTtl] = useState(db.activityRules.qrTokenTtlSeconds);
  const [ruleCheckInNotify, setRuleCheckInNotify] = useState(
    db.activityRules.sendCheckInNotification ?? true
  );

  const canManageStaff = hasPermission(currentUser.role, 'manage_staff_rbac');

  const filteredAudits = useMemo(() => {
    const q = auditQuery.toLowerCase();
    return db.auditLogs.filter((a) => {
      if (auditSeverity !== 'all' && a.severity !== auditSeverity) return false;
      return (
        a.action.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q)
      );
    });
  }, [db.auditLogs, auditQuery, auditSeverity]);

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addStaffUser({
      fullName: sName,
      role: sRole,
      email: sEmail,
      phone: sPhone,
      avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(sName)}`,
      pinCode: sPin,
      status: 'active',
      maxDiscountPercent: sRole === 'CEO' ? 50 : sRole === 'Manager' ? 25 : 10,
      baseSalary: Number(sBaseSalary),
      commissionPercent: Number(sCommPct),
    });
    if (!res.ok) {
      setNotice(res.error || 'Rad etildi');
      return;
    }
    setShowAddStaff(false);
    setSName('');
    setSEmail('');
    setNotice(`Xodim qo‘shildi: ${res.data?.fullName}.`);
  };

  const handleVerifyBot = async () => {
    saveBotTokenOverride(botTokenInput);
    const res = await verifyTelegramBotConnection();
    if (res.ok) {
      setBotStatus(`Jonli ulandi: @${res.username} (${res.firstName}, ID ${res.id})`);
      updateTelegramConfig({ ...db.telegramConfig, botUsername: res.username });
    } else {
      setBotStatus(`Ulanish xatosi: ${res.error}`);
    }
  };

  const handleSendTestPing = async () => {
    if (!testChatId.trim()) {
      setNotice('Jonli xabar olish uchun o‘zingizning raqamli Telegram Chat ID ingizni kiriting.');
      return;
    }
    updateTelegramConfig({ ...db.telegramConfig, defaultTestChatId: testChatId.trim() });
    const res = await sendTelegramBotMessage(
      testChatId.trim(),
      `🏋️ <b>Fitness Club OS</b>\nTelegram Bot jonli ulanishi tasdiqlandi!\nMini App manzili: ${db.telegramConfig.miniAppUrl}`
    );
    setNotice(res.ok ? 'Jonli Telegram test xabari yuborildi!' : `Telegram API: ${res.error}`);
  };

  const handleRunAutomations = async () => {
    const res = await runScheduledNotifications();
    setNotice(
      `Rejaviy tekshiruv yakunlandi: ${res.sentCount} ta xabarnoma yuborildi, ${res.skippedDuplicates} ta dublikat to‘xtatildi.`
    );
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendPromotionalCampaign({
      title: campTitle,
      message: campMsg,
      audience: campAudience,
    });
    setCampTitle('');
    setCampMsg('');
    setNotice(`Kampaniya ${res.count} ta mijozga yuborildi.`);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-500">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-xs underline">
            Yopish
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'rbac', label: 'Xodimlar va RBAC', icon: <Shield className="h-4 w-4" /> },
          { id: 'telegram', label: 'Telegram Bot va Avtomatika', icon: <Bot className="h-4 w-4" /> },
          { id: 'audit', label: 'Audit Jurnali', icon: <ShieldAlert className="h-4 w-4" /> },
          { id: 'env', label: 'Qoidalar va Muhit (Demo/Ishchi)', icon: <Database className="h-4 w-4" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              subTab === t.id
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'rbac' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">Xodimlar va 7-Rolli RBAC</h3>
              <p className="text-xs text-slate-500">
                CEO, Menejer, Administrator, Resepshn, Kassir, Ombor mudiri, Trener
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowPins((v) => !v)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
              >
                {showPins ? 'PIN kodlarni yashirish' : 'PIN kodlarni ko‘rish'}
              </button>
              {canManageStaff && (
                <button
                  onClick={() => setShowAddStaff(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
                >
                  <Plus className="h-4 w-4" /> Xodim qo‘shish
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {db.staff.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={s.avatar}
                    alt={s.fullName}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <span>{s.fullName}</span>
                      <Badge tone={s.status === 'active' ? 'emerald' : 'rose'}>
                        {s.status === 'active' ? 'Faol' : 'To‘xtatilgan'}
                      </Badge>
                    </div>
                    <div className="text-xs text-emerald-500">{ROLE_LABELS_UZ[s.role]}</div>
                    <div className="font-mono text-[11px] text-slate-400">
                      PIN: {showPins ? s.pinCode : '••••'} · Max chegirma: {s.maxDiscountPercent}%
                    </div>
                  </div>
                </div>
                {canManageStaff && s.role !== 'CEO' && (
                  <button
                    onClick={() =>
                      updateStaffUser(s.id, {
                        status: s.status === 'active' ? 'suspended' : 'active',
                      })
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold dark:border-slate-700"
                  >
                    {s.status === 'active' ? 'To‘xtatish' : 'Faollashtirish'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
            <h4 className="mb-3 font-display text-sm font-bold">Rollar ruxsat matritsasi</h4>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Huquq</th>
                  {ALL_ROLES.map((r) => (
                    <th key={r} className="px-2 py-2 text-center">
                      {ROLE_LABELS_UZ[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(Object.keys(PERMISSION_LABELS) as (keyof typeof PERMISSION_LABELS)[]).map(
                  (perm) => (
                    <tr key={perm}>
                      <td className="py-2 pr-3 font-medium">{PERMISSION_LABELS[perm]}</td>
                      {ALL_ROLES.map((r) => (
                        <td key={r} className="px-2 py-2 text-center">
                          {ROLE_PERMISSIONS[r].includes(perm) ? (
                            <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-500" />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'telegram' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold">
                  Telegram Bot va Mini App integratsiyasi
                </h3>
                <p className="text-xs text-slate-500">
                  Token: <code className="font-mono">{maskBotToken(botTokenInput)}</code> · Mini
                  App: <code className="font-mono">{db.telegramConfig.miniAppUrl}</code>
                </p>
              </div>
              <Badge tone="emerald">@{db.telegramConfig.botUsername}</Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                type="password"
                value={botTokenInput}
                onChange={(e) => setBotTokenInput(e.target.value)}
                placeholder="Telegram Bot Token"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                onClick={handleVerifyBot}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                Bot ulanishini tekshirish (getMe)
              </button>
              <div className="flex gap-2">
                <input
                  value={testChatId}
                  onChange={(e) => setTestChatId(e.target.value)}
                  placeholder="Telegram Chat ID"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  onClick={handleSendTestPing}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-white"
                >
                  <Send className="h-3.5 w-3.5" /> Test
                </button>
              </div>
            </div>
            {botStatus && (
              <div className="mt-2 text-xs font-medium text-emerald-500">{botStatus}</div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="font-display text-sm font-bold">
                  Avtomatik xabarnoma qoidalari (Dublikatsiz)
                </h4>
                <button
                  onClick={handleRunAutomations}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
                >
                  <Bell className="h-3.5 w-3.5" /> Hozir ishga tushirish
                </button>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <li>• Abonement tugashidan 3, 2, 1 kun oldin va tugash kuni eslatmalari</li>
                <li>• Muvaffaqiyatli to‘lov va yangilash tasdiqlari</li>
                <li>• Tug‘ilgan kun tabriklari va bonuslari</li>
                <li>• 7, 14 va 30 kun kelmagan mijozlarga faollik eslatmasi</li>
              </ul>

              <form
                onSubmit={handleSendCampaign}
                className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800"
              >
                <h4 className="flex items-center gap-1.5 font-display text-sm font-bold">
                  <Megaphone className="h-4 w-4 text-amber-500" /> Promo kampaniya yuborish
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={campTitle}
                    onChange={(e) => setCampTitle(e.target.value)}
                    placeholder="Sarlavha"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <select
                    value={campAudience}
                    onChange={(e) => setCampAudience(e.target.value as typeof campAudience)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="all">Barcha faol mijozlar</option>
                    <option value="active">Faol abonementlilar</option>
                    <option value="expired">Muddati tugaganlar</option>
                    <option value="inactive">≥7 kun kelmaganlar</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={campMsg}
                  onChange={(e) => setCampMsg(e.target.value)}
                  placeholder="Telegram xabar matni..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
                >
                  Kampaniyani yuborish
                </button>
              </form>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
              <h4 className="font-display text-sm font-bold">
                Mini App-ga E’lon / Aksiya joylash
              </h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addAnnouncement({
                    title: annTitle,
                    body: annBody,
                    tag: annTag,
                    isActive: true,
                  });
                  setAnnTitle('');
                  setAnnBody('');
                  setNotice('E’lon Telegram Mini App-ga joylandi.');
                }}
                className="space-y-2.5"
              >
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Sarlavha"
                    className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <select
                    value={annTag}
                    onChange={(e) => setAnnTag(e.target.value as typeof annTag)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="promotion">Aksiya</option>
                    <option value="announcement">E’lon</option>
                    <option value="event">Tadbir</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Mini App foydalanuvchilari uchun matn..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
                >
                  Mini App-ga chiqarish
                </button>
              </form>

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <h4 className="mb-2 font-display text-sm font-bold">
                  Mijozlar murojaatlari ({db.supportTickets.length})
                </h4>
                <div className="max-h-40 space-y-2 overflow-y-auto">
                  {db.supportTickets.map((t) => {
                    const cust = db.customers.find((c) => c.id === t.customerId);
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                      >
                        <div>
                          <div className="font-semibold">
                            {cust?.fullName}: {t.subject}
                          </div>
                          <div className="text-slate-400">{t.message}</div>
                        </div>
                        {t.status === 'open' ? (
                          <button
                            onClick={() =>
                              resolveSupportTicket(
                                t.id,
                                'Resepshnda tasdiqlandi. Sizni klubda kutamiz!'
                              )
                            }
                            className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-500"
                          >
                            Javob berish
                          </button>
                        ) : (
                          <Badge tone="emerald">Yopilgan</Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
            <h4 className="mb-3 font-display text-sm font-bold">
              Yuborilgan xabarnomalar jurnali ({db.notifications.length})
            </h4>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {db.notifications.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="font-semibold">
                      {n.recipientLabel} · <Badge tone="sky">{n.trigger}</Badge>
                    </div>
                    <div className="mt-0.5 text-slate-500">{n.message}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      Dedup: {n.dedupKey} · {formatDateTimeUz(n.timestamp)}
                    </div>
                  </div>
                  <Badge tone={n.status === 'sent' ? 'emerald' : 'amber'}>
                    {n.status === 'sent' ? 'Yuborildi' : 'Simulyatsiya'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold">
              Xavfsizlik va muhim amallar audit jurnali ({filteredAudits.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Amal yoki xodim..."
                  className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <select
                value={auditSeverity}
                onChange={(e) => setAuditSeverity(e.target.value as typeof auditSeverity)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">Barcha darajalar</option>
                <option value="info">Oddiy (Info)</option>
                <option value="warning">Ogohlantirish</option>
                <option value="critical">Kritik</option>
              </select>
            </div>
          </div>

          <div className="max-h-[520px] space-y-2 overflow-y-auto">
            {filteredAudits.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        a.severity === 'critical'
                          ? 'rose'
                          : a.severity === 'warning'
                            ? 'amber'
                            : 'slate'
                      }
                    >
                      {a.action}
                    </Badge>
                    <span className="font-semibold">
                      {a.actorName} ({ROLE_LABELS_UZ[a.actorRole]})
                    </span>
                  </div>
                  <div className="mt-1 text-slate-500">{a.details}</div>
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  {formatDateTimeUz(a.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'env' && (
        <div className="space-y-6">
          {/* Activity & Security Rules Configurator */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="mb-3 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-emerald-500" />
              <h3 className="font-display text-base font-bold">
                Mijozlar faolligi va QR xavfsizlik qoidalari
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">Yangi mijoz (kun)</label>
                <NumberInput
                  min={1}
                  value={ruleNewDays}
                  onValueChange={setRuleNewDays}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Nofaol deb hisoblash (kun)</label>
                <NumberInput
                  min={1}
                  value={ruleInactiveDays}
                  onValueChange={setRuleInactiveDays}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Qayta kirish cheklovi (daq)</label>
                <NumberInput
                  min={1}
                  value={ruleCooldownMins}
                  onValueChange={setRuleCooldownMins}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">QR token muddati (soniya)</label>
                <NumberInput
                  min={15}
                  value={ruleQrTtl}
                  onValueChange={setRuleQrTtl}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={ruleCheckInNotify}
                onChange={(e) => setRuleCheckInNotify(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Zalga kirganda (Check-in) mijozga Telegram orqali tashrif tasdiqnomasini yuborish
            </label>
            <button
              onClick={() => {
                updateActivityRules({
                  newCustomerDays: ruleNewDays,
                  inactiveAfterDays: ruleInactiveDays,
                  checkInCooldownMinutes: ruleCooldownMins,
                  qrTokenTtlSeconds: ruleQrTtl,
                  sendCheckInNotification: ruleCheckInNotify,
                });
                setNotice('Faollik va xavfsizlik qoidalari yangilandi.');
              }}
              className="mt-3 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Qoidalarni saqlash
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
              <h3 className="font-display text-base font-bold">Demo ma’lumotlar bazasi</h3>
              <p className="mt-1 text-xs text-slate-500">
                Taqdimot va test uchun realistik demo mijozlar, sotuvlar va sharhlarni qayta yuklash.
              </p>
              <button
                onClick={() => {
                  resetDemoDatabase();
                  setNotice('Demo ma’lumotlar bazasi tiklandi.');
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                <RefreshCw className="h-4 w-4" /> Demo bazani tiklash
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
              <h3 className="font-display text-base font-bold">Toza Ishchi (Production) rejim</h3>
              <p className="mt-1 text-xs text-slate-500">
                Barcha demo mijozlar, to‘lovlar va tashriflarni tozalab, xodimlar, tariflar va
                tovar katalogini saqlab qolish.
              </p>
              <button
                onClick={() => {
                  switchToProductionBlankSlate();
                  setNotice('Toza Ishchi (Production) rejimiga o‘tildi.');
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white"
              >
                <Database className="h-4 w-4" /> Ishchi rejimga o‘tish
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal open={showAddStaff} onClose={() => setShowAddStaff(false)} title="Yangi xodim qo‘shish">
        <form onSubmit={handleAddStaff} className="space-y-3 text-sm">
          <input
            required
            value={sName}
            onChange={(e) => setSName(e.target.value)}
            placeholder="Ism-sharif"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={sRole}
            onChange={(e) => setSRole(e.target.value as UserRole)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          >
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS_UZ[r]}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              type="email"
              value={sEmail}
              onChange={(e) => setSEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              required
              value={sPhone}
              onChange={(e) => setSPhone(e.target.value)}
              placeholder="Telefon"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              maxLength={6}
              value={sPin}
              onChange={(e) => setSPin(e.target.value)}
              placeholder="PIN kod"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <NumberInput
              required
              min={0}
              value={sBaseSalary}
              onValueChange={setSBaseSalary}
              placeholder="Oylik (so‘m)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <NumberInput
              required
              min={0}
              max={100}
              value={sCommPct}
              onValueChange={setSCommPct}
              placeholder="KPI %"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddStaff(false)}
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
