import React, { useMemo, useState } from 'react';
import { Package, QrCode, ShoppingCart, Users } from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { useFitness } from '../../store/fitnessStore';
import type { Permission } from '../../types/fitness';
import { ROLE_LABELS_UZ, hasPermission } from '../../utils/rbac';
import { CeoInventory } from '../ceo/CeoInventory';
import { StaffCustomersSplit } from './StaffCustomersSplit';
import { StaffPos } from './StaffPos';
import { StaffQrScanner } from './StaffQrScanner';

export const StaffPanelPage: React.FC = () => {
  const { currentUser } = useFitness();

  const allTabs: (NavItem & { permission: Permission })[] = useMemo(
    () => [
      {
        id: 'qr',
        label: 'QR Kirish Skaneri',
        icon: <QrCode className="h-4 w-4" />,
        permission: 'scan_qr_checkin',
      },
      {
        id: 'pos',
        label: 'Do‘kon Sotuvi (POS)',
        icon: <ShoppingCart className="h-4 w-4" />,
        permission: 'operate_pos',
      },
      {
        id: 'inventory',
        label: 'Sklad (Qoldiq va Sotuv)',
        icon: <Package className="h-4 w-4" />,
        permission: 'manage_inventory',
      },
      {
        id: 'customers',
        label: 'Mijozlar (Zal / Do‘kon)',
        icon: <Users className="h-4 w-4" />,
        permission: 'scan_qr_checkin',
      },
    ],
    []
  );

  // Also allow Warehouse Manager / Cashier / Receptionist to see Sklad & Sotuv smoothly
  const permittedTabs = useMemo(
    () =>
      allTabs.filter((t) => {
        if (t.id === 'inventory') {
          return (
            hasPermission(currentUser.role, 'manage_inventory') ||
            hasPermission(currentUser.role, 'operate_pos')
          );
        }
        return hasPermission(currentUser.role, t.permission);
      }),
    [allTabs, currentUser.role]
  );

  const [activeTab, setActiveTab] = useState('qr');
  const effectiveTab = permittedTabs.some((t) => t.id === activeTab)
    ? activeTab
    : permittedTabs[0]?.id || 'none';

  return (
    <AppShell
      area="staff"
      title={permittedTabs.find((n) => n.id === effectiveTab)?.label || 'Xodimlar Paneli'}
      navItems={permittedTabs}
      activeTab={effectiveTab}
      onSelectTab={setActiveTab}
    >
      {permittedTabs.length === 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-600 dark:text-amber-300">
          <strong>Kirish cheklangan:</strong> <strong>{ROLE_LABELS_UZ[currentUser.role]}</strong>{' '}
          rolida Xodimlar Paneli bo‘limlariga ruxsat mavjud emas.
        </div>
      )}

      {effectiveTab === 'qr' && <StaffQrScanner />}
      {effectiveTab === 'pos' && <StaffPos />}
      {effectiveTab === 'inventory' && <CeoInventory />}
      {effectiveTab === 'customers' && <StaffCustomersSplit />}
    </AppShell>
  );
};
