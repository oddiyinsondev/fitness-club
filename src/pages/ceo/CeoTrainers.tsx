import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, MessageSquare, Plus, Star, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { useFitness } from '../../store/fitnessStore';
import { formatCurrency, formatDateShort, getTrainerRatingStats, toLocalDateKey } from '../../utils/analytics';

export const CeoTrainers: React.FC = () => {
  const { db, addTrainer, removeTrainer, scheduleTrainingSession, updateSessionStatus } = useFitness();
  const [showTrainerModal, setShowTrainerModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);

  const [tName, setTName] = useState('');
  const [tSpec, setTSpec] = useState('');
  const [tExp, setTExp] = useState(5);
  const [tSchedule, setTSchedule] = useState('Du–Sha · 09:00 – 18:00');
  const [tRate, setTRate] = useState(250000);
  const [tBio, setTBio] = useState('');

  const [sTrainerId, setSTrainerId] = useState(db.trainers[0]?.id || '');
  const [sCustomerId, setSCustomerId] = useState(db.customers[0]?.id || '');
  const [sDate, setSDate] = useState(() => toLocalDateKey(new Date()));
  const [sSlot, setSSlot] = useState('10:00 - 11:00');
  const [sNotes, setSNotes] = useState('');

  const sortedTrainers = useMemo(() => {
    return [...db.trainers].sort((a, b) => {
      const ra = getTrainerRatingStats(a.id, db.reviews).avgRating;
      const rb = getTrainerRatingStats(b.id, db.reviews).avgRating;
      return rb - ra;
    });
  }, [db.trainers, db.reviews]);

  const chartData = sortedTrainers.map((t) => {
    const stats = getTrainerRatingStats(t.id, db.reviews);
    const completed = db.sessions.filter(
      (s) => s.trainerId === t.id && s.status === 'completed'
    ).length;
    return {
      name: t.name.split(' ')[0],
      rating: stats.avgRating,
      reviews: stats.totalReviews,
      completed,
    };
  });

  const handleAddTrainer = (e: React.FormEvent) => {
    e.preventDefault();
    addTrainer({
      name: tName,
      photo: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(tName)}`,
      specialization: tSpec,
      experienceYears: Number(tExp),
      workSchedule: tSchedule,
      bio: tBio,
      hourlyRate: Number(tRate),
      status: 'active',
    });
    setShowTrainerModal(false);
    setTName('');
    setTSpec('');
    setTBio('');
  };

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    scheduleTrainingSession({
      trainerId: sTrainerId,
      customerId: sCustomerId,
      date: sDate,
      timeSlot: sSlot,
      notes: sNotes,
    });
    setShowSessionModal(false);
    setSNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">Trenerlar va Tasdiqlangan Baholar</h2>
          <p className="text-xs text-slate-500">
            Trenerlar samaradorligi, mashg‘ulotlar jadvali, biriktirilgan mijozlar va sharhlar
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowSessionModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
          >
            <Calendar className="h-4 w-4 text-emerald-500" /> Mashg‘ulot belgilash
          </button>
          <button
            onClick={() => setShowTrainerModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" /> Trener qo‘shish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sortedTrainers.map((t) => {
          const ratingStats = getTrainerRatingStats(t.id, db.reviews);
          const assignedClients = db.customers.filter((c) => c.assignedTrainerId === t.id);
          const trainerSessions = db.sessions.filter((s) => s.trainerId === t.id);
          const completed = trainerSessions.filter((s) => s.status === 'completed').length;
          return (
            <div
              key={t.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={t.photo}
                    alt={t.name}
                    className="h-14 w-14 rounded-2xl bg-slate-200 object-cover"
                  />
                  <div>
                    <h3 className="font-display text-base font-bold">{t.name}</h3>
                    <div className="text-xs font-medium text-emerald-500">{t.specialization}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {t.experienceYears} yil tajriba · {t.workSchedule}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="amber">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {ratingStats.avgRating > 0
                      ? `${ratingStats.avgRating} (${ratingStats.totalReviews})`
                      : 'Yangi'}
                  </Badge>
                  <button
                    onClick={() => removeTrainer(t.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                    title="Trenerni o‘chirish"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.bio}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs dark:bg-slate-800/60">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {assignedClients.length}
                  </div>
                  <div className="text-[11px] text-slate-500">Biriktirilgan mijoz</div>
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{completed}</div>
                  <div className="text-[11px] text-slate-500">Yakunlangan dars</div>
                </div>
                <div>
                  <div className="font-bold text-emerald-500">{formatCurrency(t.hourlyRate)}</div>
                  <div className="text-[11px] text-slate-500">Soatlik narx</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <h3 className="mb-3 font-display text-base font-bold">Trenerlar taqqoslash grafigi</h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 5]}
                  tick={{ fontSize: 12 }}
                  stroke="#f59e0b"
                />
                <Tooltip />
                <Bar
                  yAxisId="left"
                  dataKey="completed"
                  name="Yakunlangan darslar"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  yAxisId="right"
                  dataKey="rating"
                  name="O‘rtacha baho (0-5)"
                  fill="#f59e0b"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
          <h3 className="mb-3 font-display text-base font-bold">Mashg‘ulotlar ro‘yxati</h3>
          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {db.sessions.map((s) => {
              const trainer = db.trainers.find((t) => t.id === s.trainerId);
              const cust = db.customers.find((c) => c.id === s.customerId);
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="font-semibold">
                      {cust?.fullName} ↔ {trainer?.name}
                    </div>
                    <div className="text-slate-400">
                      {s.date} · {s.timeSlot}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        s.status === 'completed'
                          ? 'emerald'
                          : s.status === 'scheduled'
                            ? 'sky'
                            : 'rose'
                      }
                    >
                      {s.status === 'completed'
                        ? 'Yakunlangan'
                        : s.status === 'scheduled'
                          ? 'Rejalashtirilgan'
                          : 'Bekor qilingan'}
                    </Badge>
                    {s.status === 'scheduled' && (
                      <button
                        onClick={() => updateSessionStatus(s.id, 'completed')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-500"
                        title="Yakunlash (Mijoz baho qoldira oladi)"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Yakunlash
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mb-3 flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-emerald-500" />
          <h3 className="font-display text-base font-bold">
            Tasdiqlangan mijozlar izohlari ({db.reviews.length})
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {db.reviews.map((r) => {
            const trainer = db.trainers.find((t) => t.id === r.trainerId);
            const cust = db.customers.find((c) => c.id === r.customerId);
            return (
              <div
                key={r.id}
                className="rounded-xl border border-slate-100 p-3.5 text-xs dark:border-slate-800"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">
                    {cust?.fullName} → {trainer?.name}
                  </span>
                  <span className="font-semibold text-amber-400">{'★'.repeat(r.rating)}</span>
                </div>
                <p className="mt-1.5 text-slate-600 dark:text-slate-300">"{r.comment}"</p>
                <div className="mt-1.5 font-mono text-[10px] text-slate-400">
                  Tasdiqlangan dars {r.sessionId} · {formatDateShort(r.createdAt)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal open={showTrainerModal} onClose={() => setShowTrainerModal(false)} title="Trener qo‘shish">
        <form onSubmit={handleAddTrainer} className="space-y-3 text-sm">
          <input
            required
            value={tName}
            onChange={(e) => setTName(e.target.value)}
            placeholder="To‘liq ism"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            required
            value={tSpec}
            onChange={(e) => setTSpec(e.target.value)}
            placeholder="Yo‘nalishi (masalan: Kuch va Fitnes)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberInput
              min={0}
              value={tExp}
              onValueChange={setTExp}
              placeholder="Tajriba (yil)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <NumberInput
              min={0}
              value={tRate}
              onValueChange={setTRate}
              placeholder="Soatlik narx (so‘m)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <input
            value={tSchedule}
            onChange={(e) => setTSchedule(e.target.value)}
            placeholder="Ish jadvali"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <textarea
            rows={2}
            value={tBio}
            onChange={(e) => setTBio(e.target.value)}
            placeholder="Trener haqida qisqacha"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTrainerModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Saqlash
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showSessionModal}
        onClose={() => setShowSessionModal(false)}
        title="Mashg‘ulot belgilash"
      >
        <form onSubmit={handleSchedule} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold">Trener</label>
            <select
              value={sTrainerId}
              onChange={(e) => setSTrainerId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {db.trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Mijoz</label>
            <select
              value={sCustomerId}
              onChange={(e) => setSCustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {db.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.id})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={sDate}
              onChange={(e) => setSDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              value={sSlot}
              onChange={(e) => setSSlot(e.target.value)}
              placeholder="10:00 - 11:00"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <input
            value={sNotes}
            onChange={(e) => setSNotes(e.target.value)}
            placeholder="Mashg‘ulot mavzusi"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSessionModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Saqlash
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
