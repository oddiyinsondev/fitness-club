import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  Calendar,
  LayoutDashboard,
  Menu,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useFitness } from '../store/fitnessStore';
import { ROLE_LABELS_UZ } from '../utils/rbac';
import { BrandLogo } from './BrandLogo';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface AppShellProps {
  area: 'ceo' | 'staff';
  title: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  area,
  title,
  navItems,
  activeTab,
  onSelectTab,
  children,
}) => {
  const { db, currentUser, theme, toggleTheme, switchUserById } = useFitness();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [todayLabel] = React.useState(() =>
    new Date().toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  );
  const location = useLocation();

  const appSwitchers = [
    { to: '/ceo', label: 'CEO Boshqaruv', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { to: '/staff', label: 'Xodimlar Paneli', icon: <UserCheck className="h-3.5 w-3.5" /> },
    { to: '/mini-app', label: 'Telegram Mini App', icon: <Smartphone className="h-3.5 w-3.5" /> },
  ];

  const unreadAlerts = db.notifications.length;

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <Link
          to="/"
          className="block border-b border-slate-200 px-4 py-4 dark:border-white/8"
        >
          <BrandLogo
            variant="sidebar"
            subtitle={area === 'ceo' ? 'CEO Boshqaruv Paneli' : 'Reception & POS Panel'}
          />
        </Link>

        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'border-l-2 border-emerald-500 bg-gradient-to-r from-emerald-500/20 via-emerald-500/8 to-transparent text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mx-3 mt-2 space-y-1 border-t border-slate-200 pt-3 sm:hidden dark:border-white/8">
          <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Ilovalarga o‘tish
          </div>
          {appSwitchers.map((sw) => (
            <Link
              key={sw.to}
              to={sw.to}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
            >
              {sw.icon}
              {sw.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-200 p-4 dark:border-white/8">
        <div className="rounded-xl border border-slate-200 bg-slate-100 p-3 dark:border-white/10 dark:bg-[#11181F]">
          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Faol rol
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                db.environment === 'demo'
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'bg-emerald-500/15 text-emerald-500'
              }`}
            >
              {db.environment === 'demo' ? 'DEMO' : 'ISHCHI'}
            </span>
          </div>
          <select
            value={currentUser.id}
            onChange={(e) => switchUserById(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-[#090E12] dark:text-slate-100"
          >
            {db.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({ROLE_LABELS_UZ[s.role]})
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-transparent dark:text-white">
      <aside className="no-print hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-white/8 dark:bg-[#0B1015]/95">
        {SidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#0B1015]">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-slate-400"
              aria-label="Menyuni yopish"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/85 px-4 py-3 backdrop-blur-md lg:px-6 dark:border-white/8 dark:bg-[#0B1015]/90">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-white/5"
              aria-label="Menyuni ochish"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {title}
              </h1>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {ROLE_LABELS_UZ[currentUser.role]}: <strong>{currentUser.fullName}</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 md:flex dark:border-white/10 dark:bg-[#11181F]">
              {appSwitchers.map((sw) => {
                const isCurrent = location.pathname.startsWith(sw.to);
                return (
                  <Link
                    key={sw.to}
                    to={sw.to}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      isCurrent
                        ? 'bg-white text-emerald-600 shadow-xs dark:bg-emerald-500/20 dark:text-emerald-400'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {sw.icon}
                    <span>{sw.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-500 sm:flex dark:border-white/10 dark:bg-[#11181F] dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-emerald-500" />
              {todayLabel}
            </div>

            <div className="relative rounded-xl border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-[#11181F]">
              <Bell className="h-4 w-4 text-slate-400" />
              {unreadAlerts > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {unreadAlerts}
                </span>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:bg-[#11181F] dark:text-slate-300"
              title="Tungi / Kunduzgi mavzu"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <img
              src={currentUser.avatar}
              alt={currentUser.fullName}
              className="h-8 w-8 rounded-full border border-emerald-500/50 object-cover"
            />
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
};
