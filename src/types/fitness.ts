export type UserRole =
  | 'CEO'
  | 'Manager'
  | 'Administrator'
  | 'Receptionist'
  | 'Cashier'
  | 'Warehouse Manager'
  | 'Trainer';

export type Permission =
  | 'view_ceo_dashboard'
  | 'manage_customers'
  | 'manage_memberships'
  | 'scan_qr_checkin'
  | 'operate_pos'
  | 'apply_large_discount'
  | 'manage_inventory'
  | 'manage_trainers'
  | 'manage_finance'
  | 'manage_staff_rbac'
  | 'view_audit_logs'
  | 'send_campaigns'
  | 'export_reports';

export interface StaffUser {
  id: string;
  fullName: string;
  role: UserRole;
  email: string;
  phone: string;
  avatar: string;
  pinCode: string;
  status: 'active' | 'suspended';
  lastLogin: string;
  maxDiscountPercent: number;
  baseSalary: number;
  commissionPercent: number;
}

export interface PayrollRecord {
  id: string;
  staffId: string;
  month: string; // YYYY-MM
  baseSalary: number;
  salesTotal: number;
  commissionAmount: number;
  sessionsCount: number;
  sessionBonus: number;
  manualBonus: number;
  deductions: number;
  netSalary: number;
  status: 'paid';
  paidAt: string;
  paidByStaffId: string;
  note?: string;
}

export type CustomerAccountStatus = 'active' | 'blocked' | 'archived';

export type ActivityClassification =
  | 'New'
  | 'Active'
  | 'Inactive'
  | 'Frozen'
  | 'Expired'
  | 'Potential';

export interface Customer {
  id: string; // e.g., FC-1001
  fullName: string;
  phone: string;
  telegramId: string;
  telegramUsername?: string;
  birthday?: string; // YYYY-MM-DD
  avatar: string;
  registrationDate: string; // ISO
  assignedTrainerId?: string;
  accountStatus: CustomerAccountStatus;
  notes?: string;
  hasPurchasedMembership: boolean;
}

export type PlanType =
  | 'monthly'
  | '3_months'
  | '6_months'
  | 'annual'
  | 'single_visit'
  | 'personal_training';

export interface MembershipPlan {
  id: string;
  name: string;
  type: PlanType;
  durationDays: number;
  price: number;
  visitsLimit: number | null;
  ptSessionsIncluded: number;
  description: string;
  isActive: boolean;
}

export type MembershipStatus = 'active' | 'frozen' | 'expired' | 'cancelled';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface Membership {
  id: string;
  customerId: string;
  planId: string;
  startDate: string; // ISO date
  endDate: string; // ISO date
  freezeDaysUsed: number;
  frozenUntil?: string;
  status: MembershipStatus;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  totalAmount: number;
  remainingVisits: number | null;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'telegram_pay' | 'debt';
export type RevenueCategory = 'membership' | 'product_sale' | 'additional_service';

export interface Payment {
  id: string;
  customerId?: string;
  membershipId?: string;
  saleId?: string;
  amount: number;
  method: PaymentMethod;
  category: RevenueCategory;
  status: 'completed' | 'pending' | 'refunded';
  timestamp: string;
  recordedByStaffId: string;
  note?: string;
}

export interface AttendanceRecord {
  id: string;
  customerId: string;
  membershipId?: string;
  timestamp: string;
  scannedByStaffId: string;
  decision: 'approved' | 'rejected';
  rejectionReason?: string;
  tokenNonce?: string;
  checkInMethod: 'qr' | 'manual';
}

export interface Trainer {
  id: string;
  name: string;
  photo: string;
  specialization: string;
  experienceYears: number;
  workSchedule: string;
  bio: string;
  hourlyRate: number;
  status: 'active' | 'on_leave';
}

export interface TrainingSession {
  id: string;
  trainerId: string;
  customerId: string;
  date: string; // YYYY-MM-DD
  timeSlot: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  notes?: string;
}

export interface TrainerReview {
  id: string;
  trainerId: string;
  customerId: string;
  sessionId: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}

export type ProductCategory =
  | 'Protein'
  | 'Creatine'
  | 'BCAA'
  | 'Water'
  | 'Energy Drinks'
  | 'Sports Accessories'
  | 'Other';

export interface Supplier {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
}

export type ProductStatus = 'active' | 'low_stock' | 'out_of_stock' | 'discontinued';

export interface Product {
  id: string;
  name: string;
  image: string;
  sku: string;
  barcode: string;
  category: ProductCategory;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  minStockLevel: number;
  expirationDate?: string; // YYYY-MM-DD
  supplierId: string;
  status: ProductStatus;
}

export type InventoryMovementType =
  | 'entry'
  | 'deduction'
  | 'sale'
  | 'return'
  | 'adjustment'
  | 'transfer';

export interface InventoryMovement {
  id: string;
  productId: string;
  type: InventoryMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  unitCost: number;
  reason: string;
  staffId: string;
  timestamp: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  customerId?: string;
  items: SaleItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  debtAmount: number;
  paymentStatus: 'paid' | 'debt';
  profitAmount: number;
  paymentMethod: PaymentMethod;
  staffId: string;
  timestamp: string;
  status: 'completed' | 'refunded';
}

export type ExpenseCategory =
  | 'salaries'
  | 'rent'
  | 'utilities'
  | 'equipment'
  | 'marketing'
  | 'maintenance'
  | 'other';

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  vendor: string;
  recordedByStaffId: string;
  notes?: string;
}

export type NotificationTrigger =
  | 'expiry_3d'
  | 'expiry_2d'
  | 'expiry_1d'
  | 'expiry_0d'
  | 'payment_success'
  | 'membership_renewal'
  | 'birthday'
  | 'inactivity_7d'
  | 'inactivity_14d'
  | 'inactivity_30d'
  | 'promo_campaign'
  | 'low_stock'
  | 'checkin_confirmed'
  | 'support_reply';

export interface NotificationLog {
  id: string;
  customerId?: string;
  recipientLabel: string;
  telegramChatId?: string;
  trigger: NotificationTrigger;
  message: string;
  channel: 'telegram_bot' | 'in_app';
  status: 'sent' | 'simulated' | 'failed';
  dedupKey: string;
  timestamp: string;
  errorDetail?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  tag: 'announcement' | 'promotion' | 'event';
  validUntil?: string;
  createdAt: string;
  isActive: boolean;
}

export interface PromoCode {
  id: string;
  code: string;
  title: string;
  description: string;
  discountPercent: number;
  isActive: boolean;
  usageCount: number;
}

export interface PromoWinner {
  id: string;
  customerId: string;
  promoTitle: string;
  rewardLabel: string;
  bonusDays: number;
  awardedByStaffId: string;
  awardedAt: string;
}

export interface SupportTicket {
  id: string;
  customerId: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
  reply?: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  timestamp: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface ActivityRules {
  newCustomerDays: number; // default 14
  inactiveAfterDays: number; // default 14
  checkInCooldownMinutes: number; // default 120
  qrTokenTtlSeconds: number; // default 60
  sendCheckInNotification: boolean;
}

export interface TelegramConfig {
  botUsername: string;
  defaultTestChatId: string;
  liveApiEnabled: boolean;
  miniAppUrl: string;
}

export interface FitnessDatabase {
  environment: 'demo' | 'production';
  staff: StaffUser[];
  customers: Customer[];
  plans: MembershipPlan[];
  memberships: Membership[];
  payments: Payment[];
  attendance: AttendanceRecord[];
  usedQrNonces: string[];
  trainers: Trainer[];
  sessions: TrainingSession[];
  reviews: TrainerReview[];
  suppliers: Supplier[];
  products: Product[];
  inventoryMovements: InventoryMovement[];
  sales: Sale[];
  expenses: Expense[];
  payrollRecords: PayrollRecord[];
  notifications: NotificationLog[];
  announcements: Announcement[];
  promoCodes: PromoCode[];
  promoWinners: PromoWinner[];
  supportTickets: SupportTicket[];
  auditLogs: AuditLog[];
  activityRules: ActivityRules;
  telegramConfig: TelegramConfig;
}
