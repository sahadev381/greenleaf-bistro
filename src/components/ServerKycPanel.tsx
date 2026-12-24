import { useCallback, useEffect, useState } from 'react';
import { Lock, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import {
  apiCreateKyc,
  apiDeleteKyc,
  apiListKyc,
  apiListKycAudit,
  apiPurgeExpiredKyc,
  isServerKycEnabled,
  type ServerKycAuditEntry,
  type ServerKycRecord,
} from '../api/kyc';
import { getApiToken, isApiEnabled } from '../api/client';

/** Server-authoritative KYC register: AES-256-GCM at rest, audited reads/admin delete. */
export function ServerKycPanel() {
  const [records, setRecords] = useState<ServerKycRecord[]>([]);
  const [audit, setAudit] = useState<ServerKycAuditEntry[]>([]);
  const [showAudit, setShowAudit] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [draft, setDraft] = useState({
    id: '',
    guestName: '',
    documentType: 'citizenship' as ServerKycRecord['documentType'],
    documentNumber: '',
    nationality: 'Nepali',
    address: '',
    phone: '',
    reason: 'Guest check-in',
  });

  const load = useCallback(async () => {
    if (!isServerKycEnabled()) return;
    try {
      const [rows, logs] = await Promise.all([apiListKyc(), apiListKycAudit().catch(() => [])]);
      setRecords(rows);
      setAudit(logs);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not load KYC records.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isApiEnabled() || !getApiToken()) return null;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const id = draft.id.trim() || `KYC_${Date.now().toString(36).toUpperCase()}`;
      await apiCreateKyc({ ...draft, id });
      setDraft({
        id: '',
        guestName: '',
        documentType: 'citizenship',
        documentNumber: '',
        nationality: 'Nepali',
        address: '',
        phone: '',
        reason: 'Guest check-in',
      });
      setMessage(`Saved KYC ${id} (encrypted at rest).`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save KYC.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiDeleteKyc(id);
      setMessage(`Deleted KYC ${id}.`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const purge = async () => {
    try {
      const r = await apiPurgeExpiredKyc();
      setMessage(`Purged ${r.purged} expired record(s) (${r.retentionYears}-year retention).`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Purge failed.');
    }
  };

  return (
    <div className="bg-white border border-[#A7F3D0] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#DCE3DF] bg-[#ECFDF5] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#047857]" />
          <div>
            <h3 className="font-display text-sm font-bold text-[#121A16]">
              Server KYC Register (Encrypted &amp; Audited)
            </h3>
            <p className="text-[11px] text-[#4B5B54]">
              Identity fields AES-256-GCM encrypted at rest · every read logged · 3-year retention
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAudit((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#A7F3D0] bg-white text-xs font-semibold text-[#047857] hover:bg-[#ECFDF5] cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {showAudit ? 'Hide Audit' : `Audit (${audit.length})`}
          </button>
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            onClick={() => void purge()}
            className="px-3 py-1.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7] cursor-pointer"
          >
            Purge Expired
          </button>
        </div>
      </div>

      {message && <p className="px-5 py-2 text-xs text-[#4B5B54] bg-[#F6F8F7]">{message}</p>}

      <form onSubmit={(e) => void create(e)} className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 border-b border-[#DCE3DF]">
        <input
          placeholder="Guest name *"
          required
          value={draft.guestName}
          onChange={(e) => setDraft({ ...draft, guestName: e.target.value })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
        />
        <select
          value={draft.documentType}
          onChange={(e) => setDraft({ ...draft, documentType: e.target.value as ServerKycRecord['documentType'] })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs bg-white"
        >
          <option value="citizenship">Citizenship</option>
          <option value="passport">Passport</option>
          <option value="voter_id">Voter ID</option>
          <option value="driving_license">Driving License</option>
        </select>
        <input
          placeholder="Document number *"
          required
          value={draft.documentNumber}
          onChange={(e) => setDraft({ ...draft, documentNumber: e.target.value })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
        />
        <input
          placeholder="Nationality"
          value={draft.nationality}
          onChange={(e) => setDraft({ ...draft, nationality: e.target.value })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
        />
        <input
          placeholder="Address"
          value={draft.address}
          onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
        />
        <input
          placeholder="Phone"
          value={draft.phone}
          onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
        />
        <input
          placeholder="Reason (audited)"
          value={draft.reason}
          onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
          className="h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
        />
        <button
          type="submit"
          disabled={busy}
          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-60 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {busy ? 'Saving…' : 'Save Encrypted KYC'}
        </button>
      </form>

      {showAudit ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] text-[#6D7D76]">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Time</th>
                <th className="text-left px-4 py-2 font-medium">Action</th>
                <th className="text-left px-4 py-2 font-medium">Record</th>
                <th className="text-left px-4 py-2 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id} className="border-t border-[#DCE3DF]">
                  <td className="px-4 py-2 font-mono text-[11px]">{a.createdAt.slice(0, 19).replace('T', ' ')}</td>
                  <td className="px-4 py-2 font-semibold">{a.action}</td>
                  <td className="px-4 py-2 font-mono">{a.recordId || '—'}</td>
                  <td className="px-4 py-2">{a.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] text-[#6D7D76]">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Guest</th>
                <th className="text-left px-4 py-2 font-medium">Document</th>
                <th className="text-left px-4 py-2 font-medium">Nationality</th>
                <th className="text-left px-4 py-2 font-medium">Phone</th>
                <th className="text-left px-4 py-2 font-medium">Expires</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[#6D7D76]">
                    No server KYC records yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="border-t border-[#DCE3DF]">
                    <td className="px-4 py-2 font-medium">{r.guestName}</td>
                    <td className="px-4 py-2 font-mono">{r.documentType}: {r.documentNumber}</td>
                    <td className="px-4 py-2">{r.nationality}</td>
                    <td className="px-4 py-2">{r.phone || '—'}</td>
                    <td className="px-4 py-2">{r.expiresAt.slice(0, 10)}</td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => void remove(r.id)}
                        title="Delete KYC record (admin)"
                        className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
