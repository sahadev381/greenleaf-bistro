import { useMemo, useState } from 'react';
import {
  CalendarHeart,
  CheckCircle2,
  FileText,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { adToBs, numberToWordsNpr } from '../utils/nepal';
import { buildWhatsAppBanquetQuoteUrl } from '../utils/whatsapp';
import {
  BanquetBeoModal,
  type BeoExtras,
  type BeoLineItem,
  type BeoTimelineItem,
} from './BanquetBeoModal';
import type { BanquetBooking } from '../types';

interface EventPreset {
  id: string;
  label: string;
  hallName: string;
  slot: BanquetBooking['slot'];
  seatingStyle: string;
  pax: number;
  plateRate: number;
  hallHire: number;
  avCharges: number;
  packageLabel: string;
  menuLines: string[];
  defaultAddons: string[];
  runSheet: BeoTimelineItem[];
}

const PRESETS: EventPreset[] = [
  {
    id: 'wedding',
    label: 'Royal Nepali Wedding',
    hallName: 'Everest Grand Hall',
    slot: 'full_day',
    seatingStyle: 'Round Tables + Mandap',
    pax: 250,
    plateRate: 1850,
    hallHire: 60000,
    avCharges: 18000,
    packageLabel: 'Royal Wedding Buffet (Veg + Non-Veg)',
    menuLines: [
      'Welcome: Fresh Seasonal Juice, Masala Chiya & Mocktails',
      'Starters: Chicken Choila, Paneer Tikka, Veg/Buff Momo, Crispy Corn',
      'Mains: Mutton Sekuwa, Butter Chicken, Dal Makhani, Paneer Butter Masala, Jeera Pulao & Naan',
      'Desserts: Gulab Jamun, Jeri, Fresh Fruit Salad & Ice Cream',
    ],
    defaultAddons: ['mandap', 'dj', 'rooms'],
    runSheet: [
      { time: '09:00', activity: 'Mandap floral setup, seating & sound check', owner: 'Decor / Ops' },
      { time: '11:30', activity: 'Swayamvar welcome drinks & starter pass', owner: 'Bar / Service' },
      { time: '13:30', activity: 'Grand Wedding Feast buffet opens', owner: 'Kitchen Pass' },
      { time: '17:30', activity: 'Reception photo stage & evening DJ set', owner: 'AV / Captain' },
      { time: '21:30', activity: 'Final dinner service & guest departure', owner: 'Front Desk' },
    ],
  },
  {
    id: 'reception',
    label: 'Reception / Bartabandha',
    hallName: 'Everest Grand Hall',
    slot: 'evening',
    seatingStyle: 'Round Tables + Buffet',
    pax: 150,
    plateRate: 1450,
    hallHire: 35000,
    avCharges: 12000,
    packageLabel: 'Deluxe Celebration Buffet',
    menuLines: [
      'Welcome: Virgin Mojito, Lemon Iced Tea & Soft Drinks',
      'Starters: Chicken Drumstick, Chilli Paneer, Veg Pakora',
      'Mains: Chicken Curry, Mixed Veg, Dal Tadka, Steamed Rice & Butter Naan',
      'Desserts: Lal Mohan & Vanilla Ice Cream',
    ],
    defaultAddons: ['backdrop', 'dj'],
    runSheet: [
      { time: '15:30', activity: 'Backdrop lighting & buffet table setup', owner: 'Banquet Ops' },
      { time: '17:30', activity: 'Guest arrival & welcome beverage service', owner: 'Service' },
      { time: '19:30', activity: 'Main dinner buffet opens', owner: 'Kitchen Pass' },
      { time: '22:00', activity: 'Music wrap-up & closing count', owner: 'Manager' },
    ],
  },
  {
    id: 'conference',
    label: 'Corporate Seminar / NGO',
    hallName: 'Annapurna Conference Room',
    slot: 'full_day',
    seatingStyle: 'Theater / U-Shape',
    pax: 60,
    plateRate: 950,
    hallHire: 18000,
    avCharges: 8000,
    packageLabel: 'Executive Hi-Tea + Working Lunch',
    menuLines: [
      'Morning Tea: Brewed Coffee, Masala Tea, Cookies & Veg Puff',
      'Working Lunch: Nepalese Thali Buffet (Veg & Chicken) + Salad Bar',
      'Afternoon Hi-Tea: Samosa, Fruit Tart & Herbal Tea',
    ],
    defaultAddons: ['projector'],
    runSheet: [
      { time: '08:30', activity: 'Projector, wireless mics & notepad setup', owner: 'IT / Ops' },
      { time: '09:30', activity: 'Morning tea & registration table open', owner: 'Service' },
      { time: '13:00', activity: 'Working lunch buffet opens', owner: 'Kitchen' },
      { time: '15:30', activity: 'Afternoon hi-tea break', owner: 'Service' },
    ],
  },
  {
    id: 'gala',
    label: 'Cocktail & Gala Dinner',
    hallName: 'Courtyard Garden Terrace',
    slot: 'evening',
    seatingStyle: 'Standing Cocktail + Seating',
    pax: 100,
    plateRate: 1650,
    hallHire: 28000,
    avCharges: 15000,
    packageLabel: 'Gala Live BBQ & Grazing Table',
    menuLines: [
      'Live Bar: Signature Mocktails, Soft Drinks & Corkage Setup',
      'Live Grill: Tandoori Skewers, Garlic Prawns, Stuffed Mushrooms',
      'Mains: Herb-Roasted Chicken, Pasta Bar, Artisanal Breads & Biryani',
      'Desserts: Mini Cheesecakes, Brownie Bites & Seasonal Fruits',
    ],
    defaultAddons: ['dj', 'backdrop'],
    runSheet: [
      { time: '16:30', activity: 'Garden fairy lights & live BBQ station prep', owner: 'Ops / Grill' },
      { time: '18:30', activity: 'Cocktail hour & circulating canapés', owner: 'Bar / Service' },
      { time: '20:30', activity: 'Main dinner & live music showcase', owner: 'Kitchen / AV' },
      { time: '22:30', activity: 'Last call & event closeout', owner: 'Manager' },
    ],
  },
];

interface AddonDef {
  id: string;
  label: string;
  qty: number;
  rate: number;
}

const ADDON_CATALOG: AddonDef[] = [
  { id: 'mandap', label: 'Mandap & Fresh Floral Stage Decor', qty: 1, rate: 45000 },
  { id: 'backdrop', label: 'Photo Backdrop & Welcome Gate', qty: 1, rate: 18000 },
  { id: 'dj', label: 'DJ, Live Band & Dance Floor Lights', qty: 1, rate: 25000 },
  { id: 'projector', label: 'HD Projector, Screen & Podium Mics', qty: 1, rate: 6500 },
  { id: 'welcome', label: 'Premium Welcome Drink Counter', qty: 1, rate: 12000 },
  { id: 'rooms', label: 'Guest Room Block (5 Deluxe × 1 Night)', qty: 5, rate: 4500 },
];

export function WeddingQuoteBuilder({ onSaved }: { onSaved?: () => void }) {
  const { settings, formatMoney, notify } = useRestaurant();
  const { businessDate, saveBanquetBooking } = useHotel();

  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [eventTitle, setEventTitle] = useState('Royal Nepali Wedding');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [hallName, setHallName] = useState(PRESETS[0].hallName);
  const [slot, setSlot] = useState<BanquetBooking['slot']>(PRESETS[0].slot);
  const [seatingStyle, setSeatingStyle] = useState(PRESETS[0].seatingStyle);
  const [eventDate, setEventDate] = useState(businessDate);
  const [pax, setPax] = useState(PRESETS[0].pax);
  const [plateRate, setPlateRate] = useState(PRESETS[0].plateRate);
  const [hallHire, setHallHire] = useState(PRESETS[0].hallHire);
  const [avCharges, setAvCharges] = useState(PRESETS[0].avCharges);
  const [packageLabel, setPackageLabel] = useState(PRESETS[0].packageLabel);
  const [selectedAddons, setSelectedAddons] = useState<string[]>(PRESETS[0].defaultAddons);
  const [menuText, setMenuText] = useState(PRESETS[0].menuLines.join('\n'));
  const [runSheet, setRunSheet] = useState<BeoTimelineItem[]>(PRESETS[0].runSheet);
  const [discount, setDiscount] = useState(0);
  const [advancePaid, setAdvancePaid] = useState(50000);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState<'quote' | 'beo' | null>(null);

  const applyPreset = (p: EventPreset) => {
    setPresetId(p.id);
    setEventTitle(p.label);
    setHallName(p.hallName);
    setSlot(p.slot);
    setSeatingStyle(p.seatingStyle);
    setPax(p.pax);
    setPlateRate(p.plateRate);
    setHallHire(p.hallHire);
    setAvCharges(p.avCharges);
    setPackageLabel(p.packageLabel);
    setSelectedAddons(p.defaultAddons);
    setMenuText(p.menuLines.join('\n'));
    setRunSheet(p.runSheet);
  };

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addonItems: BeoLineItem[] = useMemo(
    () =>
      ADDON_CATALOG.filter((a) => selectedAddons.includes(a.id)).map((a) => ({
        label: a.label,
        qty: a.qty,
        rate: a.rate,
        amount: a.qty * a.rate,
      })),
    [selectedAddons]
  );

  const cateringSubtotal = pax * plateRate;
  const addonsTotal = addonItems.reduce((s, a) => s + a.amount, 0);
  const totalContract = Math.max(0, cateringSubtotal + hallHire + avCharges + addonsTotal - discount);
  const taxRate = settings.taxRate || 0.13;
  const taxableBase = Number((totalContract / (1 + taxRate)).toFixed(2));
  const vatIncluded = Number((totalContract - taxableBase).toFixed(2));
  const balanceDue = Math.max(0, totalContract - advancePaid);
  const bsDate = adToBs(new Date(`${eventDate}T00:00:00Z`)).iso;

  const menuLines = useMemo(
    () =>
      menuText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    [menuText]
  );

  const previewBooking: BanquetBooking = {
    id: 'PREVIEW',
    bookingNo: `QTE-${bsDate.replaceAll('-', '').slice(2)}`,
    hallName,
    eventTitle: eventTitle.trim() || 'Banquet Event',
    clientName: clientName.trim() || 'Valued Client',
    clientPhone: clientPhone.trim(),
    eventDateAd: eventDate,
    eventDateBs: bsDate,
    slot,
    pax,
    plateRate,
    hallHireFee: hallHire,
    avCharges,
    advancePaid,
    totalAmount: totalContract,
    status: 'inquiry',
    notes: [
      notes.trim(),
      addonItems.length > 0 ? `Add-ons: ${addonItems.map((a) => a.label).join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
    createdAt: new Date(),
  };

  const previewExtras: BeoExtras = {
    seatingStyle,
    packageLabel,
    menuLines,
    addonItems,
    runSheet,
    discount,
    docMode: previewOpen || 'quote',
  };

  const handleSaveBooking = async () => {
    if (!clientName.trim()) {
      notify('Enter client name before saving the banquet booking.', 'amber');
      return;
    }
    setSaving(true);
    try {
      await saveBanquetBooking({
        hallName,
        eventTitle: eventTitle.trim() || 'Banquet Event',
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        eventDateAd: eventDate,
        eventDateBs: bsDate,
        slot,
        pax,
        plateRate,
        hallHireFee: hallHire,
        avCharges,
        advancePaid,
        totalAmount: totalContract,
        status: advancePaid > 0 ? 'confirmed' : 'inquiry',
        notes: previewBooking.notes || undefined,
      });
      if (onSaved) onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      {/* Left: Builder Controls */}
      <div className="lg:col-span-8 space-y-4">
        {/* Event Presets */}
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 space-y-2.5">
          <p className="text-xs font-bold text-[#121A16] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#047857]" />
            Quick Event &amp; Wedding Presets
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => applyPreset(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  presetId === p.id
                    ? 'bg-[#047857] text-white border-[#047857]'
                    : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#4B5B54] hover:border-[#047857]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Client & Venue Details */}
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3 text-xs">
          <h3 className="font-display font-bold text-sm text-[#121A16]">Event &amp; Venue Details</h3>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#4B5B54] mb-1">Event Title</label>
              <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Seating Style</label>
              <input value={seatingStyle} onChange={(e) => setSeatingStyle(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Client / Family Name *</label>
              <input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="e.g. Sharma Family" className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Phone / WhatsApp</label>
              <input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="98XXXXXXXX" className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Hall / Venue</label>
              <input value={hallName} onChange={(e) => setHallName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Date (AD · BS {bsDate})</label>
              <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Time Slot</label>
              <select value={slot} onChange={(e) => setSlot(e.target.value as BanquetBooking['slot'])} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                <option value="morning">Morning Slot</option>
                <option value="evening">Evening Slot</option>
                <option value="full_day">Full Day</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Guaranteed Pax</label>
              <input type="number" min={10} value={pax} onChange={(e) => setPax(Math.max(10, Number(e.target.value) || 10))} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#DCE3DF]">
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Rate / Plate</label>
              <input type="number" min={0} value={plateRate} onChange={(e) => setPlateRate(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Hall Hire Fee</label>
              <input type="number" min={0} value={hallHire} onChange={(e) => setHallHire(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">AV / Lighting</label>
              <input type="number" min={0} value={avCharges} onChange={(e) => setAvCharges(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Discount (NPR)</label>
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
            </div>
          </div>
        </div>

        {/* Wedding Add-On Services */}
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3 text-xs">
          <h3 className="font-display font-bold text-sm text-[#121A16]">Decor, Entertainment &amp; Room Block Add-Ons</h3>
          <div className="grid sm:grid-cols-2 gap-2">
            {ADDON_CATALOG.map((ad) => {
              const checked = selectedAddons.includes(ad.id);
              return (
                <label
                  key={ad.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer ${
                    checked ? 'bg-[#ECFDF5] border-[#047857]' : 'bg-[#F6F8F7] border-[#DCE3DF]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium text-[#121A16]">
                    <input type="checkbox" checked={checked} onChange={() => toggleAddon(ad.id)} />
                    {ad.label}
                  </span>
                  <span className="font-mono font-semibold text-[#047857] shrink-0">
                    {formatMoney(ad.qty * ad.rate)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Menu Highlights & Run-Sheet Timeline */}
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 space-y-2">
            <h3 className="font-display font-bold text-sm text-[#121A16]">Curated Menu Summary</h3>
            <input
              value={packageLabel}
              onChange={(e) => setPackageLabel(e.target.value)}
              placeholder="Package name"
              className="w-full h-8 px-2.5 rounded-lg border border-[#DCE3DF]"
            />
            <textarea
              rows={5}
              value={menuText}
              onChange={(e) => setMenuText(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] leading-relaxed"
            />
          </div>

          <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121A16]">Event Run-Sheet (BEO)</h3>
              <button
                onClick={() =>
                  setRunSheet((prev) => [...prev, { time: '18:00', activity: 'Next cue', owner: 'Captain' }])
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857] cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Slot
              </button>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {runSheet.map((row, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    value={row.time}
                    onChange={(e) =>
                      setRunSheet((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, time: e.target.value } : r))
                      )
                    }
                    className="w-16 h-8 px-1.5 rounded border border-[#DCE3DF] font-mono text-[11px]"
                  />
                  <input
                    value={row.activity}
                    onChange={(e) =>
                      setRunSheet((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, activity: e.target.value } : r))
                      )
                    }
                    className="flex-1 h-8 px-2 rounded border border-[#DCE3DF] text-[11px]"
                  />
                  <button
                    onClick={() => setRunSheet((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[#B91C1C] cursor-pointer"
                    aria-label="Remove timeline slot"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Sticky Live Quote Card */}
      <div className="lg:col-span-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4 sticky top-20 text-xs">
          <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#047857]">Live Quote Summary</p>
              <h3 className="font-display font-bold text-base text-[#121A16]">{eventTitle || 'Banquet Event'}</h3>
            </div>
            <CalendarHeart className="w-5 h-5 text-[#047857]" />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#4B5B54]">Catering ({pax} × {formatMoney(plateRate)})</span>
              <span className="font-mono font-semibold">{formatMoney(cateringSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B5B54]">Hall Hire</span>
              <span className="font-mono">{formatMoney(hallHire)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B5B54]">AV &amp; Lighting</span>
              <span className="font-mono">{formatMoney(avCharges)}</span>
            </div>
            {addonsTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-[#4B5B54]">Add-ons ({addonItems.length})</span>
                <span className="font-mono">{formatMoney(addonsTotal)}</span>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between text-[#047857]">
                <span>Package Discount</span>
                <span className="font-mono">-{formatMoney(discount)}</span>
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] space-y-1">
            <div className="flex justify-between text-sm font-bold text-[#065F46]">
              <span>Total Quote (VAT incl.)</span>
              <span className="font-mono tabular-nums">{formatMoney(totalContract)}</span>
            </div>
            <p className="text-[10px] font-mono text-[#047857]">
              Taxable: {formatMoney(taxableBase)} · 13% VAT: {formatMoney(vatIncluded)}
            </p>
            <p className="text-[10px] italic text-[#065F46]">
              {numberToWordsNpr(totalContract)}
            </p>
          </div>

          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Advance Deposit (बैना NPR)</label>
            <input
              type="number"
              min={0}
              value={advancePaid}
              onChange={(e) => setAdvancePaid(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
            />
            <p className="text-[11px] font-mono text-[#B45309] font-semibold mt-1">
              Balance Due: {formatMoney(balanceDue)}
            </p>
          </div>

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Extra client requests..."
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]"
          />

          <div className="space-y-2 pt-1">
            <button
              onClick={() => setPreviewOpen('quote')}
              className="w-full h-10 rounded-lg border border-[#047857] bg-white text-[#047857] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#ECFDF5] cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Preview / Print A4 Quote
            </button>
            <button
              onClick={() => setPreviewOpen('beo')}
              className="w-full h-10 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-[#121A16] font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#047857] cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Preview / Print Ops BEO Sheet
            </button>
            <a
              href={buildWhatsAppBanquetQuoteUrl(previewBooking, settings, formatMoney)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-9 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#047857] hover:text-white transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Share Quote on WhatsApp
            </a>
            <button
              onClick={() => void handleSaveBooking()}
              disabled={saving}
              className="w-full h-10 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save as Banquet Booking'}
            </button>
          </div>
        </div>
      </div>

      {previewOpen && (
        <BanquetBeoModal
          booking={previewBooking}
          extras={previewExtras}
          onClose={() => setPreviewOpen(null)}
        />
      )}
    </div>
  );
}
