import { useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { usernameFromEmail } from '../firebase';
import { ADMIN_EMAIL, type StaffRole } from '../types';

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0192170363/authentication/providers';

const ROLE_LABELS: Record<StaffRole, { label: string; desc: string }> = {
  admin: { label: 'Admin (Owner)', desc: 'Full access including Team, Deletes, Settings & Finance' },
  manager: { label: 'Manager', desc: 'Sales, Purchases, Suppliers, Customers, Frontpage, Hotel & Accounting' },
  front_desk: { label: 'Front Desk / Reception', desc: 'Hotel Reservations, Check-In/KYC, Room Folios, Night Audit & POS' },
  housekeeping: { label: 'Housekeeping Staff', desc: 'Room Cleaning Board, Minibar Charges, Lost & Found & Alerts' },
  kitchen: { label: 'Kitchen Staff', desc: 'Kitchen Display (KDS), Alerts & Voice' },
  server: { label: 'Server / Cashier', desc: 'POS Register, Table QR Studio & Alerts' },
};

export function TeamRolesView() {
  const {
    user,
    isAdmin,
    isBootstrappedOwner,
    staffAccounts,
    staffInvites,
    auditLogs,
    createStaffUserAccount,
    updateStaffAccount,
    deleteStaffAccount,
    saveStaffInvite,
    deleteStaffInvite,
    notify,
  } = useRestaurant();

  const [tab, setTab] = useState<'team' | 'audit'>('team');

  // Username & password account creation form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<StaffRole>('server');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createErrorCode, setCreateErrorCode] = useState<string | undefined>(undefined);

  // Legacy Google email invite form
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<StaffRole>('manager');
  const [showGoogleInvite, setShowGoogleInvite] = useState(false);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateErrorCode(undefined);
    setCreating(true);
    try {
      const res = await createStaffUserAccount({
        username: newUsername,
        displayName: newDisplayName,
        password: newPassword,
        role: newRole,
      });
      if (!res.ok) {
        setCreateError(res.error || 'Could not create account.');
        setCreateErrorCode(res.code);
        return;
      }
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('server');
    } finally {
      setCreating(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      notify('Enter a valid Google email address.', 'amber');
      return;
    }
    await saveStaffInvite({
      email: email.trim().toLowerCase(),
      displayName: displayName.trim() || email.split('@')[0],
      role,
      active: true,
    });
    setEmail('');
    setDisplayName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Team, Roles &amp; Audit Log</h2>
          <p className="text-sm text-[#4B5B54]">
            Create staff username &amp; password accounts and inspect every Manager PIN override, discount, void, credit note, and wastage event.
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-white border border-[#DCE3DF] rounded-lg p-1">
          <button
            onClick={() => setTab('team')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === 'team' ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
            }`}
          >
            Team Directory
          </button>
          <button
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === 'audit' ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Activity Audit Log ({auditLogs.length})
          </button>
        </div>
      </div>

      {tab === 'audit' ? (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Time</th>
                  <th className="text-left px-4 py-3 font-medium">Action</th>
                  <th className="text-left px-4 py-3 font-medium">Actor</th>
                  <th className="text-left px-4 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-[#6D7D76]">
                      No sensitive actions logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-2.5 font-mono text-[#6D7D76] whitespace-nowrap">
                        {log.createdAt.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#B45309]">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 text-[#121A16]">{log.actor}</td>
                      <td className="px-4 py-2.5 text-[#4B5B54]">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Role Reference Strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(Object.keys(ROLE_LABELS) as StaffRole[]).map((r) => (
              <div key={r} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
                <p className="text-xs font-bold text-[#121A16] mb-1">{ROLE_LABELS[r].label}</p>
                <p className="text-[11px] text-[#4B5B54] leading-relaxed">{ROLE_LABELS[r].desc}</p>
              </div>
            ))}
          </div>

          {isAdmin ? (
            <div className="space-y-3">
              {/* Primary: Create Username & Password Account */}
              <form
                onSubmit={(e) => void handleCreateAccount(e)}
                className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#047857]">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-[#121A16] text-sm">Create Staff Login (Username &amp; Password)</p>
                      <p className="text-[11px] text-[#4B5B54]">
                        Staff sign in directly from the Operations page without needing Google or email.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block font-medium text-[#4B5B54] mb-1">Username *</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="e.g. cashier1"
                      className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] focus:bg-white focus:border-[#047857] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block font-medium text-[#4B5B54] mb-1">Display Name</label>
                    <input
                      type="text"
                      value={newDisplayName}
                      onChange={(e) => setNewDisplayName(e.target.value)}
                      placeholder="e.g. Ram Thapa"
                      className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] focus:bg-white focus:border-[#047857] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block font-medium text-[#4B5B54] mb-1">Password (min 6) *</label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#6D7D76] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Set password"
                        className="w-full h-9 pl-8 pr-8 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] focus:bg-white focus:border-[#047857] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((p) => !p)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="p-1 text-[#6D7D76] hover:text-[#121A16] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-3 flex items-end gap-2">
                    <div className="flex-1">
                      <label className="block font-medium text-[#4B5B54] mb-1">Role</label>
                      <select
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value as StaffRole)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] focus:bg-white focus:outline-none"
                      >
                        <option value="server">Server / Cashier</option>
                        <option value="kitchen">Kitchen Staff</option>
                        <option value="manager">Manager</option>
                        {isBootstrappedOwner && <option value="admin">Admin (Owner)</option>}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={creating}
                      className="h-9 px-3.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {creating ? 'Creating...' : 'Create'}
                    </button>
                  </div>
                </div>

                {createError && (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{createError}</p>
                      {createErrorCode && (
                        <span className="font-mono text-[10px] text-[#B91C1C] shrink-0">{createErrorCode}</span>
                      )}
                    </div>
                    {(createErrorCode === 'auth/operation-not-allowed' ||
                      createErrorCode === 'auth/configuration-not-found' ||
                      createErrorCode === 'auth/admin-restricted-operation') && (
                      <div className="text-[#7F1D1D] space-y-1">
                        <p>
                          Enable <strong>Email/Password</strong> under Firebase Console &rarr; Authentication &rarr; Sign-in method, then try again.
                        </p>
                        <a
                          href={FIREBASE_AUTH_PROVIDERS_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline hover:text-[#450A0A]"
                        >
                          Open Firebase Auth Providers <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </form>

              {/* Collapsible Optional Google Email Invite */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowGoogleInvite((prev) => !prev)}
                  className="text-[11px] font-medium text-[#6D7D76] hover:text-[#047857] underline underline-offset-2 cursor-pointer"
                >
                  {showGoogleInvite ? 'Hide Google Email Invite' : 'Optional: Authorize a Google Email instead'}
                </button>
                {showGoogleInvite && (
                  <form
                    onSubmit={(e) => void handleInvite(e)}
                    className="mt-2 bg-white border border-[#DCE3DF] rounded-xl p-4 grid sm:grid-cols-12 gap-3 items-end text-xs"
                  >
                    <div className="sm:col-span-4">
                      <label className="block font-medium text-[#4B5B54] mb-1">Google Email Address *</label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="manager@gmail.com"
                        className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-medium text-[#4B5B54] mb-1">Staff Name</label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Optional name"
                        className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-medium text-[#4B5B54] mb-1">Role</label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as StaffRole)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                      >
                        <option value="manager">Manager</option>
                        <option value="server">Server / Cashier</option>
                        <option value="kitchen">Kitchen Staff</option>
                        <option value="admin">Admin (Owner)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="w-full h-9 rounded-lg border border-[#047857] text-[#047857] font-semibold hover:bg-[#ECFDF5] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Email
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
              Only organization Admins can create, suspend, or remove team accounts.
            </div>
          )}

          {/* Team Directory Table */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Member</th>
                    <th className="text-left px-4 py-3 font-medium">Login ID</th>
                    <th className="text-left px-4 py-3 font-medium">Role</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                    <th className="text-right px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {/* Bootstrapped Owner Row */}
                  <tr className="bg-[#ECFDF5]/40">
                    <td className="px-4 py-3 font-semibold text-[#121A16] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#047857]" />
                      {user?.email === ADMIN_EMAIL ? user.displayName || 'Organization Owner' : 'Organization Owner'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#121A16]">{ADMIN_EMAIL}</td>
                    <td className="px-4 py-3 font-medium text-[#047857]">Owner / Admin</td>
                    <td className="px-4 py-3 text-[#047857] font-medium">Active</td>
                    <td className="px-4 py-3 text-right text-[#6D7D76]">Protected</td>
                  </tr>

                  {/* Username & Password Staff Accounts */}
                  {staffAccounts.map((member) => {
                    const labelId = member.username || usernameFromEmail(member.email);
                    return (
                      <tr key={member.id} className="hover:bg-[#F6F8F7]">
                        <td className="px-4 py-3 font-medium text-[#121A16]">{member.displayName || labelId}</td>
                        <td className="px-4 py-3 font-mono text-[#047857] font-medium">@{labelId}</td>
                        <td className="px-4 py-3">
                          {isAdmin ? (
                            <select
                              value={member.role}
                              onChange={(e) =>
                                void updateStaffAccount({
                                  ...member,
                                  role: e.target.value as StaffRole,
                                })
                              }
                              className="h-8 px-2 rounded border border-[#DCE3DF] bg-white text-xs"
                            >
                              <option value="server">Server / Cashier</option>
                              <option value="kitchen">Kitchen Staff</option>
                              <option value="manager">Manager</option>
                              {(isBootstrappedOwner || member.role === 'admin') && (
                                <option value="admin">Admin (Owner)</option>
                              )}
                            </select>
                          ) : (
                            <span className="capitalize">{member.role}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`font-medium ${member.active ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                            {member.active ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          {isAdmin && (
                            <>
                              <button
                                onClick={() =>
                                  void updateStaffAccount({
                                    ...member,
                                    active: !member.active,
                                  })
                                }
                                title={member.active ? 'Suspend' : 'Activate'}
                                className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#047857] cursor-pointer"
                              >
                                {member.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                onClick={() => void deleteStaffAccount(member.id)}
                                title="Remove access"
                                className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Existing Google Email Invites */}
                  {staffInvites.map((member) => (
                    <tr key={member.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-3 font-medium text-[#121A16]">{member.displayName || 'Team Member'}</td>
                      <td className="px-4 py-3 font-mono text-[#4B5B54]">{member.email}</td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void saveStaffInvite({
                                email: member.email,
                                displayName: member.displayName,
                                role: e.target.value as StaffRole,
                                active: member.active,
                              })
                            }
                            className="h-8 px-2 rounded border border-[#DCE3DF] bg-white text-xs"
                          >
                            <option value="manager">Manager</option>
                            <option value="server">Server / Cashier</option>
                            <option value="kitchen">Kitchen Staff</option>
                            <option value="admin">Admin (Owner)</option>
                          </select>
                        ) : (
                          <span className="capitalize">{member.role}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-medium ${member.active ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                          {member.active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {isAdmin && (
                          <>
                            <button
                              onClick={() =>
                                void saveStaffInvite({
                                  email: member.email,
                                  displayName: member.displayName,
                                  role: member.role,
                                  active: !member.active,
                                })
                              }
                              title={member.active ? 'Suspend' : 'Activate'}
                              className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#047857] cursor-pointer"
                            >
                              {member.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              onClick={() => void deleteStaffInvite(member.id)}
                              title="Revoke access"
                              className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
