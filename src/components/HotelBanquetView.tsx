import { useState } from 'react';
import { CalendarHeart, FileText, MessageCircle, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { BanquetBeoModal } from './BanquetBeoModal';
import { WeddingQuoteBuilder } from './WeddingQuoteBuilder';
import { adToBs } from '../utils/nepal';
import { buildWhatsAppBanquetQuoteUrl } from '../utils/whatsapp';
import type { BanquetBooking } from '../types';

export function HotelBanquetView() {
  const { settings, formatMoney } = useRestaurant();
  const { banquets, businessDate, saveBanquetBooking, deleteBanquetBooking } = useHotel();

  const [banquetTab, setBanquetTab] = useState<'events' | 'builder'>('events');
  const [open, setOpen] = useState(false);
  const [beoTarget, setBeoTarget] = useState<BanquetBooking | null>(null);
  const [hallName, setHallName] = useState('Everest Grand Hall');
  const [eventTitle, setEventTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [eventDate, setEventDate] = useState(businessDate);
  const [slot, setSlot] = useState<BanquetBooking['slot']>('full_day');
  const [pax, setPax] = useState(80);
  const [plateRate, setPlateRate] = useState(1250);
  const [hallHire, setHallHire] = useState(25000);
  const [avCharges, setAvCharges] = useState(5000);
  const [advancePaid, setAdvancePaid] = useState(25000);
  const [notes, setNotes] = useState('');

  const computedTotal = pax * plateRate + hallHire + avCharges;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !clientName.trim()) return;
    await saveBanquetBooking({
      hallName,
      eventTitle: eventTitle.trim(),
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      eventDateAd: eventDate,
      eventDateBs: adToBs(new Date(`${eventDate}T00:00:00Z`)).iso,
      slot,
      pax,
      plateRate,
      hallHireFee: hallHire,
      avCharges,
      advancePaid,
      totalAmount: computedTotal,
      status: 'confirmed',
      notes: notes.trim() || undefined,
    });
    setOpen(false);
    setEventTitle('');
    setClientName('');
    setClientPhone('');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Banquet, Wedding &amp; Conference Halls</h2>
          <p className="text-sm text-[#4B5B54]">
            Manage hall reservations, per-plate catering packages, AV hire, and Baina advance deposits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 bg-white border border-[#DCE3DF] p-1 rounded-xl">
            <button
              onClick={() => setBanquetTab('events')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                banquetTab === 'events' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <CalendarHeart className="w-3.5 h-3.5" />
              Scheduled Events ({banquets.length})
            </button>
            <button
              onClick={() => setBanquetTab('builder')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                banquetTab === 'builder' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Wedding Quote &amp; BEO Builder
            </button>
          </div>
          <button
            onClick={() => setOpen(true)}
            className="h-9 px-4 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Quick Booking
          </button>
        </div>
      </div>

      {banquetTab === 'builder' ? (
        <WeddingQuoteBuilder onSaved={() => setBanquetTab('events')} />
      ) : (
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {banquets.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 bg-white border border-[#DCE3DF] rounded-xl p-10 text-center text-xs text-[#6D7D76]">
            No banquet events scheduled yet. Click &quot;New Event Booking&quot; to add a wedding, seminar, or corporate meet.
          </div>
        ) : (
          banquets.map((b) => {
            const balance = Math.max(0, b.totalAmount - b.advancePaid);
            return (
              <div key={b.id} className="bg-white border border-[#DCE3DF] rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded">
                      <CalendarHeart className="w-3 h-3" />
                      {b.bookingNo}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-[#4B5B54]">{b.slot.replace('_', ' ')}</span>
                  </div>
                  <h3 className="font-display font-bold text-base text-[#121A16] mt-2">{b.eventTitle}</h3>
                  <p className="text-xs text-[#4B5B54]">{b.hallName} · {b.clientName}</p>
                  <p className="font-mono text-[11px] text-[#6D7D76] mt-1">
                    {b.eventDateAd} (BS {b.eventDateBs}) · {b.pax} pax × {formatMoney(b.plateRate)}
                  </p>
                  {b.notes && <p className="text-[11px] text-[#4B5B54] mt-2 bg-[#F6F8F7] p-2 rounded-lg">{b.notes}</p>}
                </div>

                <div className="pt-3 border-t border-[#DCE3DF] space-y-1 text-xs">
                  <div className="flex justify-between"><span>Total Contract</span><span className="font-mono font-bold">{formatMoney(b.totalAmount)}</span></div>
                  <div className="flex justify-between text-[#047857]"><span>Advance Paid</span><span className="font-mono">-{formatMoney(b.advancePaid)}</span></div>
                  <div className="flex justify-between text-[#B45309] font-bold"><span>Balance Due</span><span className="font-mono">{formatMoney(balance)}</span></div>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setBeoTarget(b)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-[11px] font-semibold text-[#121A16] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        Print BEO / Quote
                      </button>
                      <a
                        href={buildWhatsAppBanquetQuoteUrl(b, settings, formatMoney)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-[11px] font-semibold hover:bg-[#047857] hover:text-white transition-colors"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp
                      </a>
                    </div>
                    <button
                      onClick={() => void deleteBanquetBooking(b.id)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSave(e)} className="w-full max-w-lg bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">New Banquet / Conference Booking</h3>
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input value={hallName} onChange={(e) => setHallName(e.target.value)} placeholder="Hall Name" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
              <select value={slot} onChange={(e) => setSlot(e.target.value as BanquetBooking['slot'])} className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                <option value="morning">Morning Slot</option>
                <option value="evening">Evening Slot</option>
                <option value="full_day">Full Day</option>
              </select>
              <input required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event Title (e.g. Wedding Reception)" className="col-span-2 h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
              <input required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Client / Company Name" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
              <input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="Client Phone" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" min={10} value={pax} onChange={(e) => setPax(Number(e.target.value) || 0)} placeholder="Pax" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" min={0} value={plateRate} onChange={(e) => setPlateRate(Number(e.target.value) || 0)} placeholder="Rate / Plate" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" min={0} value={hallHire} onChange={(e) => setHallHire(Number(e.target.value) || 0)} placeholder="Hall Hire Fee" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" min={0} value={avCharges} onChange={(e) => setAvCharges(Number(e.target.value) || 0)} placeholder="AV / Sound Fee" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" min={0} value={advancePaid} onChange={(e) => setAdvancePaid(Number(e.target.value) || 0)} placeholder="Advance Paid" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stage, projector, menu notes..." className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
            <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex justify-between font-bold text-[#047857]">
              <span>Estimated Total Contract</span>
              <span className="font-mono">{formatMoney(computedTotal)}</span>
            </div>
            <button type="submit" className="w-full h-10 rounded-lg bg-[#047857] text-white font-semibold cursor-pointer">
              Confirm Event Booking
            </button>
          </form>
        </div>
      )}

      {beoTarget && (
        <BanquetBeoModal booking={beoTarget} onClose={() => setBeoTarget(null)} />
      )}
    </div>
  );
}
