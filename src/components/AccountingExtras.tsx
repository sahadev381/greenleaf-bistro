import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Upload,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { buildWhatsAppKhataReminderUrl } from '../utils/whatsapp';

interface StatementRow {
  rowNum: number;
  date: string;
  reference: string;
  description: string;
  amount: number;
  status: 'matched_ref' | 'matched_amount' | 'unmatched';
  matchedOrderNo?: number;
}

function daysBetween(input: Date | string | undefined, now: Date): number {
  if (!input) return 0;
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

function bucketForDays(days: number): '0-30' | '31-60' | '61-90' | '90+' {
  if (days <= 30) return '0-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  return '90+';
}

export function AgingReportPanel() {
  const { customers, purchases, khataLedger, settings, formatMoney } = useRestaurant();
  const now = new Date();

  const customerAging = useMemo(() => {
    return customers
      .filter((c) => (c.khataBalance ?? 0) > 0)
      .map((cus) => {
        const charges = khataLedger.filter((k) => k.customerId === cus.id && k.type === 'charge');
        const oldest = charges.length > 0
          ? charges.reduce((min, k) => (k.createdAt < min ? k.createdAt : min), charges[0].createdAt)
          : undefined;
        const ageDays = oldest ? daysBetween(oldest, now) : daysBetween(cus.lastOrderDate, now);
        return {
          cus,
          due: cus.khataBalance ?? 0,
          ageDays,
          bucket: bucketForDays(ageDays),
        };
      })
      .sort((a, b) => b.ageDays - a.ageDays);
  }, [customers, khataLedger]);

  const supplierAging = useMemo(() => {
    return purchases
      .filter((p) => p.status !== 'cancelled' && p.total - p.amountPaid > 0.01)
      .map((po) => {
        const due = Number((po.total - po.amountPaid).toFixed(2));
        const ageDays = daysBetween(po.orderDate || po.createdAt, now);
        return {
          po,
          due,
          ageDays,
          bucket: bucketForDays(ageDays),
        };
      })
      .sort((a, b) => b.ageDays - a.ageDays);
  }, [purchases]);

  const custBuckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  for (const r of customerAging) custBuckets[r.bucket] += r.due;

  const supBuckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  for (const r of supplierAging) supBuckets[r.bucket] += r.due;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(['0-30', '31-60', '61-90', '90+'] as const).map((b) => (
          <div key={b} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-[11px] font-medium text-[#6D7D76]">{b} Days Overdue (Khata)</p>
            <p
              className={`font-mono text-xl font-bold tabular-nums mt-1 ${
                b === '90+' ? 'text-[#B91C1C]' : b === '61-90' ? 'text-[#B45309]' : 'text-[#121A16]'
              }`}
            >
              {formatMoney(custBuckets[b])}
            </p>
            <p className="text-[10px] font-mono text-[#6D7D76] mt-0.5">
              Supplier payable: {formatMoney(supBuckets[b])}
            </p>
          </div>
        ))}
      </div>

      {/* Customer Khata Aging */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] font-display text-sm font-bold text-[#121A16]">
          Customer Khata Receivables Aging ({customerAging.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#EFF4F1] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-2.5 text-left">Customer</th>
                <th className="px-4 py-2.5 text-right">Due Balance</th>
                <th className="px-4 py-2.5 text-right">Age (Days)</th>
                <th className="px-4 py-2.5 text-left">Bucket</th>
                <th className="px-4 py-2.5 text-right">Follow-Up</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {customerAging.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#6D7D76]">
                    Zero overdue customer Khata balances.
                  </td>
                </tr>
              ) : (
                customerAging.map(({ cus, due, ageDays, bucket }) => (
                  <tr key={cus.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-[#121A16]">{cus.name}</p>
                      <p className="font-mono text-[10px] text-[#6D7D76]">{cus.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#B45309] tabular-nums">
                      {formatMoney(due)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{ageDays}d</td>
                    <td
                      className={`px-4 py-2.5 font-mono font-semibold ${
                        bucket === '90+' ? 'text-[#B91C1C]' : bucket === '61-90' ? 'text-[#B45309]' : 'text-[#047857]'
                      }`}
                    >
                      {bucket} days
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <a
                        href={buildWhatsAppKhataReminderUrl(cus, settings, formatMoney)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-medium hover:bg-[#047857] hover:text-white"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Supplier Payable Aging */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] font-display text-sm font-bold text-[#121A16]">
          Supplier PO Payables Aging ({supplierAging.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#EFF4F1] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-2.5 text-left">PO #</th>
                <th className="px-4 py-2.5 text-left">Supplier</th>
                <th className="px-4 py-2.5 text-right">Balance Due</th>
                <th className="px-4 py-2.5 text-right">Age (Days)</th>
                <th className="px-4 py-2.5 text-left">Bucket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {supplierAging.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#6D7D76]">
                    No unpaid supplier purchase orders.
                  </td>
                </tr>
              ) : (
                supplierAging.map(({ po, due, ageDays, bucket }) => (
                  <tr key={po.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#121A16]">{po.poNumber}</td>
                    <td className="px-4 py-2.5 text-[#121A16]">{po.supplierName}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#B91C1C] tabular-nums">
                      {formatMoney(due)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{ageDays}d</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#4B5B54]">{bucket} days</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ReconciliationPanel() {
  const { orders, formatMoney, notify } = useRestaurant();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<StatementRow[]>([]);
  const [fileName, setFileName] = useState('');

  const digitalPosOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          o.paymentStatus === 'paid' &&
          (o.paymentMethod === 'fonepay' ||
            o.paymentMethod === 'esewa' ||
            o.paymentMethod === 'khalti' ||
            o.paymentMethod === 'bank' ||
            o.paymentMethod === 'online' ||
            o.paymentMethod === 'split')
      ),
    [orders]
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

    const usedOrderIds = new Set<string>();
    const parsed: StatementRow[] = rawRows.map((raw, idx) => {
      const keys = Object.keys(raw);
      const findVal = (patterns: string[]) => {
        const hit = keys.find((k) => patterns.some((p) => k.toLowerCase().includes(p)));
        return hit ? String(raw[hit] ?? '').trim() : '';
      };

      const date = findVal(['date', 'txn', 'time']);
      const reference = findVal(['ref', 'trace', 'id', 'code', 'utr']);
      const description = findVal(['desc', 'particular', 'narration', 'detail', 'remarks']);
      const amtRaw = findVal(['amount', 'credit', 'deposit', 'total', 'npr']);
      const amount = Math.abs(Number(amtRaw.replace(/[^0-9.-]/g, '')) || 0);

      let matched = digitalPosOrders.find(
        (o) =>
          !usedOrderIds.has(o.id) &&
          reference &&
          o.walletRef &&
          (o.walletRef.toLowerCase().includes(reference.toLowerCase()) ||
            reference.toLowerCase().includes(o.walletRef.toLowerCase()))
      );
      let status: StatementRow['status'] = 'unmatched';
      if (matched) {
        status = 'matched_ref';
        usedOrderIds.add(matched.id);
      } else {
        matched = digitalPosOrders.find(
          (o) => !usedOrderIds.has(o.id) && Math.abs((o.digitalPaid || o.total) - amount) < 1
        );
        if (matched) {
          status = 'matched_amount';
          usedOrderIds.add(matched.id);
        }
      }

      return {
        rowNum: idx + 1,
        date,
        reference,
        description,
        amount,
        status,
        matchedOrderNo: matched?.orderNumber,
      };
    });

    setRows(parsed);
    notify(`Parsed ${parsed.length} rows from ${file.name}.`);
    if (fileRef.current) fileRef.current.value = '';
  };

  const matchedCount = rows.filter((r) => r.status !== 'unmatched').length;
  const unmatchedCount = rows.filter((r) => r.status === 'unmatched').length;

  const matchedOrderNums = new Set(rows.map((r) => r.matchedOrderNo).filter(Boolean));
  const unmatchedPos = digitalPosOrders.filter((o) => !matchedOrderNums.has(o.orderNumber));

  const exportReport = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Statement Match');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        unmatchedPos.map((o) => ({
          OrderNo: o.orderNumber,
          Method: o.paymentMethod,
          WalletRef: o.walletRef || '',
          Amount: o.digitalPaid || o.total,
          Date: o.bsDate || o.createdAt.toISOString().slice(0, 10),
        }))
      ),
      'Unmatched POS'
    );
    XLSX.writeFile(wb, `wallet-bank-reconciliation-${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('Exported reconciliation report.');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#121A16] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#047857]" />
            Wallet / Bank Statement Reconciliation
          </h3>
          <p className="text-xs text-[#6D7D76] mt-0.5">
            Upload your eSewa, Khalti, Fonepay, or Bank statement CSV/.xlsx to auto-match against POS wallet reference IDs &amp; amounts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => void handleUpload(e)}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Statement CSV/.xlsx
          </button>
          {rows.length > 0 && (
            <button
              onClick={exportReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Match Report
            </button>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76]">Matched ({fileName})</p>
            <p className="font-mono text-2xl font-bold text-[#047857] tabular-nums">{matchedCount}</p>
          </div>
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76]">Unmatched Statement Lines</p>
            <p className="font-mono text-2xl font-bold text-[#B91C1C] tabular-nums">{unmatchedCount}</p>
          </div>
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76]">Unmatched POS Digital Txns</p>
            <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums">{unmatchedPos.length}</p>
          </div>
        </div>
      )}

      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#EFF4F1] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-2.5 text-left">Date</th>
                <th className="px-4 py-2.5 text-left">Reference</th>
                <th className="px-4 py-2.5 text-left">Description</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-left">Match Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#6D7D76]">
                    No statement uploaded yet. Showing {digitalPosOrders.length} digital POS transactions ready to reconcile.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.rowNum} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono text-[#4B5B54]">{r.date || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[#121A16]">{r.reference || '—'}</td>
                    <td className="px-4 py-2.5 text-[#4B5B54]">{r.description || '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatMoney(r.amount)}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.status === 'matched_ref' ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Exact Ref (#{r.matchedOrderNo})
                        </span>
                      ) : r.status === 'matched_amount' ? (
                        <span className="text-[#B45309] font-semibold">
                          Amount Match (#{r.matchedOrderNo})
                        </span>
                      ) : (
                        <span className="text-[#B91C1C] font-semibold">Unmatched</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
