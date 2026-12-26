import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Bike,
  CheckCircle2,
  Clock,
  MessageCircle,
  PackageCheck,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  collection,
  db,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from '../firebase';
import { useRestaurant } from '../context/RestaurantContext';
import type { DeliveryDispatchRecord, DeliveryRider, DispatchStatus, RiderKind } from '../types';

const RIDERS_STORAGE_KEY = 'greenleaf_delivery_riders_v1';
const DISPATCH_STORAGE_KEY = 'greenleaf_delivery_dispatch_v1';

const DEFAULT_RIDERS: DeliveryRider[] = [
  { id: 'r_suman', name: 'Suman Magar', phone: '9841223344', vehicleNo: 'Ba 92 Pa 4412', kind: 'in_house', active: true },
  { id: 'r_bikram', name: 'Bikram Tamang', phone: '9803445566', vehicleNo: 'Ba 88 Pa 7821', kind: 'in_house', active: true },
  { id: 'r_pathao', name: 'Pathao Partner Desk', phone: '9801234567', vehicleNo: 'Pathao Fleet', kind: 'pathao', active: true },
];

const STATUS_META: Record<DispatchStatus, { label: string; style: string }> = {
  queued: { label: 'Queued', style: 'bg-[#F3F4F6] border-[#D1D5DB] text-[#4B5563]' },
  assigned: { label: 'Assigned', style: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]' },
  picked_up: { label: 'Out for Delivery', style: 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]' },
  delivered: { label: 'Delivered', style: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]' },
};

function waUrl(phone: string, text: string): string {
  const d = phone.replace(/\D/g, '');
  const np = d.length === 10 && d.startsWith('9') ? `977${d}` : d;
  return `https://wa.me/${np}?text=${encodeURIComponent(text)}`;
}

export function DeliveryDispatchView() {
  const { orders, settings, formatMoney, advanceOrderStatus, isStaffAuthorized, notify } = useRestaurant();

  const [riders, setRiders] = useState<DeliveryRider[]>(() => {
    try {
      const saved = localStorage.getItem(RIDERS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as DeliveryRider[]) : DEFAULT_RIDERS;
    } catch {
      return DEFAULT_RIDERS;
    }
  });

  const [dispatches, setDispatches] = useState<Record<string, DeliveryDispatchRecord>>(() => {
    try {
      const saved = localStorage.getItem(DISPATCH_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, DeliveryDispatchRecord>) : {};
    } catch {
      return {};
    }
  });

  const [tab, setTab] = useState<'board' | 'riders' | 'cod'>('board');
  const [statusFilter, setStatusFilter] = useState<'all' | DispatchStatus>('all');
  const [riderModal, setRiderModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newKind, setNewKind] = useState<RiderKind>('in_house');
  const [cloudSynced, setCloudSynced] = useState(false);

  // Sync riders & dispatches from Firestore when authenticated
  useEffect(() => {
    if (!isStaffAuthorized) return;
    const unsubRiders = onSnapshot(
      query(collection(db, 'deliveryRiders'), limit(50)),
      (snap) => {
        setCloudSynced(true);
        if (!snap.empty) {
          const list: DeliveryRider[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ''),
              phone: String(data.phone || ''),
              vehicleNo: String(data.vehicleNo || 'Bike'),
              kind: (data.kind as RiderKind) || 'in_house',
              active: Boolean(data.active),
            };
          });
          setRiders(list);
        }
      },
      () => setCloudSynced(false)
    );

    const unsubDispatches = onSnapshot(
      query(collection(db, 'deliveryDispatches'), limit(150)),
      (snap) => {
        if (!snap.empty) {
          const map: Record<string, DeliveryDispatchRecord> = {};
          snap.docs.forEach((d) => {
            const data = d.data();
            map[d.id] = {
              orderId: d.id,
              riderId: data.riderId ? String(data.riderId) : undefined,
              riderName: data.riderName ? String(data.riderName) : undefined,
              status: (data.status as DispatchStatus) || 'queued',
              etaMins: typeof data.etaMins === 'number' ? data.etaMins : undefined,
              codAmount: Number(data.codAmount || 0),
              codCollected: Boolean(data.codCollected),
              codSettled: Boolean(data.codSettled),
              dispatchedAt: data.dispatchedAt ? String(data.dispatchedAt) : undefined,
              deliveredAt: data.deliveredAt ? String(data.deliveredAt) : undefined,
            };
          });
          setDispatches(map);
        }
      },
      () => {}
    );

    return () => {
      unsubRiders();
      unsubDispatches();
    };
  }, [isStaffAuthorized]);

  useEffect(() => {
    try {
      localStorage.setItem(RIDERS_STORAGE_KEY, JSON.stringify(riders));
    } catch {
      // Ignore storage quota errors
    }
  }, [riders]);

  useEffect(() => {
    try {
      localStorage.setItem(DISPATCH_STORAGE_KEY, JSON.stringify(dispatches));
    } catch {
      // Ignore storage quota errors
    }
  }, [dispatches]);

  const deliveryOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled' && (o.fulfillment === 'delivery' || o.deliveryChannel === 'foodmandu' || o.deliveryChannel === 'pathao'))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    [orders]
  );

  const enriched = useMemo(
    () =>
      deliveryOrders.map((ord) => {
        const rec = dispatches[ord.id];
        const status: DispatchStatus = rec?.status || (ord.status === 'served' ? 'delivered' : 'queued');
        const isCod = ord.paymentStatus === 'unpaid';
        return {
          ord,
          rec: rec || {
            orderId: ord.id,
            status,
            codAmount: isCod ? ord.total : 0,
            codCollected: false,
            codSettled: false,
          },
          isCod,
        };
      }),
    [deliveryOrders, dispatches]
  );

  const filtered = enriched.filter((row) => statusFilter === 'all' || row.rec.status === statusFilter);

  const kpis = useMemo(() => {
    const queued = enriched.filter((e) => e.rec.status === 'queued').length;
    const active = enriched.filter((e) => e.rec.status === 'assigned' || e.rec.status === 'picked_up').length;
    const delivered = enriched.filter((e) => e.rec.status === 'delivered').length;
    const pendingCod = enriched
      .filter((e) => e.rec.codAmount > 0 && !e.rec.codSettled)
      .reduce((s, e) => s + e.rec.codAmount, 0);
    return { queued, active, delivered, pendingCod };
  }, [enriched]);

  const persistDispatchCloud = async (rec: DeliveryDispatchRecord) => {
    if (!isStaffAuthorized) return;
    try {
      const payload: Record<string, unknown> = {
        orderId: rec.orderId,
        status: rec.status,
        codAmount: Number(rec.codAmount || 0),
        codCollected: Boolean(rec.codCollected),
        codSettled: Boolean(rec.codSettled),
        updatedAt: serverTimestamp(),
      };
      if (rec.riderId) payload.riderId = rec.riderId;
      if (rec.riderName) payload.riderName = rec.riderName.slice(0, 80);
      if (typeof rec.etaMins === 'number') payload.etaMins = rec.etaMins;
      if (rec.dispatchedAt) payload.dispatchedAt = rec.dispatchedAt;
      if (rec.deliveredAt) payload.deliveredAt = rec.deliveredAt;
      await setDoc(doc(db, 'deliveryDispatches', rec.orderId), payload);
    } catch (err) {
      console.warn('Could not sync delivery dispatch:', err);
    }
  };

  const patchDispatch = (orderId: string, baseCod: number, patch: Partial<DeliveryDispatchRecord>) => {
    setDispatches((prev) => {
      const current = prev[orderId] || {
        orderId,
        status: 'queued' as DispatchStatus,
        codAmount: baseCod,
        codCollected: false,
        codSettled: false,
      };
      const updated = { ...current, ...patch };
      void persistDispatchCloud(updated);
      return { ...prev, [orderId]: updated };
    });
  };

  const assignRider = (orderId: string, baseCod: number, riderId: string) => {
    const rider = riders.find((r) => r.id === riderId);
    if (!rider) return;
    patchDispatch(orderId, baseCod, {
      riderId: rider.id,
      riderName: rider.name,
      status: 'assigned',
      etaMins: 30,
      dispatchedAt: new Date().toISOString(),
    });
    notify(`Assigned to ${rider.name}`);
  };

  const advanceDispatch = async (row: (typeof enriched)[number], next: DispatchStatus) => {
    patchDispatch(row.ord.id, row.isCod ? row.ord.total : 0, {
      status: next,
      ...(next === 'delivered' ? { deliveredAt: new Date().toISOString() } : {}),
    });
    if (next === 'delivered' && row.ord.status !== 'served') {
      await advanceOrderStatus(row.ord, 'served');
    }
    notify(`Order #${row.ord.orderNumber} marked ${STATUS_META[next].label}`);
  };

  const persistRiderCloud = async (r: DeliveryRider) => {
    if (!isStaffAuthorized) return;
    try {
      await setDoc(doc(db, 'deliveryRiders', r.id), {
        name: r.name.slice(0, 80),
        phone: r.phone.slice(0, 32),
        vehicleNo: r.vehicleNo.slice(0, 40),
        kind: r.kind,
        active: r.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Could not sync delivery rider:', err);
    }
  };

  const handleAddRider = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    const r: DeliveryRider = {
      id: `r_${Date.now().toString(36)}`,
      name: newName.trim(),
      phone: newPhone.trim(),
      vehicleNo: newVehicle.trim() || 'Bike',
      kind: newKind,
      active: true,
    };
    setRiders((prev) => [...prev, r]);
    void persistRiderCloud(r);
    setNewName('');
    setNewPhone('');
    setNewVehicle('');
    setRiderModal(false);
    notify(`Added rider ${r.name}`);
  };

  const codByRider = useMemo(() => {
    const map = new Map<string, { name: string; count: number; totalCod: number; collected: number; settled: number }>();
    for (const row of enriched) {
      if (row.rec.codAmount <= 0) continue;
      const key = row.rec.riderId || 'unassigned';
      const cur = map.get(key) || {
        name: row.rec.riderName || 'Unassigned',
        count: 0,
        totalCod: 0,
        collected: 0,
        settled: 0,
      };
      cur.count += 1;
      cur.totalCod += row.rec.codAmount;
      if (row.rec.codCollected) cur.collected += row.rec.codAmount;
      if (row.rec.codSettled) cur.settled += row.rec.codAmount;
      map.set(key, cur);
    }
    return [...map.entries()];
  }, [enriched]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Delivery Dispatch &amp; COD Tracker
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Assign in-house or Pathao riders, send WhatsApp ETAs, and reconcile Cash-on-Delivery (COD) NPR collections.
            {cloudSynced ? ' · Synced live across staff devices' : ''}
          </p>
        </div>

        <button
          onClick={() => setRiderModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Add Rider
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Queued Orders', value: String(kpis.queued), accent: 'text-[#121A16]' },
          { label: 'Out / Assigned', value: String(kpis.active), accent: 'text-[#B45309]' },
          { label: 'Delivered', value: String(kpis.delivered), accent: 'text-[#047857]' },
          { label: 'Pending COD Cash', value: formatMoney(kpis.pendingCod), accent: kpis.pendingCod > 0 ? 'text-[#B91C1C]' : 'text-[#047857]' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76]">{k.label}</p>
            <p className={`font-mono text-2xl font-bold tabular-nums mt-1 ${k.accent}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 bg-white border border-[#DCE3DF] p-1 rounded-xl">
          {(
            [
              ['board', `Dispatch Board (${enriched.length})`, Bike],
              ['cod', 'COD Reconciliation', Banknote],
              ['riders', `Riders (${riders.length})`, UserPlus],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === id ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:bg-[#F6F8F7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'board' && (
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'queued', 'assigned', 'picked_up', 'delivered'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                  statusFilter === s
                    ? 'bg-[#121A16] text-white'
                    : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Dispatch Board */}
      {tab === 'board' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#EFF4F1] text-[#4B5B54]">
              <tr>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Order / Channel</th>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Customer / Address</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Total / COD</th>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Rider</th>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Status</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#6D7D76]">
                    No delivery orders found. Orders placed with &ldquo;Delivery&rdquo; fulfillment from Storefront or POS appear here automatically.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const rider = riders.find((r) => r.id === row.rec.riderId);
                  const meta = STATUS_META[row.rec.status];
                  return (
                    <tr key={row.ord.id} className="border-b last:border-b-0 border-[#DCE3DF] hover:bg-[#F6F8F7]">
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-[#121A16]">#{row.ord.orderNumber}</p>
                        <p className="text-[11px] text-[#6D7D76] capitalize">
                          {row.ord.deliveryChannel || row.ord.source} · {row.ord.items.length} items
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#121A16]">{row.ord.customerName || 'Guest'}</p>
                        <p className="text-[11px] text-[#6D7D76] truncate max-w-[200px]">
                          {row.ord.customerPhone || 'No phone'}
                          {row.ord.deliveryAddress ? ` · ${row.ord.deliveryAddress}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <p className="font-bold text-[#121A16]">{formatMoney(row.ord.total)}</p>
                        {row.rec.codAmount > 0 ? (
                          <span className={`text-[10px] font-bold ${row.rec.codSettled ? 'text-[#047857]' : row.rec.codCollected ? 'text-[#B45309]' : 'text-[#B91C1C]'}`}>
                            {row.rec.codSettled ? 'COD SETTLED' : row.rec.codCollected ? 'COD COLLECTED' : 'COLLECT COD'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-[#047857]">PREPAID</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={row.rec.riderId || ''}
                          onChange={(e) => assignRider(row.ord.id, row.isCod ? row.ord.total : 0, e.target.value)}
                          className="h-8 px-2 rounded border border-[#DCE3DF] bg-white text-xs"
                        >
                          <option value="">Assign rider...</option>
                          {riders
                            .filter((r) => r.active)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} ({r.kind === 'in_house' ? 'In-house' : r.kind})
                              </option>
                            ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${meta.style}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {rider && (
                            <a
                              href={waUrl(
                                rider.phone,
                                `Delivery Dispatch — ${settings.restaurantName}\nOrder #${row.ord.orderNumber}\nCustomer: ${row.ord.customerName || 'Guest'} (${row.ord.customerPhone || 'N/A'})\nAddress: ${row.ord.deliveryAddress || 'Confirm on call'}\nCOD to collect: ${row.rec.codAmount > 0 ? formatMoney(row.rec.codAmount) : 'PREPAID'}`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              title="WhatsApp Rider Dispatch"
                              className="p-1.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#047857] hover:text-white"
                            >
                              <Bike className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {row.ord.customerPhone && (
                            <a
                              href={waUrl(
                                row.ord.customerPhone,
                                `Namaste ${row.ord.customerName || 'Guest'}! Your ${settings.restaurantName} order #${row.ord.orderNumber} is ${meta.label}${rider ? ` with rider ${rider.name} (${rider.phone})` : ''}. ETA ~${row.rec.etaMins || 30} mins.`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              title="WhatsApp Customer ETA"
                              className="p-1.5 rounded border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {row.rec.status === 'assigned' && (
                            <button
                              onClick={() => void advanceDispatch(row, 'picked_up')}
                              className="px-2 py-1 rounded bg-[#B45309] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Clock className="w-3 h-3" />Picked
                            </button>
                          )}
                          {row.rec.status !== 'delivered' && (
                            <button
                              onClick={() => void advanceDispatch(row, 'delivered')}
                              className="px-2 py-1 rounded bg-[#047857] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PackageCheck className="w-3 h-3" />Deliver
                            </button>
                          )}
                          {row.rec.codAmount > 0 && !row.rec.codCollected && (
                            <button
                              onClick={() => {
                                patchDispatch(row.ord.id, row.ord.total, { codCollected: true });
                                notify(`COD collected for #${row.ord.orderNumber}`);
                              }}
                              className="px-2 py-1 rounded border border-[#047857] text-[#047857] text-[11px] font-semibold cursor-pointer"
                            >
                              Got Cash
                            </button>
                          )}
                          {row.rec.codAmount > 0 && row.rec.codCollected && !row.rec.codSettled && (
                            <button
                              onClick={() => {
                                patchDispatch(row.ord.id, row.ord.total, { codSettled: true });
                                notify(`COD settled to drawer for #${row.ord.orderNumber}`);
                              }}
                              className="px-2 py-1 rounded bg-[#065F46] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />Settle
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* COD Reconciliation */}
      {tab === 'cod' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#EFF4F1] text-[#4B5B54]">
              <tr>
                <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Rider</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">COD Orders</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Total COD</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Collected by Rider</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Settled to Drawer</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Balance Pending</th>
              </tr>
            </thead>
            <tbody>
              {codByRider.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#6D7D76]">
                    No Cash-on-Delivery orders pending reconciliation.
                  </td>
                </tr>
              ) : (
                codByRider.map(([id, agg]) => (
                  <tr key={id} className="border-b last:border-b-0 border-[#DCE3DF]">
                    <td className="px-4 py-3 font-semibold text-[#121A16]">{agg.name}</td>
                    <td className="px-4 py-3 text-right font-mono">{agg.count}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatMoney(agg.totalCod)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#B45309]">{formatMoney(agg.collected)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#047857]">{formatMoney(agg.settled)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#B91C1C]">
                      {formatMoney(agg.totalCod - agg.settled)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Riders Directory */}
      {tab === 'riders' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {riders.map((r) => (
            <div key={r.id} className="bg-white border border-[#DCE3DF] rounded-xl p-4 flex items-start justify-between gap-3">
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-sm text-[#121A16]">{r.name}</span>
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#EFF4F1] text-[#4B5B54]">
                    {r.kind.replace('_', ' ')}
                  </span>
                </div>
                <p className="font-mono text-[#4B5B54]">{r.phone}</p>
                <p className="text-[#6D7D76]">{r.vehicleNo}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    const updated = { ...r, active: !r.active };
                    setRiders((prev) => prev.map((x) => (x.id === r.id ? updated : x)));
                    void persistRiderCloud(updated);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                    r.active ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#F3F4F6] text-[#6D7D76]'
                  }`}
                >
                  {r.active ? 'ON DUTY' : 'OFF'}
                </button>
                <button
                  onClick={() => {
                    setRiders((prev) => prev.filter((x) => x.id !== r.id));
                    if (isStaffAuthorized) {
                      void deleteDoc(doc(db, 'deliveryRiders', r.id)).catch(() => {});
                    }
                  }}
                  className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                  title="Remove rider"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Rider Modal */}
      {riderModal && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121A16]">Add Delivery Rider</h3>
              <button onClick={() => setRiderModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddRider} className="p-5 space-y-3 text-xs">
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Rider full name"
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
              />
              <input
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone / WhatsApp (98XXXXXXXX)"
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono"
              />
              <input
                value={newVehicle}
                onChange={(e) => setNewVehicle(e.target.value)}
                placeholder="Bike number (e.g., Ba 92 Pa 4412)"
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
              />
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as RiderKind)}
                className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white"
              >
                <option value="in_house">In-House Rider</option>
                <option value="pathao">Pathao Food Partner</option>
                <option value="foodmandu">Foodmandu Fleet</option>
              </select>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#065F46] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Save Rider
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
