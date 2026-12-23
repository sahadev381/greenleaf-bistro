import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileMinus2,
  Lock,
  MessageCircle,
  Printer,
  ReceiptText,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { exportRestaurantWorkbook } from '../utils/excelEngine';
import { adToBs } from '../utils/nepal';
import { buildWhatsAppBillUrl } from '../utils/whatsapp';
import { ManagerPinModal } from './ManagerPinModal';
import { ProfitabilityPanel } from './ProfitabilityPanel';
import type { OrderRecord, PaymentMethod } from '../types';

export function SalesView() {
  const {
    orders,
    menu,
    modifiers,
    inventory,
    recipes,
    expenses,
    shifts,
    tables,
    coupons,
    suppliers,
    purchases,
    customers,
    creditNotes,
    wastageLogs,
    auditLogs,
    staffAttendance,
    staffAdvances,
    branches,
    settings,
    formatMoney,
    settleOrderPayment,
    advanceOrderStatus,
    recordInvoiceReprint,
    issueCreditNote,
    logAuditEvent,
    notify,
  } = useRestaurant();

  const [salesTab, setSalesTab] = useState<'invoices' | 'profitability'>('invoices');
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'storefront' | 'table_qr' | 'pos'>('all');
  const [payFilter, setPayFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [cnModalOpen, setCnModalOpen] = useState(false);
  const [pinForCn, setPinForCn] = useState(false);
  const [cnReason, setCnReason] = useState('');
  const [issuingCn, setIssuingCn] = useState(false);

  const prefix = settings.invoicePrefix || 'INV-';

  const getInvoiceNo = (o: OrderRecord) => o.fiscalInvoiceNo || `${prefix}${o.orderNumber}`;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (sourceFilter !== 'all' && o.source !== sourceFilter) return false;
      if (payFilter !== 'all' && o.paymentStatus !== payFilter) return false;
      if (!q) return true;
      return (
        getInvoiceNo(o).toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPan || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [orders, query, sourceFilter, payFilter, prefix]);

  const summary = useMemo(() => {
    const active = filtered.filter((o) => o.status !== 'cancelled');
    const gross = active.reduce((s, o) => s + o.total, 0);
    const paid = active.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.total, 0);
    const tax = active.reduce((s, o) => s + o.tax, 0);
    return { count: active.length, gross, paid, due: gross - paid, tax };
  }, [filtered]);

  const linkedCreditNotes = useMemo(() => {
    if (!selected) return [];
    return creditNotes.filter((cn) => cn.originalOrderId === selected.id);
  }, [creditNotes, selected]);

  const handleSettle = async (ord: OrderRecord, method: PaymentMethod) => {
    await settleOrderPayment(ord, method);
    setSelected({ ...ord, paymentMethod: method, paymentStatus: 'paid', locked: true });
  };

  const handleReprint = async (ord: OrderRecord) => {
    const nextCopy = await recordInvoiceReprint(ord);
    setSelected({ ...ord, printCount: nextCopy });
    setTimeout(() => window.print(), 120);
  };

  const handleIssueCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!cnReason.trim()) {
      notify('Enter a reversal reason for the Credit Note.', 'amber');
      return;
    }
    setIssuingCn(true);
    try {
      const cn = await issueCreditNote({ order: selected, reason: cnReason.trim() });
      if (cn) {
        setCnModalOpen(false);
        setCnReason('');
        setSelected({ ...selected, status: 'cancelled' });
      }
    } finally {
      setIssuingCn(false);
    }
  };

  const handleExport = () => {
    exportRestaurantWorkbook({
      menu,
      modifiers,
      orders,
      inventory,
      recipes,
      expenses,
      shifts,
      tables,
      coupons,
      suppliers,
      purchases,
      customers,
      creditNotes,
      wastageLogs,
      auditLogs,
      staffAttendance,
      staffAdvances,
      branches,
      settings,
    });
    notify('Exported 22-sheet Nepal IRD & Operations workbook (.xlsx).');
  };

  const invoiceHeading = (o: OrderRecord) => {
    if (o.invoiceType === 'pan_bill' || settings.taxRegMode === 'pan') return 'प्यान बिल / PAN BILL';
    if (o.invoiceType === 'abbreviated_tax_invoice') return 'संक्षिप्त कर बीजक / ABBREVIATED TAX INVOICE';
    return 'कर बीजक / TAX INVOICE';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Sales &amp; Invoices</h2>
          <p className="text-sm text-[#4B5B54]">
            Locked sequential FY invoices with dual BS/AD dates, reprint audit trail, and formal IRD Credit Note reversals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 bg-white border border-[#DCE3DF] p-1 rounded-xl">
            <button
              onClick={() => setSalesTab('invoices')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                salesTab === 'invoices' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <ReceiptText className="w-3.5 h-3.5" />
              Invoices
            </button>
            <button
              onClick={() => setSalesTab('profitability')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                salesTab === 'profitability' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Profitability
            </button>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#047857]" />
            Export Workbook (.xlsx)
          </button>
        </div>
      </div>

      {salesTab === 'profitability' ? (
        <ProfitabilityPanel />
      ) : (
        <>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Invoices', value: String(summary.count) },
          { label: 'Gross Billed', value: formatMoney(summary.gross) },
          { label: 'Collected (Paid)', value: formatMoney(summary.paid), accent: 'emerald' },
          { label: 'Receivable Due', value: formatMoney(summary.due), accent: summary.due > 0 ? 'amber' : undefined },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76] mb-1">{k.label}</p>
            <p
              className={`font-mono text-xl font-bold tabular-nums ${
                k.accent === 'emerald'
                  ? 'text-[#047857]'
                  : k.accent === 'amber'
                    ? 'text-[#B45309]'
                    : 'text-[#121A16]'
              }`}
            >
              {k.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search FY invoice, buyer, PAN, dish..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
          >
            <option value="all">All Channels</option>
            <option value="pos">POS Register</option>
            <option value="storefront">Online Storefront</option>
            <option value="table_qr">Table QR</option>
          </select>

          <select
            value={payFilter}
            onChange={(e) => setPayFilter(e.target.value as typeof payFilter)}
            className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
          >
            <option value="all">All Payments</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Invoice #</th>
                <th className="text-left px-4 py-3 font-medium">BS / AD Date</th>
                <th className="text-left px-4 py-3 font-medium">Buyer / PAN</th>
                <th className="text-left px-4 py-3 font-medium">Channel</th>
                <th className="text-left px-4 py-3 font-medium">Payment</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Total</th>
                <th className="text-right px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#6D7D76]">
                    No sales invoices match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                  const bsDate = ord.bsDate || adToBs(ord.createdAt).iso;
                  return (
                    <tr key={ord.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#121A16] tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          {ord.locked && <Lock className="w-3 h-3 text-[#6D7D76]" />}
                          {getInvoiceNo(ord)}
                        </span>
                        {(ord.printCount ?? 1) > 1 && (
                          <div className="text-[10px] font-normal text-[#B45309]">Copy #{ord.printCount}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#4B5B54] tabular-nums whitespace-nowrap">
                        <div>BS {bsDate}</div>
                        <div className="text-[10px] text-[#6D7D76]">{ord.createdAt.toISOString().slice(0, 10)}</div>
                      </td>
                      <td className="px-4 py-3 text-[#121A16]">
                        <div>{ord.customerName || 'Walk-in Guest'}</div>
                        <div className="text-[10px] font-mono text-[#6D7D76]">
                          {ord.customerPan ? `PAN ${ord.customerPan}` : ord.tableNumber ? `Table ${ord.tableNumber}` : '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize text-[#4B5B54]">
                        {ord.deliveryChannel && ord.deliveryChannel !== 'direct'
                          ? ord.deliveryChannel
                          : ord.source.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-medium capitalize ${
                            ord.paymentStatus === 'paid' ? 'text-[#047857]' : 'text-[#B45309]'
                          }`}
                        >
                          {ord.paymentStatus}
                          {ord.paymentMethod !== 'unpaid' ? ` (${ord.paymentMethod})` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 capitalize text-[#4B5B54]">
                        <div>{ord.status}</div>
                        <div className="text-[10px] font-mono text-[#6D7D76]">{ord.cbmsStatus || 'local_ready'}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#121A16] tabular-nums">
                        {formatMoney(ord.total)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setSelected(ord)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-medium text-[#121A16] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
                        >
                          Invoice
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
        </>
      )}

      {/* Invoice Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="flex-1 bg-[#121A16]/35" onClick={() => setSelected(null)} />
          <div className="w-full max-w-md bg-white h-full border-l border-[#DCE3DF] flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between print:hidden">
              <span className="font-display font-bold text-[#121A16] inline-flex items-center gap-1.5">
                {selected.locked && <Lock className="w-3.5 h-3.5 text-[#047857]" />}
                {getInvoiceNo(selected)}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={buildWhatsAppBillUrl(selected, settings, formatMoney)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Send bill via WhatsApp"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-medium hover:bg-[#047857] hover:text-white"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <button
                  onClick={() => void handleReprint(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Reprint
                </button>
                <button onClick={() => setSelected(null)} className="p-1 text-[#4B5B54] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs print-area">
              {(selected.printCount ?? 1) > 1 && (
                <div className="text-center border border-dashed border-[#B45309] bg-[#FFFBEB] text-[#B45309] py-1.5 font-mono font-bold tracking-wider text-[11px]">
                  COPY OF ORIGINAL (Copy #{selected.printCount})
                </div>
              )}

              <div className="text-center pb-3 border-b border-dashed border-[#DCE3DF]">
                <p className="text-[11px] font-bold text-[#047857]">{invoiceHeading(selected)}</p>
                <p className="font-display text-lg font-bold text-[#121A16]">{settings.restaurantName}</p>
                <p className="text-[#4B5B54]">{settings.address}</p>
                {settings.phone && <p className="text-[#4B5B54]">{settings.phone}</p>}
                {settings.taxId && <p className="font-mono font-semibold text-[#121A16] mt-1">PAN/VAT: {settings.taxId}</p>}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[#4B5B54]">
                <div>
                  <p className="text-[#6D7D76]">Invoice #</p>
                  <p className="font-mono font-semibold text-[#121A16]">{getInvoiceNo(selected)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[#6D7D76]">BS / AD Date</p>
                  <p className="font-mono text-[#121A16]">{selected.bsDate || adToBs(selected.createdAt).iso}</p>
                  <p className="font-mono text-[10px]">{selected.createdAt.toISOString().slice(0, 10)}</p>
                </div>
                <div>
                  <p className="text-[#6D7D76]">Buyer</p>
                  <p className="font-medium text-[#121A16]">{selected.customerName || 'Walk-in Guest'}</p>
                  {selected.customerPan && <p className="font-mono text-[11px]">PAN: {selected.customerPan}</p>}
                </div>
                <div className="text-right">
                  <p className="text-[#6D7D76]">Channel</p>
                  <p className="capitalize text-[#121A16]">
                    {selected.deliveryChannel && selected.deliveryChannel !== 'direct'
                      ? selected.deliveryChannel
                      : selected.source.replace('_', ' ')}
                  </p>
                </div>
              </div>

              <div className="border-y border-[#DCE3DF] py-3 space-y-2">
                {selected.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <div>
                      <p className="font-medium text-[#121A16]">
                        {item.qty}× {item.name}
                      </p>
                      {item.modifiers?.length ? (
                        <p className="text-[11px] text-[#6D7D76]">
                          {item.modifiers.map((m) => m.name).join(', ')}
                        </p>
                      ) : null}
                    </div>
                    <span className="font-mono tabular-nums text-[#121A16]">
                      {formatMoney(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between text-[#4B5B54]">
                  <span className="font-sans">Subtotal</span>
                  <span>{formatMoney(selected.subtotal)}</span>
                </div>
                {selected.discount > 0 && (
                  <div className="flex justify-between text-[#047857]">
                    <span className="font-sans">Discount {selected.couponCode ? `(${selected.couponCode})` : ''}</span>
                    <span>-{formatMoney(selected.discount)}</span>
                  </div>
                )}
                {settings.taxRegMode !== 'pan' && (
                  <>
                    <div className="flex justify-between text-[#6D7D76]">
                      <span className="font-sans">Taxable Amount</span>
                      <span>{formatMoney(selected.taxableAmount ?? 0)}</span>
                    </div>
                    <div className="flex justify-between text-[#4B5B54]">
                      <span className="font-sans">{settings.taxLabel} (13%)</span>
                      <span>{formatMoney(selected.tax)}</span>
                    </div>
                  </>
                )}
                {(selected.tip ?? 0) > 0 && (
                  <div className="flex justify-between text-[#4B5B54]">
                    <span className="font-sans">Vol. Tip</span>
                    <span>{formatMoney(selected.tip ?? 0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-[#121A16] pt-2 border-t border-[#DCE3DF]">
                  <span className="font-sans">Total</span>
                  <span>{formatMoney(selected.total)}</span>
                </div>
              </div>

              {linkedCreditNotes.length > 0 && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] space-y-1">
                  <p className="font-semibold">Reversed via Credit Note</p>
                  {linkedCreditNotes.map((cn) => (
                    <p key={cn.id} className="font-mono text-[11px]">
                      {cn.creditNoteNo} · {cn.bsDate} · {cn.reason}
                    </p>
                  ))}
                </div>
              )}

              {selected.reprintAuditLog && selected.reprintAuditLog.length > 0 && (
                <div className="pt-2 border-t border-[#DCE3DF] text-[11px] text-[#6D7D76] space-y-1 print:hidden">
                  <p className="font-semibold text-[#4B5B54]">Reprint Audit Log</p>
                  {selected.reprintAuditLog.map((entry, idx) => (
                    <p key={idx} className="font-mono">
                      Copy #{entry.copyNumber} · {entry.by} · {new Date(entry.at).toLocaleString()}
                    </p>
                  ))}
                </div>
              )}

              {settings.receiptFooter && (
                <p className="text-center text-[11px] text-[#6D7D76] pt-2">{settings.receiptFooter}</p>
              )}
            </div>

            <div className="p-4 border-t border-[#DCE3DF] space-y-2 print:hidden">
              {selected.paymentStatus === 'unpaid' && selected.status !== 'cancelled' && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => void handleSettle(selected, 'cash')}
                    className="h-9 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />Cash
                  </button>
                  <button
                    onClick={() => void handleSettle(selected, 'fonepay')}
                    className="h-9 rounded-lg border border-[#047857] text-[#047857] text-xs font-semibold hover:bg-[#ECFDF5] cursor-pointer"
                  >
                    Fonepay
                  </button>
                  <button
                    onClick={() => void handleSettle(selected, 'card')}
                    className="h-9 rounded-lg border border-[#DCE3DF] text-[#121A16] text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
                  >
                    Card
                  </button>
                </div>
              )}
              {selected.paymentStatus === 'unpaid' && selected.status !== 'cancelled' && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button onClick={() => void handleSettle(selected, 'esewa')} className="h-8 rounded-lg border border-[#DCE3DF] text-[11px] hover:bg-[#F6F8F7] cursor-pointer">eSewa</button>
                  <button onClick={() => void handleSettle(selected, 'khalti')} className="h-8 rounded-lg border border-[#DCE3DF] text-[11px] hover:bg-[#F6F8F7] cursor-pointer">Khalti</button>
                  <button onClick={() => void handleSettle(selected, 'bank')} className="h-8 rounded-lg border border-[#DCE3DF] text-[11px] hover:bg-[#F6F8F7] cursor-pointer">Bank</button>
                </div>
              )}

              <div className="flex gap-2">
                {selected.status !== 'served' && selected.status !== 'cancelled' && (
                  <button
                    onClick={() => {
                      void advanceOrderStatus(selected, 'served');
                      setSelected({ ...selected, status: 'served' });
                    }}
                    className="flex-1 h-9 rounded-lg border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#F6F8F7] cursor-pointer"
                  >
                    Mark Served
                  </button>
                )}
                {selected.status !== 'cancelled' && linkedCreditNotes.length === 0 && (
                  <button
                    onClick={() => {
                      if (settings.pinRequireVoid ?? true) {
                        setPinForCn(true);
                      } else {
                        setCnModalOpen(true);
                      }
                    }}
                    className="flex-1 h-9 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold hover:bg-[#B91C1C] hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileMinus2 className="w-3.5 h-3.5" />
                    Issue Credit Note
                  </button>
                )}
              </div>
              <p className="text-[10px] text-center text-[#6D7D76]">
                Issued invoices are immutable (IRD policy) and cannot be deleted — use Credit Note for reversals.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Credit Note Modal */}
      {cnModalOpen && selected && (
        <div className="fixed inset-0 z-[60] bg-[#121A16]/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleIssueCreditNote}
            className="w-full max-w-sm bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#121A16]">Issue Credit Note</h3>
              <button type="button" onClick={() => setCnModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[#4B5B54]">
              Creates a sequential immutable Credit Note reversing <strong className="font-mono text-[#121A16]">{getInvoiceNo(selected)}</strong> ({formatMoney(selected.total)}).
            </p>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Reversal Reason *</label>
              <textarea
                required
                rows={3}
                value={cnReason}
                onChange={(e) => setCnReason(e.target.value)}
                placeholder="e.g., Duplicate billing, wrong item entered, customer refund..."
                className="w-full p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCnModalOpen(false)} className="px-3.5 h-9 rounded-lg border border-[#DCE3DF] cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={issuingCn}
                className="px-4 h-9 rounded-lg bg-[#B91C1C] text-white font-semibold hover:bg-[#991B1B] cursor-pointer"
              >
                {issuingCn ? 'Issuing...' : 'Issue Credit Note'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pinForCn && selected && (
        <ManagerPinModal
          title="Manager PIN — Credit Note / Void"
          description={`Authorize reversing invoice ${getInvoiceNo(selected)} (${formatMoney(selected.total)})`}
          expectedPin={settings.managerPin || '1234'}
          onClose={() => setPinForCn(false)}
          onSuccess={() => {
            setPinForCn(false);
            void logAuditEvent('pin_override_credit_note', `Approved reversal flow for ${getInvoiceNo(selected)}`);
            setCnModalOpen(true);
          }}
        />
      )}
    </div>
  );
}
