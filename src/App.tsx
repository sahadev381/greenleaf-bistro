import { lazy, Suspense, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RestaurantProvider, useRestaurant } from './context/RestaurantContext';
import { HotelProvider } from './context/HotelContext';
import { StorefrontView } from './components/StorefrontView';
import { OperationsLoginGate } from './components/OperationsLoginGate';
import { OperationsShell } from './components/OperationsShell';
import type { AppView } from './types';

// Code-split every non-initial view so the storefront bundle stays small.
const TableQrOrderView = lazy(() =>
  import('./components/TableQrOrderView').then((m) => ({ default: m.TableQrOrderView }))
);
const RoomQrGuestView = lazy(() =>
  import('./components/RoomQrGuestView').then((m) => ({ default: m.RoomQrGuestView }))
);
const OrderTrackingView = lazy(() =>
  import('./components/OrderTrackingView').then((m) => ({ default: m.OrderTrackingView }))
);
const FeedbackView = lazy(() =>
  import('./components/FeedbackView').then((m) => ({ default: m.FeedbackView }))
);
const OrgDashboardView = lazy(() =>
  import('./components/OrgDashboardView').then((m) => ({ default: m.OrgDashboardView }))
);
const SalesView = lazy(() => import('./components/SalesView').then((m) => ({ default: m.SalesView })));
const PurchasesView = lazy(() =>
  import('./components/PurchasesView').then((m) => ({ default: m.PurchasesView }))
);
const CustomersView = lazy(() =>
  import('./components/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const SuppliersView = lazy(() =>
  import('./components/SuppliersView').then((m) => ({ default: m.SuppliersView }))
);
const FrontpageBuilderView = lazy(() =>
  import('./components/FrontpageBuilderView').then((m) => ({ default: m.FrontpageBuilderView }))
);
const TeamRolesView = lazy(() =>
  import('./components/TeamRolesView').then((m) => ({ default: m.TeamRolesView }))
);
const SettingsHubView = lazy(() =>
  import('./components/SettingsHubView').then((m) => ({ default: m.SettingsHubView }))
);
const ExcelWorkbookView = lazy(() =>
  import('./components/ExcelWorkbookView').then((m) => ({ default: m.ExcelWorkbookView }))
);
const PosView = lazy(() => import('./components/PosView').then((m) => ({ default: m.PosView })));
const KdsView = lazy(() => import('./components/KdsView').then((m) => ({ default: m.KdsView })));
const AccountingView = lazy(() =>
  import('./components/AccountingView').then((m) => ({ default: m.AccountingView }))
);
const QrStudioView = lazy(() =>
  import('./components/QrStudioView').then((m) => ({ default: m.QrStudioView }))
);
const StaffAlertsView = lazy(() =>
  import('./components/StaffAlertsView').then((m) => ({ default: m.StaffAlertsView }))
);
const FloorMapView = lazy(() =>
  import('./components/FloorMapView').then((m) => ({ default: m.FloorMapView }))
);
const WastageInventoryView = lazy(() =>
  import('./components/WastageInventoryView').then((m) => ({ default: m.WastageInventoryView }))
);
const StaffHrView = lazy(() =>
  import('./components/StaffHrView').then((m) => ({ default: m.StaffHrView }))
);
const BranchesView = lazy(() =>
  import('./components/BranchesView').then((m) => ({ default: m.BranchesView }))
);
const HotelFrontDeskView = lazy(() =>
  import('./components/HotelFrontDeskView').then((m) => ({ default: m.HotelFrontDeskView }))
);
const HotelHousekeepingView = lazy(() =>
  import('./components/HotelHousekeepingView').then((m) => ({ default: m.HotelHousekeepingView }))
);
const HotelNightAuditView = lazy(() =>
  import('./components/HotelNightAuditView').then((m) => ({ default: m.HotelNightAuditView }))
);
const HotelKycRegisterView = lazy(() =>
  import('./components/HotelKycRegisterView').then((m) => ({ default: m.HotelKycRegisterView }))
);
const HotelBanquetView = lazy(() =>
  import('./components/HotelBanquetView').then((m) => ({ default: m.HotelBanquetView }))
);
const HotelRoomQrView = lazy(() =>
  import('./components/HotelRoomQrView').then((m) => ({ default: m.HotelRoomQrView }))
);

function ViewFallback() {
  return (
    <div className="min-h-[40vh] grid place-items-center text-sm text-[#4B5B54]">Loading…</div>
  );
}

function ToastRegion() {
  const { toasts, dismissToast } = useRestaurant();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-xs w-full pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between gap-3 bg-white ${
            t.tone === 'crimson'
              ? 'border-[#FECACA] text-[#B91C1C]'
              : t.tone === 'amber'
                ? 'border-[#FDE68A] text-[#B45309]'
                : 'border-[#A7F3D0] text-[#047857]'
          }`}
        >
          <span>{t.text}</span>
          <button
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="p-0.5 text-[#6D7D76] hover:text-[#121A16] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

function AppRouter() {
  const { authReady, isStaffAuthorized } = useRestaurant();
  const [view, setView] = useState<AppView>('storefront');
  const [tableNumber, setTableNumber] = useState(4);
  const [roomNumber, setRoomNumber] = useState('101');
  const [trackOrderId, setTrackOrderId] = useState<string | undefined>(undefined);
  const [feedbackOrderNumber, setFeedbackOrderNumber] = useState<number | undefined>(undefined);

  // Support direct QR scan links like /?mode=table&t=4, /?mode=room&r=204, or /?mode=feedback&order=101
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const t = Number(params.get('t'));
    const r = (params.get('r') || '').trim();
    const ord = params.get('order');
    if (mode === 'table' && Number.isFinite(t) && t >= 1 && t <= 200) {
      setTableNumber(Math.round(t));
      setView('table_qr');
    } else if (mode === 'room' && r) {
      setRoomNumber(r);
      setView('room_qr');
    } else if (mode === 'feedback') {
      const ordNum = ord ? Number(ord) : NaN;
      if (Number.isFinite(ordNum) && ordNum > 0) setFeedbackOrderNumber(Math.round(ordNum));
      setView('feedback');
    } else if (ord) {
      setTrackOrderId(ord);
      setView('track');
    } else if (mode === 'ops') {
      setView('dashboard');
    }
  }, []);

  const handleNavigate = (
    next: AppView,
    opts?: { tableNumber?: number; roomNumber?: string; trackOrderId?: string }
  ) => {
    if (opts?.tableNumber) setTableNumber(opts.tableNumber);
    if (opts?.roomNumber) setRoomNumber(opts.roomNumber);
    if (opts?.trackOrderId !== undefined) setTrackOrderId(opts.trackOrderId);
    setView(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (view === 'storefront') {
    return (
      <>
        <StorefrontView onNavigate={handleNavigate} />
        <ToastRegion />
      </>
    );
  }

  if (view === 'table_qr') {
    return (
      <>
        <Suspense fallback={<ViewFallback />}>
          <TableQrOrderView
            tableNumber={tableNumber}
            onChangeTable={setTableNumber}
            onNavigate={handleNavigate}
          />
        </Suspense>
        <ToastRegion />
      </>
    );
  }

  if (view === 'room_qr') {
    return (
      <>
        <Suspense fallback={<ViewFallback />}>
          <RoomQrGuestView roomNumber={roomNumber} />
        </Suspense>
        <ToastRegion />
      </>
    );
  }

  if (view === 'track') {
    return (
      <>
        <Suspense fallback={<ViewFallback />}>
          <OrderTrackingView initialOrderId={trackOrderId} onNavigate={handleNavigate} />
        </Suspense>
        <ToastRegion />
      </>
    );
  }

  if (view === 'feedback') {
    return (
      <>
        <Suspense fallback={<ViewFallback />}>
          <FeedbackView orderNumber={feedbackOrderNumber} onNavigate={handleNavigate} />
        </Suspense>
        <ToastRegion />
      </>
    );
  }

  // Enforce strict login gate before mounting any Operations view
  if (!authReady || !isStaffAuthorized) {
    return (
      <>
        <OperationsLoginGate onBackToStorefront={handleNavigate} />
        <ToastRegion />
      </>
    );
  }

  return (
    <>
      <OperationsShell activeView={view} onNavigate={handleNavigate}>
        <Suspense fallback={<ViewFallback />}>
        {view === 'dashboard' && <OrgDashboardView onNavigate={handleNavigate} />}
        {view === 'sales' && <SalesView />}
        {view === 'purchases' && <PurchasesView />}
        {view === 'customers' && <CustomersView />}
        {view === 'suppliers' && <SuppliersView onNavigate={handleNavigate} />}
        {view === 'frontpage' && <FrontpageBuilderView onNavigate={handleNavigate} />}
        {view === 'team' && <TeamRolesView />}
        {view === 'settings' && <SettingsHubView />}
        {view === 'excel' && <ExcelWorkbookView />}
        {view === 'pos' && <PosView />}
        {view === 'floor_map' && <FloorMapView />}
        {view === 'kds' && <KdsView />}
        {view === 'wastage' && <WastageInventoryView />}
        {view === 'staff_hr' && <StaffHrView />}
        {view === 'branches' && <BranchesView />}
        {view === 'accounting' && <AccountingView />}
        {view === 'qr_studio' && (
          <QrStudioView
            onOpenTablePreview={(n) => handleNavigate('table_qr', { tableNumber: n })}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'alerts' && <StaffAlertsView />}
        {view === 'hotel_frontdesk' && <HotelFrontDeskView />}
        {view === 'hotel_housekeeping' && <HotelHousekeepingView />}
        {view === 'hotel_night_audit' && <HotelNightAuditView />}
        {view === 'hotel_kyc_register' && <HotelKycRegisterView />}
        {view === 'hotel_banquet' && <HotelBanquetView />}
        {view === 'hotel_qr' && <HotelRoomQrView />}
        </Suspense>
      </OperationsShell>
      <ToastRegion />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RestaurantProvider>
        <HotelProvider>
          <AppRouter />
        </HotelProvider>
      </RestaurantProvider>
    </ErrorBoundary>
  );
}
