import { useMemo, useState } from 'react';
import { Download, FileMinus2, Plus, Printer, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import type { CreditNoteRecord, OrderRecord } from '../types';
import { adToBs } from '../utils/nepal';

interface CreditNotesAuditPanelProps {
  filteredCreditNotes: CreditNoteRecord[];
  filteredOrders: OrderRecord[];
}

export function CreditNotesAuditPanel({
  filteredCreditNotes,
  filteredOrders,
}: CreditNotesAuditPanelProps) {
  const { settings, formatMoney, issueCreditNote, recordInvoiceReprint, notify } = useRestaurant();

  const [issueOpen, setIssueOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [reason, setReason] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [printCn, setPrintCn] = useState<CreditNoteRecord | null>(null);
  const [copyCounts, setCopyCounts] = useState<Record<string, number>>({});

  const eligibleOrders = useMemo(
    () =>
      filteredOrders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          !filteredCreditNotes.some((cn) => cn.originalOrderId === o.id)
      ),
    [filteredOrders, filteredCreditNotes]
  );

  const prefix = settings.invoicePrefix || 'INV-';
  const invoiceLabel = (o: OrderRecord) => o.fiscalInvoiceNo || `${prefix}${o.orderNumber}`;

  const totalReversed = useMemo(
    () => filteredCreditNotes.reduce((s, cn) => s + cn.total, 0),
    [filteredCreditNotes]
  );
  const totalVatReversed = useMemo(
    () => filteredCreditNotes.reduce((s, cn) => s + cn.vatAmount, 0),
    [filteredCreditNotes]
  );

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const ord = eligibleOrders.find((o) => o.id === selectedOrderId);
    if (!ord) {
      notify('Select an invoice to reverse.', 'amber');
      return;
    }
    if (!reason.trim()) {
      notify('Enter a reversal reason required for IRD records.', 'amber');
      return;
    }
    setIssuing(true);
    try {
      const created = await issueCreditNote({ order: ord, reason: reason.trim() });
      if (created) {
        setIssueOpen(false);
        setSelectedOrderId('');
        setReason('');
        setPrintCn(created);
      }
    } finally {
      setIssuing(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'CreditNoteNo',
      'BSDate',
      'ADDate',
      'OriginalInvoiceNo',
      'CustomerName',
      'CustomerPAN',
      'Reason',
      'TaxableNPR',
      'ExemptNPR',
      'VATReversedNPR',
      'TotalNPR',
      'IssuedBy',
    ];
    const rows = filteredCreditNotes.map((cn) =>
      [
        cn.creditNoteNo,
        cn.bsDate,
        cn.adDate,
        cn.originalInvoiceNo,
        `"${(cn.customerName || '').replace(/"/g, '""')}"`,
        cn.customerPan || '',
        `"${(cn.reason || '').replace(/"/g, '""')}"`,
        cn.taxableAmount.toFixed(2),
        cn.exemptAmount.toFixed(2),
        cn.vatAmount.toFixed(2),
        cn.total.toFixed(2),
        `"${(cn.issuedBy || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IRD_Credit_Notes_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported IRD Credit Notes CSV');
  };

  const handleReprintBill = async (ord: OrderRecord) => {
    const nextCount = await recordInvoiceReprint(ord);
    setCopyCounts((prev) => ({ ...prev, [ord.id]: nextCount }));
    notify(`Logged Copy #${nextCount} for ${invoiceLabel(ord)}`);
  };

  const billAuditList = useMemo(
    () => [...filteredOrders].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 60),
    [filteredOrders]
  );

  return (
    <div className="space-y-6">
      {/* Header + Summary */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Credit Notes Issued</p>
          <p className="font-mono text-2xl font-bold text-[#121A16] mt-1">{filteredCreditNotes.length}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Total Sales Returned</p>
          <p className="font-mono text-2xl font-bold text-[#B91C1C] tabular-nums mt-1">{formatMoney(totalReversed)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">13% VAT Reversed</p>
          <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums mt-1">{formatMoney(totalVatReversed)}</p>
        </div>
      </div>

      {/* Credit Notes Register */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#121A16]">
              IRD Credit Notes &amp; Sales Return Register (क्रेडिट नोट दर्ता)
            </h3>
            <p className="text-[11px] text-[#6D7D76]">
              Annex-5 style immutable reversals cross-referenced to original fiscal invoices.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCsv}
              disabled={filteredCreditNotes.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#F6F8F7] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              onClick={() => setIssueOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Issue Credit Note
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#F6F8F7] text-[#4B5B54]">
              <tr>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Credit Note #</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">BS Date</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Orig. Invoice</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Buyer / PAN</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Reason</th>
                <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">VAT Reversed</th>
                <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Total</th>
                <th className="px-4 py-2.5 text-center border-b border-[#DCE3DF]">Voucher</th>
              </tr>
            </thead>
            <tbody>
              {filteredCreditNotes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#6D7D76]">
                    No Credit Notes issued in this period. Click &ldquo;Issue Credit Note&rdquo; to reverse an invoice.
                  </td>
                </tr>
              ) : (
                filteredCreditNotes.map((cn) => (
                  <tr key={cn.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#B91C1C] border-b border-r border-[#DCE3DF]">{cn.creditNoteNo}</td>
                    <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF]">{cn.bsDate}</td>
                    <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF]">{cn.originalInvoiceNo}</td>
                    <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF]">
                      <p>{cn.customerName}</p>
                      {cn.customerPan && <p className="font-mono text-[10px] text-[#6D7D76]">PAN: {cn.customerPan}</p>}
                    </td>
                    <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF] text-[#4B5B54]">{cn.reason}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(cn.vatAmount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(cn.total)}</td>
                    <td className="px-4 py-2.5 text-center border-b border-[#DCE3DF]">
                      <button
                        onClick={() => setPrintCn(cn)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DCE3DF] bg-white text-[11px] hover:bg-[#EFF4F1] cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />Print
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bill Print Copy Counter Audit */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7]">
          <h3 className="font-display text-sm font-bold text-[#121A16]">
            Bill Print Copy Counter Audit (बीजक प्रतिलिपि विवरण)
          </h3>
          <p className="text-[11px] text-[#6D7D76]">
            Tracks every original print and reprint copy count per invoice for Nepal IRD compliance audits.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#EFF4F1] text-[#4B5B54]">
              <tr>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Invoice #</th>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">BS Date</th>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Buyer</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Amount</th>
                <th className="px-4 py-2.5 text-center border-b border-[#DCE3DF]">Copy Status</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Audit Action</th>
              </tr>
            </thead>
            <tbody>
              {billAuditList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6D7D76]">No invoices in this period.</td>
                </tr>
              ) : (
                billAuditList.map((ord) => {
                  const count = copyCounts[ord.id] ?? ord.printCount ?? 1;
                  const isReprint = count > 1;
                  return (
                    <tr key={ord.id} className="border-b last:border-b-0 border-[#DCE3DF] hover:bg-[#F6F8F7]">
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#121A16]">{invoiceLabel(ord)}</td>
                      <td className="px-4 py-2.5 font-mono text-[#6D7D76]">{ord.bsDate || adToBs(ord.createdAt).iso}</td>
                      <td className="px-4 py-2.5">{ord.customerName || 'Walk-in Guest'}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatMoney(ord.total)}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${
                            isReprint
                              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                          }`}
                        >
                          {isReprint ? `Copy of Original (#${count - 1})` : 'Original (#1)'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => void handleReprintBill(ord)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCE3DF] bg-white text-[11px] font-medium hover:bg-[#EFF4F1] cursor-pointer"
                        >
                          <Printer className="w-3 h-3 text-[#047857]" />
                          Log Reprint
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue Credit Note Modal */}
      {issueOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] flex items-center justify-between bg-[#FEF2F2]">
              <h3 className="font-display font-bold text-sm text-[#B91C1C] inline-flex items-center gap-1.5">
                <FileMinus2 className="w-4 h-4" />
                Issue IRD Credit Note
              </h3>
              <button onClick={() => setIssueOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleIssue(e)} className="p-5 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-[#4B5B54]">Original Fiscal Invoice *</span>
                <select
                  required
                  value={selectedOrderId}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white"
                >
                  <option value="">Choose invoice to reverse...</option>
                  {eligibleOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {invoiceLabel(o)} — {o.customerName || 'Walk-in'} ({formatMoney(o.total)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#4B5B54]">Reason for Reversal / Sales Return *</span>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Guest cancelled item before kitchen prep, billing error..."
                  className="w-full p-3 rounded-lg border border-[#DCE3DF]"
                />
              </label>
              <p className="text-[11px] text-[#6D7D76]">
                This creates an immutable Credit Note and cancels the original invoice in your Sales Register.
              </p>
              <button
                type="submit"
                disabled={issuing}
                className="w-full py-2.5 rounded-lg bg-[#B91C1C] text-white font-semibold hover:bg-[#991B1B] disabled:opacity-50 cursor-pointer"
              >
                {issuing ? 'Issuing Credit Note...' : 'Confirm & Issue Credit Note'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Printable Bilingual Credit Note Voucher */}
      {printCn && (
        <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="p-6 space-y-4 text-xs">
              <div className="text-center border-b border-dashed border-[#DCE3DF] pb-3">
                <p className="font-display text-base font-bold text-[#121A16]">{settings.restaurantName}</p>
                <p className="text-[#6D7D76]">{settings.address}</p>
                {settings.taxId && <p className="font-mono text-[#121A16]">PAN/VAT: {settings.taxId}</p>}
                <p className="font-bold text-[#B91C1C] uppercase tracking-wider mt-2">
                  Credit Note · क्रेडिट नोट (Sales Return)
                </p>
              </div>
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between"><span>Credit Note # / क्र.सं.:</span><strong>{printCn.creditNoteNo}</strong></div>
                <div className="flex justify-between"><span>Original Invoice / मूल बीजक:</span><span>{printCn.originalInvoiceNo}</span></div>
                <div className="flex justify-between"><span>BS / AD Date / मिति:</span><span>{printCn.bsDate} / {printCn.adDate}</span></div>
                <div className="flex justify-between"><span>Buyer / खरिदकर्ता:</span><span>{printCn.customerName}</span></div>
                {printCn.customerPan && <div className="flex justify-between"><span>Buyer PAN / प्यान:</span><span>{printCn.customerPan}</span></div>}
              </div>
              <div className="bg-[#F6F8F7] rounded-lg p-3 text-[11px]">
                <p className="font-semibold text-[#4B5B54]">Reason / कारण:</p>
                <p className="text-[#121A16] mt-0.5">{printCn.reason}</p>
              </div>
              <div className="space-y-1.5 border-t border-b border-dashed border-[#DCE3DF] py-3 font-mono">
                <div className="flex justify-between"><span>Taxable Reversed:</span><span>{formatMoney(printCn.taxableAmount)}</span></div>
                <div className="flex justify-between"><span>Exempt Reversed:</span><span>{formatMoney(printCn.exemptAmount)}</span></div>
                <div className="flex justify-between"><span>13% VAT Reversed:</span><span>{formatMoney(printCn.vatAmount)}</span></div>
                <div className="flex justify-between font-bold text-sm text-[#B91C1C] pt-1 border-t border-[#DCE3DF]">
                  <span>Total Credited / जम्मा फिर्ता:</span><span>{formatMoney(printCn.total)}</span>
                </div>
              </div>
              <p className="text-[10px] text-[#6D7D76] text-center">
                Issued by: {printCn.issuedBy} · Fiscal Year {printCn.fiscalYear}
              </p>
            </div>
            <div className="px-5 py-3 bg-[#F6F8F7] border-t border-[#DCE3DF] flex gap-2 print:hidden">
              <button
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />Print Voucher
              </button>
              <button
                onClick={() => setPrintCn(null)}
                className="px-4 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
