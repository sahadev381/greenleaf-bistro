import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BedDouble,
  Bell,
  Bike,
  Building2,
  Calculator,
  CalendarHeart,
  ChefHat,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  Globe,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  QrCode,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  TabletSmartphone,
  Trash2,
  Truck,
  Tv,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ServerSyncBridge } from '../api/ServerSyncBridge';
import { useRestaurant } from '../context/RestaurantContext';
import { useSaas } from '../context/SaasContext';
import { t, type I18nKey, type UiLang } from '../utils/i18n';
import { OfflineSyncBanner, PWAInstallButton } from './PWAControls';
import type { AppView, StaffRole } from '../types';

interface OperationsShellProps {
  activeView: AppView;
  onNavigate: (view: AppView, opts?: { tableNumber?: number }) => void;
  children: React.ReactNode;
}

interface NavEntry {
  id: AppView;
  labelKey: I18nKey;
  icon: React.ComponentType<{ className?: string }>;
  roles: StaffRole[];
}

const NAV_GROUPS: Array<{ title: string; hotelOnly?: boolean; ownerOnly?: boolean; items: NavEntry[] }> = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', labelKey: 'dashboard', icon: LayoutDashboard, roles: ['admin', 'manager', 'server', 'kitchen', 'front_desk', 'housekeeping'] },
    ],
  },
  {
    title: 'Platform SaaS',
    ownerOnly: true,
    items: [
      { id: 'saas_admin', labelKey: 'saas_admin', icon: ShieldCheck, roles: ['admin'] },
    ],
  },
  {
    title: 'Hotel PMS',
    hotelOnly: true,
    items: [
      { id: 'hotel_frontdesk', labelKey: 'hotel_frontdesk', icon: BedDouble, roles: ['admin', 'manager', 'front_desk'] },
      { id: 'hotel_housekeeping', labelKey: 'hotel_housekeeping', icon: Sparkles, roles: ['admin', 'manager', 'front_desk', 'housekeeping'] },
      { id: 'hotel_night_audit', labelKey: 'hotel_night_audit', icon: Moon, roles: ['admin', 'manager', 'front_desk'] },
      { id: 'hotel_kyc_register', labelKey: 'hotel_kyc_register', icon: FileCheck2, roles: ['admin', 'manager', 'front_desk'] },
      { id: 'hotel_banquet', labelKey: 'hotel_banquet', icon: CalendarHeart, roles: ['admin', 'manager', 'front_desk'] },
      { id: 'hotel_qr', labelKey: 'hotel_qr', icon: QrCode, roles: ['admin', 'manager', 'front_desk'] },
    ],
  },
  {
    title: 'Front of House',
    items: [
      { id: 'pos', labelKey: 'pos', icon: CreditCard, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'floor_map', labelKey: 'floor_map', icon: LayoutGrid, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'kds', labelKey: 'kds', icon: ChefHat, roles: ['admin', 'manager', 'kitchen', 'server', 'front_desk'] },
      { id: 'delivery', labelKey: 'delivery', icon: Bike, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'qr_studio', labelKey: 'qr_studio', icon: QrCode, roles: ['admin', 'manager', 'server'] },
      { id: 'public_display', labelKey: 'public_display', icon: Tv, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'customer_screen', labelKey: 'customer_screen', icon: CreditCard, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'kiosk', labelKey: 'kiosk', icon: TabletSmartphone, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'alerts', labelKey: 'alerts', icon: Bell, roles: ['admin', 'manager', 'server', 'kitchen', 'front_desk', 'housekeeping'] },
    ],
  },
  {
    title: 'Commerce & Parties',
    items: [
      { id: 'sales', labelKey: 'sales', icon: Receipt, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'purchases', labelKey: 'purchases', icon: ShoppingCart, roles: ['admin', 'manager'] },
      { id: 'wastage', labelKey: 'wastage', icon: Trash2, roles: ['admin', 'manager', 'kitchen'] },
      { id: 'customers', labelKey: 'customers', icon: Users, roles: ['admin', 'manager', 'server', 'front_desk'] },
      { id: 'suppliers', labelKey: 'suppliers', icon: Truck, roles: ['admin', 'manager'] },
      { id: 'staff_hr', labelKey: 'staff_hr', icon: UserCheck, roles: ['admin', 'manager'] },
    ],
  },
  {
    title: 'Finance & System',
    items: [
      { id: 'accounting', labelKey: 'accounting', icon: Calculator, roles: ['admin', 'manager'] },
      { id: 'excel', labelKey: 'excel', icon: FileSpreadsheet, roles: ['admin', 'manager'] },
      { id: 'branches', labelKey: 'branches', icon: Building2, roles: ['admin', 'manager'] },
      { id: 'frontpage', labelKey: 'frontpage', icon: Globe, roles: ['admin', 'manager'] },
      { id: 'team', labelKey: 'team', icon: ShieldCheck, roles: ['admin', 'manager'] },
      { id: 'settings', labelKey: 'settings', icon: Settings, roles: ['admin', 'manager'] },
    ],
  },
];

export function OperationsShell({ activeView, onNavigate, children }: OperationsShellProps) {
  const {
    user,
    staffRole,
    settings,
    branches,
    activeBranchId,
    setActiveBranchId,
    alerts,
    voiceEnabled,
    toggleVoice,
    saveSettings,
    signOut,
    isBootstrappedOwner,
  } = useRestaurant();
  const { tenants, activeTenant, activeTenantId, switchTenant, isFeatureEnabled } = useSaas();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const uiLang: UiLang = settings.uiLang === 'ne' ? 'ne' : 'en';
  const unreadCount = alerts.filter((a) => !a.read).length;
  const effectiveRole: StaffRole = staffRole || 'admin';
  const allItems = NAV_GROUPS.flatMap((g) => g.items);

  const toggleLanguage = () => {
    const nextLang: UiLang = uiLang === 'en' ? 'ne' : 'en';
    void saveSettings({ ...settings, uiLang: nextLang });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#DCE3DF]">
      <div className="h-16 px-5 border-b border-[#DCE3DF] flex items-center justify-between">
        <button
          onClick={() => onNavigate('dashboard')}
          className="font-display text-base font-bold tracking-tight text-[#121A16] whitespace-nowrap truncate cursor-pointer"
        >
          {settings.restaurantName}
        </button>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1 text-[#4B5B54] cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {NAV_GROUPS.map((group) => {
          if (group.ownerOnly && !isBootstrappedOwner) return null;
          if (group.hotelOnly && (settings.propertyMode === 'restaurant' || !isFeatureEnabled('hotelPms'))) {
            return null;
          }
          const visible = group.items.filter((i) => {
            if (!i.roles.includes(effectiveRole)) return false;
            if (i.id === 'dashboard' || i.id === 'settings' || i.id === 'saas_admin') return true;
            if (i.id === 'hotel_banquet' && !isFeatureEnabled('banquetEvents')) return false;
            if ((i.id === 'qr_studio' || i.id === 'hotel_qr') && !isFeatureEnabled('qrOrdering')) return false;
            if (i.id === 'accounting' && !isFeatureEnabled('accountingIrd')) return false;
            return true;
          });
          if (visible.length === 0) return null;
          return (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[#6D7D76] mb-1">
                {group.title}
              </p>
              {visible.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#ECFDF5] text-[#047857] font-semibold'
                        : 'text-[#4B5B54] hover:bg-[#F6F8F7] hover:text-[#121A16]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      {t(item.labelKey, uiLang)}
                    </span>
                    {item.id === 'alerts' && unreadCount > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-[#B91C1C] tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}

        <div className="pt-3 border-t border-[#DCE3DF]">
          <button
            onClick={() => {
              onNavigate('storefront');
              setDrawerOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#4B5B54] hover:bg-[#F6F8F7] hover:text-[#121A16] whitespace-nowrap cursor-pointer"
          >
            <Store className="w-4 h-4 shrink-0" />
            {t('view_storefront', uiLang)}
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-[#DCE3DF] space-y-2.5">
        <div className="text-xs">
          <p className="font-semibold text-[#121A16] truncate">
            {user?.displayName || user?.email}
          </p>
          <p className="text-[11px] text-[#047857] capitalize font-medium">
            {effectiveRole} Access
          </p>
        </div>
        {!isBootstrappedOwner && (
          <p className="text-[11px] text-[#6D7D76] leading-snug">
            SaaS Panel: sign out &amp; use Owner Google login.
          </p>
        )}
        <button
          onClick={() => void signOut()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[#DCE3DF] text-xs font-medium text-[#4B5B54] hover:bg-[#F6F8F7] hover:text-[#121A16] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t('sign_out', uiLang)}
        </button>
      </div>
    </div>
  );

  const activeNav = allItems.find((n) => n.id === activeView);

  return (
    <div className="min-h-screen bg-[#F6F8F7] flex">
      <aside className="hidden lg:block w-62 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div className="flex-1 bg-[#121A16]/30" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#DCE3DF] px-4 sm:px-6 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg hover:bg-[#EFF4F1] text-[#4B5B54] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-[#6D7D76] truncate">
              <span>{t('operations', uiLang)}</span>
              <span className="mx-1.5">/</span>
              <span className="font-semibold text-[#121A16]">
                {activeNav ? t(activeNav.labelKey, uiLang) : t('dashboard', uiLang)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ServerSyncBridge />
            {isBootstrappedOwner && tenants.length > 0 && (
              <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]">
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                <select
                  value={activeTenantId ?? ''}
                  onChange={(e) => switchTenant(e.target.value)}
                  aria-label="Live SaaS client switcher"
                  className="bg-transparent text-xs font-semibold text-[#065F46] focus:outline-none cursor-pointer max-w-[170px]"
                >
                  <option value="">Platform Default</option>
                  {tenants.map((ten) => (
                    <option key={ten.id} value={ten.id}>
                      {ten.businessName} ({ten.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {branches.length > 0 && (
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                aria-label="Branch scope"
                className="hidden md:block px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] focus:outline-none focus:border-[#047857]"
              >
                <option value="all">{t('all_branches', uiLang)}</option>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={toggleLanguage}
              title="Switch English / नेपाली"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-[#047857]" />
              <span>{uiLang === 'en' ? 'नेपाली' : 'EN'}</span>
            </button>

            <PWAInstallButton />

            <button
              onClick={() => toggleVoice(!voiceEnabled)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer ${
                voiceEnabled
                  ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                  : 'bg-white border-[#DCE3DF] text-[#4B5B54] hover:text-[#121A16]'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{voiceEnabled ? t('voice_on', uiLang) : t('voice_off', uiLang)}</span>
            </button>

            <button
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#047857]" />
              <span className="font-mono tabular-nums">{unreadCount}</span>
            </button>
          </div>
        </header>

        <OfflineSyncBanner />

        {isBootstrappedOwner &&
          activeTenant &&
          (activeTenant.status === 'suspended' || activeTenant.status === 'past_due') && (
            <div
              className={`px-4 sm:px-6 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 print:hidden ${
                activeTenant.status === 'suspended'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Viewing switched client <strong>{activeTenant.businessName}</strong> — subscription is{' '}
                <strong className="uppercase">{activeTenant.status.replace('_', ' ')}</strong>
                {activeTenant.renewalDate ? ` (renewal ${activeTenant.renewalDate})` : ''}.
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onNavigate('saas_admin')}
                  className="underline font-semibold cursor-pointer"
                >
                  Open SaaS Panel
                </button>
                <button
                  onClick={() => switchTenant('')}
                  className="px-2 py-0.5 rounded border border-current/30 font-medium cursor-pointer"
                >
                  Exit Client
                </button>
              </div>
            </div>
          )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
