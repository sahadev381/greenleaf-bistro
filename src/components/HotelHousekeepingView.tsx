import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Package,
  PackageCheck,
  Plus,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { MinibarLinenPanel } from './MinibarLinenPanel';
import { MINIBAR_QUICK_ITEMS, ROOM_STATUS_STYLE } from '../utils/hotel';
import type { HotelRoom, RoomStatus } from '../types';

export function HotelHousekeepingView() {
  const { formatMoney } = useRestaurant();
  const {
    rooms,
    reservations,
    housekeepingLogs,
    lostFound,
    businessDate,
    updateRoomStatus,
    assignHousekeeper,
    postFolioItem,
    saveLostFound,
    updateLostFoundStatus,
  } = useHotel();

  const [tab, setTab] = useState<'board' | 'stock' | 'lostfound' | 'logs'>('board');
  const [filter, setFilter] = useState<RoomStatus | 'all'>('all');
  const [minibarRoom, setMinibarRoom] = useState<HotelRoom | null>(null);
  const [oooRoom, setOooRoom] = useState<HotelRoom | null>(null);
  const [oooNote, setOooNote] = useState('');

  // Lost & Found form
  const [lfRoom, setLfRoom] = useState(rooms[0]?.roomNumber || '101');
  const [lfDesc, setLfDesc] = useState('');
  const [lfFoundBy, setLfFoundBy] = useState('');

  const visibleRooms = rooms.filter((r) => filter === 'all' || r.status === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Housekeeping &amp; Minibar Board</h2>
          <p className="text-sm text-[#4B5B54]">
            Mobile-friendly room status updates, minibar/laundry folio posting, maintenance blocks, and lost &amp; found.
          </p>
        </div>
        <div className="flex gap-1.5 bg-white border border-[#DCE3DF] p-1 rounded-xl">
          {(
            [
              ['board', 'Room Board', Sparkles],
              ['stock', 'Minibar & Linen', PackageCheck],
              ['lostfound', `Lost & Found (${lostFound.length})`, Package],
              ['logs', 'Activity Log', ClipboardList],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === id ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'board' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'dirty', 'clean', 'inspected', 'occupied', 'ooo', 'oos'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border capitalize cursor-pointer ${
                  filter === st
                    ? 'bg-[#121A16] text-white border-[#121A16]'
                    : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                {st === 'all' ? `All (${rooms.length})` : `${ROOM_STATUS_STYLE[st].label} (${rooms.filter((r) => r.status === st).length})`}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {visibleRooms.map((room) => {
              const st = ROOM_STATUS_STYLE[room.status];
              const activeRes = reservations.find(
                (r) => r.roomId === room.id && r.status === 'checked_in'
              );
              return (
                <div key={room.id} className={`bg-white rounded-xl border p-4 space-y-3 ${st.border}`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-lg font-bold text-[#121A16]">Room #{room.roomNumber}</p>
                      <p className="text-[11px] text-[#6D7D76]">Floor {room.floor} · {room.wing}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.bg} ${st.text} ${st.border}`}>
                      {st.label}
                    </span>
                  </div>

                  {activeRes && (
                    <p className="text-[11px] font-medium text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-1 rounded-lg truncate">
                      In-House: {activeRes.guestName} ({activeRes.mealPlan})
                    </p>
                  )}
                  {room.maintenanceNote && (
                    <p className="text-[11px] text-[#B91C1C] bg-[#FEF2F2] px-2.5 py-1 rounded-lg">
                      {room.maintenanceNote}
                    </p>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      defaultValue={room.assignedStaffName || ''}
                      onBlur={(e) => {
                        if (e.target.value !== (room.assignedStaffName || '')) {
                          void assignHousekeeper(room.id, e.target.value.trim());
                        }
                      }}
                      placeholder="Assign maid / staff..."
                      className="flex-1 h-8 px-2.5 rounded-lg border border-[#DCE3DF] text-xs bg-[#F6F8F7]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <button
                      onClick={() => void updateRoomStatus(room.id, 'dirty')}
                      className="h-8 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] font-semibold cursor-pointer"
                    >
                      Dirty
                    </button>
                    <button
                      onClick={() => void updateRoomStatus(room.id, 'clean')}
                      className="h-8 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-semibold cursor-pointer"
                    >
                      Clean
                    </button>
                    <button
                      onClick={() => void updateRoomStatus(room.id, 'inspected')}
                      className="h-8 rounded-lg bg-[#047857] text-white font-semibold cursor-pointer"
                    >
                      Ready
                    </button>
                  </div>

                  <div className="flex gap-1.5 pt-1 border-t border-[#DCE3DF]">
                    {activeRes && (
                      <button
                        onClick={() => setMinibarRoom(room)}
                        className="flex-1 h-8 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-[11px] font-semibold text-[#121A16] hover:border-[#047857] cursor-pointer"
                      >
                        + Minibar / Laundry
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setOooRoom(room);
                        setOooNote(room.maintenanceNote || '');
                      }}
                      className="h-8 px-2.5 rounded-lg border border-[#FECACA] text-[#B91C1C] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Wrench className="w-3 h-3" />
                      OOO
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'stock' && <MinibarLinenPanel />}

      {tab === 'lostfound' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!lfDesc.trim()) return;
              void saveLostFound({
                roomNumber: lfRoom,
                itemDescription: lfDesc.trim(),
                foundBy: lfFoundBy.trim() || 'Housekeeping',
                status: 'stored',
                foundDate: businessDate,
              });
              setLfDesc('');
            }}
            className="lg:col-span-4 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3 text-xs h-fit"
          >
            <h3 className="font-display font-bold text-sm text-[#121A16]">Log Lost &amp; Found Item</h3>
            <select value={lfRoom} onChange={(e) => setLfRoom(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white font-mono">
              {rooms.map((r) => <option key={r.id} value={r.roomNumber}>Room #{r.roomNumber}</option>)}
            </select>
            <input required value={lfDesc} onChange={(e) => setLfDesc(e.target.value)} placeholder="Item (e.g. Black phone charger, gold ring...)" className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]" />
            <input value={lfFoundBy} onChange={(e) => setLfFoundBy(e.target.value)} placeholder="Found by staff name" className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]" />
            <button type="submit" className="w-full h-9 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              Save Item
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="divide-y divide-[#DCE3DF]">
              {lostFound.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#6D7D76]">No lost &amp; found items logged yet.</p>
              ) : (
                lostFound.map((item) => (
                  <div key={item.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#121A16]">
                        Room #{item.roomNumber} · {item.itemDescription}
                      </p>
                      <p className="text-[11px] text-[#6D7D76]">
                        Found by {item.foundBy} on {item.foundDate} · Status: <strong className="capitalize">{item.status}</strong>
                      </p>
                    </div>
                    {item.status === 'stored' && (
                      <button
                        onClick={() => void updateLostFoundStatus(item.id, 'returned', 'Guest')}
                        className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Returned
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
          {housekeepingLogs.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#6D7D76]">Status updates made today will appear here.</p>
          ) : (
            housekeepingLogs.map((l) => (
              <div key={l.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-[#121A16]">Room #{l.roomNumber}</span>
                  <span className="mx-2 text-[#6D7D76]">{l.previousStatus} → <strong>{l.newStatus}</strong></span>
                  {l.note && <span className="text-[#B45309]">({l.note})</span>}
                </div>
                <span className="text-[#6D7D76] text-[11px]">
                  {l.staffName} · {l.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Minibar / Laundry Quick-Post Modal */}
      {minibarRoom && (() => {
        const res = reservations.find((r) => r.roomId === minibarRoom.id && r.status === 'checked_in');
        if (!res) return null;
        return (
          <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-[#121A16]">
                  Post Minibar / Laundry · Room #{minibarRoom.roomNumber}
                </h4>
                <button onClick={() => setMinibarRoom(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <p className="text-xs text-[#4B5B54]">Guest: <strong>{res.guestName}</strong> (posts straight to Room Folio)</p>
              <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto">
                {MINIBAR_QUICK_ITEMS.map((it) => (
                  <button
                    key={it.name}
                    onClick={() =>
                      void postFolioItem({
                        reservationId: res.id,
                        roomNumber: minibarRoom.roomNumber,
                        folioBucket: 'guest_extras',
                        category: it.name.toLowerCase().includes('laundry') ? 'laundry' : 'minibar',
                        description: it.name,
                        qty: 1,
                        unitPrice: it.price,
                      })
                    }
                    className="p-2.5 rounded-lg border border-[#DCE3DF] hover:border-[#047857] hover:bg-[#ECFDF5] text-left text-xs cursor-pointer"
                  >
                    <p className="font-semibold text-[#121A16]">{it.name}</p>
                    <p className="font-mono text-[#047857] font-bold mt-0.5">{formatMoney(it.price)}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Maintenance / OOO Blocker Modal */}
      {oooRoom && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-[#121A16]">Maintenance Block · Room #{oooRoom.roomNumber}</h4>
              <button onClick={() => setOooRoom(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input
              value={oooNote}
              onChange={(e) => setOooNote(e.target.value)}
              placeholder="Reason (e.g. AC leak, plumbing repair)"
              className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  await updateRoomStatus(oooRoom.id, 'oos', oooNote);
                  setOooRoom(null);
                }}
                className="h-9 rounded-lg border border-[#DCE3DF] font-semibold cursor-pointer"
              >
                Out of Service (OOS)
              </button>
              <button
                onClick={async () => {
                  await updateRoomStatus(oooRoom.id, 'ooo', oooNote);
                  setOooRoom(null);
                }}
                className="h-9 rounded-lg bg-[#B91C1C] text-white font-semibold cursor-pointer"
              >
                Out of Order (OOO)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
