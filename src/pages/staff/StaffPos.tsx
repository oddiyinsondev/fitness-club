import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import type { PaymentMethod, ProductCategory, Sale } from '../../types/fitness';
import {
  formatCurrency,
  formatDateTimeUz,
  getCustomerAttendanceStats,
  getCustomerStoreDebt,
  getLatestMembership,
  getStockVisualState,
  isMembershipCurrentlyValid,
} from '../../utils/analytics';
import { exportPosReceiptPdf } from '../../utils/exports';

const CATEGORIES: ('ALL' | ProductCategory)[] = [
  'ALL',
  'Protein',
  'Creatine',
  'BCAA',
  'Water',
  'Energy Drinks',
  'Sports Accessories',
  'Other',
];

const CAT_UZ: Record<'ALL' | ProductCategory, string> = {
  ALL: 'Barchasi',
  Protein: 'Proteinlar',
  Creatine: 'Kreatin',
  BCAA: 'BCAA & Vitaminlar',
  Water: 'Suv',
  'Energy Drinks': 'Energetiklar',
  'Sports Accessories': 'Aksessuarlar',
  Other: 'Boshqalar',
};

export const StaffPos: React.FC = () => {
  const { db, currentUser, processPosSale, settleStoreDebt } = useFitness();
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [category, setCategory] = useState<'ALL' | ProductCategory>('ALL');
  const [cart, setCart] = useState<{ productId: string; quantity: number }[]>([]);
  const [customerId, setCustomerId] = useState(db.customers[0]?.id || '');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  const visibleProducts = useMemo(() => {
    const q = search.toLowerCase();
    return db.products.filter((p) => {
      if (category !== 'ALL' && p.category !== category) return false;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [db.products, category, search]);

  const lowStockProducts = useMemo(
    () => db.products.filter((p) => p.stockQuantity <= p.minStockLevel),
    [db.products]
  );

  const stockHealthPercent = useMemo(() => {
    if (db.products.length === 0) return 100;
    const okCount = db.products.filter((p) => p.stockQuantity > p.minStockLevel).length;
    return Math.round((okCount / db.products.length) * 100);
  }, [db.products]);

  const selectedCustomer = useMemo(
    () => db.customers.find((c) => c.id === customerId) || null,
    [db.customers, customerId]
  );
  const selectedCustomerMembership = useMemo(
    () => (selectedCustomer ? getLatestMembership(selectedCustomer.id, db.memberships) : undefined),
    [selectedCustomer, db.memberships]
  );
  const selectedCustomerVisits = useMemo(
    () =>
      selectedCustomer
        ? getCustomerAttendanceStats(selectedCustomer.id, db.attendance).totalVisits
        : 0,
    [selectedCustomer, db.attendance]
  );
  const selectedCustomerDebt = useMemo(() => {
    if (!customerId) return 0;
    return getCustomerStoreDebt(customerId, db.sales).totalDebt;
  }, [customerId, db.sales]);

  const addToCart = (productId: string) => {
    setErrorMsg(null);
    const prod = db.products.find((p) => p.id === productId);
    if (!prod || prod.stockQuantity <= 0) {
      setErrorMsg('Mahsulot omborda qolmagan.');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      if (existing) {
        if (existing.quantity + 1 > prod.stockQuantity) {
          setErrorMsg(`${prod.name} uchun omborda faqat ${prod.stockQuantity} dona mavjud.`);
          return prev;
        }
        return prev.map((i) =>
          i.productId === productId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    const match = db.products.find(
      (p) => p.barcode.toLowerCase() === code || p.sku.toLowerCase() === code
    );
    if (!match) {
      setErrorMsg(`"${barcodeInput}" shtrix-kod yoki SKU bo‘yicha mahsulot topilmadi.`);
      return;
    }
    addToCart(match.id);
    setBarcodeInput('');
  };

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const prod = db.products.find((p) => p.id === item.productId);
      return sum + (prod ? prod.sellingPrice * item.quantity : 0);
    }, 0);
  }, [cart, db.products]);

  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const total = Math.max(0, subtotal - discountAmount);
  const totalCartUnits = cart.reduce((s, i) => s + i.quantity, 0);

  const handleCheckout = () => {
    const res = processPosSale({
      customerId: customerId || undefined,
      items: cart,
      discountPercent,
      paymentMethod,
    });
    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Sotuv amalga oshmadi.');
      return;
    }
    setCompletedSale(res.data);
    setCart([]);
    setDiscountPercent(0);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-5">
      {/* Top POS Search / Barcode + Sklad Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-white/8 dark:bg-[#10171E]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Mahsulot nomi, SKU yoki shtrix-kodni qidirish..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-[#0A0F14]"
          />
        </div>
        <form onSubmit={handleBarcodeSubmit} className="flex gap-1.5">
          <div className="relative">
            <Barcode className="absolute left-3 top-2.5 h-4 w-4 text-emerald-500" />
            <input
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Shtrix-kod + Enter"
              className="w-44 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 font-mono text-xs outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-[#0A0F14]"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
          >
            Skan
          </button>
        </form>
        <div className="hidden items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs xl:flex dark:border-white/10 dark:bg-[#0A0F14]">
          <span>
            Smena: <strong className="text-emerald-400">Ochiq</strong>
          </span>
          <span>
            Sklad holati: <strong className="text-emerald-400">{stockHealthPercent}% to‘la</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Categories + 2-Column Horizontal Product Cards + Low Stock Alert */}
        <div className="space-y-4 xl:col-span-8">
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-white/8">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  category === c
                    ? 'khan-btn-glow bg-emerald-500 text-slate-950'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5'
                }`}
              >
                {CAT_UZ[c]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleProducts.map((p) => {
              const stockState = getStockVisualState(p);
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border bg-white p-3.5 transition hover:border-emerald-500/60 dark:bg-[#10171E] ${stockState.cardBorderClass}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={p.image}
                      alt={p.name}
                      className="h-14 w-14 shrink-0 rounded-xl bg-white object-cover p-0.5"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {p.name}
                      </div>
                      <div className="mt-0.5 font-display text-sm font-bold text-emerald-400">
                        {formatCurrency(p.sellingPrice)}
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                            stockState.tier === 'out' || stockState.tier === 'critical'
                              ? 'bg-rose-500/20 text-rose-400'
                              : stockState.tier === 'low'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          Skladda: {p.stockQuantity} dona
                        </span>
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                          <div
                            className={`h-full rounded-full ${stockState.barColorClass}`}
                            style={{ width: `${stockState.percent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <button
                    disabled={p.stockQuantity <= 0}
                    onClick={() => addToCart(p.id)}
                    className="shrink-0 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-400 transition hover:bg-emerald-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    + Savatga
                  </button>
                </div>
              );
            })}
          </div>

          {lowStockProducts.length > 0 && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Sklad ogohlantirishlari:
              </div>
              <div className="mt-1 text-rose-300/90">
                Skladda kam qoldi:{' '}
                {lowStockProducts
                  .map((p) => `${p.name} (${p.stockQuantity} dona)`)
                  .join(', ')}
              </div>
            </div>
          )}
        </div>

        {/* Right: Scanned/Selected Customer Card + POS Cart */}
        <div className="space-y-4 xl:col-span-4">
          {/* Customer Glow Card */}
          <div className="khan-glow-card rounded-2xl border bg-white p-4 dark:bg-[#10171E]">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-emerald-400">
              <span className="flex items-center gap-1.5">
                <UserCheck className="h-4 w-4" />
                Skaner / Tanlangan mijoz
              </span>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="max-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 dark:border-white/10 dark:bg-[#090E12] dark:text-slate-200"
              >
                <option value="">Tashqi xaridor (Mehmon)</option>
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.id})
                  </option>
                ))}
              </select>
            </div>

            {selectedCustomer ? (
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={selectedCustomer.avatar}
                  alt={selectedCustomer.fullName}
                  className="h-11 w-11 rounded-full border border-emerald-500/40 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{selectedCustomer.fullName}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Badge
                      tone={
                        isMembershipCurrentlyValid(selectedCustomerMembership) ? 'emerald' : 'rose'
                      }
                    >
                      {isMembershipCurrentlyValid(selectedCustomerMembership)
                        ? 'Faol a’zo'
                        : 'Muddati tugagan'}
                    </Badge>
                    <span className="text-slate-400">Kelgan: {selectedCustomerVisits} marta</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">Tashqi xaridor sifatida sotuv</div>
            )}

            {selectedCustomerDebt > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Do‘kon qarzi: {formatCurrency(selectedCustomerDebt)}
              </div>
            )}
          </div>

          {/* Cart Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#10171E]">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold">
                  <ShoppingCart className="h-4 w-4 text-emerald-500" />
                  Sotuv savati ({cart.length} mahsulot)
                </h3>
                {cart.length > 0 && (
                  <button
                    onClick={() => setCart([])}
                    className="text-xs text-rose-400 hover:underline"
                  >
                    Tozalash
                  </button>
                )}
              </div>

              {errorMsg && (
                <div className="mb-3 rounded-xl bg-rose-500/10 p-2.5 text-xs text-rose-400">
                  {errorMsg}
                </div>
              )}

              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {cart.map((item) => {
                  const prod = db.products.find((p) => p.id === item.productId);
                  if (!prod) return null;
                  return (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-white/8 dark:bg-white/[0.02]"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="truncate font-semibold">{prod.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatCurrency(prod.sellingPrice)} × {item.quantity}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((x) =>
                                  x.productId === item.productId
                                    ? { ...x, quantity: x.quantity - 1 }
                                    : x
                                )
                                .filter((x) => x.quantity > 0)
                            )
                          }
                          className="rounded-lg bg-slate-100 p-1 dark:bg-white/10"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-mono font-bold">{item.quantity}</span>
                        <button
                          onClick={() => addToCart(item.productId)}
                          className="rounded-lg bg-slate-100 p-1 dark:bg-white/10"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() =>
                            setCart((prev) => prev.filter((x) => x.productId !== item.productId))
                          }
                          className="ml-1 text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {cart.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Savat bo‘sh — chap tomondan mahsulot qo‘shing.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 text-xs dark:border-white/8">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Jami mahsulotlar:</span>
                <span className="font-mono font-bold">{totalCartUnits} dona</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400">
                  Chegirma % (Max {currentUser.maxDiscountPercent}%):
                </span>
                <NumberInput
                  min={0}
                  max={currentUser.maxDiscountPercent}
                  value={discountPercent}
                  onValueChange={(val) =>
                    setDiscountPercent(Math.min(Math.max(0, val), currentUser.maxDiscountPercent))
                  }
                  className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-right font-mono dark:border-white/10 dark:bg-[#090E12]"
                />
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-amber-400">
                  <span>Chegirma summasi:</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}

              <div className="flex items-baseline justify-between border-t border-slate-100 pt-2.5 dark:border-white/8">
                <span className="font-display text-sm font-bold">JAMI:</span>
                <span
                  className={`font-display text-xl font-bold ${
                    paymentMethod === 'debt' ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {formatCurrency(total)}
                </span>
              </div>

              {/* Payment Method Tiles */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'cash', label: 'Naqd', icon: <Wallet className="h-3.5 w-3.5" /> },
                  {
                    id: 'card',
                    label: 'Uzcard / Humo',
                    icon: <CreditCard className="h-3.5 w-3.5" />,
                  },
                  { id: 'debt', label: 'Qarzga', icon: <AlertTriangle className="h-3.5 w-3.5" /> },
                ].map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id as PaymentMethod)}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-semibold transition ${
                        active
                          ? pm.id === 'debt'
                            ? 'border-rose-500 bg-rose-500/15 text-rose-400'
                            : 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                          : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300'
                      }`}
                    >
                      {pm.icon}
                      <span>{pm.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                disabled={cart.length === 0}
                onClick={handleCheckout}
                className={`w-full rounded-xl py-3 text-xs font-bold uppercase tracking-wide transition disabled:opacity-40 ${
                  paymentMethod === 'debt'
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'khan-btn-glow bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {paymentMethod === 'debt'
                  ? 'QARZGA YOZISH & SKLADDAN AYIRISH'
                  : 'SOTUVNI TASDIQLASH & CHEK CHIQARISH'}
              </button>
              {cart.length > 0 && (
                <button
                  onClick={() => setCart([])}
                  className="w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-500 dark:border-white/10 dark:text-slate-400"
                >
                  Bekor qilish
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Sales & Debt Settlement */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#10171E]">
        <div className="mb-3 flex items-center gap-2">
          <Receipt className="h-4 w-4 text-emerald-500" />
          <h3 className="font-display text-base font-bold">Oxirgi POS savdolari va do‘kon qarzlari</h3>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {db.sales.slice(0, 9).map((s) => {
            const cust = db.customers.find((c) => c.id === s.customerId);
            const isDebt = s.debtAmount > 0;
            return (
              <div
                key={s.id}
                className={`flex items-center justify-between rounded-xl border p-3 text-xs ${
                  isDebt
                    ? 'border-rose-500/50 bg-rose-500/5'
                    : 'border-slate-100 dark:border-white/8'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 font-mono font-bold">
                    <span>{s.receiptNumber}</span>
                    {isDebt && <Badge tone="rose">QARZ</Badge>}
                  </div>
                  <div className="text-slate-400">
                    {cust?.fullName || 'Mehmon'} · {formatDateTimeUz(s.timestamp)}
                  </div>
                  <div
                    className={`mt-0.5 font-semibold ${
                      isDebt ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {formatCurrency(s.totalAmount)}
                  </div>
                </div>
                <div>
                  {isDebt ? (
                    <button
                      onClick={() => void settleStoreDebt(s.id, 'cash')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 font-bold text-slate-950"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Yopish
                    </button>
                  ) : (
                    <button
                      onClick={() => setCompletedSale(s)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold hover:border-emerald-500 dark:border-white/10"
                    >
                      Chek
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Receipt Modal */}
      <Modal
        open={completedSale !== null}
        onClose={() => setCompletedSale(null)}
        title="POS Sotuv Cheki"
        subtitle={completedSale ? `Chek #${completedSale.receiptNumber}` : ''}
      >
        {completedSale && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 p-4 font-mono dark:border-white/10">
              <div className="mb-3 rounded-xl bg-[#080C10] px-3 py-2.5 text-center">
                <img
                  src="/khanfit-logo.webp"
                  alt="KHAN FIT Fitness Club"
                  className="mx-auto h-11 w-auto object-contain"
                />
                <div className="mt-1 text-[10px] font-semibold tracking-widest text-emerald-400">
                  KHAN FIT CLUB · RASMIY SAVDO CHEKI
                </div>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Chek: {completedSale.receiptNumber}</span>
                <span>{formatDateTimeUz(completedSale.timestamp)}</span>
              </div>
              <hr className="my-2 border-slate-200 dark:border-white/10" />
              {completedSale.items.map((it) => (
                <div key={it.productId} className="flex justify-between py-0.5">
                  <span>
                    {it.productName} ×{it.quantity}
                  </span>
                  <span>{formatCurrency(it.lineTotal)}</span>
                </div>
              ))}
              <hr className="my-2 border-slate-200 dark:border-white/10" />
              <div className="flex justify-between text-sm font-bold">
                <span>
                  {completedSale.debtAmount > 0 ? 'QARZGA YOZILDI' : 'JAMI'} (
                  {completedSale.paymentMethod.toUpperCase()})
                </span>
                <span
                  className={completedSale.debtAmount > 0 ? 'text-rose-400' : 'text-emerald-400'}
                >
                  {formatCurrency(completedSale.totalAmount)}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => window.print()}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold dark:border-white/10"
              >
                Chop etish
              </button>
              <button
                onClick={() => {
                  const cust = db.customers.find((c) => c.id === completedSale.customerId);
                  void exportPosReceiptPdf(
                    completedSale,
                    cust?.fullName || 'Mehmon',
                    currentUser.fullName
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 font-bold text-slate-950"
              >
                <Printer className="h-4 w-4" /> PDF chek yuklab olish
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
