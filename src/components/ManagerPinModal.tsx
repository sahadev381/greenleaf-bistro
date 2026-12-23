import { useState } from 'react';
import { Lock, X } from 'lucide-react';

interface ManagerPinModalProps {
  title?: string;
  description?: string;
  expectedPin: string;
  onSuccess: () => void;
  onClose: () => void;
}

export function ManagerPinModal({
  title = 'Manager PIN Required',
  description = 'Enter the 4-digit counter approval PIN to continue.',
  expectedPin,
  onSuccess,
  onClose,
}: ManagerPinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleDigit = (d: string) => {
    if (pin.length >= 4) return;
    const next = `${pin}${d}`;
    setPin(next);
    setError('');
    if (next.length === 4) {
      // Fail closed: no configured PIN means no approval, never a default PIN.
      if (expectedPin.length > 0 && next === expectedPin) {
        onSuccess();
      } else {
        setError('Invalid PIN. Try again.');
        setTimeout(() => setPin(''), 250);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-[#121A16]/45 flex items-center justify-center p-4">
      <div className="w-full max-w-xs bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#121A16] inline-flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#047857]" />
            {title}
          </h3>
          <button onClick={onClose} className="cursor-pointer"><X className="w-4 h-4 text-[#4B5B54]" /></button>
        </div>
        <p className="text-xs text-[#6D7D76]">{description}</p>
        <div className="flex justify-center gap-3 py-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full border ${
                i < pin.length ? 'bg-[#047857] border-[#047857]' : 'border-[#C3CEC8] bg-[#F6F8F7]'
              }`}
            />
          ))}
        </div>
        {error && <p className="text-center text-xs font-medium text-[#B91C1C]">{error}</p>}
        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                if (k === 'C') { setPin(''); setError(''); }
                else if (k === '⌫') { setPin((p) => p.slice(0, -1)); setError(''); }
                else handleDigit(k);
              }}
              className="h-11 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] hover:bg-[#ECFDF5] hover:border-[#047857] font-mono text-sm font-semibold text-[#121A16] cursor-pointer"
            >
              {k}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-center text-[#6D7D76]">
          Default PIN is configurable in Settings → Security &amp; PIN.
        </p>
      </div>
    </div>
  );
}
