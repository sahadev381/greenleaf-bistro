import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RestaurantProvider, useRestaurant } from './context/RestaurantContext';
import { HotelProvider } from './context/HotelContext';
import { StorefrontView } from './components/StorefrontView';
import { TableQrOrderView } from './components/TableQrOrderView';
import { RoomQrGuestView } from './components/RoomQrGuestView';
import { OrderTrackingView } from './components/OrderTrackingView';
import { FeedbackView } from './components/FeedbackView';
import { OperationsLoginGate } from './components/OperationsLoginGate';
import { OperationsShell } from './components/OperationsShell';
import { OrgDashboardView } from './components/OrgDashboardView';
import { SalesView } from './components/SalesView';
import { PurchasesView } from './components/PurchasesView';
import { CustomersView } from './components/CustomersView';
import { SuppliersView } from './components/SuppliersView';
import { FrontpageBuilderView } from './components/FrontpageBuilderView';
import { TeamRolesView } from './components/TeamRolesView';
import { SettingsHubView } from './components/SettingsHubView';
import { ExcelWorkbookView } from './components/ExcelWorkbookView';
import { PosView } from './components/PosView';
import { KdsView } from './components/KdsView';
import { AccountingView } from './components/AccountingView';
import { QrStudioView } from './components/QrStudioView';
import { StaffAlertsView } from './components/StaffAlertsView';
import { FloorMapView } from './components/FloorMapView';
import { WastageInventoryView } from './components/WastageInventoryView';
import { StaffHrView } from './components/StaffHrView';
import { BranchesView } from './components/BranchesView';
import { HotelFrontDeskView } from './components/HotelFrontDeskView';
import { HotelHousekeepingView } from './components/HotelHousekeepingView';
import { HotelNightAuditView } from './components/HotelNightAuditView';
import { HotelKycRegisterView } from './components/HotelKycRegisterView';
import { HotelBanquetView } from './components/HotelBanquetView';
import { HotelRoomQrView } from './components/HotelRoomQrView';
import type { AppView } from './types';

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
        <TableQrOrderView
          tableNumber={tableNumber}
          onChangeTable={setTableNumber}
          onNavigate={handleNavigate}
        />
        <ToastRegion />
      </>
    );
  }

  if (view === 'room_qr') {
    return (
      <>
        <RoomQrGuestView roomNumber={roomNumber} />
        <ToastRegion />
      </>
    );
  }

  if (view === 'track') {
    return (
      <>
        <OrderTrackingView initialOrderId={trackOrderId} onNavigate={handleNavigate} />
        <ToastRegion />
      </>
    );
  }

  if (view === 'feedback') {
    return (
      <>
        <FeedbackView orderNumber={feedbackOrderNumber} onNavigate={handleNavigate} />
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
