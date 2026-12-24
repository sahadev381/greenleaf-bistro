import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Server, ShieldCheck } from 'lucide-react';
import {
  apiGetCbmsJobs,
  apiGetOverview,
  apiProcessCbms,
  getApiToken,
  isApiEnabled,
  type ServerCbmsJob,
  type ServerOverview,
} from '../api/client';

/** Owner dashboard for the server pilot: KPIs + CBMS staging queue. */
export function ServerOpsPanel() {
  const [overview, setOverview] = useState<ServerOverview | null>(null);
  const [jobs, setJobs] = useState<ServerCbmsJob[]>([]);
  const [transport, setTransport] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!isApiEnabled() || !getApiToken()) return;
    try {
      const [ov, cb] = await Promise.all([apiGetOverview(), apiGetCbmsJobs()]);
      setOverview(ov);
      setJobs(cb.jobs);
      setTransport(cb.transport);
    } catch {
      setMessage('Could not reach the server.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isApiEnabled() || !getApiToken()) return null;

  const processQueue = async () => {
    setBusy(true);
    setMessage('');
    try {
      const res = await apiProcessCbms();
      setMessage(`${res.synced} synced, ${res.failed} failed (${res.transport})`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'CBMS processing failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-[#047857]" />
          <h3 className="font-display text-base font-bold text-[#121A16]">Server Operations (Pilot)</h3>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-[#4B5B54] font-medium hover:bg-[#EFF4F1] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['Orders', String(overview.orders.totalOrders)],
            ['Invoices', String(overview.invoices)],
            ['CBMS pending', String(overview.cbms.pending)],
            ['KYC records', String(overview.kyc)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] p-3">
              <p className="text-[11px] text-[#6D7D76]">{label}</p>
              <p className="font-display text-lg font-bold text-[#121A16]">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          onClick={() => void processQueue()}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] disabled:opacity-60 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          {busy ? 'Processing...' : 'Process CBMS Queue'}
        </button>
        <span className="text-[#6D7D76]">{message || `Transport: ${transport || 'staging'} · ${jobs.length} jobs`}</span>
      </div>
    </div>
  );
}
