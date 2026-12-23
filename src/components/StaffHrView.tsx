import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Banknote, CalendarCheck, Download, Plus, Users } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { adToBs } from '../utils/nepal';
import type { StaffAdvanceEntry, StaffAttendanceEntry } from '../types';

export function StaffHrView() {
  const {
    user,
    staffInvites,
    orders,
    staffAttendance,
    staffAdvances,
    formatMoney,
    saveAttendance,
    saveStaffAdvance,
    notify,
  } = useRestaurant();

  const [tab, setTab] = useState<'attendance' | 'advances' | 'tips' | 'payroll'>('attendance');
  const todayAd = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayAd);
  const [baseSalaries, setBaseSalaries] = useState<Record<string, string>>({});

  // Advance / Peshki form
  const roster = useMemo(() => {
    const base = staffInvites.map((s) => ({ email: s.email, name: s.displayName || s.email }));
    if (user?.email && !base.some((b) => b.email === user.email)) {
      base.unshift({ email: user.email, name: user.displayName || user.email });
    }
    if (base.length === 0) {
      base.push(
        { email: 'cashier@greenleaf.np', name: 'Suman Shrestha (Counter)' },
        { email: 'chef@greenleaf.np', name: 'Bikash Gurung (Head Chef)' },
        { email: 'server@greenleaf.np', name: 'Anita Tamang (Floor)' }
      );
    }
    return base;
  }, [staffInvites, user]);

  const [advStaffEmail, setAdvStaffEmail] = useState(roster[0]?.email || '');
  const [advAmount, setAdvAmount] = useState('');
  const [advType, setAdvType] = useState<StaffAdvanceEntry['type']>('peshki');
  const [advNotes, setAdvNotes] = useState('');
  const [tipSplitMode, setTipSplitMode] = useState<'equal' | 'attendance'>('equal');

  const totalTipsPool = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.tip ?? 0), 0),
    [orders]
  );

  const presentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of staffAttendance) {
      const credit = a.status === 'present' ? 1 : a.status === 'half_day' ? 0.5 : 0;
      map.set(a.staffEmail, (map.get(a.staffEmail) || 0) + credit);
    }
    return map;
  }, [staffAttendance]);

  const totalPresentDays = Array.from(presentCounts.values()).reduce((s, v) => s + v, 0);

  const tipShares = useMemo(() => {
    return roster.map((member) => {
      const days = presentCounts.get(member.email) || 0;
      const ratio =
        tipSplitMode === 'attendance' && totalPresentDays > 0
          ? days / totalPresentDays
          : 1 / Math.max(1, roster.length);
      return { ...member, days, share: Number((totalTipsPool * ratio).toFixed(2)) };
    });
  }, [presentCounts, roster, tipSplitMode, totalPresentDays, totalTipsPool]);

  const payrollRows = useMemo(() => {
    return roster.map((member) => {
      const days = presentCounts.get(member.email) || 0;
      const base = Number(baseSalaries[member.email] ?? 22000);
      const peshki = staffAdvances
        .filter((a) => a.staffEmail === member.email && a.type === 'peshki')
        .reduce((s, a) => s + a.amount, 0);
      const bonus = staffAdvances
        .filter((a) => a.staffEmail === member.email && a.type === 'bonus')
        .reduce((s, a) => s + a.amount, 0);
      const tipShare = tipShares.find((t) => t.email === member.email)?.share || 0;
      const netPayable = Number((base + bonus + tipShare - peshki).toFixed(2));
      return { ...member, days, base, peshki, bonus, tipShare, netPayable };
    });
  }, [baseSalaries, presentCounts, roster, staffAdvances, tipShares]);

  const markAttendance = async (
    staff: { email: string; name: string },
    status: StaffAttendanceEntry['status']
  ) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    await saveAttendance({
      staffEmail: staff.email,
      staffName: staff.name,
      date: selectedDate,
      status,
      clockIn: status === 'present' || status === 'half_day' ? nowTime : undefined,
    });
  };

  const handleSaveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = roster.find((r) => r.email === advStaffEmail) || roster[0];
    const amt = Number(advAmount);
    if (!member || !Number.isFinite(amt) || amt <= 0) return;
    await saveStaffAdvance({
      staffEmail: member.email,
      staffName: member.name,
      amount: amt,
      type: advType,
      date: selectedDate,
      notes: advNotes.trim() || undefined,
    });
    setAdvAmount('');
    setAdvNotes('');
  };

  const exportPayrollExcel = () => {
    const rows = payrollRows.map((r) => ({
      Staff: r.name,
      Email: r.email,
      PresentDays: r.days,
      BaseSalary: r.base,
      Bonus: r.bonus,
      TipPoolShare: r.tipShare,
      PeshkiDeducted: r.peshki,
      NetPayable: r.netPayable,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Salary Sheet');
    XLSX.writeFile(wb, `greenleaf-salary-sheet-${selectedDate}.xlsx`);
    notify('Monthly salary sheet exported to Excel.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#121A16]">
            Staff Attendance, Peshki & Tips Pool
          </h1>
          <p className="text-sm text-[#4B5B54]">
            Daily BS attendance tracking, advance deductions (पेश्की), voluntary tip sharing, and Excel salary sheet.
          </p>
        </div>
        <button
          onClick={exportPayrollExcel}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Salary Sheet (.xlsx)
        </button>
      </div>

      {/* Tabs & Date */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3DF] rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'attendance', label: 'Attendance' },
            { id: 'advances', label: 'Peshki & Bonus' },
            { id: 'tips', label: 'Tips Pool' },
            { id: 'payroll', label: 'Salary Sheet' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:bg-[#F6F8F7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <CalendarCheck className="w-4 h-4 text-[#047857]" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] font-mono text-xs"
          />
          <span className="font-mono text-[#6D7D76]">BS {adToBs(selectedDate).iso}</span>
        </div>
      </div>

      {tab === 'attendance' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Status on {selectedDate}</th>
                <th className="px-4 py-3 text-right">Mark Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {roster.map((member) => {
                const existing = staffAttendance.find(
                  (a) => a.staffEmail === member.email && a.date === selectedDate
                );
                return (
                  <tr key={member.email} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#121A16]">{member.name}</p>
                      <p className="text-[11px] text-[#6D7D76]">{member.email}</p>
                    </td>
                    <td className="px-4 py-3 capitalize font-medium text-[#047857]">
                      {existing ? `${existing.status.replace('_', ' ')}${existing.clockIn ? ` · ${existing.clockIn}` : ''}` : 'Not marked'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(['present', 'half_day', 'absent', 'leave'] as const).map((st) => (
                          <button
                            key={st}
                            onClick={() => void markAttendance(member, st)}
                            className={`px-2.5 py-1 rounded border text-[11px] font-medium capitalize cursor-pointer ${
                              existing?.status === st
                                ? 'bg-[#047857] text-white border-[#047857]'
                                : 'bg-white text-[#4B5B54] border-[#DCE3DF] hover:border-[#047857]'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'advances' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => void handleSaveAdvance(e)}
            className="lg:col-span-4 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#121A16] flex items-center gap-2">
              <Banknote className="w-4 h-4 text-[#047857]" />
              Record Peshki / Bonus / Tip
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#4B5B54] mb-1">Staff</label>
              <select
                value={advStaffEmail}
                onChange={(e) => setAdvStaffEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white"
              >
                {roster.map((r) => (
                  <option key={r.email} value={r.email}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">Type</label>
                <select
                  value={advType}
                  onChange={(e) => setAdvType(e.target.value as StaffAdvanceEntry['type'])}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white"
                >
                  <option value="peshki">Peshki (Advance)</option>
                  <option value="bonus">Bonus</option>
                  <option value="tip_payout">Tip Payout</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">Amount</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={advAmount}
                  onChange={(e) => setAdvAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5B54] mb-1">Notes</label>
              <input
                type="text"
                placeholder="e.g., Dashain advance"
                value={advNotes}
                onChange={(e) => setAdvNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Entry
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">BS Date</th>
                  <th className="px-4 py-2.5">Staff</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {staffAdvances.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#6D7D76]">
                      No Peshki or bonus entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  staffAdvances.map((adv) => (
                    <tr key={adv.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-2.5 font-mono text-[#4B5B54]">{adv.bsDate}</td>
                      <td className="px-4 py-2.5 font-medium text-[#121A16]">{adv.staffName}</td>
                      <td className="px-4 py-2.5 capitalize font-medium text-[#B45309]">
                        {adv.type.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatMoney(adv.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-[#6D7D76]">{adv.notes || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tips' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#121A16] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#047857]" />
                Voluntary Tips Pool Divider
              </h2>
              <p className="text-xs text-[#6D7D76]">
                Total collected tips: <strong className="font-mono text-[#047857]">{formatMoney(totalTipsPool)}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTipSplitMode('equal')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  tipSplitMode === 'equal' ? 'bg-[#047857] text-white border-[#047857]' : 'border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                Split Equally
              </button>
              <button
                onClick={() => setTipSplitMode('attendance')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  tipSplitMode === 'attendance' ? 'bg-[#047857] text-white border-[#047857]' : 'border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                By Present Days
              </button>
            </div>
          </div>
          <div className="overflow-x-auto border border-[#DCE3DF] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Staff Member</th>
                  <th className="px-4 py-2.5 text-right">Present Days</th>
                  <th className="px-4 py-2.5 text-right">Estimated Tip Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {tipShares.map((s) => (
                  <tr key={s.email}>
                    <td className="px-4 py-2.5 font-medium text-[#121A16]">{s.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{s.days}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#047857] tabular-nums">
                      {formatMoney(s.share)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payroll' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Staff</th>
                  <th className="px-4 py-2.5 text-right">Present Days</th>
                  <th className="px-4 py-2.5 text-right">Base Salary</th>
                  <th className="px-4 py-2.5 text-right">Bonus</th>
                  <th className="px-4 py-2.5 text-right">Tips Share</th>
                  <th className="px-4 py-2.5 text-right">Peshki Deducted</th>
                  <th className="px-4 py-2.5 text-right">Net Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {payrollRows.map((row) => (
                  <tr key={row.email} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-semibold text-[#121A16]">{row.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.days}</td>
                    <td className="px-4 py-2.5 text-right">
                      <input
                        type="number"
                        value={baseSalaries[row.email] ?? '22000'}
                        onChange={(e) =>
                          setBaseSalaries((prev) => ({ ...prev, [row.email]: e.target.value }))
                        }
                        className="w-24 px-2 py-1 text-right rounded border border-[#DCE3DF] font-mono text-xs"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#047857] tabular-nums">
                      {formatMoney(row.bonus)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#047857] tabular-nums">
                      {formatMoney(row.tipShare)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#B91C1C] tabular-nums">
                      -{formatMoney(row.peshki)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#121A16] tabular-nums">
                      {formatMoney(row.netPayable)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
