import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, QrCode, Smartphone } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';

export interface AdvancePaymentSelection {
  enabled: boolean;
  method: 'fonepay' | 'esewa';
  reference: string;
  amount: number;
}

interface AdvanceQrPaymentBoxProps {
  suggestedAmount: number;
  label?: string;
  value: AdvancePaymentSelection;
  onChange: (next: AdvancePaymentSelection) => void;
}

export function AdvanceQrPaymentBox({
  suggestedAmount,
  label = 'Pay Optional Advance via QR',
  value,
  onChange,
}: AdvanceQrPaymentBoxProps) {
  const { settings, formatMoney } = useRestaurant();
  const [qrUrl, setQrUrl] = useState('');

  const merchantId =
    value.method === 'esewa'
      ? settings.esewaId || settings.fonepayLabel || settings.phone || settings.restaurantName
      : settings.fonepayLabel || settings.esewaId || settings.phone || settings.restaurantName;

  useEffect(() => {
    if (!value.enabled) {
      setQrUrl('');
      return;
    }
    const amt = Math.max(0, Math.round(value.amount || suggestedAmount || 0));
    const payload =
      value.method === 'esewa'
        ? `esewa://pay?id=${encodeURIComponent(merchantId)}&amt=${amt}&note=${encodeURIComponent(settings.restaurantName)}`
        : `FONEPAY|${merchantId}|AMT:${amt}|${settings.restaurantName}`;
    let active = true;
    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      color: { dark: '#121A16', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [value.enabled, value.method, value.amount, suggestedAmount, merchantId, settings.restaurantName]);

  return (
    <div className="border border-[#DCE3DF] rounded-xl bg-[#F6F8F7] p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 font-semibold text-[#121A16] cursor-pointer">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={(e) =>
              onChange({
                ...value,
                enabled: e.target.checked,
                amount: e.target.checked && value.amount <= 0 ? Math.max(0, Math.round(suggestedAmount)) : value.amount,
              })
            }
          />
          <QrCode className="w-3.5 h-3.5 text-[#047857]" />
          {label}
        </label>
        {value.enabled && value.reference.trim() && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#047857]">
            <CheckCircle2 className="w-3 h-3" />
            Ref Added
          </span>
        )}
      </div>

      {value.enabled && (
        <div className="space-y-2.5 pt-1 border-t border-[#DCE3DF]">
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['fonepay', 'Fonepay QR'],
                ['esewa', 'eSewa Wallet'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ ...value, method: m })}
                className={`h-8 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  value.method === m
                    ? 'bg-[#047857] text-white border-[#047857]'
                    : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 bg-white border border-[#DCE3DF] rounded-lg p-2.5">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`${value.method} advance QR`}
                className="w-24 h-24 rounded border border-[#DCE3DF] shrink-0"
              />
            ) : (
              <div className="w-24 h-24 rounded border border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-center shrink-0">
                <Smartphone className="w-6 h-6 text-[#6D7D76]" />
              </div>
            )}
            <div className="space-y-1 min-w-0 text-[11px]">
              <p className="font-bold text-[#121A16]">{settings.restaurantName}</p>
              <p className="font-mono text-[#047857] truncate">
                {value.method === 'esewa' ? 'eSewa' : 'Fonepay'}: {merchantId}
              </p>
              <p className="text-[#4B5B54]">
                Scan to pay <strong className="font-mono">{formatMoney(value.amount || suggestedAmount)}</strong>, then enter your Transaction Ref below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-medium text-[#4B5B54] mb-0.5">Amount Paid (NPR)</label>
              <input
                type="number"
                min={0}
                value={value.amount || ''}
                onChange={(e) => onChange({ ...value, amount: Math.max(0, Number(e.target.value) || 0) })}
                placeholder={String(Math.round(suggestedAmount))}
                className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-[#4B5B54] mb-0.5">Transaction / Ref ID *</label>
              <input
                required={value.enabled}
                value={value.reference}
                onChange={(e) => onChange({ ...value, reference: e.target.value.slice(0, 48) })}
                placeholder="e.g. FP8829104"
                className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white font-mono uppercase"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
