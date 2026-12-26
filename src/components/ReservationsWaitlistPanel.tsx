import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { TABLE_ZONES, type TableReservation, type TableZone } from '../types';

function waUrl(phone: string, text: string): string {
  const d = phone.replace(/\D/g, '');
  const np = d.length === 10 && d.startsWith('9') ? `977${d}` : d;
  return `https://wa.me/${np}?text=${encodeURIComponent(text)}`;
}

const RES_STYLE: Record<TableReservation['status'], string> = {
  pending: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]',
  confirmed: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
  seated: 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]',
  cancelled: 'bg-[#F3F4F6] border-[#D1D5DB] text-[#6D7D76]',
};

export function ReservationsWaitlistPanel() {
  const {
    reservations,
    tables,
    settings,
    submitReservation,
    updateReservationStatus,
    deleteReservation,
    notify,
  } = useRestaurant();

  const [filter, setFilter] = useState<'all' | TableReservation['status']>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [partySize, setPartySize] = useState(4);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [zone, setZone] = useState<TableZone | 'Any'>('Any');
  const [notes, setNotes] = useState('');
  const [assignedTables, setAssignedTables] = useState<Record<string, string>>({});

  const filtered = useMemo(
    () => reservations.filter((r) => filter === 'all' || r.status === filter),
    [reservations, filter]
  );

  const counts = useMemo(() => {
    return {
      pending: reservations.filter((r) => r.status === 'pending').length,
      confirmed: reservations.filter((r) => r.status === 'confirmed').length,
      seated: reservations.filter((r) => r.status === 'seated').length,
      guestsWaiting: reservations
        .filter((r) => r.status === 'pending' || r.status === 'confirmed')
        .reduce((s, r) => s + r.partySize, 0),
    };
  }, [reservations]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    await submitReservation({
      guestName: guestName.trim(),
      guestPhone: guestPhone.trim() || undefined,
      partySize,
      date,
      time,
      zone,
      notes: notes.trim() || undefined,
    });
    setGuestName('');
    setGuestPhone('');
    setNotes('');
    setModalOpen(false);
    notify('Added to reservations & waitlist board');
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Waitlist / Pending', value: String(counts.pending), accent: 'text-[#1D4ED8]' },
          { label: 'Confirmed', value: String(counts.confirmed), accent: 'text-[#047857]' },
          { label: 'Seated Now', value: String(counts.seated), accent: 'text-[#B45309]' },
          { label: 'Total Covers Ahead', value: String(counts.guestsWaiting), accent: 'text-[#121A16]' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76]">{k.label}</p>
            <p className={`font-mono text-2xl font-bold tabular-nums mt-1 ${k.accent}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'pending', 'confirmed', 'seated', 'cancelled'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                filter === s ? 'bg-[#047857] text-white' : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {s === 'pending' ? 'Waitlist / Pending' : s}
            </button>
          ))}
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Reservation / Walk-In
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead className="bg-[#EFF4F1] text-[#4B5B54]">
            <tr>
              <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Guest / Phone</th>
              <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Date &amp; Time</th>
              <th className="px-4 py-2.5 text-center border-b border-[#DCE3DF]">Party</th>
              <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Zone / Table</th>
              <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Status</th>
              <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Actions &amp; WhatsApp</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[#6D7D76]">
                  No reservations or waitlist entries yet. Storefront &ldquo;Reserve a Table&rdquo; requests appear here automatically.
                </td>
              </tr>
            ) : (
              filtered.map((res) => {
                const pickedTable = assignedTables[res.id] || '';
                const tableLabel = pickedTable ? `Table #${pickedTable}` : res.zone;
                return (
                  <tr key={res.id} className="border-b last:border-b-0 border-[#DCE3DF] hover:bg-[#F6F8F7]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#121A16]">{res.guestName}</p>
                      <p className="text-[11px] font-mono text-[#6D7D76]">{res.guestPhone || 'Walk-in'}</p>
                      {res.notes && <p className="text-[11px] text-[#4B5B54] mt-0.5 italic">{res.notes}</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#4B5B54]">
                      <div className="flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5 text-[#047857]" />
                        {res.date}
                      </div>
                      <div className="flex items-center gap-1 text-[11px]">
                        <Clock className="w-3 h-3" />
                        {res.time}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold text-[#121A16]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#6D7D76]" />
                        {res.partySize}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[11px] text-[#6D7D76] mb-1">{res.zone}</p>
                      <select
                        value={pickedTable}
                        onChange={(e) => setAssignedTables((p) => ({ ...p, [res.id]: e.target.value }))}
                        className="h-7 px-2 rounded border border-[#DCE3DF] bg-white text-[11px]"
                      >
                        <option value="">Assign table...</option>
                        {tables
                          .sort((a, b) => a.number - b.number)
                          .map((t) => (
                            <option key={t.id} value={String(t.number)}>
                              Table #{t.number} ({t.seats}p · {t.zone})
                            </option>
                          ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${RES_STYLE[res.status]}`}>
                        {res.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                        {res.guestPhone && (
                          <>
                            <a
                              href={waUrl(
                                res.guestPhone,
                                `Namaste ${res.guestName}! Your table for ${res.partySize} at ${settings.restaurantName} on ${res.date} at ${res.time} (${tableLabel}) is CONFIRMED. We look forward to hosting you!`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              title="Send WhatsApp Confirmation"
                              className="px-2 py-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-[10px] font-semibold inline-flex items-center gap-1 hover:bg-[#047857] hover:text-white"
                            >
                              <MessageCircle className="w-3 h-3" />Confirm
                            </a>
                            <a
                              href={waUrl(
                                res.guestPhone,
                                `Namaste ${res.guestName}! Your table (${tableLabel}) for ${res.partySize} at ${settings.restaurantName} is READY now. Please proceed to the host desk!`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              title="Send Table Ready Alert"
                              className="px-2 py-1 rounded border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[10px] font-semibold inline-flex items-center gap-1 hover:bg-[#B45309] hover:text-white"
                            >
                              <CheckCircle2 className="w-3 h-3" />Ready!
                            </a>
                          </>
                        )}
                        {res.status === 'pending' && (
                          <button
                            onClick={() => void updateReservationStatus(res, 'confirmed')}
                            className="px-2 py-1 rounded bg-[#047857] text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        {(res.status === 'pending' || res.status === 'confirmed') && (
                          <button
                            onClick={() => void updateReservationStatus(res, 'seated')}
                            className="px-2 py-1 rounded bg-[#121A16] text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Seat
                          </button>
                        )}
                        {res.status !== 'cancelled' && (
                          <button
                            onClick={() => void updateReservationStatus(res, 'cancelled')}
                            className="px-2 py-1 rounded border border-[#DCE3DF] text-[#6D7D76] text-[10px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          onClick={() => void deleteReservation(res.id)}
                          className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                          title="Delete reservation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121A16]">
                Add Reservation or Walk-In Waitlist
              </h3>
              <button onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="p-5 space-y-3 text-xs">
              <input
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Guest name *"
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
              />
              <input
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="Phone / WhatsApp (98XXXXXXXX)"
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value) || 2)}
                  placeholder="Party size"
                  className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value as TableZone | 'Any')}
                  className="h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white"
                >
                  <option value="Any">Any Zone</option>
                  {TABLE_ZONES.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Birthday, high chair, window preference..."
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
              >
                Add to Board
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
