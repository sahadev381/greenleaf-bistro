import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { adToBs } from '../utils/nepal';

export interface PayrollMember {
  email: string;
  name: string;
  days: number;
  base: number;
  bonus: number;
  tipShare: number;
  peshki: number;
}

interface ComputedPayrollRow extends PayrollMember {
  ssfEmployee: number;
  ssfEmployer: number;
  grossEarnings: number;
  tds: number;
  totalDeductions: number;
  netPayable: number;
}

interface NepalPayrollPanelProps {
  roster: PayrollMember[];
  selectedDate: string;
  baseSalaries: Record<string, string>;
  onChangeBaseSalary: (email: string, value: string) => void;
}

export function NepalPayrollPanel({
  roster,
  selectedDate,
  baseSalaries,
  onChangeBaseSalary,
}: NepalPayrollPanelProps) {
  const { settings, formatMoney, notify } = useRestaurant();

  const [ssfEnabled, setSsfEnabled] = useState(true);
  const [tdsRatePct, setTdsRatePct] = useState(1); // 1% Nepal SST default; configurable
  const [prorateByDays, setProrateByDays] = useState(false);
  const [monthDays, setMonthDays] = useState(30);
  const [payslipRow, setPayslipRow] = useState<ComputedPayrollRow | null>(null);

  const bsDate = useMemo(() => adToBs(selectedDate), [selectedDate]);

  const rows: ComputedPayrollRow[] = useMemo(() => {
    return roster.map((m) => {
      const enteredBase = Math.max(0, Number(baseSalaries[m.email] ?? m.base) || 0);
      const effectiveBase =
        prorateByDays && m.days > 0
          ? Number(((enteredBase / Math.max(1, monthDays)) * m.days).toFixed(2))
          : enteredBase;

      const ssfEmployee = ssfEnabled ? Number((effectiveBase * 0.11).toFixed(2)) : 0;
      const ssfEmployer = ssfEnabled ? Number((effectiveBase * 0.2).toFixed(2)) : 0;
      const grossEarnings = Number((effectiveBase + m.bonus + m.tipShare).toFixed(2));
      const taxableBase = Math.max(0, grossEarnings - ssfEmployee);
      const tds = tdsRatePct > 0 ? Number(((taxableBase * tdsRatePct) / 100).toFixed(2)) : 0;
      const totalDeductions = Number((ssfEmployee + tds + m.peshki).toFixed(2));
      const netPayable = Number((grossEarnings - totalDeductions).toFixed(2));

      return {
        ...m,
        base: effectiveBase,
        ssfEmployee,
        ssfEmployer,
        grossEarnings,
        tds,
        totalDeductions,
        netPayable,
      };
    });
  }, [roster, baseSalaries, prorateByDays, monthDays, ssfEnabled, tdsRatePct]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        base: acc.base + r.base,
        gross: acc.gross + r.grossEarnings,
        ssfEmp: acc.ssfEmp + r.ssfEmployee,
        ssfEr: acc.ssfEr + r.ssfEmployer,
        tds: acc.tds + r.tds,
        peshki: acc.peshki + r.peshki,
        net: acc.net + r.netPayable,
      }),
      { base: 0, gross: 0, ssfEmp: 0, ssfEr: 0, tds: 0, peshki: 0, net: 0 }
    );
  }, [rows]);

  const exportExcel = () => {
    const data = rows.map((r) => ({
      Staff: r.name,
      Email: r.email,
      BSMonth: bsDate.display,
      PresentDays: r.days,
      BasicSalaryNPR: r.base,
      BonusNPR: r.bonus,
      TipShareNPR: r.tipShare,
      GrossEarningsNPR: r.grossEarnings,
      SSFEmployee11Pct: r.ssfEmployee,
      TDSorSST: r.tds,
      PeshkiAdvance: r.peshki,
      TotalDeductions: r.totalDeductions,
      NetPayableNPR: r.netPayable,
      SSFEmployer20Pct: r.ssfEmployer,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Nepal Payroll');
    XLSX.writeFile(wb, `nepal-payroll-${bsDate.iso}.xlsx`);
    notify('Nepal payroll sheet (with SSF/TDS) exported to Excel.');
  };

  return (
    <div className="space-y-4">
      {/* Controls & Summary */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-[#121A16] cursor-pointer">
            <input
              type="checkbox"
              checked={ssfEnabled}
              onChange={(e) => setSsfEnabled(e.target.checked)}
              className="accent-[#047857]"
            />
            <ShieldCheck className="w-4 h-4 text-[#047857]" />
            SSF (11% Emp / 20% Empr)
          </label>

          <label className="inline-flex items-center gap-2 text-[#4B5B54]">
            <span>TDS / SST %</span>
            <select
              value={tdsRatePct}
              onChange={(e) => setTdsRatePct(Number(e.target.value))}
              className="h-8 px-2 rounded-lg border border-[#DCE3DF] bg-white font-mono text-xs"
            >
              <option value={0}>0% (Exempt)</option>
              <option value={1}>1% (Social Security Tax)</option>
              <option value={10}>10% (Bracket Estimate)</option>
              <option value={15}>15% (Consultancy / TDS)</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-2 text-[#4B5B54] cursor-pointer">
            <input
              type="checkbox"
              checked={prorateByDays}
              onChange={(e) => setProrateByDays(e.target.checked)}
              className="accent-[#047857]"
            />
            <span>Prorate by attendance</span>
          </label>
          {prorateByDays && (
            <input
              type="number"
              min={1}
              max={32}
              value={monthDays}
              onChange={(e) => setMonthDays(Math.max(1, Number(e.target.value) || 30))}
              className="w-16 h-8 px-2 rounded-lg border border-[#DCE3DF] font-mono text-xs text-center"
              aria-label="Days in month"
            />
          )}
        </div>

        <button
          type="button"
          onClick={exportExcel}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Payroll (.xlsx)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-3.5">
          <p className="text-[11px] text-[#6D7D76]">Total Gross Earnings</p>
          <p className="font-mono text-xl font-bold text-[#121A16] tabular-nums mt-0.5">
            {formatMoney(totals.gross)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-3.5">
          <p className="text-[11px] text-[#6D7D76]">SSF (11% + 20% Empr)</p>
          <p className="font-mono text-xl font-bold text-[#B45309] tabular-nums mt-0.5">
            {formatMoney(totals.ssfEmp + totals.ssfEr)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-3.5">
          <p className="text-[11px] text-[#6D7D76]">TDS / SST + Peshki</p>
          <p className="font-mono text-xl font-bold text-[#B91C1C] tabular-nums mt-0.5">
            -{formatMoney(totals.tds + totals.peshki)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-3.5">
          <p className="text-[11px] text-[#6D7D76]">Total Net Payable</p>
          <p className="font-mono text-xl font-bold text-[#047857] tabular-nums mt-0.5">
            {formatMoney(totals.net)}
          </p>
        </div>
      </div>

      {/* Payroll Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#EFF4F1] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-2.5 border-b border-[#DCE3DF]">Staff</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">Days</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">Basic (NPR)</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">Bonus+Tips</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">SSF (11%)</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">TDS ({tdsRatePct}%)</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">Peshki</th>
                <th className="px-3 py-2.5 border-b border-[#DCE3DF] text-right">Net Payable</th>
                <th className="px-4 py-2.5 border-b border-[#DCE3DF] text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {rows.map((row) => (
                <tr key={row.email} className="hover:bg-[#F6F8F7]">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[#121A16]">{row.name}</p>
                    <p className="text-[10px] text-[#6D7D76]">{row.email}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.days}</td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min="0"
                      value={baseSalaries[row.email] ?? '22000'}
                      onChange={(e) => onChangeBaseSalary(row.email, e.target.value)}
                      className="w-24 px-2 py-1 text-right rounded border border-[#DCE3DF] font-mono text-xs bg-white"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#047857] tabular-nums">
                    +{formatMoney(row.bonus + row.tipShare)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#B45309] tabular-nums">
                    -{formatMoney(row.ssfEmployee)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#B45309] tabular-nums">
                    -{formatMoney(row.tds)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#B91C1C] tabular-nums">
                    -{formatMoney(row.peshki)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold text-[#121A16] tabular-nums">
                    {formatMoney(row.netPayable)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setPayslipRow(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCE3DF] bg-white hover:border-[#047857] hover:text-[#047857] text-[11px] font-semibold cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      Slip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#F6F8F7] font-mono text-xs font-bold border-t border-[#DCE3DF]">
              <tr>
                <td className="px-4 py-2.5 font-sans">Totals ({rows.length} staff)</td>
                <td className="px-3 py-2.5 text-right">—</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(totals.base)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[#047857]">
                  {formatMoney(totals.gross - totals.base)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[#B45309]">
                  -{formatMoney(totals.ssfEmp)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[#B45309]">
                  -{formatMoney(totals.tds)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[#B91C1C]">
                  -{formatMoney(totals.peshki)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[#047857]">
                  {formatMoney(totals.net)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Printable Bilingual Payslip Modal */}
      {payslipRow && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/50 flex items-center justify-center p-4 print:bg-white print:p-0">
          <div className="w-full max-w-xl bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden print:border-0 print:rounded-none">
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between print:hidden">
              <h3 className="font-display font-bold text-sm text-[#121A16]">
                Printable Staff Payslip · तलब पर्ची
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Payslip
                </button>
                <button
                  type="button"
                  onClick={() => setPayslipRow(null)}
                  className="p-1 text-[#6D7D76] hover:text-[#121A16] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-5 text-xs">
              <div className="flex items-start justify-between border-b border-[#DCE3DF] pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#121A16]">
                    {settings.restaurantName}
                  </h2>
                  <p className="text-[#4B5B54]">{settings.address}</p>
                  {settings.taxId && <p className="text-[#6D7D76] font-mono">PAN/VAT: {settings.taxId}</p>}
                </div>
                <div className="text-right">
                  <p className="font-display text-sm font-bold text-[#047857]">PAYSLIP · तलब पर्ची</p>
                  <p className="font-mono text-[#4B5B54]">BS {bsDate.display}</p>
                  <p className="font-mono text-[#6D7D76]">AD {selectedDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#F6F8F7] border border-[#DCE3DF] rounded-lg p-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#6D7D76]">Employee Name</p>
                  <p className="font-semibold text-[#121A16] mt-0.5">{payslipRow.name}</p>
                  <p className="text-[11px] text-[#6D7D76]">{payslipRow.email}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-[#6D7D76]">Attendance Days</p>
                  <p className="font-mono font-bold text-[#121A16] mt-0.5">{payslipRow.days} days</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <p className="font-bold text-[#064E3B] border-b border-[#DCE3DF] pb-1">Earnings (आम्दानी)</p>
                  <div className="flex justify-between">
                    <span>Basic Salary</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.base)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bonus</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.bonus)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tips Pool Share</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.tipShare)}</span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-[#DCE3DF] pt-1">
                    <span>Gross Earnings</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.grossEarnings)}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold text-[#B91C1C] border-b border-[#DCE3DF] pb-1">Deductions (कट्टी)</p>
                  <div className="flex justify-between">
                    <span>SSF (Employee 11%)</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.ssfEmployee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>TDS / SST ({tdsRatePct}%)</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.tds)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Peshki / Advance</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.peshki)}</span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-[#DCE3DF] pt-1">
                    <span>Total Deductions</span>
                    <span className="font-mono tabular-nums">{formatMoney(payslipRow.totalDeductions)}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-[#047857]">NET PAYABLE · खुद भुक्तानी</p>
                  {ssfEnabled && (
                    <p className="text-[10px] text-[#064E3B] mt-0.5">
                      Employer SSF contribution (20%): {formatMoney(payslipRow.ssfEmployer)}
                    </p>
                  )}
                </div>
                <p className="font-mono text-2xl font-bold text-[#064E3B] tabular-nums">
                  {formatMoney(payslipRow.netPayable)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-10 pt-8 text-center text-[11px] text-[#6D7D76]">
                <div className="border-t border-[#9CA3AF] pt-1.5">Employee Signature</div>
                <div className="border-t border-[#9CA3AF] pt-1.5">Authorized Signatory</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
