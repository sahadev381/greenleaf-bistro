import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  CheckCircle2,
  Maximize2,
  Minimize2,
  QrCode,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { DEFAULT_OFFERS } from '../utils/displayStore';
import {
  loadLastCustomerScreenPayload,
  subscribeCustomerScreen,
} from '../utils/displayCloudSync';
import { adToBs } from '../utils/nepal';
import type { AppView, CustomerScreenPayload } from '../types';

interface CustomerDisplayViewProps {
  onNavigate: (view: AppView) => void;
}

export function CustomerDisplayView({ onNavigate }: CustomerDisplayViewProps) {
  const { settings, formatMoney } = useRestaurant();
  const [payload, setPayload] = useState<CustomerScreenPayload | null>(() =>
    loadLastCustomerScreenPayload()
  );
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % DEFAULT_OFFERS.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return subscribeCustomerScreen((next) => {
      setPayload(next);
    });
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside iframe
    }
  };

  const activeMode = payload?.mode || 'idle';
  const restaurantName = payload?.restaurantName || settings.restaurantName;
  const fonepayPayload =
    payload?.qrPayload ||
    settings.fonepayQrData ||
    `FONEPAY:${restaurantName}:${settings.taxId || ''}`;
  const displayAmount = payload?.total || 0;

  useEffect(() => {
    if (activeMode === 'idle' || activeMode === 'thankyou') {
      setQrDataUrl('');
      return;
    }
    const qrText =
      payload?.paymentMethod === 'esewa'
        ? `ESEWA:${payload.esewaId || settings.esewaId || ''}:AMT:${displayAmount.toFixed(2)}`
        : payload?.paymentMethod === 'khalti'
          ? `KHALTI:${payload.khaltiId || settings.khaltiId || ''}:AMT:${displayAmount.toFixed(2)}`
          : fonepayPayload;

    QRCode.toDataURL(qrText, {
      margin: 1,
      width: 300,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [activeMode, displayAmount, fonepayPayload, payload?.paymentMethod, payload?.esewaId, payload?.khaltiId, settings.esewaId, settings.khaltiId]);

  const activeOffer = DEFAULT_OFFERS[slideIdx];
  const bsToday = adToBs(now);

  return (
    <div className="min-h-screen bg-[#090F0C] text-white flex flex-col">
      {/* Slim Top Header */}
      <header className="h-14 px-5 border-b border-white/10 bg-[#0D1612] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('storefront')}
            className="p-1.5 rounded-lg border border-white/15 text-white/70 hover:text-white hover:border-white/30 cursor-pointer"
            title="Exit Customer Screen"
            aria-label="Exit Customer Screen"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold truncate leading-tight">
              {restaurantName}
            </h1>
            <p className="text-[11px] text-[#A7F3D0] truncate">
              स्वागतम् · Customer Facing Counter Display
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:block text-right">
            <p className="font-mono text-sm font-bold tabular-nums leading-tight">
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
            <p className="text-[10px] text-white/60 font-mono">BS {bsToday.display}</p>
          </div>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="px-2.5 h-8 rounded-lg border border-white/15 text-xs font-medium text-white/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 grid lg:grid-cols-12 min-h-0">
        {/* Left: Featured Visual Showcase / Promo */}
        <section
          className={`${
            activeMode === 'idle' || activeMode === 'thankyou' ? 'lg:col-span-12' : 'lg:col-span-5 xl:col-span-6'
          } relative overflow-hidden flex flex-col justify-end min-h-[280px]`}
        >
          <img
            src={activeOffer.imageUrl}
            alt={activeOffer.title}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090F0C] via-[#090F0C]/55 to-[#090F0C]/20" />

          {activeMode === 'thankyou' ? (
            <div className="relative z-10 p-8 sm:p-14 max-w-2xl mx-auto text-center space-y-5 my-auto">
              <div className="w-16 h-16 rounded-2xl bg-[#047857] text-white flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <p className="text-sm font-semibold text-[#6EE7B7] uppercase tracking-wider">
                धन्यवाद! Thank You
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-bold leading-tight">
                {payload?.lastOrderNumber
                  ? `Order #${payload.lastOrderNumber} Confirmed`
                  : 'Payment Received'}
              </h2>
              <p className="text-base text-white/80">
                Your order is now being prepared fresh in our kitchen. We appreciate your visit!
              </p>
            </div>
          ) : (
            <div className="relative z-10 p-6 sm:p-10 space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#047857] text-white text-[11px] font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Featured Special · आजको विशेष</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
                {activeOffer.title}
              </h2>
              <p className="text-base text-[#A7F3D0] font-medium">{activeOffer.titleNp}</p>
              <p className="text-sm text-white/80">{activeOffer.subtitle}</p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <span className="font-mono text-2xl font-bold text-white tabular-nums">
                  {activeOffer.priceTag}
                </span>
                {activeOffer.couponCode && (
                  <span className="font-mono text-xs px-2.5 py-1 rounded border border-[#6EE7B7]/40 bg-[#064E3B]/70 text-[#A7F3D0]">
                    Code: {activeOffer.couponCode}
                  </span>
                )}
              </div>
              {activeMode === 'idle' && (
                <p className="pt-4 text-xs text-white/60">
                  Live bill &amp; Fonepay QR will appear here automatically as items are added on the POS Register.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Right: Live Bill + Dynamic Fonepay QR */}
        {activeMode !== 'idle' && activeMode !== 'thankyou' && payload && (
          <section className="lg:col-span-7 xl:col-span-6 bg-[#FFFFFF] text-[#121A16] flex flex-col justify-between min-h-0">
            {/* Cart Lines */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#DCE3DF]">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-5 h-5 text-[#047857]" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#121A16]">
                      {activeMode === 'payment' ? 'Scan to Pay' : 'Your Order Summary'}
                    </h2>
                    <p className="text-xs text-[#6D7D76] capitalize">
                      {payload.fulfillment === 'dine_in' && payload.tableNumber
                        ? `Dine-In · Table #${payload.tableNumber}`
                        : payload.fulfillment.replace('_', ' ')}
                      {' · '}
                      {payload.lines.reduce((s, l) => s + l.qty, 0)} items
                    </p>
                  </div>
                </div>
              </div>

              {activeMode === 'payment' && qrDataUrl ? (
                <div className="py-4 flex flex-col items-center text-center space-y-4">
                  <div className="p-4 rounded-2xl border-2 border-[#047857] bg-white">
                    <img src={qrDataUrl} alt="Payment QR" className="w-56 h-56 sm:w-64 sm:h-64 object-contain" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#047857]">
                      {payload.paymentMethod ? payload.paymentMethod.toUpperCase() : 'FONEPAY'} / NEPALPAY QR
                    </p>
                    <p className="font-mono text-4xl font-bold text-[#121A16] tabular-nums">
                      {formatMoney(payload.total)}
                    </p>
                    <p className="text-xs text-[#6D7D76]">
                      {payload.fonepayLabel || settings.fonepayLabel || restaurantName}
                      {payload.esewaId || settings.esewaId ? ` · eSewa: ${payload.esewaId || settings.esewaId}` : ''}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[#DCE3DF]">
                  {payload.lines.map((line) => (
                    <div key={line.cartKey} className="py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="font-semibold text-base text-[#121A16] leading-snug">
                          <span className="font-mono text-[#047857] mr-2 tabular-nums">
                            {line.qty}×
                          </span>
                          {line.name}
                        </p>
                        {line.nameNp && (
                          <p className="text-xs text-[#4B5B54] ml-6">{line.nameNp}</p>
                        )}
                        {line.modifiersLabel && (
                          <p className="text-xs text-[#6D7D76] ml-6">{line.modifiersLabel}</p>
                        )}
                      </div>
                      <p className="font-mono font-bold text-base text-[#121A16] tabular-nums shrink-0">
                        {formatMoney(line.lineTotal)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Totals + Mini QR Strip */}
            <div className="p-6 sm:p-8 bg-[#F6F8F7] border-t border-[#DCE3DF] flex flex-col sm:flex-row sm:items-end justify-between gap-5">
              <div className="space-y-1.5 text-sm flex-1">
                <div className="flex justify-between text-[#4B5B54]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatMoney(payload.subtotal)}</span>
                </div>
                {payload.discount > 0 && (
                  <div className="flex justify-between text-[#047857]">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">-{formatMoney(payload.discount)}</span>
                  </div>
                )}
                {payload.serviceCharge > 0 && (
                  <div className="flex justify-between text-[#4B5B54]">
                    <span>Service Charge</span>
                    <span className="font-mono tabular-nums">{formatMoney(payload.serviceCharge)}</span>
                  </div>
                )}
                {payload.tax > 0 && (
                  <div className="flex justify-between text-[#4B5B54]">
                    <span>{settings.taxLabel}</span>
                    <span className="font-mono tabular-nums">{formatMoney(payload.tax)}</span>
                  </div>
                )}
                {payload.tip > 0 && (
                  <div className="flex justify-between text-[#4B5B54]">
                    <span>Tip</span>
                    <span className="font-mono tabular-nums">{formatMoney(payload.tip)}</span>
                  </div>
                )}
                <div className="pt-2.5 mt-2 border-t border-[#DCE3DF] flex justify-between items-baseline">
                  <span className="font-display text-lg font-bold text-[#121A16]">Total Due</span>
                  <span className="font-mono text-3xl font-bold text-[#047857] tabular-nums">
                    {formatMoney(payload.total)}
                  </span>
                </div>
              </div>

              {activeMode === 'cart' && qrDataUrl && (
                <div className="flex sm:flex-col items-center gap-2 p-2.5 rounded-xl bg-white border border-[#DCE3DF] shrink-0">
                  <img src={qrDataUrl} alt="Fonepay QR" className="w-20 h-20 object-contain" />
                  <p className="text-[10px] font-semibold text-[#064E3B] inline-flex items-center gap-1">
                    <QrCode className="w-3 h-3" />
                    Fonepay QR
                  </p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
