import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  CreditCard,
  DollarSign,
  Download,
  FileSpreadsheet,
  Package,
  QrCode,
  ShoppingCart,
  Star,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../../components/ui/Badge';
import { Drawer } from '../../components/ui/Drawer';
import { useFitness } from '../../store/fitnessStore';
import {
  CLASSIFICATION_LABELS_UZ,
  classifyCustomer,
  daysBetween,
  formatCurrency,
  formatDateShort,
  formatDateTimeUz,
  getCustomerAttendanceStats,
  getLatestMembership,
  getPeriodStartDate,
  getProductEffectiveStatus,
  getProductSoldQuantity,
  getTrainerRatingStats,
  isMembershipCurrentlyValid,
  parseLocalDate,
  toLocalDateKey,
  type ReportPeriod,
} from '../../utils/analytics';
import { exportTableToPdf, exportToExcel } from '../../utils/exports';

type DrillDownKey =
  | 'total_clients'
  | 'active_memberships'
  | 'inactive_clients'
  | 'expired_memberships'
  | 'new_registrations'
  | 'daily_attendance'
  | 'total_revenue'
  | 'membership_revenue'
  | 'product_revenue'
  | 'expenses'
  | 'net_profit'
  | 'outstanding_payments'
  | 'retention'
  | 'trainer_performance'
  | 'inventory_alerts';

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  daily: 'Kunlik',
  weekly: 'Haftalik',
  monthly: 'Oylik',
  quarterly: 'Choraklik',
  yearly: 'Yillik',
};

export const CeoOverview: React.FC = () => {
  const { db, runScheduledNotifications } = useFitness();
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [drillKey, setDrillKey] = useState<DrillDownKey | null>(null);
  const [drillSearch, setDrillSearch] = useState('');
  const [smsNotice, setSmsNotice] = useState<string | null>(null);

  const [todayStr] = useState(() => toLocalDateKey(new Date()));
  const periodStart = useMemo(() => getPeriodStartDate(period), [period]);

  const metrics = useMemo(() => {
    const classified = db.customers.map((c) => ({
      customer: c,
      classification: classifyCustomer(c, db),
      latestMembership: getLatestMembership(c.id, db.memberships),
      attendanceStats: getCustomerAttendanceStats(c.id, db.attendance),
    }));

    const totalClients = db.customers.length;
    const activeMemberships = classified.filter((x) =>
      isMembershipCurrentlyValid(x.latestMembership)
    );
    const inactiveClients = classified.filter((x) => x.classification === 'Inactive');
    const expiredMemberships = classified.filter((x) => x.classification === 'Expired');
    const newRegistrations = classified.filter(
      (x) => parseLocalDate(toLocalDateKey(x.customer.registrationDate)) >= periodStart
    );

    const todayAttendance = db.attendance.filter(
      (a) => a.decision === 'approved' && toLocalDateKey(a.timestamp) === todayStr
    );

    const periodPayments = db.payments.filter(
      (p) => p.status === 'completed' && parseLocalDate(toLocalDateKey(p.timestamp)) >= periodStart
    );
    const membershipRevenue = periodPayments
      .filter((p) => p.category === 'membership')
      .reduce((s, p) => s + p.amount, 0);
    const productRevenue = periodPayments
      .filter((p) => p.category === 'product_sale')
      .reduce((s, p) => s + p.amount, 0);
    const serviceRevenue = periodPayments
      .filter((p) => p.category === 'additional_service')
      .reduce((s, p) => s + p.amount, 0);
    const totalRevenue = membershipRevenue + productRevenue + serviceRevenue;

    const periodSales = db.sales.filter(
      (s) => s.status === 'completed' && parseLocalDate(toLocalDateKey(s.timestamp)) >= periodStart
    );
    const productCogs = periodSales.reduce(
      (sum, sale) =>
        sum + sale.items.reduce((isum, item) => isum + item.unitCost * item.quantity, 0),
      0
    );

    const periodExpensesList = db.expenses.filter(
      (e) => parseLocalDate(toLocalDateKey(e.date)) >= periodStart
    );
    const operatingExpenses = periodExpensesList.reduce((s, e) => s + e.amount, 0);
    const netProfit = totalRevenue - (operatingExpenses + productCogs);

    const outstandingMemberships = db.memberships.filter(
      (m) => m.amountPaid < m.totalAmount && m.status !== 'cancelled'
    );
    const storeDebtSales = db.sales.filter((s) => s.status === 'completed' && s.debtAmount > 0);
    const storeDebtAmount = storeDebtSales.reduce((s, sale) => s + sale.debtAmount, 0);
    const outstandingAmount =
      outstandingMemberships.reduce((s, m) => s + (m.totalAmount - m.amountPaid), 0) +
      storeDebtAmount;

    const purchasedCount = classified.filter((x) => x.customer.hasPurchasedMembership).length;
    const retentionRate =
      purchasedCount > 0 ? Math.round((activeMemberships.length / purchasedCount) * 100) : 0;

    const trainerStats = [...db.trainers]
      .map((t) => {
        const latestReview = db.reviews.find((r) => r.trainerId === t.id);
        return {
          trainer: t,
          ...getTrainerRatingStats(t.id, db.reviews),
          sessionsCompleted: db.sessions.filter(
            (s) => s.trainerId === t.id && s.status === 'completed'
          ).length,
          latestReview,
        };
      })
      .sort((a, b) => b.avgRating - a.avgRating);

    const ratedTrainers = trainerStats.filter((t) => t.totalReviews > 0);
    const avgTrainerRating =
      ratedTrainers.length > 0
        ? Number(
            (
              ratedTrainers.reduce((s, t) => s + t.avgRating, 0) / ratedTrainers.length
            ).toFixed(2)
          )
        : 0;

    const inventoryAlerts = db.products.filter((p) => {
      const eff = getProductEffectiveStatus(p);
      const expiringSoon = p.expirationDate && daysBetween(todayStr, p.expirationDate) <= 30;
      return eff === 'low_stock' || eff === 'out_of_stock' || Boolean(expiringSoon);
    });

    const topSellingProducts = [...db.products]
      .map((p) => ({
        product: p,
        sold: getProductSoldQuantity(p.id, db.sales),
      }))
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 3);

    const expiringSoonMembers = classified
      .filter((x) => x.latestMembership && x.latestMembership.status === 'active')
      .map((x) => ({
        ...x,
        daysLeft: daysBetween(todayStr, x.latestMembership!.endDate),
      }))
      .filter((x) => x.daysLeft >= 0 && x.daysLeft <= 3)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    const absent7 = classified.filter(
      (x) =>
        isMembershipCurrentlyValid(x.latestMembership) &&
        x.attendanceStats.daysSinceLastVisit !== null &&
        x.attendanceStats.daysSinceLastVisit >= 7
    ).length;
    const absent14 = classified.filter(
      (x) =>
        isMembershipCurrentlyValid(x.latestMembership) &&
        x.attendanceStats.daysSinceLastVisit !== null &&
        x.attendanceStats.daysSinceLastVisit >= 14
    ).length;
    const absent30 = classified.filter(
      (x) =>
        isMembershipCurrentlyValid(x.latestMembership) &&
        x.attendanceStats.daysSinceLastVisit !== null &&
        x.attendanceStats.daysSinceLastVisit >= 30
    ).length;

    return {
      classified,
      totalClients,
      activeMemberships,
      inactiveClients,
      expiredMemberships,
      newRegistrations,
      todayAttendance,
      periodPayments,
      membershipRevenue,
      productRevenue,
      serviceRevenue,
      totalRevenue,
      productCogs,
      periodExpensesList,
      operatingExpenses,
      netProfit,
      outstandingMemberships,
      storeDebtSales,
      outstandingAmount,
      retentionRate,
      trainerStats,
      avgTrainerRating,
      inventoryAlerts,
      topSellingProducts,
      expiringSoonMembers,
      absent7,
      absent14,
      absent30,
    };
  }, [db, periodStart, todayStr]);

  const financialSeries = useMemo(() => {
    const baseToday = parseLocalDate(todayStr);
    const totalDays =
      period === 'daily'
        ? 10
        : period === 'weekly'
          ? 7
          : period === 'monthly'
            ? 30
            : period === 'quarterly'
              ? 90
              : 360;
    const buckets = period === 'daily' ? 10 : period === 'weekly' ? 7 : 10;
    const stepDays = Math.max(1, Math.floor(totalDays / buckets));
    const result: { label: string; revenue: number; expenses: number; visits: number }[] = [];

    for (let i = buckets - 1; i >= 0; i--) {
      const end = new Date(baseToday);
      end.setDate(end.getDate() - i * stepDays);
      end.setHours(23, 59, 59, 999);
      const start = new Date(end);
      start.setDate(start.getDate() - (stepDays - 1));
      start.setHours(0, 0, 0, 0);

      const rev = db.payments
        .filter((p) => {
          const t = parseLocalDate(toLocalDateKey(p.timestamp));
          return p.status === 'completed' && t >= start && t <= end;
        })
        .reduce((s, p) => s + p.amount, 0);

      const exp = db.expenses
        .filter((e) => {
          const t = parseLocalDate(toLocalDateKey(e.date));
          return t >= start && t <= end;
        })
        .reduce((s, e) => s + e.amount, 0);

      const visits = db.attendance.filter((a) => {
        const t = parseLocalDate(toLocalDateKey(a.timestamp));
        return a.decision === 'approved' && t >= start && t <= end;
      }).length;

      result.push({
        label: formatDateShort(toLocalDateKey(start)).slice(0, 6),
        revenue: Math.round(rev),
        expenses: Math.round(exp),
        visits,
      });
    }
    return result;
  }, [db.payments, db.expenses, db.attendance, period, todayStr]);

  const segmentationData = useMemo(() => {
    const counts: Record<string, number> = {
      Active: 0,
      New: 0,
      Inactive: 0,
      Frozen: 0,
      Expired: 0,
      Potential: 0,
    };
    metrics.classified.forEach((x) => {
      counts[x.classification] = (counts[x.classification] || 0) + 1;
    });
    return [
      { name: 'Faol', value: counts.Active, color: '#00dfc8' },
      { name: 'Yangi', value: counts.New, color: '#38bdf8' },
      { name: 'Nofaol', value: counts.Inactive, color: '#f59e0b' },
      { name: 'Muzlatilgan', value: counts.Frozen, color: '#6366f1' },
      { name: 'Muddati tugagan', value: counts.Expired, color: '#f43f5e' },
      { name: 'Potensial', value: counts.Potential, color: '#8b5cf6' },
    ];
  }, [metrics.classified]);

  const heroCards: {
    key: DrillDownKey;
    label: string;
    value: string | number;
    sub: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: 'total_clients',
      label: 'Jami mijozlar',
      value: `${metrics.totalClients} ta`,
      sub: `+${metrics.newRegistrations.length} ta yangi (${PERIOD_LABELS[period]})`,
      icon: <Users className="h-5 w-5 text-slate-950" />,
    },
    {
      key: 'active_memberships',
      label: 'Faol mijozlar',
      value: `${metrics.activeMemberships.length} ta`,
      sub: `Muddati tugaganlar: ${metrics.expiredMemberships.length} ta`,
      icon: <UserCheck className="h-5 w-5 text-slate-950" />,
    },
    {
      key: 'daily_attendance',
      label: 'Bugun kelganlar',
      value: `${metrics.todayAttendance.length} ta`,
      sub: 'QR / Check-in skaner orqali',
      icon: <QrCode className="h-5 w-5 text-slate-950" />,
    },
    {
      key: 'total_revenue',
      label: `Umumiy tushum (${PERIOD_LABELS[period]})`,
      value: formatCurrency(metrics.totalRevenue),
      sub: `Sof foyda: ${formatCurrency(metrics.netProfit)}`,
      icon: <ShoppingCart className="h-5 w-5 text-slate-950" />,
    },
  ];

  const secondaryCards: {
    key: DrillDownKey;
    label: string;
    value: string | number;
    sub: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: 'net_profit',
      label: 'Sof foyda',
      value: formatCurrency(metrics.netProfit),
      sub: 'Tushum − COGS − Xarajat',
      icon: <TrendingUp className="h-4 w-4 text-emerald-500" />,
    },
    {
      key: 'membership_revenue',
      label: 'Abonement tushumi',
      value: formatCurrency(metrics.membershipRevenue),
      sub: 'Tarif va uzaytirishlar',
      icon: <CreditCard className="h-4 w-4 text-indigo-400" />,
    },
    {
      key: 'product_revenue',
      label: 'Do‘kon savdosi',
      value: formatCurrency(metrics.productRevenue),
      sub: `Tannarx: ${formatCurrency(metrics.productCogs)}`,
      icon: <Package className="h-4 w-4 text-sky-400" />,
    },
    {
      key: 'expenses',
      label: 'Klub xarajatlari',
      value: formatCurrency(metrics.operatingExpenses),
      sub: `${metrics.periodExpensesList.length} ta xarajat`,
      icon: <TrendingDown className="h-4 w-4 text-rose-500" />,
    },
    {
      key: 'outstanding_payments',
      label: 'Kutilayotgan qarzlar',
      value: formatCurrency(metrics.outstandingAmount),
      sub: `${metrics.outstandingMemberships.length} abon · ${metrics.storeDebtSales.length} do‘kon`,
      icon: <Wallet className="h-4 w-4 text-amber-500" />,
    },
    {
      key: 'inactive_clients',
      label: 'Nofaol mijozlar',
      value: metrics.inactiveClients.length,
      sub: `${metrics.absent7} ta ≥7k · ${metrics.absent30} ta ≥30k`,
      icon: <Activity className="h-4 w-4 text-amber-500" />,
    },
    {
      key: 'expired_memberships',
      label: 'Muddati tugaganlar',
      value: metrics.expiredMemberships.length,
      sub: 'Qayta jalb qilish',
      icon: <UserX className="h-4 w-4 text-rose-500" />,
    },
    {
      key: 'new_registrations',
      label: 'Yangi a’zolar',
      value: metrics.newRegistrations.length,
      sub: `${PERIOD_LABELS[period]} davrida`,
      icon: <UserPlus className="h-4 w-4 text-cyan-400" />,
    },
    {
      key: 'retention',
      label: 'Ushlab qolish',
      value: `${metrics.retentionRate}%`,
      sub: 'Faol / Jami xarid',
      icon: <DollarSign className="h-4 w-4 text-emerald-500" />,
    },
    {
      key: 'trainer_performance',
      label: 'Trener reytingi',
      value: `${metrics.avgTrainerRating} ★`,
      sub: `${db.reviews.length} ta sharh`,
      icon: <Award className="h-4 w-4 text-amber-400" />,
    },
    {
      key: 'inventory_alerts',
      label: 'Sklad ogohlantirish',
      value: metrics.inventoryAlerts.length,
      sub: 'Kam qoldiq / muddat',
      icon: <AlertTriangle className="h-4 w-4 text-rose-500" />,
    },
  ];

  const handleExportExcel = () => {
    exportToExcel(`khanfit-hisobot-${period}`, 'Boshqaruv Hisoboti', [
      { Ko_rsatkich: 'Davr', Qiymat: PERIOD_LABELS[period] },
      { Ko_rsatkich: 'Jami mijozlar', Qiymat: metrics.totalClients },
      { Ko_rsatkich: 'Faol abonementlar', Qiymat: metrics.activeMemberships.length },
      { Ko_rsatkich: 'Nofaol mijozlar', Qiymat: metrics.inactiveClients.length },
      { Ko_rsatkich: 'Muddati tugaganlar', Qiymat: metrics.expiredMemberships.length },
      { Ko_rsatkich: 'Bugungi tashriflar', Qiymat: metrics.todayAttendance.length },
      { Ko_rsatkich: 'Umumiy tushum', Qiymat: metrics.totalRevenue },
      { Ko_rsatkich: 'Abonement tushumi', Qiymat: metrics.membershipRevenue },
      { Ko_rsatkich: 'Do‘kon savdosi', Qiymat: metrics.productRevenue },
      { Ko_rsatkich: 'Operatsion xarajatlar', Qiymat: metrics.operatingExpenses },
      { Ko_rsatkich: 'Sof foyda', Qiymat: metrics.netProfit },
      { Ko_rsatkich: 'Kutilayotgan qarzlar', Qiymat: metrics.outstandingAmount },
    ]);
  };

  const handleExportPdf = () => {
    const combined = [...heroCards, ...secondaryCards];
    exportTableToPdf(
      `khanfit-hisobot-${period}`,
      `Boshqaruv Hisoboti (${PERIOD_LABELS[period]})`,
      `Faol a'zolar: ${metrics.activeMemberships.length} | Sof foyda: ${formatCurrency(
        metrics.netProfit
      )}`,
      ["Ko'rsatkich", 'Qiymat', 'Izoh'],
      combined.map((k) => [k.label, String(k.value), k.sub])
    );
  };

  const renderDrillDownContent = () => {
    const q = drillSearch.toLowerCase();
    if (!drillKey) return null;

    if (
      drillKey === 'total_clients' ||
      drillKey === 'active_memberships' ||
      drillKey === 'inactive_clients' ||
      drillKey === 'expired_memberships' ||
      drillKey === 'new_registrations' ||
      drillKey === 'retention'
    ) {
      const list =
        drillKey === 'active_memberships'
          ? metrics.activeMemberships
          : drillKey === 'inactive_clients'
            ? metrics.inactiveClients
            : drillKey === 'expired_memberships'
              ? metrics.expiredMemberships
              : drillKey === 'new_registrations'
                ? metrics.newRegistrations
                : metrics.classified;

      const filtered = list.filter(
        (x) =>
          x.customer.fullName.toLowerCase().includes(q) ||
          x.customer.id.toLowerCase().includes(q) ||
          x.customer.phone.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-3">
          {filtered.map(({ customer, classification, latestMembership, attendanceStats }) => (
            <div
              key={customer.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
            >
              <div className="flex items-center gap-3">
                <img
                  src={customer.avatar}
                  alt={customer.fullName}
                  className="h-10 w-10 rounded-full bg-slate-200 object-cover"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {customer.fullName}{' '}
                    <span className="font-mono text-xs text-slate-400">({customer.id})</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {customer.phone} · Tashrif: {attendanceStats.totalVisits} · Oxirgi:{' '}
                    {formatDateShort(attendanceStats.lastVisit)}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <Badge
                  tone={
                    classification === 'Active'
                      ? 'emerald'
                      : classification === 'New'
                        ? 'sky'
                        : classification === 'Inactive'
                          ? 'amber'
                          : 'rose'
                  }
                >
                  {CLASSIFICATION_LABELS_UZ[classification]}
                </Badge>
                {latestMembership && (
                  <div className="mt-1 text-[11px] text-slate-400">
                    Tugash: {latestMembership.endDate}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (drillKey === 'daily_attendance') {
      return (
        <div className="space-y-2.5">
          {metrics.todayAttendance.map((att) => {
            const cust = db.customers.find((c) => c.id === att.customerId);
            const staff = db.staff.find((s) => s.id === att.scannedByStaffId);
            return (
              <div
                key={att.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
              >
                <div>
                  <div className="font-semibold">{cust?.fullName || att.customerId}</div>
                  <div className="text-xs text-slate-500">
                    Xodim: {staff?.fullName || att.scannedByStaffId} · Usul:{' '}
                    {att.checkInMethod.toUpperCase()}
                  </div>
                </div>
                <div className="text-right">
                  <Badge tone="emerald">Tasdiqlangan</Badge>
                  <div className="mt-1 font-mono text-xs text-slate-400">
                    {formatDateTimeUz(att.timestamp)}
                  </div>
                </div>
              </div>
            );
          })}
          {metrics.todayAttendance.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">Bugun hali tashriflar yo‘q.</p>
          )}
        </div>
      );
    }

    if (
      drillKey === 'total_revenue' ||
      drillKey === 'membership_revenue' ||
      drillKey === 'product_revenue' ||
      drillKey === 'net_profit'
    ) {
      const list = metrics.periodPayments.filter((p) => {
        if (drillKey === 'membership_revenue') return p.category === 'membership';
        if (drillKey === 'product_revenue') return p.category === 'product_sale';
        return true;
      });
      return (
        <div className="space-y-2.5">
          {drillKey === 'net_profit' && (
            <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
              <div className="flex justify-between">
                <span>Yalpi tushum:</span>
                <strong>{formatCurrency(metrics.totalRevenue)}</strong>
              </div>
              <div className="flex justify-between text-rose-500">
                <span>Mahsulot tannarxi (COGS):</span>
                <strong>-{formatCurrency(metrics.productCogs)}</strong>
              </div>
              <div className="flex justify-between text-rose-500">
                <span>Operatsion xarajatlar:</span>
                <strong>-{formatCurrency(metrics.operatingExpenses)}</strong>
              </div>
              <div className="mt-2 flex justify-between border-t border-emerald-500/30 pt-2 text-base font-bold">
                <span>Sof foyda:</span>
                <span>{formatCurrency(metrics.netProfit)}</span>
              </div>
            </div>
          )}
          {list.map((p) => {
            const cust = db.customers.find((c) => c.id === p.customerId);
            return (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
              >
                <div>
                  <div className="font-semibold">{p.note || p.category}</div>
                  <div className="text-xs text-slate-500">
                    {cust?.fullName || 'Mehmon'} · {p.method.toUpperCase()} ·{' '}
                    {formatDateShort(p.timestamp)}
                  </div>
                </div>
                <div className="font-mono font-bold text-emerald-500">
                  +{formatCurrency(p.amount)}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (drillKey === 'expenses') {
      return (
        <div className="space-y-2.5">
          {metrics.periodExpensesList.map((e) => (
            <div
              key={e.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
            >
              <div>
                <div className="font-semibold">{e.title}</div>
                <div className="text-xs text-slate-500">
                  {e.category.toUpperCase()} · {e.vendor} · {e.date}
                </div>
              </div>
              <div className="font-mono font-bold text-rose-500">-{formatCurrency(e.amount)}</div>
            </div>
          ))}
        </div>
      );
    }

    if (drillKey === 'outstanding_payments') {
      return (
        <div className="space-y-2.5">
          {metrics.storeDebtSales.map((sale) => {
            const cust = db.customers.find((c) => c.id === sale.customerId);
            return (
              <div
                key={sale.id}
                className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/5 p-3"
              >
                <div>
                  <div className="font-semibold">
                    {cust?.fullName || sale.customerId} <Badge tone="rose">Do‘kon qarzi</Badge>
                  </div>
                  <div className="text-xs text-slate-500">
                    {sale.receiptNumber} ·{' '}
                    {sale.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                  </div>
                </div>
                <div className="font-mono font-bold text-rose-500">
                  {formatCurrency(sale.debtAmount)}
                </div>
              </div>
            );
          })}
          {metrics.outstandingMemberships.map((m) => {
            const cust = db.customers.find((c) => c.id === m.customerId);
            const plan = db.plans.find((p) => p.id === m.planId);
            return (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
              >
                <div>
                  <div className="font-semibold">{cust?.fullName || m.customerId}</div>
                  <div className="text-xs text-slate-500">
                    {plan?.name} · To‘langan: {formatCurrency(m.amountPaid)} /{' '}
                    {formatCurrency(m.totalAmount)}
                  </div>
                </div>
                <div className="font-mono font-bold text-amber-500">
                  Qarz: {formatCurrency(m.totalAmount - m.amountPaid)}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (drillKey === 'trainer_performance') {
      return (
        <div className="space-y-2.5">
          {metrics.trainerStats.map(({ trainer, avgRating, totalReviews, sessionsCompleted }) => (
            <div
              key={trainer.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
            >
              <div className="flex items-center gap-3">
                <img
                  src={trainer.photo}
                  alt={trainer.name}
                  className="h-10 w-10 rounded-full object-cover"
                />
                <div>
                  <div className="font-semibold">{trainer.name}</div>
                  <div className="text-xs text-slate-500">
                    {trainer.specialization} · {sessionsCompleted} ta mashg‘ulot
                  </div>
                </div>
              </div>
              <div className="text-right">
                <Badge tone="amber">{avgRating > 0 ? `${avgRating} ★` : 'Baholanmagan'}</Badge>
                <div className="mt-1 text-xs text-slate-400">{totalReviews} ta izoh</div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {metrics.inventoryAlerts.map((p) => {
          const eff = getProductEffectiveStatus(p);
          return (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-white/10"
            >
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="text-xs text-slate-500">
                  SKU: {p.sku} · Qoldiq: {p.stockQuantity} (min {p.minStockLevel}) · Yaroqlilik:{' '}
                  {p.expirationDate || 'Mavjud emas'}
                </div>
              </div>
              <Badge tone={eff === 'out_of_stock' ? 'rose' : 'amber'}>
                {eff === 'low_stock' ? 'Kam qoldiq' : eff === 'out_of_stock' ? 'Tugagan' : 'Muddati yaqin'}
              </Badge>
            </div>
          );
        })}
      </div>
    );
  };

  const maxSold = Math.max(1, ...metrics.topSellingProducts.map((x) => x.sold));

  return (
    <div className="space-y-5">
      {smsNotice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-500">
          <span>{smsNotice}</span>
          <button onClick={() => setSmsNotice(null)} className="underline">
            Yopish
          </button>
        </div>
      )}

      {/* Davr filtri va Eksport */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-white/8 dark:bg-[#11181F]/90">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['daily', 'weekly', 'monthly', 'quarterly', 'yearly'] as ReportPeriod[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                period === p
                  ? 'khan-btn-glow bg-emerald-500 text-slate-950'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
              }`}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
            Excel
          </button>
          <button
            onClick={handleExportPdf}
            className="khan-btn-glow inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Download className="h-4 w-4" />
            PDF Hisobot
          </button>
        </div>
      </div>

      {/* 4 Glowing Cyan-Teal Hero KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {heroCards.map((card) => (
          <button
            key={card.key}
            onClick={() => {
              setDrillSearch('');
              setDrillKey(card.key);
            }}
            className="khan-glow-card group rounded-2xl border bg-white p-5 text-left transition hover:-translate-y-0.5 dark:bg-gradient-to-br dark:from-[#0F2427]/85 dark:via-[#0F171E] dark:to-[#0C1217]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-300">
                  {card.label}
                </div>
                <div className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {card.value}
                </div>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 shadow-lg shadow-emerald-500/30">
                {card.icon}
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
              <span>{card.sub}</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
            </div>
          </button>
        ))}
      </div>

      {/* 3-Column Middle Showcase Row (Chart + Top Sklad & Low Stock + Expiring Bot SMS) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Left: Mijozlar faolligi & Tushum Spline Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#10171E]">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">Mijozlar faolligi va Tushum</h3>
              <p className="text-xs text-slate-400">Kunlik tashriflar & tushum ({PERIOD_LABELS[period]})</p>
            </div>
            <Badge tone="emerald">Jonli</Badge>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={financialSeries}>
                <defs>
                  <linearGradient id="khanGlowArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00dfc8" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#00dfc8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#64748b" />
                <YAxis tick={{ fontSize: 10 }} stroke="#64748b" allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1015',
                    borderColor: 'rgba(0,223,200,0.35)',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="visits"
                  name="Tashriflar"
                  stroke="#00dfc8"
                  fill="url(#khanGlowArea)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Center: Sklad & Do'kon (Eng ko'p sotilgan + Kam qoldiq ogohlantirishi) */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#10171E]">
          <div>
            <h3 className="font-display text-base font-bold">Sklad & Do‘kon</h3>
            <p className="mb-4 text-xs text-slate-400">Eng ko‘p sotilgan mahsulotlar</p>
            <div className="space-y-3.5">
              {metrics.topSellingProducts.map(({ product, sold }) => (
                <div key={product.id}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="truncate pr-2 font-semibold">{product.name}</span>
                    <span className="shrink-0 font-mono font-bold text-slate-300">
                      {sold} dona
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                      style={{ width: `${Math.max(12, Math.round((sold / maxSold) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => setDrillKey('inventory_alerts')}
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-left transition hover:bg-rose-500/15"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Skladda kam qoldi ({metrics.inventoryAlerts.length}):
            </div>
            <div className="mt-1 truncate text-[11px] text-rose-300/90">
              {metrics.inventoryAlerts.length > 0
                ? metrics.inventoryAlerts
                    .map((p) => `${p.name.split(' (')[0]} (${p.stockQuantity} dona)`)
                    .join(', ')
                : 'Barcha mahsulotlar yetarli'}
            </div>
          </button>
        </div>

        {/* Right: Muddati tugayotgan mijozlar + Bot SMS */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#10171E]">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold">Muddati tugayotgan mijozlar</h3>
                <p className="text-xs text-slate-400">3 kun va undan kam qoldi</p>
              </div>
              <button
                onClick={() => {
                  void runScheduledNotifications().then((r) =>
                    setSmsNotice(
                      `Telegram eslatma tekshirildi: ${r.sentCount} ta yuborildi (${r.skippedDuplicates} ta dublikat to‘xtatildi).`
                    )
                  );
                }}
                className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/25"
              >
                Bot SMS yuborish
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-12 border-b border-slate-100 pb-1.5 text-[11px] font-semibold text-slate-400 dark:border-white/10">
                <span className="col-span-5">Mijoz</span>
                <span className="col-span-4">Qolgan muddat</span>
                <span className="col-span-3 text-right">Bot SMS</span>
              </div>
              {metrics.expiringSoonMembers.map(({ customer, daysLeft }) => {
                const notified = db.notifications.some(
                  (n) =>
                    n.customerId === customer.id &&
                    n.trigger.startsWith('expiry_') &&
                    toLocalDateKey(n.timestamp) === todayStr
                );
                return (
                  <div
                    key={customer.id}
                    className="grid grid-cols-12 items-center border-b border-slate-100/60 py-1.5 dark:border-white/5"
                  >
                    <span className="col-span-5 truncate font-semibold">{customer.fullName}</span>
                    <span className="col-span-4 font-semibold text-rose-400">
                      {daysLeft === 0 ? 'Bugun tugaydi' : `${daysLeft} kun qoldi`}
                    </span>
                    <span className="col-span-3 text-right">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          notified
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {notified ? 'Yuborildi' : 'Navbatda'}
                      </span>
                    </span>
                  </div>
                );
              })}
              {metrics.expiringSoonMembers.length === 0 && (
                <p className="py-6 text-center text-slate-400">Yaqin 3 kunda tugaydiganlar yo‘q</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Row: Murabbiylar reytingi va Feedback */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#10171E]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base font-bold">Murabbiylar reytingi va Feedback</h3>
          <Badge tone="amber">{metrics.avgTrainerRating} ★ umumiy reyting</Badge>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {metrics.trainerStats.map(({ trainer, avgRating, totalReviews, latestReview }) => (
            <div
              key={trainer.id}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/8 dark:bg-[#141D25]"
            >
              <div className="flex items-center gap-3">
                <img
                  src={trainer.photo}
                  alt={trainer.name}
                  className="h-11 w-11 rounded-full border border-emerald-500/40 object-cover"
                />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{trainer.name}</div>
                  <div className="flex items-center gap-1 text-xs text-amber-400">
                    <span>{avgRating > 0 ? avgRating : '—'}</span>
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    <span className="text-slate-400">· {totalReviews} ta baho</span>
                  </div>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                {latestReview ? `"${latestReview.comment}"` : 'Hali sharh qoldirilmagan.'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Operational KPI Strip + Segmentation */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:col-span-3 xl:grid-cols-4">
          {secondaryCards.map((card) => (
            <button
              key={card.key}
              onClick={() => {
                setDrillSearch('');
                setDrillKey(card.key);
              }}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-emerald-500/50 dark:border-white/8 dark:bg-[#10171E]"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                {card.icon}
              </div>
              <div className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white">
                {card.value}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-slate-400">{card.sub}</div>
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#10171E]">
          <h4 className="font-display text-sm font-bold">Mijozlar segmentatsiyasi</h4>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={segmentationData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={36}
                  outerRadius={54}
                  paddingAngle={4}
                >
                  {segmentationData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
            <div className="rounded-lg bg-amber-500/10 p-1.5">
              <div className="font-bold text-amber-500">{metrics.absent7}</div>
              <div className="text-slate-400">≥7k yo‘q</div>
            </div>
            <div className="rounded-lg bg-orange-500/10 p-1.5">
              <div className="font-bold text-orange-500">{metrics.absent14}</div>
              <div className="text-slate-400">≥14k yo‘q</div>
            </div>
            <div className="rounded-lg bg-rose-500/10 p-1.5">
              <div className="font-bold text-rose-500">{metrics.absent30}</div>
              <div className="text-slate-400">≥30k yo‘q</div>
            </div>
          </div>
        </div>
      </div>

      <Drawer
        open={drillKey !== null}
        onClose={() => setDrillKey(null)}
        title={
          [...heroCards, ...secondaryCards].find((k) => k.key === drillKey)?.label ||
          'Batafsil ma’lumotlar'
        }
        subtitle="Markaziy bazadan jonli tafsilotlar"
      >
        <div className="mb-4">
          <input
            type="text"
            value={drillSearch}
            onChange={(e) => setDrillSearch(e.target.value)}
            placeholder="Ism, ID yoki telefon raqam bo‘yicha qidirish..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-white/5"
          />
        </div>
        {renderDrillDownContent()}
      </Drawer>
    </div>
  );
};
