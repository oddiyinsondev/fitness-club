import type {
  ActivityClassification,
  AttendanceRecord,
  Customer,
  FitnessDatabase,
  Membership,
  Product,
  StaffUser,
} from '../types/fitness';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

/**
 * Returns local calendar date string YYYY-MM-DD (avoids UTC midnight shift).
 */
export function toLocalDateKey(dateInput: Date | string = new Date()): string {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return dateInput;
  }
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(dateKey: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  return new Date(dateKey);
}

export function daysBetween(aIso: string, bIso: string): number {
  const a = parseLocalDate(toLocalDateKey(aIso));
  const b = parseLocalDate(toLocalDateKey(bIso));
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function getLatestMembership(
  customerId: string,
  memberships: Membership[]
): Membership | undefined {
  return memberships
    .filter((m) => m.customerId === customerId)
    .sort((a, b) => parseLocalDate(b.endDate).getTime() - parseLocalDate(a.endDate).getTime())[0];
}

export function isMembershipCurrentlyValid(m?: Membership): boolean {
  if (!m) return false;
  if (m.status !== 'active') return false;
  const now = new Date();
  const end = parseLocalDate(m.endDate);
  end.setHours(23, 59, 59, 999);
  if (now > end) return false;
  if (m.remainingVisits !== null && m.remainingVisits <= 0) return false;
  return true;
}

export function getRemainingDays(m?: Membership): number {
  if (!m) return 0;
  const today = parseLocalDate(toLocalDateKey(new Date()));
  const end = parseLocalDate(m.endDate);
  return Math.max(0, Math.round((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)));
}

export function getCustomerAttendanceStats(
  customerId: string,
  attendance: AttendanceRecord[]
): { totalVisits: number; lastVisit?: string; daysSinceLastVisit: number | null } {
  const approved = attendance
    .filter((a) => a.customerId === customerId && a.decision === 'approved')
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  if (approved.length === 0) {
    return { totalVisits: 0, lastVisit: undefined, daysSinceLastVisit: null };
  }
  const lastVisit = approved[0].timestamp;
  const daysSince = Math.max(0, daysBetween(lastVisit, toLocalDateKey(new Date())));
  return { totalVisits: approved.length, lastVisit, daysSinceLastVisit: daysSince };
}

export function classifyCustomer(
  customer: Customer,
  db: Pick<FitnessDatabase, 'memberships' | 'attendance' | 'activityRules'>
): ActivityClassification {
  const latest = getLatestMembership(customer.id, db.memberships);
  const { daysSinceLastVisit } = getCustomerAttendanceStats(customer.id, db.attendance);
  const daysSinceReg = Math.max(
    0,
    daysBetween(customer.registrationDate, toLocalDateKey(new Date()))
  );

  if (!customer.hasPurchasedMembership && !latest) {
    return 'Potential';
  }
  if (!isMembershipCurrentlyValid(latest)) {
    if (latest && latest.status === 'frozen') return 'Frozen';
    return 'Expired';
  }
  if (daysSinceReg <= db.activityRules.newCustomerDays) {
    return 'New';
  }
  if (daysSinceLastVisit === null || daysSinceLastVisit >= db.activityRules.inactiveAfterDays) {
    return 'Inactive';
  }
  return 'Active';
}

export const CLASSIFICATION_LABELS_UZ: Record<ActivityClassification, string> = {
  New: 'Yangi',
  Active: 'Faol',
  Inactive: 'Nofaol',
  Frozen: 'Muzlatilgan',
  Expired: 'Muddati tugagan',
  Potential: 'Potensial',
};

export function getProductSoldQuantity(
  productId: string,
  sales: FitnessDatabase['sales']
): number {
  return sales
    .filter((s) => s.status === 'completed')
    .reduce(
      (sum, s) =>
        sum +
        s.items
          .filter((it) => it.productId === productId)
          .reduce((isum, it) => isum + it.quantity, 0),
      0
    );
}

export function getCustomerStoreDebt(
  customerId: string,
  sales: FitnessDatabase['sales']
): { totalDebt: number; debtSales: FitnessDatabase['sales'] } {
  const debtSales = sales.filter(
    (s) => s.customerId === customerId && s.status === 'completed' && s.debtAmount > 0
  );
  const totalDebt = debtSales.reduce((sum, s) => sum + s.debtAmount, 0);
  return { totalDebt, debtSales };
}

export interface StockVisualState {
  tier: 'out' | 'critical' | 'low' | 'healthy';
  label: string;
  badgeTone: 'rose' | 'amber' | 'emerald';
  barColorClass: string;
  cardBorderClass: string;
  percent: number;
}

export function getStockVisualState(p: Product): StockVisualState {
  const ratioMax = Math.max(p.minStockLevel * 3, 15);
  const percent = Math.min(100, Math.max(0, Math.round((p.stockQuantity / ratioMax) * 100)));

  if (p.stockQuantity <= 0) {
    return {
      tier: 'out',
      label: 'Tugagan (0)',
      badgeTone: 'rose',
      barColorClass: 'bg-rose-500',
      cardBorderClass: 'border-rose-500/60 bg-rose-500/5',
      percent: 0,
    };
  }
  if (p.stockQuantity <= p.minStockLevel) {
    return {
      tier: 'critical',
      label: `Juda kam (${p.stockQuantity})`,
      badgeTone: 'rose',
      barColorClass: 'bg-rose-500',
      cardBorderClass: 'border-rose-500/50 bg-rose-500/5',
      percent: Math.max(10, percent),
    };
  }
  if (p.stockQuantity <= p.minStockLevel * 2) {
    return {
      tier: 'low',
      label: `Kamaymoqda (${p.stockQuantity})`,
      badgeTone: 'amber',
      barColorClass: 'bg-amber-500',
      cardBorderClass: 'border-amber-500/45 bg-amber-500/5',
      percent,
    };
  }
  return {
    tier: 'healthy',
    label: `Yetarli (${p.stockQuantity})`,
    badgeTone: 'emerald',
    barColorClass: 'bg-emerald-500',
    cardBorderClass: 'border-slate-200 dark:border-slate-800',
    percent,
  };
}

export function getProductEffectiveStatus(p: Product): Product['status'] {
  if (p.status === 'discontinued') return 'discontinued';
  if (p.stockQuantity <= 0) return 'out_of_stock';
  if (p.stockQuantity <= p.minStockLevel) return 'low_stock';
  return 'active';
}

export function getPeriodStartDate(period: ReportPeriod, now = new Date()): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (period === 'daily') return start;
  if (period === 'weekly') {
    start.setDate(start.getDate() - 6);
    return start;
  }
  if (period === 'monthly') {
    start.setDate(start.getDate() - 29);
    return start;
  }
  if (period === 'quarterly') {
    start.setDate(start.getDate() - 89);
    return start;
  }
  start.setDate(start.getDate() - 364);
  return start;
}

export function formatCurrency(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} so'm`;
}

export function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const d = parseLocalDate(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const months = [
    'Yan',
    'Fev',
    'Mar',
    'Apr',
    'May',
    'Iyun',
    'Iyul',
    'Avg',
    'Sen',
    'Okt',
    'Noy',
    'Dek',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTimeUz(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateShort(toLocalDateKey(d))}, ${hh}:${mm}`;
}

export function getTrainerRatingStats(
  trainerId: string,
  reviews: FitnessDatabase['reviews']
): { avgRating: number; totalReviews: number } {
  const list = reviews.filter((r) => r.trainerId === trainerId);
  if (list.length === 0) return { avgRating: 0, totalReviews: 0 };
  const sum = list.reduce((acc, r) => acc + r.rating, 0);
  return {
    avgRating: Number((sum / list.length).toFixed(2)),
    totalReviews: list.length,
  };
}

export interface StaffPayrollPreview {
  staff: StaffUser;
  month: string;
  baseSalary: number;
  salesTotal: number;
  commissionAmount: number;
  sessionsCount: number;
  sessionBonus: number;
  calculatedTotal: number;
}

export function calculateStaffPayrollForMonth(
  staff: StaffUser,
  monthKey: string,
  db: Pick<FitnessDatabase, 'sales' | 'payments' | 'trainers' | 'sessions'>
): StaffPayrollPreview {
  const monthSalesTotal = db.sales
    .filter(
      (s) =>
        s.staffId === staff.id &&
        s.status === 'completed' &&
        s.paymentStatus === 'paid' &&
        toLocalDateKey(s.timestamp).startsWith(monthKey)
    )
    .reduce((sum, s) => sum + s.totalAmount, 0);

  const monthPaymentsCollected = db.payments
    .filter(
      (p) =>
        p.recordedByStaffId === staff.id &&
        p.status === 'completed' &&
        p.category === 'membership' &&
        toLocalDateKey(p.timestamp).startsWith(monthKey)
    )
    .reduce((sum, p) => sum + p.amount, 0);

  const salesTotal = monthSalesTotal + monthPaymentsCollected;

  // For Trainers, commissionPercent applies to completed training sessions; for other staff, to sales/collections
  const matchedTrainer = db.trainers.find(
    (t) => t.name.toLowerCase() === staff.fullName.toLowerCase()
  );

  const sessionsCount = matchedTrainer
    ? db.sessions.filter(
        (ses) =>
          ses.trainerId === matchedTrainer.id &&
          ses.status === 'completed' &&
          ses.date.startsWith(monthKey)
      ).length
    : 0;

  const sessionBonus = matchedTrainer
    ? Math.round(sessionsCount * matchedTrainer.hourlyRate * (staff.commissionPercent / 100))
    : 0;

  const commissionAmount = matchedTrainer
    ? 0
    : Math.round((salesTotal * staff.commissionPercent) / 100);

  const calculatedTotal = staff.baseSalary + commissionAmount + sessionBonus;

  return {
    staff,
    month: monthKey,
    baseSalary: staff.baseSalary,
    salesTotal,
    commissionAmount,
    sessionsCount,
    sessionBonus,
    calculatedTotal,
  };
}
