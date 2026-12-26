import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, CheckCircle2, Download, Printer } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { adToBs } from '../utils/nepal';

interface ChannelDef {
  id: 'cash' | 'card' | 'fonepay' | 'esewa' | 'khalti' | 'bank' | 'khata';
  label: string;
  labelNp: string;
  hint: string;
}

const CHANNELS: ChannelDef[] = [
  { id: 'cash', label: 'Cash Drawer', labelNp: 'नगद', hint: 'Physical NPR counted in register' },
  { id: 'card', label: 'POS Card Terminal', labelNp: 'कार्ड मेसिन', hint: 'Batch settlement slip total' },
  { id: 'fonepay', label: 'Fonepay / NepalPay QR', labelNp: 'फोनपे क्यूआर', hint: 'Fonepay merchant portal total' },
  { id: 'esewa', label: 'eSewa Wallet', labelNp: 'ईसेवा', hint: 'eSewa merchant statement' },
  { id: 'khalti', label: 'Khalti Wallet', labelNp: 'खल्ती', hint: 'Khalti merchant statement' },
  { id: 'bank', label: 'Direct Bank Transfer', labelNp: 'बैंक ट्रान्सफर', hint: 'Bank statement credits' },
  { id: 'khata', label: 'Customer Khata (Credit)', labelNp: 'ग्राहक खाता (उधारो)', hint: 'Signed credit bills / ledger' },
];

export function CashierReconciliationPanel() {
  const { orders, expenses, khataLedger, settings, formatMoney, notify } = useRestaurant();

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dateScope, setDateScope] = useState<'day' | 'all'>('day');
  const [declared, setDeclared] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');

  const bsDate = useMemo(() => adToBs(selectedDate), [selectedDate]);

  const expectedByChannel = useMemo(() => {
    const valid = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      if (dateScope === 'day') return o.createdAt.toISOString().slice(0, 10) === selectedDate;
      return true;
    });

    const cashExp = expenses
      .filter((e) => {
        if (e.paymentMethod !== 'cash') return false;
        if (dateScope === 'day') return e.date === selectedDate;
        return true;
      })
      .reduce((s, e) => s + e.amount, 0);

    const khataCollectedCash = khataLedger
      .filter((k) => {
        if (k.type !== 'payment' || k.method !== 'cash') return false;
        if (dateScope === 'day') return k.adDate === selectedDate;
        return true;
      })
      .reduce((s, k) => s + k.amount, 0);

    const paid = valid.filter((o) => o.paymentStatus === 'paid');
    const cashSales = paid.reduce((s, o) => {
      if (o.paymentMethod === 'cash') return s + o.total;
      if (o.paymentMethod === 'split') return s + (o.cashPaid ?? 0);
      return s;
    }, 0);
    const cardSales = paid.reduce((s, o) => {
      if (o.paymentMethod === 'card') return s + o.total;
      if (o.paymentMethod === 'split') return s + (o.cardPaid ?? 0);
      return s;
    }, 0);
    const fonepaySales = paid.reduce((s, o) => {
      if (o.paymentMethod === 'fonepay') return s + o.total;
      if (o.paymentMethod === 'split') return s + (o.digitalPaid ?? 0);
      return s;
    }, 0);
    const esewaSales = paid.reduce((s, o) => (o.paymentMethod === 'esewa' ? s + o.total : s), 0);
    const khaltiSales = paid.reduce((s, o) => (o.paymentMethod === 'khalti' ? s + o.total : s), 0);
    const bankSales = paid.reduce((s, o) => (o.paymentMethod === 'bank' ? s + o.total : s), 0);
    const khataSales = valid
      .filter((o) => o.paymentMethod === 'khata')
      .reduce((s, o) => s + o.total, 0);

    return {
      billCount: valid.length,
      cashExp,
      khataCollectedCash,
      map: {
        cash: Math.max(0, Number((cashSales + khataCollectedCash - cashExp).toFixed(2))),
        card: Number(cardSales.toFixed(2)),
        fonepay: Number(fonepaySales.toFixed(2)),
        esewa: Number(esewaSales.toFixed(2)),
        khalti: Number(khaltiSales.toFixed(2)),
        bank: Number(bankSales.toFixed(2)),
        khata: Number(khataSales.toFixed(2)),
      },
    };
  }, [orders, expenses, khataLedger, dateScope, selectedDate]);

  const rows = useMemo(() => {
    return CHANNELS.map((ch) => {
      const expected = expectedByChannel.map[ch.id];
      const rawInput = declared[ch.id];
      const hasInput = rawInput !== undefined && rawInput.trim() !== '';
      const actual = hasInput ? Number(rawInput) : expected;
      const variance = Number((actual - expected).toFixed(2));
      return { ...ch, expected, actual, variance, hasInput };
    });
  }, [expectedByChannel, declared]);

  const totals = useMemo(() => {
    const expected = rows.reduce((s, r) => s + r.expected, 0);
    const actual = rows.reduce((s, r) => s + r.actual, 0);
    return { expected, actual, variance: Number((actual - expected).toFixed(2)) };
  }, [rows]);

  const exportExcel = () => {
    const data = rows.map((r) => ({
      DateAD: dateScope === 'day' ? selectedDate : 'All',
      DateBS: dateScope === 'day' ? bsDate.display : 'All',
      Channel: r.label,
      ExpectedSystemNPR: r.expected,
      ActualDeclaredNPR: r.actual,
      VarianceNPR: r.variance,
      Status: Math.abs(r.variance) < 0.01 ? 'Matched' : r.variance < 0 ? 'Shortage' : 'Overage',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Cashier Reconciliation');
    XLSX.writeFile(wb, `daily-cashier-recon-${dateScope === 'day' ? selectedDate : 'all'}.xlsx`);
    notify('Daily cashier & wallet variance report exported.');
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#121A16]">
            Daily Cashier Reconciliation &amp; Wallet Variance
          </h3>
          <p className="text-xs text-[#6D7D76]">
            Compare POS expected totals against actual cash drawer counts and Fonepay / eSewa / Khalti merchant settlements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={dateScope}
            onChange={(e) => setDateScope(e.target.value as 'day' | 'all')}
            className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white font-medium"
          >
            <option value="day">Single Day</option>
            <option value="all">All Recorded Bills</option>
          </select>
          {dateScope === 'day' && (
            <>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
              />
              <span className="font-mono text-[#6D7D76]">BS {bsDate.display}</span>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white font-semibold inline-flex items-center gap-1.5 hover:bg-[#F6F8F7] cursor-pointer print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="h-9 px-3 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center gap-1.5 hover:bg-[#065F46] cursor-pointer print:hidden"
          >
            <Download className="w-3.5 h-3.5" />
            Export (.xlsx)
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Expected Total ({expectedByChannel.billCount} bills)</p>
          <p className="font-mono text-2xl font-bold text-[#121A16] tabular-nums mt-1">
            {formatMoney(totals.expected)}
          </p>
          {expectedByChannel.cashExp > 0 && (
            <p className="text-[11px] text-[#6D7D76] mt-0.5 font-mono">
              Net of {formatMoney(expectedByChannel.cashExp)} cash expenses
            </p>
          )}
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Actual / Bank Settled</p>
          <p className="font-mono text-2xl font-bold text-[#047857] tabular-nums mt-1">
            {formatMoney(totals.actual)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Net Variance (Over / Short)</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
              Math.abs(totals.variance) < 0.01
                ? 'text-[#047857]'
                : totals.variance < 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#B45309]'
            }`}
          >
            {totals.variance > 0 ? '+' : ''}
            {formatMoney(totals.variance)}
          </p>
        </div>
      </div>

      {/* Variance Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse text-left">
            <thead className="bg-[#EFF4F1] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 border-b border-[#DCE3DF]">Tender / Wallet Channel</th>
                <th className="px-4 py-3 border-b border-[#DCE3DF] text-right">System Expected</th>
                <th className="px-4 py-3 border-b border-[#DCE3DF] text-right">Declared / Settled (NPR)</th>
                <th className="px-4 py-3 border-b border-[#DCE3DF] text-right">Variance</th>
                <th className="px-4 py-3 border-b border-[#DCE3DF] text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {rows.map((r) => {
                const matched = Math.abs(r.variance) < 0.01;
                return (
                  <tr key={r.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#121A16]">
                        {r.label} <span className="text-[#6D7D76] font-normal">· {r.labelNp}</span>
                      </p>
                      <p className="text-[11px] text-[#6D7D76]">{r.hint}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#121A16]">
                      {formatMoney(r.expected)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        step="0.01"
                        placeholder={String(r.expected)}
                        value={declared[r.id] ?? ''}
                        onChange={(e) =>
                          setDeclared((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="w-32 px-2.5 py-1.5 text-right rounded-lg border border-[#DCE3DF] font-mono text-xs bg-white focus:outline-none focus:border-[#047857]"
                      />
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-bold tabular-nums ${
                        matched
                          ? 'text-[#047857]'
                          : r.variance < 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {r.variance > 0 ? '+' : ''}
                      {formatMoney(r.variance)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {matched ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Matched
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            r.variance < 0 ? 'text-[#B91C1C]' : 'text-[#B45309]'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {r.variance < 0 ? 'Shortage' : 'Overage'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-[#F6F8F7] border-t border-[#DCE3DF] flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={`Reconciliation notes for ${settings.restaurantName} (e.g., Fonepay Txn batch pending next morning)...`}
            className="flex-1 h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs"
          />
          <button
            type="button"
            onClick={() => {
              setDeclared({});
              setNotes('');
              notify('Reset declared amounts to system expected values.');
            }}
            className="h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#4B5B54] hover:text-[#121A16] cursor-pointer"
          >
            Reset Counts
          </button>
        </div>
      </div>
    </div>
  );
}
