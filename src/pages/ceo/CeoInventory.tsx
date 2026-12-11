import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Edit3, PackagePlus, Plus, Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import type { InventoryMovementType, Product, ProductCategory } from '../../types/fitness';
import {
  daysBetween,
  formatCurrency,
  formatDateTimeUz,
  getProductEffectiveStatus,
  getProductSoldQuantity,
  getStockVisualState,
  toLocalDateKey,
} from '../../utils/analytics';
import { exportToExcel } from '../../utils/exports';
import { hasPermission } from '../../utils/rbac';

const CATEGORIES: ProductCategory[] = [
  'Protein',
  'Creatine',
  'BCAA',
  'Water',
  'Energy Drinks',
  'Sports Accessories',
  'Other',
];

const CATEGORY_UZ: Record<ProductCategory, string> = {
  Protein: 'Protein',
  Creatine: 'Kreatin',
  BCAA: 'BCAA',
  Water: 'Suv',
  'Energy Drinks': 'Energetik ichimliklar',
  'Sports Accessories': 'Sport aksessuarlari',
  Other: 'Boshqa mahsulotlar',
};

const MOVEMENT_UZ: Record<InventoryMovementType, string> = {
  entry: 'Kirim',
  deduction: 'Chiqim',
  sale: 'Sotuv',
  return: 'Qaytarish',
  adjustment: 'Tuzatish',
  transfer: 'O‘tkazma',
};

export const CeoInventory: React.FC = () => {
  const { db, currentUser, addProduct, updateProduct, recordInventoryMovement } = useFitness();
  const canEditInventory = hasPermission(currentUser.role, 'manage_inventory');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [stockFilter, setStockFilter] = useState<'all' | 'critical' | 'low' | 'healthy'>('all');
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pCat, setPCat] = useState<ProductCategory>('Protein');
  const [pCost, setPCost] = useState(250000);
  const [pPrice, setPPrice] = useState(390000);
  const [pQty, setPQty] = useState(10);
  const [pMin, setPMin] = useState(5);
  const [pExp, setPExp] = useState('');
  const [pSup, setPSup] = useState(db.suppliers[0]?.id || '');

  const [mType, setMType] = useState<InventoryMovementType>('entry');
  const [mQty, setMQty] = useState(10);
  const [mReason, setMReason] = useState('');

  const [todayStr] = useState(() => toLocalDateKey(new Date()));

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase();
    return db.products.filter((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return false;
      const st = getStockVisualState(p).tier;
      if (stockFilter === 'critical' && st !== 'out' && st !== 'critical') return false;
      if (stockFilter === 'low' && st !== 'low') return false;
      if (stockFilter === 'healthy' && st !== 'healthy') return false;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [db.products, search, catFilter, stockFilter]);

  const alerts = useMemo(() => {
    return db.products.filter((p) => {
      const eff = getProductEffectiveStatus(p);
      const expSoon = p.expirationDate && daysBetween(todayStr, p.expirationDate) <= 30;
      return eff === 'low_stock' || eff === 'out_of_stock' || Boolean(expSoon);
    });
  }, [db.products, todayStr]);

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setPName(p.name);
    setPSku(p.sku);
    setPBarcode(p.barcode);
    setPCat(p.category);
    setPCost(p.purchasePrice);
    setPPrice(p.sellingPrice);
    setPQty(p.stockQuantity);
    setPMin(p.minStockLevel);
    setPExp(p.expirationDate || '');
    setPSup(p.supplierId);
  };

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProduct) {
      updateProduct(editingProduct.id, {
        name: pName,
        sku: pSku,
        barcode: pBarcode,
        category: pCat,
        purchasePrice: Number(pCost),
        sellingPrice: Number(pPrice),
        minStockLevel: Number(pMin),
        expirationDate: pExp || undefined,
        supplierId: pSup,
      });
      setEditingProduct(null);
      setFeedback(`Mahsulot yangilandi: ${pName}.`);
      return;
    }
    const res = addProduct({
      name: pName,
      image: 'https://images.unsplash.com/photo-1593095948071-474c5cc2989d?w=240&q=80',
      sku: pSku,
      barcode: pBarcode,
      category: pCat,
      purchasePrice: Number(pCost),
      sellingPrice: Number(pPrice),
      stockQuantity: Number(pQty),
      minStockLevel: Number(pMin),
      expirationDate: pExp || undefined,
      supplierId: pSup,
    });
    if (!res.ok) {
      setFeedback(res.error || 'Xatolik');
      return;
    }
    setShowAddProduct(false);
    setPName('');
    setPSku('');
    setPBarcode('');
    setFeedback(`SKU ${res.data?.sku} omborga qo‘shildi.`);
  };

  const handleMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTargetId) return;
    const res = recordInventoryMovement({
      productId: moveTargetId,
      type: mType,
      quantity: Number(mQty),
      reason: mReason,
    });
    if (!res.ok) {
      setFeedback(res.error || 'Harakat bajarilmadi');
      return;
    }
    setMoveTargetId(null);
    setMReason('');
    setFeedback('Ombor harakati saqlandi va audit jurnaliga yozildi.');
  };

  const stockTotals = useMemo(() => {
    const totalInStockUnits = db.products.reduce((s, p) => s + p.stockQuantity, 0);
    const totalStockValue = db.products.reduce(
      (s, p) => s + p.stockQuantity * p.sellingPrice,
      0
    );
    const totalSoldUnits = db.products.reduce(
      (s, p) => s + getProductSoldQuantity(p.id, db.sales),
      0
    );
    const totalSalesProfit = db.sales
      .filter((s) => s.status === 'completed')
      .reduce((s, sale) => s + sale.profitAmount, 0);
    return { totalInStockUnits, totalStockValue, totalSoldUnits, totalSalesProfit };
  }, [db.products, db.sales]);

  return (
    <div className="space-y-6">
      {/* Sklad Qoldiq va Sotuv KPI lari */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="text-xs text-slate-500">Skladda mavjud (jami)</div>
          <div className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
            {stockTotals.totalInStockUnits} dona
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="text-xs text-slate-500">Sklad tovar qiymati</div>
          <div className="mt-1 font-display text-xl font-bold text-sky-500">
            {formatCurrency(stockTotals.totalStockValue)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="text-xs text-slate-500">Jami sotilgan</div>
          <div className="mt-1 font-display text-xl font-bold text-amber-500">
            {stockTotals.totalSoldUnits} dona
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="text-xs text-slate-500">Do‘kon sof foydasi</div>
          <div className="mt-1 font-display text-xl font-bold text-emerald-500">
            {formatCurrency(stockTotals.totalSalesProfit)}
          </div>
        </div>
      </div>
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-500">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-xs underline">
            Yopish
          </button>
        </div>
      )}

      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Kam qoldiq va yaroqlilik muddati ogohlantirishlari ({alerts.length} ta SKU)
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.map((p) => {
              const expDays = p.expirationDate ? daysBetween(todayStr, p.expirationDate) : null;
              return (
                <span
                  key={p.id}
                  className="rounded-xl bg-white/80 px-3 py-1 text-xs font-medium text-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
                >
                  {p.name}: <strong>{p.stockQuantity}</strong> dona qoldi
                  {expDays !== null && expDays <= 30 ? ` · Muddatiga ${expDays} kun` : ''}
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Mahsulot nomi, SKU yoki shtrix-kod..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'ALL' | ProductCategory)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">Barcha toifalar</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_UZ[c]}
              </option>
            ))}
          </select>
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">Barcha qoldiqlar</option>
            <option value="critical">🔴 Kritik / Tugagan</option>
            <option value="low">🟡 Kamaymoqda</option>
            <option value="healthy">🟢 Yetarli</option>
          </select>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() =>
              exportToExcel(
                'ombor-mahsulotlar',
                'Ombor',
                filteredProducts.map((p) => ({
                  SKU: p.sku,
                  ShtrixKod: p.barcode,
                  Nomi: p.name,
                  Toifa: CATEGORY_UZ[p.category],
                  KelishNarxi: p.purchasePrice,
                  SotuvNarxi: p.sellingPrice,
                  Qoldiq: p.stockQuantity,
                  MinDaraja: p.minStockLevel,
                  Muddat: p.expirationDate || '-',
                }))
              )
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            Excel eksport
          </button>
          {canEditInventory && (
            <button
              onClick={() => setShowAddProduct(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              <Plus className="h-4 w-4" /> Mahsulot qo‘shish
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3">Mahsulot</th>
              <th className="px-4 py-3">SKU / Shtrix-kod</th>
              <th className="px-4 py-3">Toifa</th>
              <th className="px-4 py-3">Kelish / Sotuv / Foyda</th>
              <th className="px-4 py-3">Skladda (Min)</th>
              <th className="px-4 py-3">Sotilgan</th>
              <th className="px-4 py-3">Muddat va Holat</th>
              <th className="px-4 py-3 text-right">Amal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProducts.map((p) => {
              const stockState = getStockVisualState(p);
              const margin = p.sellingPrice - p.purchasePrice;
              const sup = db.suppliers.find((s) => s.id === p.supplierId);
              return (
                <tr
                  key={p.id}
                  className={
                    stockState.tier === 'out' || stockState.tier === 'critical'
                      ? 'bg-rose-500/5'
                      : stockState.tier === 'low'
                        ? 'bg-amber-500/5'
                        : ''
                  }
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.image}
                        alt={p.name}
                        className="h-10 w-10 rounded-lg bg-slate-200 object-cover"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-400">{sup?.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    <div>{p.sku}</div>
                    <div className="text-slate-400">{p.barcode}</div>
                  </td>
                  <td className="px-4 py-3">{CATEGORY_UZ[p.category]}</td>
                  <td className="px-4 py-3">
                    <div>
                      {formatCurrency(p.purchasePrice)} →{' '}
                      <strong>{formatCurrency(p.sellingPrice)}</strong>
                    </div>
                    <div className="text-emerald-500">+{formatCurrency(margin)} foyda</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold">
                      {p.stockQuantity}{' '}
                      <span className="font-normal text-slate-400">(min {p.minStockLevel})</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${stockState.barColorClass}`}
                        style={{ width: `${stockState.percent}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-amber-500">
                    {getProductSoldQuantity(p.id, db.sales)} dona
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={stockState.badgeTone}>{stockState.label}</Badge>
                    {p.expirationDate && (
                      <div className="mt-1 text-[11px] text-slate-400">
                        Muddat: {p.expirationDate}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canEditInventory ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEditProduct(p)}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-sky-500/20 hover:text-sky-500 dark:bg-slate-800 dark:text-slate-300"
                          title="Tahrirlash"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setMoveTargetId(p.id);
                            setMType('entry');
                            setMQty(10);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 font-semibold hover:bg-emerald-500/20 dark:bg-slate-800"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" /> Kirim / Tuzatish
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Faqat ko‘rish</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
        <h3 className="mb-3 font-display text-base font-bold">Ombor harakati tarixi</h3>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {db.inventoryMovements.map((m) => {
            const prod = db.products.find((p) => p.id === m.productId);
            const staff = db.staff.find((s) => s.id === m.staffId);
            return (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
              >
                <div>
                  <span className="font-semibold">{prod?.name || m.productId}</span> ·{' '}
                  <Badge tone={m.quantityDelta > 0 ? 'emerald' : 'amber'}>
                    {MOVEMENT_UZ[m.type]}
                  </Badge>
                  <div className="mt-0.5 text-slate-400">
                    {m.reason} · Xodim: {staff?.fullName || m.staffId} ·{' '}
                    {formatDateTimeUz(m.timestamp)}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div
                    className={
                      m.quantityDelta > 0 ? 'font-bold text-emerald-500' : 'font-bold text-amber-500'
                    }
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {m.previousStock} → {m.newStock}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sotuvlar tarixi (Xodim, Sana, Mahsulot, Foyda) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
        <h3 className="mb-3 font-display text-base font-bold">
          Do‘kon sotuvlari tarixi ({db.sales.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Chek / Sana</th>
                <th className="py-2">Sotgan xodim</th>
                <th className="py-2">Mahsulotlar</th>
                <th className="py-2 text-right">Tushum / Sof foyda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.sales.map((s) => {
                const staff = db.staff.find((st) => st.id === s.staffId);
                return (
                  <tr key={s.id}>
                    <td className="py-2.5">
                      <div className="font-mono font-bold">{s.receiptNumber}</div>
                      <div className="text-slate-400">{formatDateTimeUz(s.timestamp)}</div>
                    </td>
                    <td className="py-2.5 font-medium">{staff?.fullName || s.staffId}</td>
                    <td className="py-2.5">
                      {s.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                    </td>
                    <td className="py-2.5 text-right font-mono">
                      <div className="font-bold">{formatCurrency(s.totalAmount)}</div>
                      <div className="text-emerald-500">+{formatCurrency(s.profitAmount)} foyda</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={showAddProduct || editingProduct !== null}
        onClose={() => {
          setShowAddProduct(false);
          setEditingProduct(null);
        }}
        title={editingProduct ? `${editingProduct.name}ni tahrirlash` : 'Yangi mahsulot qo‘shish'}
      >
        <form onSubmit={handleAddProduct} className="space-y-3 text-sm">
          <input
            required
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            placeholder="Mahsulot nomi"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={pSku}
              onChange={(e) => setPSku(e.target.value)}
              placeholder="SKU (masalan: PRO-009)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              required
              value={pBarcode}
              onChange={(e) => setPBarcode(e.target.value)}
              placeholder="Shtrix-kod"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={pCat}
              onChange={(e) => setPCat(e.target.value as ProductCategory)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_UZ[c]}
                </option>
              ))}
            </select>
            <select
              value={pSup}
              onChange={(e) => setPSup(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {db.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="text-[11px] text-slate-400">Kelish</label>
              <NumberInput
                min={0}
                value={pCost}
                onValueChange={setPCost}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Sotuv</label>
              <NumberInput
                min={0}
                value={pPrice}
                onValueChange={setPPrice}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Miqdor</label>
              <NumberInput
                min={0}
                value={pQty}
                onValueChange={setPQty}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Min qoldiq</label>
              <NumberInput
                min={0}
                value={pMin}
                onValueChange={setPMin}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Yaroqlilik muddati</label>
            <input
              type="date"
              value={pExp}
              onChange={(e) => setPExp(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddProduct(false);
                setEditingProduct(null);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              <PackagePlus className="h-4 w-4" /> Saqlash
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={moveTargetId !== null}
        onClose={() => setMoveTargetId(null)}
        title="Ombor harakatini qayd etish"
      >
        <form onSubmit={handleMoveSubmit} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold">Harakat turi</label>
            <select
              value={mType}
              onChange={(e) => setMType(e.target.value as InventoryMovementType)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="entry">Kirim (+)</option>
              <option value="return">Mijoz qaytarishi (+)</option>
              <option value="deduction">Hisobdan chiqarish (-)</option>
              <option value="adjustment">Inventarizatsiya tuzatishi (-)</option>
              <option value="transfer">Boshqa omborga o‘tkazma (-)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Miqdor</label>
            <NumberInput
              min={1}
              required
              value={mQty}
              onValueChange={setMQty}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Sabab / Faktura raqami</label>
            <input
              required
              value={mReason}
              onChange={(e) => setMReason(e.target.value)}
              placeholder="masalan: Yuk xati #912 yoki yaroqsiz mahsulot"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMoveTargetId(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Tasdiqlash
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
