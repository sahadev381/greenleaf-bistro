import { useMemo, useState } from 'react';
import { Download, Printer, Search, ShieldAlert } from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { exportPoliceRegisterCsv } from '../utils/hotel';
import { ServerKycPanel } from './ServerKycPanel';

export function HotelKycRegisterView() {
  const { settings } = useRestaurant();
  const { kycRecords, businessDate } = useHotel();

  const [filterType, setFilterType] = useState<'all' | 'domestic' | 'foreign'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kycRecords.filter((rec) => {
      if (filterType === 'domestic' && rec.isForeign) return false;
      if (filterType === 'foreign' && !rec.isForeign) return false;
      if (!q) return true;
      return (
        rec.fullName.toLowerCase().includes(q) ||
        rec.idNumber.toLowerCase().includes(q) ||
        rec.roomNumber.toLowerCase().includes(q) ||
        rec.nationality.toLowerCase().includes(q)
      );
    });
  }, [kycRecords, filterType, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Guest KYC &amp; Nepal Police / Tourist Register
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Statutory guest record for local ward, District Police &amp; Department of Tourism submissions.
          </p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button
            onClick={() => exportPoliceRegisterCsv(filtered, `police-register-${businessDate}.csv`)}
            className="h-9 px-3.5 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="h-9 px-3.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print A4 Register
          </button>
        </div>
      </div>

      <div className="print:hidden">
        <ServerKycPanel />
      </div>

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guest name, passport/citizenship #, room..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
          />
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ['all', `All (${kycRecords.length})`],
              ['domestic', `Domestic (${kycRecords.filter((k) => !k.isForeign).length})`],
              ['foreign', `Foreign / SAARC (${kycRecords.filter((k) => k.isForeign).length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilterType(id)}
              className={`h-9 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                filterType === id ? 'bg-[#047857] text-white border-[#047857]' : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden print-area">
        <div className="hidden print:block text-center p-4 border-b border-[#121A16]">
          <h3 className="font-display font-bold text-lg">{settings.restaurantName}</h3>
          <p className="text-xs">{settings.address} · Daily Tourist / Police Guest Register ({businessDate})</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-3 py-2.5 font-medium">Room</th>
                <th className="text-left px-3 py-2.5 font-medium">Guest &amp; Phone</th>
                <th className="text-left px-3 py-2.5 font-medium">Nationality</th>
                <th className="text-left px-3 py-2.5 font-medium">ID / Passport</th>
                <th className="text-left px-3 py-2.5 font-medium">Visa / Port</th>
                <th className="text-left px-3 py-2.5 font-medium">From → To</th>
                <th className="text-left px-3 py-2.5 font-medium">Stay Dates</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#6D7D76]">
                    No guest KYC records match your filter. Check in guests via Front Desk to populate automatically.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-3 py-2.5 font-mono font-bold text-[#121A16]">#{rec.roomNumber}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-[#121A16]">{rec.fullName}</p>
                      <p className="font-mono text-[10px] text-[#6D7D76]">{rec.phone}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${rec.isForeign ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'bg-[#ECFDF5] text-[#047857]'}`}>
                        {rec.nationality}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      <div className="font-semibold text-[#121A16]">{rec.idNumber}</div>
                      <div className="text-[10px] text-[#6D7D76]">{rec.idType}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">
                      {rec.visaNumber ? (
                        <>
                          <div>{rec.visaNumber}</div>
                          <div className="text-[10px] text-[#6D7D76]">
                            {rec.entryPort || '—'} {rec.visaExpiry ? `· Exp ${rec.visaExpiry}` : ''}
                          </div>
                        </>
                      ) : (
                        <span className="text-[#6D7D76]">Domestic</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-[#4B5B54]">
                      {rec.comingFrom || '—'} → {rec.goingTo || '—'}
                      <div className="text-[10px] text-[#6D7D76]">{rec.purpose}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">
                      <div>{rec.checkInDate} → {rec.checkOutDate}</div>
                      <div className="text-[10px] text-[#6D7D76]">BS {rec.checkInBs || '—'}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-[#6D7D76] flex items-center gap-1.5 print:hidden">
        <ShieldAlert className="w-3.5 h-3.5 text-[#047857]" />
        All passport and citizenship records are strictly restricted to authenticated staff &amp; admin roles via Firestore rules.
      </p>
    </div>
  );
}
