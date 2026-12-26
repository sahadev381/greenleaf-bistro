import { useEffect, useState } from 'react';
import { Delete, KeyRound, Plus, UserCheck, X } from 'lucide-react';
import type { OperatorProfile, StaffRole } from '../types';

const PROFILES_KEY = 'greenleaf_operator_pins_v1';
const ACTIVE_OP_KEY = 'greenleaf_active_operator_v1';

const DEFAULT_OPERATORS: OperatorProfile[] = [
  { id: 'op_admin', name: 'Manager / Owner', role: 'admin', pin: '1234' },
  { id: 'op_cashier', name: 'Suman (Cashier)', role: 'server', pin: '1111' },
  { id: 'op_chef', name: 'Bikash (Head Chef)', role: 'kitchen', pin: '2222' },
  { id: 'op_waiter', name: 'Anita (Floor)', role: 'server', pin: '3333' },
];

export function loadActiveOperator(): OperatorProfile {
  try {
    const saved = localStorage.getItem(ACTIVE_OP_KEY);
    if (saved) return JSON.parse(saved) as OperatorProfile;
  } catch {
    // ignore
  }
  return DEFAULT_OPERATORS[0];
}

function loadOperatorProfiles(): OperatorProfile[] {
  try {
    const saved = localStorage.getItem(PROFILES_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as OperatorProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_OPERATORS;
}

interface StaffPinSwitcherProps {
  onSwitch?: (operator: OperatorProfile) => void;
  contextLabel?: string;
}

export function StaffPinSwitcher({ onSwitch, contextLabel = 'Tablet' }: StaffPinSwitcherProps) {
  const [profiles, setProfiles] = useState<OperatorProfile[]>(() => loadOperatorProfiles());
  const [active, setActive] = useState<OperatorProfile>(() => loadActiveOperator());
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [manageOpen, setManageOpen] = useState(false);

  // Add new PIN profile
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('server');
  const [newPin, setNewPin] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    } catch {
      // ignore
    }
  }, [profiles]);

  const tryUnlock = (candidatePin: string) => {
    const match = profiles.find((p) => p.pin === candidatePin);
    if (match) {
      setActive(match);
      try {
        localStorage.setItem(ACTIVE_OP_KEY, JSON.stringify(match));
      } catch {
        // ignore
      }
      onSwitch?.(match);
      setPin('');
      setError('');
      setOpen(false);
    } else {
      setError('Invalid 4-digit PIN');
      setPin('');
    }
  };

  const handleDigit = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setError('');
    setPin(next);
    if (next.length === 4) {
      window.setTimeout(() => tryUnlock(next), 120);
    }
  };

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = newPin.replace(/\D/g, '').slice(0, 4);
    if (!newName.trim() || cleanPin.length !== 4) {
      setError('Enter name and 4-digit numeric PIN');
      return;
    }
    if (profiles.some((p) => p.pin === cleanPin)) {
      setError('That PIN is already assigned to another staff member');
      return;
    }
    const created: OperatorProfile = {
      id: `op_${Date.now().toString(36)}`,
      name: newName.trim(),
      role: newRole,
      pin: cleanPin,
    };
    setProfiles((prev) => [...prev, created]);
    setNewName('');
    setNewPin('');
    setError('');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPin('');
          setError('');
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#121A16] hover:border-[#047857] hover:bg-[#ECFDF5] whitespace-nowrap cursor-pointer"
        title={`Switch active ${contextLabel} operator via 4-digit PIN`}
      >
        <UserCheck className="w-3.5 h-3.5 text-[#047857]" />
        <span>{active.name}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/50 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#047857]" />
                <h3 className="font-display text-sm font-bold text-[#121A16]">
                  Quick Staff Switch
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-[#6D7D76] hover:text-[#121A16] cursor-pointer"
                aria-label="Close PIN switcher"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!manageOpen ? (
              <div className="p-5 space-y-4">
                <p className="text-xs text-center text-[#6D7D76]">
                  Enter your 4-digit staff PIN to switch active {contextLabel.toLowerCase()} operator.
                </p>

                {/* PIN Dots */}
                <div className="flex justify-center gap-3 py-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={`w-4 h-4 rounded-full border-2 transition-colors ${
                        i < pin.length
                          ? 'bg-[#047857] border-[#047857]'
                          : 'bg-white border-[#DCE3DF]'
                      }`}
                    />
                  ))}
                </div>

                {error && <p className="text-xs text-center font-medium text-[#B91C1C]">{error}</p>}

                {/* Touch Keypad */}
                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDigit(d)}
                      className="h-12 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] hover:bg-[#ECFDF5] hover:border-[#047857] font-mono text-lg font-bold text-[#121A16] cursor-pointer"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPin('')}
                    className="h-12 rounded-xl border border-[#DCE3DF] bg-white text-xs font-semibold text-[#6D7D76] hover:bg-[#F6F8F7] cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDigit('0')}
                    className="h-12 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] hover:bg-[#ECFDF5] hover:border-[#047857] font-mono text-lg font-bold text-[#121A16] cursor-pointer"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                    className="h-12 rounded-xl border border-[#DCE3DF] bg-white flex items-center justify-center text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
                    aria-label="Backspace"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>

                <div className="pt-2 border-t border-[#DCE3DF] flex items-center justify-between text-[11px] text-[#6D7D76]">
                  <span>Demo PINs: 1111, 2222, 3333</span>
                  <button
                    type="button"
                    onClick={() => setManageOpen(true)}
                    className="text-[#047857] font-semibold hover:underline cursor-pointer"
                  >
                    Manage PINs
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-3">
                <div className="max-h-40 overflow-y-auto divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                  {profiles.map((p) => (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-[#121A16]">{p.name}</p>
                        <p className="text-[10px] text-[#6D7D76] capitalize">
                          {p.role} · PIN <span className="font-mono">{p.pin}</span>
                        </p>
                      </div>
                      {profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setProfiles((prev) => prev.filter((x) => x.id !== p.id))}
                          className="text-[11px] text-[#B91C1C] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddProfile} className="space-y-2 pt-2 border-t border-[#DCE3DF]">
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Staff name"
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as StaffRole)}
                      className="h-9 px-2 rounded-lg border border-[#DCE3DF] text-xs bg-white"
                    >
                      <option value="server">Server / Cashier</option>
                      <option value="kitchen">Kitchen</option>
                      <option value="front_desk">Front Desk</option>
                      <option value="manager">Manager</option>
                      <option value="admin">Admin</option>
                    </select>
                    <input
                      required
                      inputMode="numeric"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="4-digit PIN"
                      className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs font-mono"
                    />
                  </div>
                  {error && <p className="text-[11px] text-[#B91C1C]">{error}</p>}
                  <button
                    type="submit"
                    className="w-full h-9 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Operator PIN
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setManageOpen(false);
                    setError('');
                  }}
                  className="w-full py-1.5 text-xs font-semibold text-[#4B5B54] hover:text-[#121A16] cursor-pointer"
                >
                  ← Back to PIN Pad
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
