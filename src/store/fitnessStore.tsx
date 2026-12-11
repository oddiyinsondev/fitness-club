import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createSeedDatabase } from '../data/seedData';
import type {
  Announcement,
  AttendanceRecord,
  AuditLog,
  Customer,
  CustomerAccountStatus,
  Expense,
  FitnessDatabase,
  InventoryMovementType,
  Membership,
  MembershipPlan,
  NotificationLog,
  NotificationTrigger,
  Payment,
  PaymentMethod,
  PayrollRecord,
  Product,
  PromoCode,
  PromoWinner,
  Sale,
  SaleItem,
  StaffUser,
  SupportTicket,
  Trainer,
  TrainerReview,
  TrainingSession,
} from '../types/fitness';
import {
  calculateStaffPayrollForMonth,
  daysBetween,
  formatCurrency,
  getCustomerStoreDebt,
  getLatestMembership,
  getProductEffectiveStatus,
  isMembershipCurrentlyValid,
  parseLocalDate,
  toLocalDateKey,
} from '../utils/analytics';
import { hasPermission } from '../utils/rbac';
import { verifyQrToken } from '../utils/qrSecurity';
import { getConfiguredBotToken, sendTelegramBotMessage } from '../utils/telegram';

const DB_STORAGE_KEY = 'fitness_club_os_db_v6';
const USER_STORAGE_KEY = 'fitness_club_os_user_v1';
const THEME_STORAGE_KEY = 'fitness_club_os_theme_v1';
const MINI_CUSTOMER_KEY = 'fitness_club_os_mini_customer_v1';
const SYNC_CHANNEL = 'fitness_club_os_sync';

export interface QrCheckInInspection {
  ok: boolean;
  customer?: Customer;
  membership?: Membership;
  plan?: MembershipPlan;
  tokenNonce?: string;
  canApprove: boolean;
  warnings: string[];
  blockingReason?: string;
}

interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface FitnessContextValue {
  db: FitnessDatabase;
  currentUser: StaffUser;
  theme: 'dark' | 'light';
  miniAppCustomerId: string;
  toggleTheme: () => void;
  setMiniAppCustomerId: (id: string) => void;
  switchUserById: (staffId: string) => void;
  loginWithPin: (staffId: string, pin: string) => ActionResult<StaffUser>;

  addCustomer: (input: {
    fullName: string;
    phone: string;
    telegramId: string;
    telegramUsername?: string;
    birthday?: string;
    assignedTrainerId?: string;
    notes?: string;
  }) => ActionResult<Customer>;
  updateCustomer: (id: string, patch: Partial<Customer>) => ActionResult;
  setCustomerAccountStatus: (id: string, status: CustomerAccountStatus) => ActionResult;
  addMembershipPlan: (plan: Omit<MembershipPlan, 'id'>) => ActionResult<MembershipPlan>;
  updateMembershipPlan: (id: string, patch: Partial<MembershipPlan>) => ActionResult;
  deleteMembershipPlan: (id: string) => ActionResult;
  activateOrRenewMembership: (input: {
    customerId: string;
    planId: string;
    amountPaid: number;
    method: PaymentMethod;
    promoCode?: string;
    note?: string;
  }) => Promise<ActionResult<Membership>>;
  extendMembership: (membershipId: string, extraDays: number) => ActionResult;
  freezeMembership: (membershipId: string, freezeDays: number) => ActionResult;
  unfreezeMembership: (membershipId: string) => ActionResult;
  settleMembershipBalance: (
    membershipId: string,
    amount: number,
    method: PaymentMethod
  ) => Promise<ActionResult>;

  inspectQrTokenForStaff: (rawToken: string) => QrCheckInInspection;
  commitAttendanceDecision: (input: {
    customerId: string;
    membershipId?: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string;
    tokenNonce?: string;
    checkInMethod: 'qr' | 'manual';
  }) => ActionResult<AttendanceRecord>;

  addProduct: (input: Omit<Product, 'id' | 'status'>) => ActionResult<Product>;
  updateProduct: (id: string, patch: Partial<Product>) => ActionResult;
  recordInventoryMovement: (input: {
    productId: string;
    type: InventoryMovementType;
    quantity: number;
    reason: string;
  }) => ActionResult;
  processPosSale: (input: {
    customerId?: string;
    items: { productId: string; quantity: number }[];
    discountPercent: number;
    paymentMethod: PaymentMethod;
  }) => ActionResult<Sale>;
  settleStoreDebt: (
    saleId: string,
    method: Exclude<PaymentMethod, 'debt'>
  ) => Promise<ActionResult>;

  addTrainer: (input: Omit<Trainer, 'id'>) => ActionResult<Trainer>;
  removeTrainer: (trainerId: string) => ActionResult;
  scheduleTrainingSession: (input: {
    trainerId: string;
    customerId: string;
    date: string;
    timeSlot: string;
    notes?: string;
  }) => ActionResult<TrainingSession>;
  updateSessionStatus: (sessionId: string, status: TrainingSession['status']) => ActionResult;
  submitTrainerReview: (input: {
    trainerId: string;
    customerId: string;
    sessionId: string;
    rating: number;
    comment: string;
  }) => ActionResult<TrainerReview>;

  addExpense: (input: Omit<Expense, 'id' | 'recordedByStaffId'>) => ActionResult<Expense>;

  addStaffUser: (input: Omit<StaffUser, 'id' | 'lastLogin'>) => ActionResult<StaffUser>;
  updateStaffUser: (id: string, patch: Partial<StaffUser>) => ActionResult;
  payStaffSalary: (input: {
    staffId: string;
    month: string;
    manualBonus: number;
    deductions: number;
    note?: string;
  }) => ActionResult<PayrollRecord>;
  runScheduledNotifications: () => Promise<{ sentCount: number; skippedDuplicates: number }>;
  sendPromotionalCampaign: (input: {
    title: string;
    message: string;
    audience: 'all' | 'active' | 'expired' | 'inactive';
  }) => Promise<{ count: number }>;
  addAnnouncement: (input: Omit<Announcement, 'id' | 'createdAt'>) => ActionResult;
  addPromoCode: (input: Omit<PromoCode, 'id' | 'usageCount'>) => ActionResult<PromoCode>;
  togglePromoCode: (id: string) => ActionResult;
  deletePromoCode: (id: string) => ActionResult;
  awardPromoWinner: (input: {
    customerId: string;
    promoTitle: string;
    rewardLabel: string;
    bonusDays: number;
  }) => Promise<ActionResult<PromoWinner>>;
  submitSupportTicket: (input: {
    customerId: string;
    subject: string;
    message: string;
  }) => ActionResult<SupportTicket>;
  resolveSupportTicket: (ticketId: string, reply: string) => ActionResult;

  updateActivityRules: (rules: FitnessDatabase['activityRules']) => void;
  updateTelegramConfig: (cfg: FitnessDatabase['telegramConfig']) => void;
  resetDemoDatabase: () => void;
  switchToProductionBlankSlate: () => void;
}

const FitnessContext = createContext<FitnessContextValue | null>(null);

function loadInitialDb(): FitnessDatabase {
  if (typeof window === 'undefined') return createSeedDatabase();
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FitnessDatabase;
      if (parsed && Array.isArray(parsed.customers) && Array.isArray(parsed.staff)) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  const seeded = createSeedDatabase();
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;
}

export const FitnessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<FitnessDatabase>(loadInitialDb);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    return (localStorage.getItem(THEME_STORAGE_KEY) as 'dark' | 'light') || 'dark';
  });
  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'STF-01';
    return localStorage.getItem(USER_STORAGE_KEY) || 'STF-01';
  });
  const [miniAppCustomerId, setMiniAppCustomerIdState] = useState<string>(() => {
    if (typeof window === 'undefined') return 'FC-1001';
    return localStorage.getItem(MINI_CUSTOMER_KEY) || 'FC-1001';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const commitDb = useCallback((updater: (prev: FitnessDatabase) => FitnessDatabase) => {
    setDb((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(next));
        const ch = new BroadcastChannel(SYNC_CHANNEL);
        ch.postMessage({ type: 'DB_UPDATED', payload: next });
        ch.close();
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.onmessage = (ev) => {
        if (ev.data?.type === 'DB_UPDATED' && ev.data?.payload) {
          setDb(ev.data.payload as FitnessDatabase);
        }
      };
    } catch {
      // ignore
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY && e.newValue) {
        try {
          setDb(JSON.parse(e.newValue) as FitnessDatabase);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      ch?.close();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const currentUser = useMemo(() => {
    return db.staff.find((s) => s.id === currentUserId) ?? db.staff[0];
  }, [db.staff, currentUserId]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const setMiniAppCustomerId = useCallback((id: string) => {
    setMiniAppCustomerIdState(id);
    localStorage.setItem(MINI_CUSTOMER_KEY, id);
  }, []);

  const switchUserById = useCallback((staffId: string) => {
    setCurrentUserId(staffId);
    localStorage.setItem(USER_STORAGE_KEY, staffId);
  }, []);

  const loginWithPin = useCallback(
    (staffId: string, pin: string): ActionResult<StaffUser> => {
      const target = db.staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, error: 'Xodim topilmadi.' };
      if (target.status === 'suspended') {
        return { ok: false, error: 'Bu xodim akkaunti vaqtincha to‘xtatilgan.' };
      }
      if (target.pinCode !== pin.trim()) {
        return { ok: false, error: 'Noto‘g‘ri PIN kod kiritildi.' };
      }
      setCurrentUserId(target.id);
      localStorage.setItem(USER_STORAGE_KEY, target.id);
      commitDb((prev) => ({
        ...prev,
        staff: prev.staff.map((s) =>
          s.id === target.id ? { ...s, lastLogin: new Date().toISOString() } : s
        ),
        auditLogs: [
          {
            id: makeId('AUD'),
            actorId: target.id,
            actorName: target.fullName,
            actorRole: target.role,
            action: 'STAFF_LOGIN',
            targetType: 'StaffUser',
            targetId: target.id,
            details: `${target.fullName} (${target.role}) tizimga kirdi.`,
            timestamp: new Date().toISOString(),
            severity: 'info',
          },
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, data: target };
    },
    [db.staff, commitDb]
  );

  const appendAudit = useCallback(
    (
      prev: FitnessDatabase,
      action: string,
      targetType: string,
      targetId: string,
      details: string,
      severity: AuditLog['severity'] = 'info'
    ): AuditLog[] => {
      const entry: AuditLog = {
        id: makeId('AUD'),
        actorId: currentUser.id,
        actorName: currentUser.fullName,
        actorRole: currentUser.role,
        action,
        targetType,
        targetId,
        details,
        timestamp: new Date().toISOString(),
        severity,
      };
      return [entry, ...prev.auditLogs];
    },
    [currentUser]
  );

  const dispatchNotification = useCallback(
    async (
      input: {
        customerId?: string;
        recipientLabel: string;
        telegramChatId?: string;
        trigger: NotificationTrigger;
        message: string;
        dedupKey: string;
      },
      currentDb: FitnessDatabase
    ): Promise<NotificationLog | null> => {
      if (currentDb.notifications.some((n) => n.dedupKey === input.dedupKey)) {
        return null;
      }

      let status: NotificationLog['status'] = 'simulated';
      let errorDetail: string | undefined;

      const token = getConfiguredBotToken();
      if (
        currentDb.telegramConfig.liveApiEnabled &&
        token &&
        input.telegramChatId &&
        /^-?\d+$/.test(input.telegramChatId.trim())
      ) {
        const res = await sendTelegramBotMessage(input.telegramChatId, input.message);
        if (res.ok) {
          status = 'sent';
        } else {
          status = 'simulated';
          errorDetail = `Telegram zaxira rejimi (${res.error})`;
        }
      }

      return {
        id: makeId('NTF'),
        customerId: input.customerId,
        recipientLabel: input.recipientLabel,
        telegramChatId: input.telegramChatId,
        trigger: input.trigger,
        message: input.message,
        channel: 'telegram_bot',
        status,
        dedupKey: input.dedupKey,
        timestamp: new Date().toISOString(),
        errorDetail,
      };
    },
    []
  );

  const addCustomer: FitnessContextValue['addCustomer'] = useCallback(
    (input) => {
      if (!input.fullName.trim() || !input.phone.trim()) {
        return { ok: false, error: 'Ism-sharif va telefon raqami majburiy.' };
      }
      const nextNum =
        db.customers.reduce((max, c) => {
          const n = parseInt(c.id.replace(/\D/g, ''), 10);
          return Number.isNaN(n) ? max : Math.max(max, n);
        }, 1000) + 1;

      const newCustomer: Customer = {
        id: `FC-${nextNum}`,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        telegramId: input.telegramId.trim() || String(510000000 + nextNum),
        telegramUsername: input.telegramUsername?.trim(),
        birthday: input.birthday,
        avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(
          input.fullName.trim()
        )}`,
        registrationDate: new Date().toISOString(),
        assignedTrainerId: input.assignedTrainerId || undefined,
        accountStatus: 'active',
        notes: input.notes?.trim(),
        hasPurchasedMembership: false,
      };

      commitDb((prev) => ({
        ...prev,
        customers: [newCustomer, ...prev.customers],
        auditLogs: appendAudit(
          prev,
          'CUSTOMER_CREATED',
          'Customer',
          newCustomer.id,
          `Yangi mijoz ro‘yxatga olindi: ${newCustomer.fullName} (${newCustomer.id}).`
        ),
      }));
      return { ok: true, data: newCustomer };
    },
    [db.customers, commitDb, appendAudit]
  );

  const updateCustomer: FitnessContextValue['updateCustomer'] = useCallback(
    (id, patch) => {
      commitDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        auditLogs: appendAudit(
          prev,
          'CUSTOMER_UPDATED',
          'Customer',
          id,
          `${id} mijoz ma’lumotlari yangilandi.`
        ),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const setCustomerAccountStatus: FitnessContextValue['setCustomerAccountStatus'] = useCallback(
    (id, status) => {
      if (!hasPermission(currentUser.role, 'manage_customers')) {
        return { ok: false, error: 'Sizning rolingizda mijoz holatini o‘zgartirish huquqi yo‘q.' };
      }
      commitDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === id ? { ...c, accountStatus: status } : c)),
        auditLogs: appendAudit(
          prev,
          `CUSTOMER_${status.toUpperCase()}`,
          'Customer',
          id,
          `${id} mijoz akkaunt holati o‘zgartirildi: ${status}.`,
          status === 'blocked' ? 'warning' : 'info'
        ),
      }));
      return { ok: true };
    },
    [currentUser.role, commitDb, appendAudit]
  );

  const addMembershipPlan: FitnessContextValue['addMembershipPlan'] = useCallback(
    (plan) => {
      const created: MembershipPlan = { ...plan, id: makeId('PLN') };
      commitDb((prev) => ({
        ...prev,
        plans: [...prev.plans, created],
        auditLogs: appendAudit(
          prev,
          'PLAN_CREATED',
          'MembershipPlan',
          created.id,
          `Yangi tarif yaratildi: "${created.name}" (${formatCurrency(created.price)}).`
        ),
      }));
      return { ok: true, data: created };
    },
    [commitDb, appendAudit]
  );

  const updateMembershipPlan: FitnessContextValue['updateMembershipPlan'] = useCallback(
    (id, patch) => {
      commitDb((prev) => ({
        ...prev,
        plans: prev.plans.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        auditLogs: appendAudit(prev, 'PLAN_UPDATED', 'MembershipPlan', id, `${id} tarifi yangilandi.`),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const deleteMembershipPlan: FitnessContextValue['deleteMembershipPlan'] = useCallback(
    (id) => {
      commitDb((prev) => ({
        ...prev,
        plans: prev.plans.filter((p) => p.id !== id),
        auditLogs: appendAudit(
          prev,
          'PLAN_DELETED',
          'MembershipPlan',
          id,
          `${id} tarifi o‘chirildi.`,
          'warning'
        ),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const activateOrRenewMembership: FitnessContextValue['activateOrRenewMembership'] = useCallback(
    async ({ customerId, planId, amountPaid, method, promoCode, note }) => {
      const customer = db.customers.find((c) => c.id === customerId);
      const plan = db.plans.find((p) => p.id === planId);
      if (!customer || !plan) return { ok: false, error: 'Mijoz yoki tarif topilmadi.' };
      const { totalDebt } = getCustomerStoreDebt(customerId, db.sales);
      if (totalDebt > 0) {
        return {
          ok: false,
          error: `Mijozda do‘kondan ${formatCurrency(
            totalDebt
          )} qarz mavjud! Oylik/yangi abonement to‘lashdan oldin do‘kon qarzini to‘lash shart.`,
        };
      }

      const matchedPromo = promoCode
        ? db.promoCodes.find(
            (pc) => pc.isActive && pc.code.toUpperCase() === promoCode.trim().toUpperCase()
          )
        : undefined;
      const effectiveTotal = matchedPromo
        ? Math.round(plan.price * (1 - matchedPromo.discountPercent / 100))
        : plan.price;

      if (amountPaid < 0 || amountPaid > effectiveTotal) {
        return {
          ok: false,
          error: `To‘lov summasi 0 dan ${formatCurrency(effectiveTotal)} gacha bo‘lishi kerak.`,
        };
      }

      const start = new Date();
      const end = new Date();
      end.setDate(end.getDate() + plan.durationDays);

      const paymentStatus: Membership['paymentStatus'] =
        amountPaid >= effectiveTotal ? 'paid' : amountPaid > 0 ? 'partial' : 'unpaid';

      const newMembership: Membership = {
        id: makeId('MEM'),
        customerId,
        planId,
        startDate: toLocalDateKey(start),
        endDate: toLocalDateKey(end),
        freezeDaysUsed: 0,
        status: 'active',
        paymentStatus,
        amountPaid,
        totalAmount: effectiveTotal,
        remainingVisits: plan.visitsLimit,
        createdAt: new Date().toISOString(),
      };

      const newPayment: Payment | null =
        amountPaid > 0
          ? {
              id: makeId('PAY'),
              customerId,
              membershipId: newMembership.id,
              amount: amountPaid,
              method,
              category: 'membership',
              status: 'completed',
              timestamp: new Date().toISOString(),
              recordedByStaffId: currentUser.id,
              note:
                note ||
                `${plan.name} faollashtirildi${
                  matchedPromo ? ` (${matchedPromo.code} -${matchedPromo.discountPercent}%)` : ''
                }`,
            }
          : null;

      const isRenewal = customer.hasPurchasedMembership;
      const notif = await dispatchNotification(
        {
          customerId,
          recipientLabel: `${customer.fullName} (${customer.telegramUsername || customer.telegramId})`,
          telegramChatId: customer.telegramId,
          trigger: isRenewal ? 'membership_renewal' : 'payment_success',
          message: `✅ <b>KHANFIT</b>\nSalom, ${customer.fullName}! <b>${plan.name}</b> abonementingiz <b>${newMembership.endDate}</b> gacha faol. To‘landi: ${formatCurrency(amountPaid)}.`,
          dedupKey: `mem:${newMembership.id}`,
        },
        db
      );

      commitDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, hasPurchasedMembership: true } : c
        ),
        promoCodes: matchedPromo
          ? prev.promoCodes.map((pc) =>
              pc.id === matchedPromo.id ? { ...pc, usageCount: pc.usageCount + 1 } : pc
            )
          : prev.promoCodes,
        memberships: [
          newMembership,
          ...prev.memberships.map((m) =>
            m.customerId === customerId && (m.status === 'active' || m.status === 'frozen')
              ? { ...m, status: 'cancelled' as const }
              : m
          ),
        ],
        payments: newPayment ? [newPayment, ...prev.payments] : prev.payments,
        notifications: notif ? [notif, ...prev.notifications] : prev.notifications,
        auditLogs: appendAudit(
          prev,
          isRenewal ? 'MEMBERSHIP_RENEWED' : 'MEMBERSHIP_ACTIVATED',
          'Membership',
          newMembership.id,
          `${customer.fullName} uchun ${plan.name} faollashtirildi (${formatCurrency(amountPaid)}).`
        ),
      }));

      return { ok: true, data: newMembership };
    },
    [db, currentUser.id, dispatchNotification, commitDb, appendAudit]
  );

  const extendMembership: FitnessContextValue['extendMembership'] = useCallback(
    (membershipId, extraDays) => {
      if (extraDays <= 0) return { ok: false, error: 'Kunlar soni musbat bo‘lishi kerak.' };
      const target = db.memberships.find((m) => m.id === membershipId);
      if (!target) return { ok: false, error: 'Abonement topilmadi.' };
      const newEnd = parseLocalDate(target.endDate);
      newEnd.setDate(newEnd.getDate() + extraDays);
      commitDb((prev) => ({
        ...prev,
        memberships: prev.memberships.map((m) =>
          m.id === membershipId
            ? { ...m, endDate: toLocalDateKey(newEnd), status: 'active' }
            : m
        ),
        auditLogs: appendAudit(
          prev,
          'MEMBERSHIP_EXTENDED',
          'Membership',
          membershipId,
          `${membershipId} abonementi ${extraDays} kunga uzaytirildi.`
        ),
      }));
      return { ok: true };
    },
    [db.memberships, commitDb, appendAudit]
  );

  const freezeMembership: FitnessContextValue['freezeMembership'] = useCallback(
    (membershipId, freezeDays) => {
      if (freezeDays <= 0) return { ok: false, error: 'Muzlatish kunlari musbat bo‘lishi kerak.' };
      const target = db.memberships.find((m) => m.id === membershipId);
      if (!target || target.status !== 'active') {
        return { ok: false, error: 'Faqat faol abonementni muzlatish mumkin.' };
      }
      const frozenUntil = new Date();
      frozenUntil.setDate(frozenUntil.getDate() + freezeDays);
      const newEnd = parseLocalDate(target.endDate);
      newEnd.setDate(newEnd.getDate() + freezeDays);
      commitDb((prev) => ({
        ...prev,
        memberships: prev.memberships.map((m) =>
          m.id === membershipId
            ? {
                ...m,
                status: 'frozen',
                freezeDaysUsed: m.freezeDaysUsed + freezeDays,
                frozenUntil: toLocalDateKey(frozenUntil),
                endDate: toLocalDateKey(newEnd),
              }
            : m
        ),
        auditLogs: appendAudit(
          prev,
          'MEMBERSHIP_FROZEN',
          'Membership',
          membershipId,
          `${membershipId} abonementi ${freezeDays} kunga muzlatildi.`,
          'warning'
        ),
      }));
      return { ok: true };
    },
    [db.memberships, commitDb, appendAudit]
  );

  const unfreezeMembership: FitnessContextValue['unfreezeMembership'] = useCallback(
    (membershipId) => {
      commitDb((prev) => ({
        ...prev,
        memberships: prev.memberships.map((m) =>
          m.id === membershipId ? { ...m, status: 'active', frozenUntil: undefined } : m
        ),
        auditLogs: appendAudit(
          prev,
          'MEMBERSHIP_UNFROZEN',
          'Membership',
          membershipId,
          `${membershipId} abonementi muzdan chiqarildi.`
        ),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const settleMembershipBalance: FitnessContextValue['settleMembershipBalance'] = useCallback(
    async (membershipId, amount, method) => {
      const target = db.memberships.find((m) => m.id === membershipId);
      if (!target) return { ok: false, error: 'Abonement topilmadi.' };
      if (target.status === 'cancelled') {
        return { ok: false, error: 'Bekor qilingan abonement uchun to‘lov qabul qilinmaydi.' };
      }
      const remaining = target.totalAmount - target.amountPaid;
      if (amount <= 0 || amount > remaining) {
        return {
          ok: false,
          error: `To‘lov summasi ${formatCurrency(remaining)} dan oshmasligi kerak.`,
        };
      }
      const newPaid = target.amountPaid + amount;
      const newStatus: Membership['paymentStatus'] =
        newPaid >= target.totalAmount ? 'paid' : 'partial';
      const customer = db.customers.find((c) => c.id === target.customerId);

      const payment: Payment = {
        id: makeId('PAY'),
        customerId: target.customerId,
        membershipId,
        amount,
        method,
        category: 'membership',
        status: 'completed',
        timestamp: new Date().toISOString(),
        recordedByStaffId: currentUser.id,
        note: 'Qarzdorlik qoldig‘ini yopish',
      };

      const notif = customer
        ? await dispatchNotification(
            {
              customerId: customer.id,
              recipientLabel: customer.fullName,
              telegramChatId: customer.telegramId,
              trigger: 'payment_success',
              message: `💳 To‘lov qabul qilindi: ${formatCurrency(amount)}. Abonement to‘lovi to‘liq yopildi.`,
              dedupKey: `pay:${payment.id}`,
            },
            db
          )
        : null;

      commitDb((prev) => ({
        ...prev,
        memberships: prev.memberships.map((m) =>
          m.id === membershipId ? { ...m, amountPaid: newPaid, paymentStatus: newStatus } : m
        ),
        payments: [payment, ...prev.payments],
        notifications: notif ? [notif, ...prev.notifications] : prev.notifications,
        auditLogs: appendAudit(
          prev,
          'BALANCE_SETTLED',
          'Membership',
          membershipId,
          `${membershipId} uchun ${formatCurrency(amount)} qarz undirildi.`
        ),
      }));
      return { ok: true };
    },
    [db, currentUser.id, dispatchNotification, commitDb, appendAudit]
  );

  const inspectQrTokenForStaff: FitnessContextValue['inspectQrTokenForStaff'] = useCallback(
    (rawToken) => {
      const validation = verifyQrToken(rawToken, db.usedQrNonces);
      if (!validation.valid) {
        return {
          ok: false,
          canApprove: false,
          warnings: [],
          blockingReason: validation.reason,
        };
      }
      const customer = db.customers.find((c) => c.id === validation.payload.cid);
      if (!customer) {
        return {
          ok: false,
          canApprove: false,
          warnings: [],
          blockingReason: 'Mijoz bazadan topilmadi.',
        };
      }
      const membership = getLatestMembership(customer.id, db.memberships);
      const plan = membership ? db.plans.find((p) => p.id === membership.planId) : undefined;
      const warnings: string[] = [];
      let blockingReason: string | undefined;

      if (customer.accountStatus !== 'active') {
        blockingReason = `Mijoz akkaunti holati: ${customer.accountStatus.toUpperCase()}.`;
      } else if (!membership) {
        blockingReason = 'Mijozda faol abonement mavjud emas.';
      } else if (membership.status === 'frozen') {
        blockingReason = `Abonement ${membership.frozenUntil || 'noma’lum sanagacha'} MUZLATILGAN.`;
      } else if (!isMembershipCurrentlyValid(membership)) {
        blockingReason = `Abonement muddati ${membership.endDate} sanasida tugagan.`;
      }

      if (membership && membership.paymentStatus === 'unpaid') {
        blockingReason = blockingReason ?? 'Abonement to‘lovi AMALGA OSHIRILMAGAN (UNPAID).';
      } else if (membership && membership.paymentStatus === 'partial') {
        warnings.push(
          `Qisman to‘lov: ${formatCurrency(membership.totalAmount - membership.amountPaid)} qarz mavjud.`
        );
      }

      const lastApproved = db.attendance
        .filter((a) => a.customerId === customer.id && a.decision === 'approved')
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

      if (lastApproved) {
        const minsAgo =
          (Date.now() - new Date(lastApproved.timestamp).getTime()) / (1000 * 60);
        if (minsAgo < db.activityRules.checkInCooldownMinutes) {
          blockingReason =
            blockingReason ??
            `Takroriy kirish bloklandi: mijoz ${Math.round(minsAgo)} daqiqa oldin kirgan (cheklov: ${db.activityRules.checkInCooldownMinutes} daq).`;
        }
      }

      return {
        ok: true,
        customer,
        membership,
        plan,
        tokenNonce: validation.payload.nonce,
        canApprove: !blockingReason,
        warnings,
        blockingReason,
      };
    },
    [db]
  );

  const commitAttendanceDecision: FitnessContextValue['commitAttendanceDecision'] = useCallback(
    ({ customerId, membershipId, decision, rejectionReason, tokenNonce, checkInMethod }) => {
      if (!hasPermission(currentUser.role, 'scan_qr_checkin')) {
        return { ok: false, error: 'Sizning rolingizda kirish tasdiqlash huquqi yo‘q.' };
      }
      const record: AttendanceRecord = {
        id: makeId('ATT'),
        customerId,
        membershipId,
        timestamp: new Date().toISOString(),
        scannedByStaffId: currentUser.id,
        decision,
        rejectionReason,
        tokenNonce,
        checkInMethod,
      };

      commitDb((prev) => {
        const customer = prev.customers.find((c) => c.id === customerId);
        const shouldNotifyCheckIn =
          decision === 'approved' && prev.activityRules.sendCheckInNotification && customer;

        const checkInNotif: NotificationLog[] = shouldNotifyCheckIn
          ? [
              {
                id: makeId('NTF'),
                customerId,
                recipientLabel: `${customer.fullName} (${customer.telegramUsername || customer.telegramId})`,
                telegramChatId: customer.telegramId,
                trigger: 'checkin_confirmed',
                message: `🏋️ Hurmatli ${customer.fullName}, zalga tashrifingiz qayd etildi! Yaxshi mashg‘ulot tilaymiz!`,
                channel: 'telegram_bot',
                status: 'simulated',
                dedupKey: `checkin:${record.id}`,
                timestamp: record.timestamp,
              },
            ]
          : [];

        if (
          shouldNotifyCheckIn &&
          prev.telegramConfig.liveApiEnabled &&
          getConfiguredBotToken() &&
          /^-?\d+$/.test(customer.telegramId.trim())
        ) {
          void sendTelegramBotMessage(
            customer.telegramId,
            `🏋️ Hurmatli ${customer.fullName}, zalga tashrifingiz qayd etildi! Yaxshi mashg‘ulot tilaymiz!`
          );
        }

        return {
          ...prev,
          attendance: [record, ...prev.attendance],
          usedQrNonces: tokenNonce
            ? [tokenNonce, ...prev.usedQrNonces.slice(0, 499)]
            : prev.usedQrNonces,
          memberships:
            decision === 'approved' && membershipId
              ? prev.memberships.map((m) =>
                  m.id === membershipId && m.remainingVisits !== null
                    ? { ...m, remainingVisits: Math.max(0, m.remainingVisits - 1) }
                    : m
                )
              : prev.memberships,
          notifications: [...checkInNotif, ...prev.notifications],
          auditLogs: appendAudit(
            prev,
            decision === 'approved' ? 'CHECKIN_APPROVED' : 'CHECKIN_REJECTED',
            'Customer',
            customerId,
            `${customerId} kirishi ${decision === 'approved' ? 'TASDIQLANDI' : 'RAD ETILDI'} (${checkInMethod.toUpperCase()})${
              rejectionReason ? ` — ${rejectionReason}` : ''
            }.`,
            decision === 'rejected' ? 'warning' : 'info'
          ),
        };
      });
      return { ok: true, data: record };
    },
    [currentUser, commitDb, appendAudit]
  );

  const addProduct: FitnessContextValue['addProduct'] = useCallback(
    (input) => {
      if (!hasPermission(currentUser.role, 'manage_inventory')) {
        return { ok: false, error: 'Ombor huquqi mavjud emas.' };
      }
      const base: Product = { ...input, id: makeId('PRD'), status: 'active' };
      base.status = getProductEffectiveStatus(base);
      commitDb((prev) => ({
        ...prev,
        products: [base, ...prev.products],
        inventoryMovements: [
          {
            id: makeId('MOV'),
            productId: base.id,
            type: 'entry',
            quantityDelta: base.stockQuantity,
            previousStock: 0,
            newStock: base.stockQuantity,
            unitCost: base.purchasePrice,
            reason: 'Boshlang‘ich SKU kiritish',
            staffId: currentUser.id,
            timestamp: new Date().toISOString(),
          },
          ...prev.inventoryMovements,
        ],
        auditLogs: appendAudit(
          prev,
          'PRODUCT_CREATED',
          'Product',
          base.id,
          `Yangi mahsulot qo‘shildi: ${base.name} (${base.sku}), qoldiq: ${base.stockQuantity}.`
        ),
      }));
      return { ok: true, data: base };
    },
    [currentUser, commitDb, appendAudit]
  );

  const updateProduct: FitnessContextValue['updateProduct'] = useCallback(
    (id, patch) => {
      commitDb((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const next = { ...p, ...patch };
          return { ...next, status: getProductEffectiveStatus(next) };
        }),
        auditLogs: appendAudit(prev, 'PRODUCT_UPDATED', 'Product', id, `${id} mahsulot yangilandi.`),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const recordInventoryMovement: FitnessContextValue['recordInventoryMovement'] = useCallback(
    ({ productId, type, quantity, reason }) => {
      if (!hasPermission(currentUser.role, 'manage_inventory')) {
        return { ok: false, error: 'Ombor huquqi mavjud emas.' };
      }
      const product = db.products.find((p) => p.id === productId);
      if (!product) return { ok: false, error: 'Mahsulot topilmadi.' };
      if (quantity <= 0) return { ok: false, error: 'Miqdor musbat bo‘lishi kerak.' };

      const isInbound = type === 'entry' || type === 'return';
      const delta = isInbound ? quantity : -quantity;
      const newStock = product.stockQuantity + delta;
      if (newStock < 0) {
        return { ok: false, error: `Omborda yetarli qoldiq yo‘q (mavjud: ${product.stockQuantity}).` };
      }

      const updated: Product = { ...product, stockQuantity: newStock };
      updated.status = getProductEffectiveStatus(updated);

      commitDb((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? updated : p)),
        inventoryMovements: [
          {
            id: makeId('MOV'),
            productId,
            type,
            quantityDelta: delta,
            previousStock: product.stockQuantity,
            newStock,
            unitCost: product.purchasePrice,
            reason: reason.trim() || `${type} harakati`,
            staffId: currentUser.id,
            timestamp: new Date().toISOString(),
          },
          ...prev.inventoryMovements,
        ],
        auditLogs: appendAudit(
          prev,
          `INVENTORY_${type.toUpperCase()}`,
          'Product',
          productId,
          `${product.name}: ${delta > 0 ? '+' : ''}${delta} (${product.stockQuantity} → ${newStock}). Sabab: ${reason}`
        ),
      }));
      return { ok: true };
    },
    [currentUser, db.products, commitDb, appendAudit]
  );

  const processPosSale: FitnessContextValue['processPosSale'] = useCallback(
    ({ customerId, items, discountPercent, paymentMethod }) => {
      if (!hasPermission(currentUser.role, 'operate_pos')) {
        return { ok: false, error: 'POS kassa huquqi mavjud emas.' };
      }
      if (items.length === 0) return { ok: false, error: 'Savat bo‘sh.' };
      if (paymentMethod === 'debt' && !customerId) {
        return {
          ok: false,
          error: 'Qarzga (nasiya) sotuv qilish uchun ro‘yxatdagi mijozni tanlash shart.',
        };
      }
      if (discountPercent < 0 || discountPercent > currentUser.maxDiscountPercent) {
        return {
          ok: false,
          error: `Chegirma sizning rolingiz limitidan oshdi (maksimal ${currentUser.maxDiscountPercent}%).`,
        };
      }

      const saleItems: SaleItem[] = [];
      for (const req of items) {
        const prod = db.products.find((p) => p.id === req.productId);
        if (!prod) return { ok: false, error: 'Savatdagi mahsulot topilmadi.' };
        if (req.quantity <= 0 || req.quantity > prod.stockQuantity) {
          return {
            ok: false,
            error: `${prod.name} uchun omborda yetarli qoldiq yo‘q (mavjud: ${prod.stockQuantity}).`,
          };
        }
        saleItems.push({
          productId: prod.id,
          productName: prod.name,
          quantity: req.quantity,
          unitPrice: prod.sellingPrice,
          unitCost: prod.purchasePrice,
          lineTotal: Math.round(prod.sellingPrice * req.quantity),
        });
      }

      const subtotal = saleItems.reduce((s, i) => s + i.lineTotal, 0);
      const discountAmount = Math.round((subtotal * discountPercent) / 100);
      const totalAmount = Math.max(0, subtotal - discountAmount);
      const totalCost = saleItems.reduce((s, i) => s + i.unitCost * i.quantity, 0);
      const profitAmount = totalAmount - totalCost;
      const maxReceipt = db.sales.reduce((max, s) => {
        const n = parseInt(s.receiptNumber.replace(/\D/g, ''), 10);
        return Number.isNaN(n) ? max : Math.max(max, n);
      }, 5000);
      const receiptNumber = `POS-${maxReceipt + 1}`;

      const isDebtSale = paymentMethod === 'debt';
      const sale: Sale = {
        id: makeId('SAL'),
        receiptNumber,
        customerId: customerId || undefined,
        items: saleItems,
        subtotal,
        discountPercent,
        discountAmount,
        totalAmount,
        paidAmount: isDebtSale ? 0 : totalAmount,
        debtAmount: isDebtSale ? totalAmount : 0,
        paymentStatus: isDebtSale ? 'debt' : 'paid',
        profitAmount,
        paymentMethod,
        staffId: currentUser.id,
        timestamp: new Date().toISOString(),
        status: 'completed',
      };

      const payment: Payment | null = isDebtSale
        ? null
        : {
            id: makeId('PAY'),
            customerId: customerId || undefined,
            saleId: sale.id,
            amount: totalAmount,
            method: paymentMethod,
            category: 'product_sale',
            status: 'completed',
            timestamp: sale.timestamp,
            recordedByStaffId: currentUser.id,
            note: `POS Chek #${receiptNumber}`,
          };

      commitDb((prev) => {
        const movements = [...prev.inventoryMovements];
        const lowStockNotifs: NotificationLog[] = [];

        const nextProducts = prev.products.map((p) => {
          const item = saleItems.find((i) => i.productId === p.id);
          if (!item) return p;
          const prevStock = p.stockQuantity;
          const newStock = prevStock - item.quantity;
          const updated: Product = { ...p, stockQuantity: newStock };
          updated.status = getProductEffectiveStatus(updated);

          movements.unshift({
            id: makeId('MOV'),
            productId: p.id,
            type: 'sale',
            quantityDelta: -item.quantity,
            previousStock: prevStock,
            newStock,
            unitCost: p.purchasePrice,
            reason: `POS Sotuv #${receiptNumber}`,
            staffId: currentUser.id,
            timestamp: sale.timestamp,
          });

          if (newStock <= p.minStockLevel) {
            const dedup = `low_stock:${p.id}:${toLocalDateKey(new Date())}`;
            if (!prev.notifications.some((n) => n.dedupKey === dedup)) {
              lowStockNotifs.push({
                id: makeId('NTF'),
                recipientLabel: 'Ombor mudiri ogohlantirishi',
                trigger: 'low_stock',
                message: `⚠️ Kam qoldiq: ${p.name} (${p.sku}) — omborda ${newStock} dona qoldi (min ${p.minStockLevel}).`,
                channel: 'in_app',
                status: 'sent',
                dedupKey: dedup,
                timestamp: sale.timestamp,
              });
            }
          }
          return updated;
        });

        return {
          ...prev,
          products: nextProducts,
          inventoryMovements: movements,
          sales: [sale, ...prev.sales],
          payments: payment ? [payment, ...prev.payments] : prev.payments,
          notifications: [...lowStockNotifs, ...prev.notifications],
          auditLogs: appendAudit(
            prev,
            isDebtSale ? 'POS_SALE_DEBT' : 'POS_SALE_COMPLETED',
            'Sale',
            sale.id,
            `Chek #${receiptNumber} (${isDebtSale ? 'QARZGA' : 'TO‘LANDI'}): ${formatCurrency(totalAmount)}.`,
            isDebtSale ? 'warning' : 'info'
          ),
        };
      });

      return { ok: true, data: sale };
    },
    [currentUser, db.products, db.sales, commitDb, appendAudit]
  );

  const settleStoreDebt: FitnessContextValue['settleStoreDebt'] = useCallback(
    async (saleId, method) => {
      const target = db.sales.find((s) => s.id === saleId);
      if (!target || target.debtAmount <= 0) {
        return { ok: false, error: 'Bu chek bo‘yicha qarz mavjud emas.' };
      }
      const debtPaid = target.debtAmount;
      const customer = db.customers.find((c) => c.id === target.customerId);
      const payment: Payment = {
        id: makeId('PAY'),
        customerId: target.customerId,
        saleId: target.id,
        amount: debtPaid,
        method,
        category: 'product_sale',
        status: 'completed',
        timestamp: new Date().toISOString(),
        recordedByStaffId: currentUser.id,
        note: `Do‘kon qarzi to‘landi (#${target.receiptNumber})`,
      };

      const notif = customer
        ? await dispatchNotification(
            {
              customerId: customer.id,
              recipientLabel: customer.fullName,
              telegramChatId: customer.telegramId,
              trigger: 'payment_success',
              message: `✅ Do‘kon qarzingiz to‘landi: ${formatCurrency(debtPaid)} (#${target.receiptNumber}). Rahmat!`,
              dedupKey: `store_debt:${target.id}:${payment.id}`,
            },
            db
          )
        : null;

      commitDb((prev) => ({
        ...prev,
        sales: prev.sales.map((s) =>
          s.id === saleId
            ? { ...s, paidAmount: s.totalAmount, debtAmount: 0, paymentStatus: 'paid', paymentMethod: method }
            : s
        ),
        payments: [payment, ...prev.payments],
        notifications: notif ? [notif, ...prev.notifications] : prev.notifications,
        auditLogs: appendAudit(
          prev,
          'STORE_DEBT_SETTLED',
          'Sale',
          saleId,
          `${customer?.fullName || target.customerId || 'Mijoz'}ning ${formatCurrency(debtPaid)} do‘kon qarzi yopildi (#${target.receiptNumber}).`
        ),
      }));

      return { ok: true };
    },
    [db, currentUser.id, dispatchNotification, commitDb, appendAudit]
  );

  const addTrainer: FitnessContextValue['addTrainer'] = useCallback(
    (input) => {
      const trainer: Trainer = { ...input, id: makeId('TRN') };
      commitDb((prev) => ({
        ...prev,
        trainers: [...prev.trainers, trainer],
        auditLogs: appendAudit(prev, 'TRAINER_ADDED', 'Trainer', trainer.id, `Trener qo‘shildi: ${trainer.name}.`),
      }));
      return { ok: true, data: trainer };
    },
    [commitDb, appendAudit]
  );

  const removeTrainer: FitnessContextValue['removeTrainer'] = useCallback(
    (trainerId) => {
      if (!hasPermission(currentUser.role, 'manage_trainers')) {
        return { ok: false, error: 'Trenerni o‘chirish huquqi mavjud emas.' };
      }
      const target = db.trainers.find((t) => t.id === trainerId);
      commitDb((prev) => ({
        ...prev,
        trainers: prev.trainers.filter((t) => t.id !== trainerId),
        customers: prev.customers.map((c) =>
          c.assignedTrainerId === trainerId ? { ...c, assignedTrainerId: undefined } : c
        ),
        auditLogs: appendAudit(
          prev,
          'TRAINER_REMOVED',
          'Trainer',
          trainerId,
          `Trener o‘chirildi: ${target?.name || trainerId}.`,
          'warning'
        ),
      }));
      return { ok: true };
    },
    [currentUser.role, db.trainers, commitDb, appendAudit]
  );

  const scheduleTrainingSession: FitnessContextValue['scheduleTrainingSession'] = useCallback(
    (input) => {
      const session: TrainingSession = { ...input, id: makeId('SES'), status: 'scheduled' };
      commitDb((prev) => ({
        ...prev,
        sessions: [session, ...prev.sessions],
        auditLogs: appendAudit(
          prev,
          'SESSION_SCHEDULED',
          'TrainingSession',
          session.id,
          `Mashg‘ulot belgilandi: ${session.date} (${session.timeSlot}).`
        ),
      }));
      return { ok: true, data: session };
    },
    [commitDb, appendAudit]
  );

  const updateSessionStatus: FitnessContextValue['updateSessionStatus'] = useCallback(
    (sessionId, status) => {
      commitDb((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, status } : s)),
        auditLogs: appendAudit(
          prev,
          'SESSION_STATUS_UPDATED',
          'TrainingSession',
          sessionId,
          `Mashg‘ulot holati o‘zgardi: ${status}.`
        ),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const submitTrainerReview: FitnessContextValue['submitTrainerReview'] = useCallback(
    ({ trainerId, customerId, sessionId, rating, comment }) => {
      if (rating < 1 || rating > 5) {
        return { ok: false, error: 'Baho 1 dan 5 yulduzgacha bo‘lishi kerak.' };
      }
      const session = db.sessions.find(
        (s) =>
          s.id === sessionId &&
          s.trainerId === trainerId &&
          s.customerId === customerId &&
          s.status === 'completed'
      );
      if (!session) {
        return {
          ok: false,
          error: 'Faqat yakunlangan mashg‘ulotga ega tasdiqlangan mijoz trenerga baho bera oladi.',
        };
      }
      if (db.reviews.some((r) => r.sessionId === sessionId)) {
        return {
          ok: false,
          error: 'Takroriy baho bloklandi: ushbu mashg‘ulot uchun allaqachon izoh qoldirilgan.',
        };
      }

      const review: TrainerReview = {
        id: makeId('REV'),
        trainerId,
        customerId,
        sessionId,
        rating,
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      };
      commitDb((prev) => ({
        ...prev,
        reviews: [review, ...prev.reviews],
        auditLogs: appendAudit(
          prev,
          'TRAINER_REVIEW_SUBMITTED',
          'TrainerReview',
          review.id,
          `Mijoz ${customerId} trener ${trainerId} ga ${rating}/5 baho qo‘ydi.`
        ),
      }));
      return { ok: true, data: review };
    },
    [db.sessions, db.reviews, commitDb, appendAudit]
  );

  const addExpense: FitnessContextValue['addExpense'] = useCallback(
    (input) => {
      if (!hasPermission(currentUser.role, 'manage_finance')) {
        return { ok: false, error: 'Moliya daftarini yuritish huquqi mavjud emas.' };
      }
      if (input.amount <= 0) return { ok: false, error: 'Xarajat summasi musbat bo‘lishi kerak.' };
      const expense: Expense = { ...input, id: makeId('EXP'), recordedByStaffId: currentUser.id };
      commitDb((prev) => ({
        ...prev,
        expenses: [expense, ...prev.expenses],
        auditLogs: appendAudit(
          prev,
          'EXPENSE_RECORDED',
          'Expense',
          expense.id,
          `Xarajat kiritildi: "${expense.title}" (${formatCurrency(expense.amount)}).`
        ),
      }));
      return { ok: true, data: expense };
    },
    [currentUser, commitDb, appendAudit]
  );

  const addStaffUser: FitnessContextValue['addStaffUser'] = useCallback(
    (input) => {
      if (!hasPermission(currentUser.role, 'manage_staff_rbac')) {
        return { ok: false, error: 'Faqat CEO yangi xodim qo‘sha oladi.' };
      }
      const user: StaffUser = { ...input, id: makeId('STF'), lastLogin: new Date().toISOString() };
      commitDb((prev) => ({
        ...prev,
        staff: [...prev.staff, user],
        auditLogs: appendAudit(
          prev,
          'STAFF_CREATED',
          'StaffUser',
          user.id,
          `Yangi xodim qo‘shildi: ${user.fullName} (${user.role}).`,
          'warning'
        ),
      }));
      return { ok: true, data: user };
    },
    [currentUser.role, commitDb, appendAudit]
  );

  const updateStaffUser: FitnessContextValue['updateStaffUser'] = useCallback(
    (id, patch) => {
      if (!hasPermission(currentUser.role, 'manage_staff_rbac')) {
        return { ok: false, error: 'Faqat CEO xodim holatini o‘zgartira oladi.' };
      }
      commitDb((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        auditLogs: appendAudit(prev, 'STAFF_UPDATED', 'StaffUser', id, `${id} xodim yangilandi.`, 'warning'),
      }));
      return { ok: true };
    },
    [currentUser.role, commitDb, appendAudit]
  );

  const payStaffSalary: FitnessContextValue['payStaffSalary'] = useCallback(
    ({ staffId, month, manualBonus, deductions, note }) => {
      if (!hasPermission(currentUser.role, 'manage_finance')) {
        return { ok: false, error: 'Oylik to‘lash uchun moliya huquqi talab qilinadi.' };
      }
      const staff = db.staff.find((s) => s.id === staffId);
      if (!staff) return { ok: false, error: 'Xodim topilmadi.' };
      if (db.payrollRecords.some((r) => r.staffId === staffId && r.month === month)) {
        return {
          ok: false,
          error: `${staff.fullName} uchun ${month} oyi ish haqi allaqachon to‘langan.`,
        };
      }

      const preview = calculateStaffPayrollForMonth(staff, month, db);
      const netSalary = Math.max(
        0,
        preview.calculatedTotal + Math.round(manualBonus) - Math.round(deductions)
      );

      const record: PayrollRecord = {
        id: makeId('PAYR'),
        staffId,
        month,
        baseSalary: preview.baseSalary,
        salesTotal: preview.salesTotal,
        commissionAmount: preview.commissionAmount,
        sessionsCount: preview.sessionsCount,
        sessionBonus: preview.sessionBonus,
        manualBonus: Math.round(manualBonus),
        deductions: Math.round(deductions),
        netSalary,
        status: 'paid',
        paidAt: new Date().toISOString(),
        paidByStaffId: currentUser.id,
        note: note?.trim(),
      };

      const expense: Expense = {
        id: makeId('EXP'),
        title: `${staff.fullName} — ${month} oylik maoshi`,
        category: 'salaries',
        amount: netSalary,
        date: toLocalDateKey(new Date()),
        vendor: staff.fullName,
        recordedByStaffId: currentUser.id,
        notes: `Asosiy: ${formatCurrency(preview.baseSalary)}, Bonus: ${formatCurrency(
          preview.commissionAmount + preview.sessionBonus + manualBonus
        )}, Ushlanma: ${formatCurrency(deductions)}`,
      };

      commitDb((prev) => ({
        ...prev,
        payrollRecords: [record, ...prev.payrollRecords],
        expenses: [expense, ...prev.expenses],
        auditLogs: appendAudit(
          prev,
          'PAYROLL_PAID',
          'PayrollRecord',
          record.id,
          `${staff.fullName} ga ${month} oyi uchun ${formatCurrency(netSalary)} ish haqi to‘landi.`,
          'warning'
        ),
      }));

      return { ok: true, data: record };
    },
    [currentUser, db, commitDb, appendAudit]
  );

  const runScheduledNotifications: FitnessContextValue['runScheduledNotifications'] =
    useCallback(async () => {
      const todayStr = toLocalDateKey(new Date());
      const todayMmDd = todayStr.slice(5);
      const candidates: {
        customerId: string;
        recipientLabel: string;
        telegramChatId?: string;
        trigger: NotificationTrigger;
        message: string;
        dedupKey: string;
      }[] = [];

      for (const customer of db.customers) {
        if (customer.accountStatus !== 'active') continue;
        const label = `${customer.fullName} (${customer.telegramUsername || customer.telegramId})`;
        const latest = getLatestMembership(customer.id, db.memberships);

        if (latest && latest.status === 'active') {
          const daysLeft = daysBetween(todayStr, latest.endDate);
          if (daysLeft === 3 || daysLeft === 2 || daysLeft === 1 || daysLeft === 0) {
            const trigger: NotificationTrigger =
              daysLeft === 3
                ? 'expiry_3d'
                : daysLeft === 2
                  ? 'expiry_2d'
                  : daysLeft === 1
                    ? 'expiry_1d'
                    : 'expiry_0d';
            candidates.push({
              customerId: customer.id,
              recipientLabel: label,
              telegramChatId: customer.telegramId,
              trigger,
              message:
                daysLeft === 0
                  ? `⏰ Salom ${customer.fullName}, Fitness Club OS abonementingiz BUGUN (${latest.endDate}) tugaydi! QR ruxsatnomangiz faol qolishi uchun Mini App orqali yangilang.`
                  : `🔔 Salom ${customer.fullName}, abonementingiz tugashiga ${daysLeft} kun qoldi (${latest.endDate}). Oldindan uzaytiring!`,
              dedupKey: `${trigger}:${latest.id}:${todayStr}`,
            });
          }
        }

        if (customer.birthday && customer.birthday.slice(5) === todayMmDd) {
          candidates.push({
            customerId: customer.id,
            recipientLabel: label,
            telegramChatId: customer.telegramId,
            trigger: 'birthday',
            message: `🎂 Tug‘ilgan kuningiz bilan, ${customer.fullName}! Bugun klub baridan bepul protein kokteylini oling.`,
            dedupKey: `birthday:${customer.id}:${todayStr.slice(0, 4)}`,
          });
        }

        const lastApproved = db.attendance
          .filter((a) => a.customerId === customer.id && a.decision === 'approved')
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

        if (lastApproved && isMembershipCurrentlyValid(latest)) {
          const inactiveDays = daysBetween(toLocalDateKey(lastApproved.timestamp), todayStr);
          if (inactiveDays >= 30) {
            candidates.push({
              customerId: customer.id,
              recipientLabel: label,
              telegramChatId: customer.telegramId,
              trigger: 'inactivity_30d',
              message: `💪 Sizni sog‘indik, ${customer.fullName}! Oxirgi mashg‘ulotdan beri ${inactiveDays} kun o‘tdi. Mini App orqali murabbiy bilan bepul nazoratga yoziling.`,
              dedupKey: `inactivity_30d:${customer.id}:${todayStr.slice(0, 7)}`,
            });
          } else if (inactiveDays >= 14) {
            candidates.push({
              customerId: customer.id,
              recipientLabel: label,
              telegramChatId: customer.telegramId,
              trigger: 'inactivity_14d',
              message: `🔥 Salom ${customer.fullName}, 2 haftadan beri ko‘rinmadingiz! Bugun 30 daqiqalik mashg‘ulot bilan formaga qayting.`,
              dedupKey: `inactivity_14d:${customer.id}:${todayStr.slice(0, 7)}`,
            });
          } else if (inactiveDays >= 7) {
            candidates.push({
              customerId: customer.id,
              recipientLabel: label,
              telegramChatId: customer.telegramId,
              trigger: 'inactivity_7d',
              message: `⚡ Eslatma, ${customer.fullName} — oxirgi tashrifdan beri 7 kun o‘tdi. Mashg‘ulotlar ritmini saqlang!`,
              dedupKey: `inactivity_7d:${customer.id}:${todayStr.slice(0, 7)}`,
            });
          }
        }
      }

      const createdLogs: NotificationLog[] = [];
      let skippedDuplicates = 0;

      for (const c of candidates) {
        const res = await dispatchNotification(c, db);
        if (res) {
          createdLogs.push(res);
        } else {
          skippedDuplicates += 1;
        }
      }

      if (createdLogs.length > 0) {
        commitDb((prev) => ({
          ...prev,
          notifications: [...createdLogs, ...prev.notifications],
          auditLogs: appendAudit(
            prev,
            'AUTOMATION_DISPATCHED',
            'Notification',
            'BATCH',
            `${createdLogs.length} ta rejaviy Telegram xabarnoma yuborildi (${skippedDuplicates} ta dublikat oldi olindi).`
          ),
        }));
      }

      return { sentCount: createdLogs.length, skippedDuplicates };
    },
    [db, dispatchNotification, commitDb, appendAudit]
  );

  const sendPromotionalCampaign: FitnessContextValue['sendPromotionalCampaign'] = useCallback(
    async ({ title, message, audience }) => {
      const targets = db.customers.filter((c) => {
        if (c.accountStatus !== 'active') return false;
        const latest = getLatestMembership(c.id, db.memberships);
        const valid = isMembershipCurrentlyValid(latest);
        if (audience === 'active') return valid;
        if (audience === 'expired') return !valid && c.hasPurchasedMembership;
        if (audience === 'inactive') {
          const last = db.attendance.find((a) => a.customerId === c.id && a.decision === 'approved');
          return valid && (!last || daysBetween(toLocalDateKey(last.timestamp), toLocalDateKey()) >= 7);
        }
        return true;
      });

      const batchId = Date.now().toString(36);
      const logs: NotificationLog[] = [];
      for (const c of targets) {
        const log = await dispatchNotification(
          {
            customerId: c.id,
            recipientLabel: `${c.fullName} (${c.telegramUsername || c.telegramId})`,
            telegramChatId: c.telegramId,
            trigger: 'promo_campaign',
            message: `📣 <b>${title}</b>\n${message}`,
            dedupKey: `promo:${batchId}:${c.id}`,
          },
          db
        );
        if (log) logs.push(log);
      }

      commitDb((prev) => ({
        ...prev,
        notifications: [...logs, ...prev.notifications],
        auditLogs: appendAudit(
          prev,
          'CAMPAIGN_SENT',
          'Notification',
          batchId,
          `"${title}" promo kampaniyasi ${logs.length} ta (${audience}) mijozga yuborildi.`
        ),
      }));

      return { count: logs.length };
    },
    [db, dispatchNotification, commitDb, appendAudit]
  );

  const addAnnouncement: FitnessContextValue['addAnnouncement'] = useCallback(
    (input) => {
      const ann: Announcement = { ...input, id: makeId('ANN'), createdAt: new Date().toISOString() };
      commitDb((prev) => ({
        ...prev,
        announcements: [ann, ...prev.announcements],
        auditLogs: appendAudit(
          prev,
          'ANNOUNCEMENT_POSTED',
          'Announcement',
          ann.id,
          `Mini App e’loni joylandi: "${ann.title}".`
        ),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const addPromoCode: FitnessContextValue['addPromoCode'] = useCallback(
    (input) => {
      const cleanCode = input.code.trim().toUpperCase();
      if (!cleanCode || input.discountPercent <= 0 || input.discountPercent > 100) {
        return { ok: false, error: 'Promo-kod va 1–100% chegirma kiriting.' };
      }
      if (db.promoCodes.some((p) => p.code.toUpperCase() === cleanCode)) {
        return { ok: false, error: 'Bu promo-kod allaqachon mavjud.' };
      }
      const created: PromoCode = { ...input, code: cleanCode, id: makeId('PRM'), usageCount: 0 };
      commitDb((prev) => ({
        ...prev,
        promoCodes: [created, ...prev.promoCodes],
        auditLogs: appendAudit(
          prev,
          'PROMO_CREATED',
          'PromoCode',
          created.id,
          `Yangi aksiya/promo-kod yaratildi: ${created.code} (-${created.discountPercent}%).`
        ),
      }));
      return { ok: true, data: created };
    },
    [db.promoCodes, commitDb, appendAudit]
  );

  const togglePromoCode: FitnessContextValue['togglePromoCode'] = useCallback(
    (id) => {
      commitDb((prev) => ({
        ...prev,
        promoCodes: prev.promoCodes.map((p) => (p.id === id ? { ...p, isActive: !p.isActive } : p)),
        auditLogs: appendAudit(prev, 'PROMO_TOGGLED', 'PromoCode', id, `Promo-kod holati o‘zgartirildi.`),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const deletePromoCode: FitnessContextValue['deletePromoCode'] = useCallback(
    (id) => {
      commitDb((prev) => ({
        ...prev,
        promoCodes: prev.promoCodes.filter((p) => p.id !== id),
        auditLogs: appendAudit(prev, 'PROMO_DELETED', 'PromoCode', id, `Promo-kod o‘chirildi.`, 'warning'),
      }));
      return { ok: true };
    },
    [commitDb, appendAudit]
  );

  const awardPromoWinner: FitnessContextValue['awardPromoWinner'] = useCallback(
    async ({ customerId, promoTitle, rewardLabel, bonusDays }) => {
      const customer = db.customers.find((c) => c.id === customerId);
      if (!customer) return { ok: false, error: 'G‘olib mijoz topilmadi.' };
      const winner: PromoWinner = {
        id: makeId('WIN'),
        customerId,
        promoTitle: promoTitle.trim() || 'KHANFIT Aksiya G‘olibi',
        rewardLabel: rewardLabel.trim(),
        bonusDays: Math.max(0, bonusDays),
        awardedByStaffId: currentUser.id,
        awardedAt: new Date().toISOString(),
      };

      const latest = getLatestMembership(customerId, db.memberships);
      const defaultPlan = db.plans[1] || db.plans[0];

      const notif = await dispatchNotification(
        {
          customerId,
          recipientLabel: `${customer.fullName} (${customer.telegramUsername || customer.telegramId})`,
          telegramChatId: customer.telegramId,
          trigger: 'promo_campaign',
          message: `🏆 <b>Tabriklaymiz, ${customer.fullName}!</b>\nSiz <b>"${winner.promoTitle}"</b> aksiyasi g‘olibi bo‘ldingiz!\nSovg‘angiz: <b>${winner.rewardLabel}</b>${
            winner.bonusDays > 0 ? ` (+${winner.bonusDays} kun abonementingizga qo‘shildi)` : ''
          }.`,
          dedupKey: `winner:${winner.id}`,
        },
        db
      );

      commitDb((prev) => {
        let nextMemberships = prev.memberships;
        if (winner.bonusDays > 0) {
          if (latest && latest.status !== 'cancelled') {
            const baseDate =
              isMembershipCurrentlyValid(latest) ? parseLocalDate(latest.endDate) : new Date();
            baseDate.setDate(baseDate.getDate() + winner.bonusDays);
            nextMemberships = prev.memberships.map((m) =>
              m.id === latest.id
                ? { ...m, endDate: toLocalDateKey(baseDate), status: 'active' as const }
                : m
            );
          } else if (defaultPlan) {
            const end = new Date();
            end.setDate(end.getDate() + winner.bonusDays);
            nextMemberships = [
              {
                id: makeId('MEM'),
                customerId,
                planId: defaultPlan.id,
                startDate: toLocalDateKey(new Date()),
                endDate: toLocalDateKey(end),
                freezeDaysUsed: 0,
                status: 'active',
                paymentStatus: 'paid',
                amountPaid: 0,
                totalAmount: 0,
                remainingVisits: null,
                createdAt: new Date().toISOString(),
              },
              ...prev.memberships,
            ];
          }
        }

        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === customerId ? { ...c, hasPurchasedMembership: true } : c
          ),
          memberships: nextMemberships,
          promoWinners: [winner, ...prev.promoWinners],
          notifications: notif ? [notif, ...prev.notifications] : prev.notifications,
          auditLogs: appendAudit(
            prev,
            'PROMO_WINNER_AWARDED',
            'PromoWinner',
            winner.id,
            `🏆 ${customer.fullName} "${winner.promoTitle}" g‘olibi deb e’lon qilindi (${winner.rewardLabel}, +${winner.bonusDays} kun).`,
            'warning'
          ),
        };
      });

      return { ok: true, data: winner };
    },
    [db, currentUser.id, dispatchNotification, commitDb, appendAudit]
  );

  const submitSupportTicket: FitnessContextValue['submitSupportTicket'] = useCallback(
    ({ customerId, subject, message }) => {
      const ticket: SupportTicket = {
        id: makeId('TKT'),
        customerId,
        subject: subject.trim(),
        message: message.trim(),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      commitDb((prev) => ({
        ...prev,
        supportTickets: [ticket, ...prev.supportTickets],
      }));
      return { ok: true, data: ticket };
    },
    [commitDb]
  );

  const resolveSupportTicket: FitnessContextValue['resolveSupportTicket'] = useCallback(
    (ticketId, reply) => {
      commitDb((prev) => ({
        ...prev,
        supportTickets: prev.supportTickets.map((t) =>
          t.id === ticketId ? { ...t, status: 'resolved', reply } : t
        ),
      }));
      return { ok: true };
    },
    [commitDb]
  );

  const updateActivityRules = useCallback(
    (rules: FitnessDatabase['activityRules']) => {
      commitDb((prev) => ({
        ...prev,
        activityRules: rules,
        auditLogs: appendAudit(
          prev,
          'RULES_UPDATED',
          'Settings',
          'activityRules',
          `Faollik qoidalari yangilandi: yangi=${rules.newCustomerDays}k, nofaol=${rules.inactiveAfterDays}k, cooldown=${rules.checkInCooldownMinutes}daq, QR=${rules.qrTokenTtlSeconds}s.`
        ),
      }));
    },
    [commitDb, appendAudit]
  );

  const updateTelegramConfig = useCallback(
    (cfg: FitnessDatabase['telegramConfig']) => {
      commitDb((prev) => ({
        ...prev,
        telegramConfig: cfg,
        auditLogs: appendAudit(
          prev,
          'TELEGRAM_CONFIG_UPDATED',
          'Settings',
          'telegramConfig',
          `Telegram Bot sozlamalari yangilandi (@${cfg.botUsername}).`
        ),
      }));
    },
    [commitDb, appendAudit]
  );

  const resetDemoDatabase = useCallback(() => {
    const fresh = createSeedDatabase();
    commitDb(() => fresh);
  }, [commitDb]);

  const switchToProductionBlankSlate = useCallback(() => {
    commitDb((prev) => ({
      ...prev,
      environment: 'production',
      customers: [],
      memberships: [],
      payments: [],
      attendance: [],
      usedQrNonces: [],
      sessions: [],
      reviews: [],
      inventoryMovements: [],
      sales: [],
      expenses: [],
      payrollRecords: [],
      notifications: [],
      supportTickets: [],
      auditLogs: [
        {
          id: makeId('AUD'),
          actorId: currentUser.id,
          actorName: currentUser.fullName,
          actorRole: currentUser.role,
          action: 'SWITCH_PRODUCTION_SLATE',
          targetType: 'Platform',
          targetId: 'FCOS-PROD',
          details: 'Demo yozuvlar tozalandi va toza Ishchi (Production) rejimiga o‘tildi.',
          timestamp: new Date().toISOString(),
          severity: 'critical',
        },
      ],
    }));
  }, [commitDb, currentUser]);

  const value: FitnessContextValue = {
    db,
    currentUser,
    theme,
    miniAppCustomerId,
    toggleTheme,
    setMiniAppCustomerId,
    switchUserById,
    loginWithPin,
    addCustomer,
    updateCustomer,
    setCustomerAccountStatus,
    addMembershipPlan,
    updateMembershipPlan,
    deleteMembershipPlan,
    activateOrRenewMembership,
    extendMembership,
    freezeMembership,
    unfreezeMembership,
    settleMembershipBalance,
    inspectQrTokenForStaff,
    commitAttendanceDecision,
    addProduct,
    updateProduct,
    recordInventoryMovement,
    processPosSale,
    settleStoreDebt,
    addTrainer,
    removeTrainer,
    scheduleTrainingSession,
    updateSessionStatus,
    submitTrainerReview,
    addExpense,
    addStaffUser,
    updateStaffUser,
    payStaffSalary,
    runScheduledNotifications,
    sendPromotionalCampaign,
    addAnnouncement,
    addPromoCode,
    togglePromoCode,
    deletePromoCode,
    awardPromoWinner,
    submitSupportTicket,
    resolveSupportTicket,
    updateActivityRules,
    updateTelegramConfig,
    resetDemoDatabase,
    switchToProductionBlankSlate,
  };

  return <FitnessContext.Provider value={value}>{children}</FitnessContext.Provider>;
};

export function useFitness(): FitnessContextValue {
  const ctx = useContext(FitnessContext);
  if (!ctx) throw new Error('useFitness must be used inside FitnessProvider');
  return ctx;
}
