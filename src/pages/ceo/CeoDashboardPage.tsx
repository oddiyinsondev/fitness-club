import React, { useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  CreditCard,
  LayoutDashboard,
  Package,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { useFitness } from '../../store/fitnessStore';
import type { Permission } from '../../types/fitness';
import { ROLE_LABELS_UZ, hasPermission } from '../../utils/rbac';
import { CeoCustomers } from './CeoCustomers';
import { CeoFinance } from './CeoFinance';
import { CeoInventory } from './CeoInventory';
import { CeoMemberships } from './CeoMemberships';
import { CeoOverview } from './CeoOverview';
import { CeoPayroll } from './CeoPayroll';
import { CeoStaffAudit } from './CeoStaffAudit';
import { CeoTrainers } from './CeoTrainers';

export const CeoDashboardPage: React.FC = () => {
  const { currentUser } = useFitness();

  const allTabs: (NavItem & { permission: Permission })[] = useMemo(
    () => [
      {
        id: 'overview',
        label: 'Umumiy Tahlil',
        icon: <LayoutDashboard className="h-4 w-4" />,
        permission: 'view_ceo_dashboard',
      },
      {
        id: 'customers',
        label: 'Mijozlar Bazasi',
        icon: <Users className="h-4 w-4" />,
        permission: 'manage_customers',
      },
      {
        id: 'memberships',
        label: 'Abonementlar',
        icon: <CreditCard className="h-4 w-4" />,
        permission: 'manage_memberships',
      },
      {
        id: 'trainers',
        label: 'Trenerlar va Baholar',
        icon: <Award className="h-4 w-4" />,
        permission: 'manage_trainers',
      },
      {
        id: 'inventory',
        label: 'Ombor va Mahsulotlar',
        icon: <Package className="h-4 w-4" />,
        permission: 'manage_inventory',
      },
      {
        id: 'finance',
        label: 'Moliya (P&L)',
        icon: <Wallet className="h-4 w-4" />,
        permission: 'manage_finance',
      },
      {
        id: 'payroll',
        label: 'Xodimlar Oyliklari',
        icon: <Calculator className="h-4 w-4" />,
        permission: 'manage_finance',
      },
      {
        id: 'staff_audit',
        label: 'Xodimlar, Bot va Audit',
        icon: <ShieldCheck className="h-4 w-4" />,
        permission: 'view_audit_logs',
      },
    ],
    []
  );

  const permittedTabs = useMemo(
    () => allTabs.filter((t) => hasPermission(currentUser.role, t.permission)),
    [allTabs, currentUser.role]
  );

  const [activeTab, setActiveTab] = useState('overview');
  const effectiveTab = permittedTabs.some((t) => t.id === activeTab)
    ? activeTab
    : permittedTabs[0]?.id || 'none';

  return (
    <AppShell
      area="ceo"
      title={permittedTabs.find((n) => n.id === effectiveTab)?.label || 'CEO Boshqaruv'}
      navItems={permittedTabs}
      activeTab={effectiveTab}
      onSelectTab={setActiveTab}
    >
      {permittedTabs.length === 0 ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-600 dark:text-amber-300">
          <strong>RBAC Cheklovi:</strong> Sizning faol rolingiz (
          <strong>{ROLE_LABELS_UZ[currentUser.role]}</strong>) CEO Boshqaruv Paneli bo‘limlariga
          kirish huquqiga ega emas. Yon menyudan <strong>CEO</strong> yoki <strong>Menejer</strong>{' '}
          roliga o‘ting yoxud <strong>Xodimlar Paneli</strong>ga kiring.
        </div>
      ) : null}

      {effectiveTab === 'overview' && <CeoOverview />}
      {effectiveTab === 'customers' && <CeoCustomers />}
      {effectiveTab === 'memberships' && <CeoMemberships />}
      {effectiveTab === 'trainers' && <CeoTrainers />}
      {effectiveTab === 'inventory' && <CeoInventory />}
      {effectiveTab === 'finance' && <CeoFinance />}
      {effectiveTab === 'payroll' && <CeoPayroll />}
      {effectiveTab === 'staff_audit' && <CeoStaffAudit />}
    </AppShell>
  );
};
