import type { Permission, UserRole } from '../types/fitness';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  CEO: [
    'view_ceo_dashboard',
    'manage_customers',
    'manage_memberships',
    'scan_qr_checkin',
    'operate_pos',
    'apply_large_discount',
    'manage_inventory',
    'manage_trainers',
    'manage_finance',
    'manage_staff_rbac',
    'view_audit_logs',
    'send_campaigns',
    'export_reports',
  ],
  Manager: [
    'view_ceo_dashboard',
    'manage_customers',
    'manage_memberships',
    'scan_qr_checkin',
    'operate_pos',
    'apply_large_discount',
    'manage_inventory',
    'manage_trainers',
    'manage_finance',
    'view_audit_logs',
    'send_campaigns',
    'export_reports',
  ],
  Administrator: [
    'manage_customers',
    'manage_memberships',
    'scan_qr_checkin',
    'operate_pos',
    'manage_inventory',
    'manage_trainers',
    'view_audit_logs',
    'send_campaigns',
  ],
  Receptionist: [
    'manage_customers',
    'manage_memberships',
    'scan_qr_checkin',
    'operate_pos',
  ],
  Cashier: ['operate_pos', 'scan_qr_checkin'],
  'Warehouse Manager': ['manage_inventory', 'export_reports'],
  Trainer: ['manage_trainers'],
};

export const ALL_ROLES: UserRole[] = [
  'CEO',
  'Manager',
  'Administrator',
  'Receptionist',
  'Cashier',
  'Warehouse Manager',
  'Trainer',
];

export const ROLE_LABELS_UZ: Record<UserRole, string> = {
  CEO: 'CEO (Bosh direktor)',
  Manager: 'Menejer',
  Administrator: 'Administrator',
  Receptionist: 'Resepshn',
  Cashier: 'Kassir',
  'Warehouse Manager': 'Ombor mudiri',
  Trainer: 'Trener',
};

export const PERMISSION_LABELS: Record<Permission, string> = {
  view_ceo_dashboard: 'CEO Boshqaruv va Tahlil',
  manage_customers: 'Mijozlar bazasi va holati',
  manage_memberships: 'Abonementlar va muzlatish/uzaytirish',
  scan_qr_checkin: 'QR Kirish nazorati',
  operate_pos: 'POS Kassa va sotuv',
  apply_large_discount: 'Katta chegirmalar (>10%)',
  manage_inventory: 'Ombor va tovar harakati',
  manage_trainers: 'Trenerlar va mashg‘ulotlar',
  manage_finance: 'Moliya va xarajatlar daftari',
  manage_staff_rbac: 'Xodimlar va RBAC ruxsatlar',
  view_audit_logs: 'Xavfsizlik audit jurnali',
  send_campaigns: 'Telegram kampaniya va bildirishnomalar',
  export_reports: 'Excel va PDF hisobot yuklash',
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
