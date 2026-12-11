import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useFitness, type QrCheckInInspection } from '../../store/fitnessStore';
import {
  formatCurrency,
  formatDateShort,
  formatDateTimeUz,
  getCustomerAttendanceStats,
  getCustomerStoreDebt,
  getRemainingDays,
} from '../../utils/analytics';
import { generateRotatingQrToken } from '../../utils/qrSecurity';

export const StaffQrScanner: React.FC = () => {
  const { db, currentUser, inspectQrTokenForStaff, commitAttendanceDecision } = useFitness();
  const [tokenInput, setTokenInput] = useState('');
  const [inspection, setInspection] = useState<QrCheckInInspection | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCustomerId, setManualCustomerId] = useState(db.customers[0]?.id || '');
  const [resultBanner, setResultBanner] = useState<{
    tone: 'emerald' | 'rose';
    text: string;
  } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const handleInspect = (raw: string) => {
    setResultBanner(null);
    const res = inspectQrTokenForStaff(raw);
    setInspection(res);
  };

  // Start camera only AFTER #qr-reader-container is rendered & visible in the DOM
  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;
    const scanner = new Html5Qrcode('qr-reader-container');
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (cancelled) return;
          setTokenInput(decodedText);
          setInspection(inspectQrTokenForStaff(decodedText));
          setCameraActive(false);
        },
        () => {
          // frame miss
        }
      )
      .catch((err) => {
        if (cancelled) return;
        setCameraActive(false);
        setCameraError(
          err instanceof Error
            ? `Kamera xatosi: ${err.message}. Pastdagi token tekshiruvidan foydalaning.`
            : 'Kamera topilmadi yoki ruxsat berilmadi.'
        );
      });

    return () => {
      cancelled = true;
      if (scannerRef.current) {
        const inst = scannerRef.current;
        scannerRef.current = null;
        void inst
          .stop()
          .then(() => inst.clear())
          .catch(() => {});
      }
    };
  }, [cameraActive, inspectQrTokenForStaff]);

  const handleDecision = (decision: 'approved' | 'rejected') => {
    if (!inspection?.customer) return;
    const res = commitAttendanceDecision({
      customerId: inspection.customer.id,
      membershipId: inspection.membership?.id,
      decision,
      rejectionReason:
        decision === 'rejected'
          ? inspection.blockingReason || 'Xodim tomonidan rad etildi'
          : undefined,
      tokenNonce: inspection.tokenNonce,
      checkInMethod: 'qr',
    });
    if (!res.ok) {
      setResultBanner({ tone: 'rose', text: res.error || 'Tashrifni saqlab bo‘lmadi.' });
      return;
    }
    setResultBanner({
      tone: decision === 'approved' ? 'emerald' : 'rose',
      text: `${inspection.customer.fullName} uchun kirish ${
        decision === 'approved' ? 'TASDIQLANDI' : 'RAD ETILDI'
      } (Xodim: ${currentUser.fullName}).`,
    });
    setInspection(null);
    setTokenInput('');
  };

  const simulateScanForCustomer = (customerId: string) => {
    const { encoded } = generateRotatingQrToken(customerId, db.activityRules.qrTokenTtlSeconds);
    setTokenInput(encoded);
    handleInspect(encoded);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold">QR Kirish Nazorati</h2>
              <p className="text-xs text-slate-500">
                Qisqa muddatli imzolangan QR tokenni tekshiradi, qayta kirish va soxta kodlardan
                himoya qiladi
              </p>
            </div>
            {!cameraActive ? (
              <button
                onClick={() => {
                  setCameraError(null);
                  setCameraActive(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Camera className="h-4 w-4" /> Kamera bilan skanerlash
              </button>
            ) : (
              <button
                onClick={() => setCameraActive(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white"
              >
                <CameraOff className="h-4 w-4" /> Kamerani to‘xtatish
              </button>
            )}
          </div>

          {cameraActive && (
            <div
              id="qr-reader-container"
              className="mb-4 min-h-[260px] overflow-hidden rounded-2xl border border-dashed border-emerald-500/50 bg-slate-950"
            />
          )}

          {cameraError && (
            <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-500">
              {cameraError}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-500">
              Mini App-dan olingan jonli QR tokenni kiriting (FCQR1:...)
            </label>
            <div className="flex gap-2">
              <input
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="FCQR1:eyJ2IjoxLCJjaWQiOiJGQy0xMDAxIi..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                onClick={() => handleInspect(tokenInput)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white hover:bg-sky-400"
              >
                <QrCode className="h-4 w-4" /> Tekshirish
              </button>
            </div>
          </div>

          {/* Manual Desk Lookup */}
          <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Tezkor test / Resepshn tekshiruvi
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={manualCustomerId}
                onChange={(e) => setManualCustomerId(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.id})
                  </option>
                ))}
              </select>
              <button
                onClick={() => simulateScanForCustomer(manualCustomerId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-500 hover:bg-emerald-500/20"
              >
                <UserCheck className="h-4 w-4" /> Jonli QR yaratib tekshirish
              </button>
            </div>
          </div>
        </div>

        {resultBanner && (
          <div
            className={`rounded-2xl border p-4 text-sm font-semibold ${
              resultBanner.tone === 'emerald'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
            }`}
          >
            {resultBanner.text}
          </div>
        )}

        {inspection && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            {!inspection.ok || !inspection.customer ? (
              <div className="flex items-start gap-3 text-rose-500">
                <XCircle className="mt-0.5 h-6 w-6 shrink-0" />
                <div>
                  <div className="font-bold">QR Token rad etildi</div>
                  <div className="text-xs">{inspection.blockingReason}</div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={inspection.customer.avatar}
                      alt={inspection.customer.fullName}
                      className="h-14 w-14 rounded-2xl bg-slate-200"
                    />
                    <div>
                      <div className="font-display text-lg font-bold">
                        {inspection.customer.fullName}
                      </div>
                      <div className="font-mono text-xs text-slate-400">
                        {inspection.customer.id} · {inspection.customer.phone}
                      </div>
                    </div>
                  </div>
                  <Badge tone={inspection.canApprove ? 'emerald' : 'rose'}>
                    {inspection.canApprove ? 'KIRISH MUMKIN' : 'KIRISH TAQIQLANGAN'}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-4 dark:bg-slate-800/60">
                  <div>
                    <div className="text-slate-400">Tarif</div>
                    <div className="font-semibold">{inspection.plan?.name || 'Yo‘q'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Qolgan kun</div>
                    <div className="font-semibold">
                      {getRemainingDays(inspection.membership)} kun
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Jami tashriflar</div>
                    <div className="font-semibold">
                      {getCustomerAttendanceStats(inspection.customer.id, db.attendance).totalVisits}{' '}
                      marta
                      <span className="block text-[10px] font-normal text-slate-400">
                        Oxirgi:{' '}
                        {formatDateShort(
                          getCustomerAttendanceStats(inspection.customer.id, db.attendance)
                            .lastVisit
                        )}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">To‘lov holati</div>
                    <div className="font-semibold uppercase">
                      {inspection.membership?.paymentStatus === 'paid'
                        ? 'To‘langan'
                        : inspection.membership?.paymentStatus === 'partial'
                          ? 'Qisman'
                          : 'To‘lanmagan'}
                      {inspection.membership &&
                      inspection.membership.totalAmount > inspection.membership.amountPaid
                        ? ` (${formatCurrency(
                            inspection.membership.totalAmount - inspection.membership.amountPaid
                          )} qarz)`
                        : ''}
                    </div>
                  </div>
                </div>

                {getCustomerStoreDebt(inspection.customer.id, db.sales).totalDebt > 0 && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-500">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    Diqqat! Mijozda do‘kondan{' '}
                    {formatCurrency(
                      getCustomerStoreDebt(inspection.customer.id, db.sales).totalDebt
                    )}{' '}
                    qarz mavjud.
                  </div>
                )}

                {inspection.warnings.map((w, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-xl bg-amber-500/10 p-2.5 text-xs text-amber-500"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {w}
                  </div>
                ))}

                {inspection.blockingReason && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-500">
                    <XCircle className="h-4 w-4 shrink-0" />
                    {inspection.blockingReason}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    disabled={!inspection.canApprove}
                    onClick={() => handleDecision('approved')}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Kirishga ruxsat berish
                  </button>
                  <button
                    onClick={() => handleDecision('rejected')}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-500 py-2.5 text-sm font-bold text-white hover:bg-rose-400"
                  >
                    <XCircle className="h-4 w-4" /> Rad etish
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <h3 className="font-display text-base font-bold">Oxirgi kirishlar jurnali</h3>
        </div>
        <div className="max-h-[540px] space-y-2.5 overflow-y-auto">
          {db.attendance.slice(0, 20).map((a) => {
            const cust = db.customers.find((c) => c.id === a.customerId);
            const staff = db.staff.find((s) => s.id === a.scannedByStaffId);
            return (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="font-semibold">{cust?.fullName || a.customerId}</div>
                  <div className="text-slate-400">
                    Xodim: {staff?.fullName || a.scannedByStaffId} ·{' '}
                    {formatDateTimeUz(a.timestamp)}
                  </div>
                  {a.rejectionReason && (
                    <div className="text-[11px] text-rose-500">{a.rejectionReason}</div>
                  )}
                </div>
                <Badge tone={a.decision === 'approved' ? 'emerald' : 'rose'}>
                  {a.decision === 'approved' ? 'Ruxsat' : 'Rad etilgan'}
                </Badge>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
