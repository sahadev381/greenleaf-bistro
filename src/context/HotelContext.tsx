import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  db,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  sanitizeId,
  serverTimestamp,
  setDoc,
  toDateValue,
  updateDoc,
  writeBatch,
} from '../firebase';
import { useRestaurant } from './RestaurantContext';
import {
  DEFAULT_FX_RATES,
  STARTER_BANQUET_BOOKINGS,
  STARTER_FOLIO_ITEMS,
  STARTER_GUEST_KYC,
  STARTER_HOTEL_ROOMS,
  STARTER_RESERVATIONS,
  STARTER_ROOM_TYPES,
} from '../data/starterHotel';
import {
  addDaysIso,
  calcNights,
  computeHotelKpis,
  computeMealPlanForecast,
  hasDateOverlap,
  todayIsoAd,
} from '../utils/hotel';
import { adToBs, buildFiscalInvoiceNo, getBsFiscalYear } from '../utils/nepal';
import type {
  BanquetBooking,
  FolioBucket,
  FolioCategory,
  FolioItem,
  FxRate,
  GuestKycRecord,
  HotelReservation,
  HotelRoom,
  HousekeepingLog,
  LostFoundItem,
  NightAuditRecord,
  PaymentMethod,
  PublicRoomType,
  RoomBookingRequest,
  RoomStatus,
  RoomType,
} from '../types';

export interface SubmitPublicBookingInput {
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  roomTypeId: string;
  roomTypeName: string;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  mealPlan: HotelReservation['mealPlan'];
  estimatedTotalNpr: number;
  advancePaymentMethod?: 'fonepay' | 'esewa';
  advancePaymentRef?: string;
  advanceAmount?: number;
  notes?: string;
}

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export interface CreateReservationInput {
  roomId: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  guestPan?: string;
  nationality: string;
  isForeign: boolean;
  source: HotelReservation['source'];
  externalRef?: string;
  commissionPct: number;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  extraBeds: number;
  mealPlan: HotelReservation['mealPlan'];
  nightlyRateNpr: number;
  advancePaid: number;
  advanceMethod?: PaymentMethod;
  groupName?: string;
  agencyCustomerId?: string;
  currency: HotelReservation['currency'];
  exchangeRate: number;
  notes?: string;
  immediateCheckIn?: boolean;
}

export interface PostFolioInput {
  reservationId: string;
  roomNumber: string;
  folioBucket: FolioBucket;
  category: FolioCategory;
  description: string;
  qty: number;
  unitPrice: number;
  isCredit?: boolean; // true for deposits, payments, discounts
  posOrderId?: string;
  paymentMethod?: PaymentMethod;
  nightAuditDate?: string;
}

interface HotelContextValue {
  roomTypes: RoomType[];
  rooms: HotelRoom[];
  reservations: HotelReservation[];
  kycRecords: GuestKycRecord[];
  folioItems: FolioItem[];
  housekeepingLogs: HousekeepingLog[];
  lostFound: LostFoundItem[];
  nightAudits: NightAuditRecord[];
  banquets: BanquetBooking[];
  fxRates: FxRate[];
  publicRoomTypes: PublicRoomType[];
  roomBookingRequests: RoomBookingRequest[];
  businessDate: string;
  usingStarterHotel: boolean;
  kpis: ReturnType<typeof computeHotelKpis>;
  activeCheckedInReservations: HotelReservation[];

  saveRoomType: (rt: Omit<RoomType, 'id'> & { id?: string }) => Promise<void>;
  deleteRoomType: (id: string) => Promise<void>;
  saveRoom: (room: Omit<HotelRoom, 'id'> & { id?: string }) => Promise<void>;
  deleteRoom: (id: string) => Promise<void>;
  updateRoomStatus: (roomId: string, status: RoomStatus, note?: string) => Promise<void>;
  assignHousekeeper: (roomId: string, staffName: string) => Promise<void>;

  createReservation: (input: CreateReservationInput) => Promise<HotelReservation | null>;
  checkInGuest: (
    reservation: HotelReservation,
    kyc: Omit<GuestKycRecord, 'id' | 'reservationId' | 'roomNumber' | 'checkInDate' | 'checkOutDate' | 'createdAt'>
  ) => Promise<void>;
  moveRoom: (reservation: HotelReservation, targetRoom: HotelRoom) => Promise<boolean>;
  cancelReservation: (reservation: HotelReservation, markNoShow?: boolean) => Promise<void>;
  checkOutGuest: (params: {
    reservation: HotelReservation;
    method: PaymentMethod;
    settlementAmount: number;
    currency?: HotelReservation['currency'];
    fxRate?: number;
    agencyCustomerId?: string;
    guestPan?: string;
  }) => Promise<string>;

  postFolioItem: (input: PostFolioInput) => Promise<void>;
  switchFolioBucket: (item: FolioItem, nextBucket: FolioBucket) => Promise<void>;
  voidFolioItem: (item: FolioItem, reason: string) => Promise<void>;

  saveLostFound: (item: Omit<LostFoundItem, 'id' | 'createdAt'>) => Promise<void>;
  updateLostFoundStatus: (id: string, status: LostFoundItem['status'], claimedBy?: string) => Promise<void>;

  runNightAudit: (notes?: string) => Promise<NightAuditRecord | null>;
  saveBanquetBooking: (b: Omit<BanquetBooking, 'id' | 'createdAt' | 'bookingNo'> & { id?: string; bookingNo?: string }) => Promise<void>;
  deleteBanquetBooking: (id: string) => Promise<void>;
  saveFxRate: (rate: FxRate) => Promise<void>;
  submitPublicRoomBooking: (input: SubmitPublicBookingInput) => Promise<RoomBookingRequest>;
  confirmBookingRequest: (req: RoomBookingRequest, preferredRoomId?: string) => Promise<HotelReservation | null>;
  declineBookingRequest: (reqId: string) => Promise<void>;
  syncStarterHotelData: () => Promise<void>;
}

const HotelContext = createContext<HotelContextValue | null>(null);

export function HotelProvider({ children }: { children: React.ReactNode }) {
  const { user, isStaffAuthorized, settings, orders, saveSettings, notify, logAuditEvent } = useRestaurant();

  const [cloudRoomTypes, setCloudRoomTypes] = useState<RoomType[]>([]);
  const [cloudRooms, setCloudRooms] = useState<HotelRoom[]>([]);
  const [cloudReservations, setCloudReservations] = useState<HotelReservation[]>([]);
  const [cloudKyc, setCloudKyc] = useState<GuestKycRecord[]>([]);
  const [cloudFolio, setCloudFolio] = useState<FolioItem[]>([]);
  const [cloudHkLogs, setCloudHkLogs] = useState<HousekeepingLog[]>([]);
  const [cloudLostFound, setCloudLostFound] = useState<LostFoundItem[]>([]);
  const [cloudAudits, setCloudAudits] = useState<NightAuditRecord[]>([]);
  const [cloudBanquets, setCloudBanquets] = useState<BanquetBooking[]>([]);
  const [cloudFx, setCloudFx] = useState<FxRate[]>([]);
  const [cloudPublicRooms, setCloudPublicRooms] = useState<PublicRoomType[]>([]);
  const [cloudBookingReqs, setCloudBookingReqs] = useState<RoomBookingRequest[]>([]);

  const [localRoomTypes, setLocalRoomTypes] = useState<RoomType[]>(STARTER_ROOM_TYPES);
  const [localRooms, setLocalRooms] = useState<HotelRoom[]>(STARTER_HOTEL_ROOMS);
  const [localReservations, setLocalReservations] = useState<HotelReservation[]>(STARTER_RESERVATIONS);
  const [localKyc, setLocalKyc] = useState<GuestKycRecord[]>(STARTER_GUEST_KYC);
  const [localFolio, setLocalFolio] = useState<FolioItem[]>(STARTER_FOLIO_ITEMS);
  const [localHkLogs, setLocalHkLogs] = useState<HousekeepingLog[]>([]);
  const [localLostFound, setLocalLostFound] = useState<LostFoundItem[]>([]);
  const [localAudits, setLocalAudits] = useState<NightAuditRecord[]>([]);
  const [localBanquets, setLocalBanquets] = useState<BanquetBooking[]>(STARTER_BANQUET_BOOKINGS);
  const [localFx, setLocalFx] = useState<FxRate[]>(DEFAULT_FX_RATES);
  const [localBookingReqs, setLocalBookingReqs] = useState<RoomBookingRequest[]>([]);

  // Public PII-free room catalog listener (works for unauthenticated guests on Storefront)
  useEffect(() => {
    const unsubPub = onSnapshot(
      query(collection(db, 'publicRooms'), limit(50)),
      (snap) => {
        setCloudPublicRooms(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              code: String(x.code ?? ''),
              name: String(x.name ?? ''),
              nameNp: x.nameNp ? String(x.nameNp) : undefined,
              baseRateNpr: Number(x.baseRateNpr ?? 0),
              extraBedRate: Number(x.extraBedRate ?? 0),
              maxAdults: Number(x.maxAdults ?? 2),
              maxChildren: Number(x.maxChildren ?? 1),
              cpAddon: Number(x.cpAddon ?? 0),
              mapAddon: Number(x.mapAddon ?? 0),
              apAddon: Number(x.apAddon ?? 0),
              amenities: String(x.amenities ?? ''),
              totalUnits: Number(x.totalUnits ?? 0),
              availableNow: Number(x.availableNow ?? x.totalUnits ?? 0),
              updatedAt: x.updatedAt ? toDateValue(x.updatedAt) : null,
            };
          })
        );
      },
      () => undefined
    );
    return () => unsubPub();
  }, []);

  useEffect(() => {
    if (!isStaffAuthorized) return;

    const unsubRT = onSnapshot(
      query(collection(db, 'roomTypes'), limit(50)),
      (snap) => {
        setCloudRoomTypes(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              code: String(x.code ?? ''),
              name: String(x.name ?? ''),
              nameNp: x.nameNp ? String(x.nameNp) : undefined,
              baseRateNpr: Number(x.baseRateNpr ?? 0),
              extraBedRate: Number(x.extraBedRate ?? 0),
              maxAdults: Number(x.maxAdults ?? 2),
              maxChildren: Number(x.maxChildren ?? 1),
              cpAddon: Number(x.cpAddon ?? 0),
              mapAddon: Number(x.mapAddon ?? 0),
              apAddon: Number(x.apAddon ?? 0),
              amenities: String(x.amenities ?? ''),
              updatedAt: x.updatedAt ? toDateValue(x.updatedAt) : null,
            };
          })
        );
      },
      () => undefined
    );

    const unsubRooms = onSnapshot(
      query(collection(db, 'rooms'), limit(200)),
      (snap) => {
        const list: HotelRoom[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            roomNumber: String(x.roomNumber ?? ''),
            floor: Number(x.floor ?? 1),
            wing: String(x.wing ?? 'Main'),
            roomTypeId: String(x.roomTypeId ?? ''),
            status: (x.status || 'clean') as RoomStatus,
            activeReservationId: x.activeReservationId ? String(x.activeReservationId) : undefined,
            assignedStaffName: x.assignedStaffName ? String(x.assignedStaffName) : undefined,
            maintenanceNote: x.maintenanceNote ? String(x.maintenanceNote) : undefined,
            updatedAt: x.updatedAt ? toDateValue(x.updatedAt) : null,
          };
        });
        list.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));
        setCloudRooms(list);
      },
      () => undefined
    );

    const unsubRes = onSnapshot(
      query(collection(db, 'hotelReservations'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setCloudReservations(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              reservationNo: String(x.reservationNo ?? ''),
              roomId: String(x.roomId ?? ''),
              roomNumber: String(x.roomNumber ?? ''),
              roomTypeId: String(x.roomTypeId ?? ''),
              guestName: String(x.guestName ?? ''),
              guestPhone: String(x.guestPhone ?? ''),
              guestEmail: x.guestEmail ? String(x.guestEmail) : undefined,
              guestPan: x.guestPan ? String(x.guestPan) : undefined,
              nationality: String(x.nationality ?? 'Nepali'),
              isForeign: Boolean(x.isForeign ?? false),
              source: (x.source || 'direct') as HotelReservation['source'],
              externalRef: x.externalRef ? String(x.externalRef) : undefined,
              commissionPct: Number(x.commissionPct ?? 0),
              checkInDate: String(x.checkInDate ?? todayIsoAd()),
              checkOutDate: String(x.checkOutDate ?? addDaysIso(todayIsoAd(), 1)),
              checkInBs: x.checkInBs ? String(x.checkInBs) : undefined,
              checkOutBs: x.checkOutBs ? String(x.checkOutBs) : undefined,
              nights: Number(x.nights ?? 1),
              adults: Number(x.adults ?? 1),
              children: Number(x.children ?? 0),
              extraBeds: Number(x.extraBeds ?? 0),
              mealPlan: (x.mealPlan || 'EP') as HotelReservation['mealPlan'],
              nightlyRateNpr: Number(x.nightlyRateNpr ?? 0),
              advancePaid: Number(x.advancePaid ?? 0),
              status: (x.status || 'confirmed') as HotelReservation['status'],
              groupName: x.groupName ? String(x.groupName) : undefined,
              agencyCustomerId: x.agencyCustomerId ? String(x.agencyCustomerId) : undefined,
              currency: (x.currency || 'NPR') as HotelReservation['currency'],
              exchangeRate: Number(x.exchangeRate ?? 1),
              notes: x.notes ? String(x.notes) : undefined,
              invoiceNo: x.invoiceNo ? String(x.invoiceNo) : undefined,
              checkedInAt: x.checkedInAt ? toDateValue(x.checkedInAt) : null,
              checkedOutAt: x.checkedOutAt ? toDateValue(x.checkedOutAt) : null,
              createdAt: toDateValue(x.createdAt),
              updatedAt: toDateValue(x.updatedAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubKyc = onSnapshot(
      query(collection(db, 'guestKyc'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setCloudKyc(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              reservationId: String(x.reservationId ?? ''),
              roomNumber: String(x.roomNumber ?? ''),
              fullName: String(x.fullName ?? ''),
              phone: String(x.phone ?? ''),
              nationality: String(x.nationality ?? 'Nepali'),
              isForeign: Boolean(x.isForeign ?? false),
              idType: (x.idType || 'Citizenship') as GuestKycRecord['idType'],
              idNumber: String(x.idNumber ?? ''),
              visaNumber: x.visaNumber ? String(x.visaNumber) : undefined,
              visaExpiry: x.visaExpiry ? String(x.visaExpiry) : undefined,
              entryPort: x.entryPort ? String(x.entryPort) : undefined,
              comingFrom: x.comingFrom ? String(x.comingFrom) : undefined,
              goingTo: x.goingTo ? String(x.goingTo) : undefined,
              purpose: (x.purpose || 'Tourism') as GuestKycRecord['purpose'],
              vehicleNo: x.vehicleNo ? String(x.vehicleNo) : undefined,
              checkInDate: String(x.checkInDate ?? ''),
              checkInBs: x.checkInBs ? String(x.checkInBs) : undefined,
              checkOutDate: String(x.checkOutDate ?? ''),
              createdAt: toDateValue(x.createdAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubFolio = onSnapshot(
      query(collection(db, 'guestFolioItems'), orderBy('createdAt', 'desc'), limit(400)),
      (snap) => {
        setCloudFolio(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              reservationId: String(x.reservationId ?? ''),
              roomNumber: String(x.roomNumber ?? ''),
              folioBucket: (x.folioBucket || 'guest_extras') as FolioBucket,
              category: (x.category || 'misc') as FolioCategory,
              description: String(x.description ?? ''),
              qty: Number(x.qty ?? 1),
              unitPrice: Number(x.unitPrice ?? 0),
              amountNpr: Number(x.amountNpr ?? 0),
              posOrderId: x.posOrderId ? String(x.posOrderId) : undefined,
              paymentMethod: x.paymentMethod as PaymentMethod | undefined,
              nightAuditDate: x.nightAuditDate ? String(x.nightAuditDate) : undefined,
              postedBy: String(x.postedBy ?? ''),
              voided: Boolean(x.voided ?? false),
              voidReason: x.voidReason ? String(x.voidReason) : undefined,
              bsDate: String(x.bsDate ?? ''),
              adDate: String(x.adDate ?? ''),
              createdAt: toDateValue(x.createdAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubHk = onSnapshot(
      query(collection(db, 'housekeepingLogs'), orderBy('createdAt', 'desc'), limit(120)),
      (snap) => {
        setCloudHkLogs(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              roomId: String(x.roomId ?? ''),
              roomNumber: String(x.roomNumber ?? ''),
              previousStatus: (x.previousStatus || 'dirty') as RoomStatus,
              newStatus: (x.newStatus || 'clean') as RoomStatus,
              staffName: String(x.staffName ?? ''),
              note: x.note ? String(x.note) : undefined,
              createdAt: toDateValue(x.createdAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubLf = onSnapshot(
      query(collection(db, 'lostFound'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setCloudLostFound(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              roomNumber: String(x.roomNumber ?? ''),
              itemDescription: String(x.itemDescription ?? ''),
              foundBy: String(x.foundBy ?? ''),
              status: (x.status || 'stored') as LostFoundItem['status'],
              claimedBy: x.claimedBy ? String(x.claimedBy) : undefined,
              foundDate: String(x.foundDate ?? ''),
              createdAt: toDateValue(x.createdAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubAudits = onSnapshot(
      query(collection(db, 'nightAudits'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setCloudAudits(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              businessDateAd: String(x.businessDateAd ?? ''),
              businessDateBs: String(x.businessDateBs ?? ''),
              fiscalYear: String(x.fiscalYear ?? ''),
              totalRooms: Number(x.totalRooms ?? 0),
              occupiedRooms: Number(x.occupiedRooms ?? 0),
              occupancyPct: Number(x.occupancyPct ?? 0),
              roomRevenue: Number(x.roomRevenue ?? 0),
              fbRevenue: Number(x.fbRevenue ?? 0),
              otherRevenue: Number(x.otherRevenue ?? 0),
              totalRevenue: Number(x.totalRevenue ?? 0),
              adr: Number(x.adr ?? 0),
              revpar: Number(x.revpar ?? 0),
              breakfastPax: Number(x.breakfastPax ?? 0),
              lunchPax: Number(x.lunchPax ?? 0),
              dinnerPax: Number(x.dinnerPax ?? 0),
              chargesPostedCount: Number(x.chargesPostedCount ?? 0),
              closedBy: String(x.closedBy ?? ''),
              notes: x.notes ? String(x.notes) : undefined,
              createdAt: toDateValue(x.createdAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubBanq = onSnapshot(
      query(collection(db, 'banquetBookings'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setCloudBanquets(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              bookingNo: String(x.bookingNo ?? ''),
              hallName: String(x.hallName ?? ''),
              eventTitle: String(x.eventTitle ?? ''),
              clientName: String(x.clientName ?? ''),
              clientPhone: String(x.clientPhone ?? ''),
              clientPan: x.clientPan ? String(x.clientPan) : undefined,
              eventDateAd: String(x.eventDateAd ?? ''),
              eventDateBs: String(x.eventDateBs ?? ''),
              slot: (x.slot || 'full_day') as BanquetBooking['slot'],
              pax: Number(x.pax ?? 0),
              plateRate: Number(x.plateRate ?? 0),
              hallHireFee: Number(x.hallHireFee ?? 0),
              avCharges: Number(x.avCharges ?? 0),
              advancePaid: Number(x.advancePaid ?? 0),
              totalAmount: Number(x.totalAmount ?? 0),
              status: (x.status || 'confirmed') as BanquetBooking['status'],
              notes: x.notes ? String(x.notes) : undefined,
              createdAt: toDateValue(x.createdAt),
            };
          })
        );
      },
      () => undefined
    );

    const unsubFx = onSnapshot(
      query(collection(db, 'fxRates'), limit(10)),
      (snap) => {
        if (snap.empty) return;
        setCloudFx(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              code: (x.code || d.id) as FxRate['code'],
              name: String(x.name ?? d.id),
              rateToNpr: Number(x.rateToNpr ?? 1),
              updatedAt: x.updatedAt ? toDateValue(x.updatedAt) : null,
            };
          })
        );
      },
      () => undefined
    );

    const unsubReqs = onSnapshot(
      query(collection(db, 'roomBookingRequests'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setCloudBookingReqs(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              guestName: String(x.guestName ?? ''),
              guestPhone: String(x.guestPhone ?? ''),
              guestEmail: x.guestEmail ? String(x.guestEmail) : undefined,
              roomTypeId: String(x.roomTypeId ?? ''),
              roomTypeName: String(x.roomTypeName ?? ''),
              checkInDate: String(x.checkInDate ?? ''),
              checkOutDate: String(x.checkOutDate ?? ''),
              nights: Number(x.nights ?? 1),
              adults: Number(x.adults ?? 2),
              children: Number(x.children ?? 0),
              mealPlan: (x.mealPlan || 'CP') as HotelReservation['mealPlan'],
              estimatedTotalNpr: Number(x.estimatedTotalNpr ?? 0),
              advancePaymentMethod:
                x.advancePaymentMethod === 'fonepay' || x.advancePaymentMethod === 'esewa'
                  ? x.advancePaymentMethod
                  : undefined,
              advancePaymentRef: x.advancePaymentRef ? String(x.advancePaymentRef) : undefined,
              advanceAmount: x.advanceAmount !== undefined ? Number(x.advanceAmount) : undefined,
              notes: x.notes ? String(x.notes) : undefined,
              status: (x.status || 'pending') as RoomBookingRequest['status'],
              assignedReservationId: x.assignedReservationId ? String(x.assignedReservationId) : undefined,
              createdAt: x.createdAt ? toDateValue(x.createdAt) : new Date(),
            };
          })
        );
      },
      () => undefined
    );

    return () => {
      unsubRT();
      unsubRooms();
      unsubRes();
      unsubKyc();
      unsubFolio();
      unsubHk();
      unsubLf();
      unsubAudits();
      unsubBanq();
      unsubFx();
      unsubReqs();
    };
  }, [isStaffAuthorized]);

  const usingStarterHotel = !isStaffAuthorized || cloudRooms.length === 0;
  const roomTypes = usingStarterHotel ? localRoomTypes : cloudRoomTypes.length ? cloudRoomTypes : localRoomTypes;
  const rooms = usingStarterHotel ? localRooms : cloudRooms;
  const reservations = usingStarterHotel ? localReservations : cloudReservations;
  const kycRecords = usingStarterHotel ? localKyc : cloudKyc;
  const folioItems = usingStarterHotel ? localFolio : cloudFolio;
  const housekeepingLogs = usingStarterHotel ? localHkLogs : cloudHkLogs;
  const lostFound = usingStarterHotel ? localLostFound : cloudLostFound;
  const nightAudits = usingStarterHotel ? localAudits : cloudAudits;
  const banquets = usingStarterHotel ? localBanquets : cloudBanquets;
  const fxRates = cloudFx.length > 0 ? cloudFx : localFx;
  const roomBookingRequests = isStaffAuthorized
    ? (cloudBookingReqs.length > 0 ? cloudBookingReqs : localBookingReqs)
    : localBookingReqs;

  const publicRoomTypes = useMemo<PublicRoomType[]>(() => {
    if (cloudPublicRooms.length > 0 && !isStaffAuthorized) return cloudPublicRooms;
    return roomTypes.map((rt) => {
      const ofType = rooms.filter((r) => r.roomTypeId === rt.id);
      const avail = ofType.filter((r) => r.status !== 'occupied' && r.status !== 'ooo' && r.status !== 'oos').length;
      return {
        id: rt.id,
        code: rt.code,
        name: rt.name,
        nameNp: rt.nameNp,
        baseRateNpr: rt.baseRateNpr,
        extraBedRate: rt.extraBedRate,
        maxAdults: rt.maxAdults,
        maxChildren: rt.maxChildren,
        cpAddon: rt.cpAddon,
        mapAddon: rt.mapAddon,
        apAddon: rt.apAddon,
        amenities: rt.amenities,
        totalUnits: ofType.length,
        availableNow: avail,
        updatedAt: rt.updatedAt || null,
      };
    });
  }, [cloudPublicRooms, isStaffAuthorized, roomTypes, rooms]);

  const businessDate = settings.hotelBusinessDate || todayIsoAd();
  const actorName = user?.displayName || user?.email || 'Staff';

  const kpis = useMemo(
    () => computeHotelKpis({ rooms, reservations, folioItems, businessDate }),
    [rooms, reservations, folioItems, businessDate]
  );

  const activeCheckedInReservations = useMemo(
    () => reservations.filter((r) => r.status === 'checked_in'),
    [reservations]
  );

  const saveRoomType = useCallback(
    async (rt: Omit<RoomType, 'id'> & { id?: string }) => {
      const id = sanitizeId(rt.id || `RT_${rt.code.toUpperCase()}`);
      const next: RoomType = { ...rt, id, code: rt.code.toUpperCase(), updatedAt: new Date() };
      setLocalRoomTypes((prev) => (prev.some((x) => x.id === id) ? prev.map((x) => (x.id === id ? next : x)) : [...prev, next]));
      if (isStaffAuthorized && !usingStarterHotel) {
        await setDoc(doc(db, 'roomTypes', id), {
          code: next.code,
          name: next.name.slice(0, 60),
          ...(next.nameNp ? { nameNp: next.nameNp.slice(0, 60) } : {}),
          baseRateNpr: Math.max(0, Number(next.baseRateNpr) || 0),
          extraBedRate: Math.max(0, Number(next.extraBedRate) || 0),
          maxAdults: Math.max(1, Number(next.maxAdults) || 2),
          maxChildren: Math.max(0, Number(next.maxChildren) || 0),
          cpAddon: Math.max(0, Number(next.cpAddon) || 0),
          mapAddon: Math.max(0, Number(next.mapAddon) || 0),
          apAddon: Math.max(0, Number(next.apAddon) || 0),
          amenities: (next.amenities || '').slice(0, 240),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Saved room type ${next.name}.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const deleteRoomType = useCallback(
    async (id: string) => {
      setLocalRoomTypes((prev) => prev.filter((x) => x.id !== id));
      if (isStaffAuthorized && !usingStarterHotel) {
        await deleteDoc(doc(db, 'roomTypes', id)).catch(() => undefined);
      }
      notify('Room type removed.');
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const saveRoom = useCallback(
    async (room: Omit<HotelRoom, 'id'> & { id?: string }) => {
      const id = sanitizeId(room.id || `RM_${room.roomNumber}`);
      const next: HotelRoom = { ...room, id, updatedAt: new Date() };
      setLocalRooms((prev) =>
        (prev.some((x) => x.id === id) ? prev.map((x) => (x.id === id ? next : x)) : [...prev, next]).sort((a, b) =>
          a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true })
        )
      );
      if (isStaffAuthorized && !usingStarterHotel) {
        await setDoc(doc(db, 'rooms', id), {
          roomNumber: next.roomNumber,
          floor: Number(next.floor) || 1,
          wing: (next.wing || 'Main').slice(0, 32),
          roomTypeId: next.roomTypeId,
          status: next.status,
          ...(next.activeReservationId ? { activeReservationId: next.activeReservationId } : {}),
          ...(next.assignedStaffName ? { assignedStaffName: next.assignedStaffName.slice(0, 60) } : {}),
          ...(next.maintenanceNote ? { maintenanceNote: next.maintenanceNote.slice(0, 160) } : {}),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Room ${next.roomNumber} saved.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const deleteRoom = useCallback(
    async (id: string) => {
      setLocalRooms((prev) => prev.filter((x) => x.id !== id));
      if (isStaffAuthorized && !usingStarterHotel) {
        await deleteDoc(doc(db, 'rooms', id)).catch(() => undefined);
      }
      notify('Room deleted.');
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const updateRoomStatus = useCallback(
    async (roomId: string, status: RoomStatus, note?: string) => {
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      const logId = makeId('HKL');
      const logEntry: HousekeepingLog = {
        id: logId,
        roomId: room.id,
        roomNumber: room.roomNumber,
        previousStatus: room.status,
        newStatus: status,
        staffName: actorName,
        note,
        createdAt: new Date(),
      };
      setLocalRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, status, maintenanceNote: note !== undefined ? note : r.maintenanceNote } : r))
      );
      setLocalHkLogs((prev) => [logEntry, ...prev]);

      if (isStaffAuthorized && !usingStarterHotel) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'rooms', roomId), {
          status,
          ...(note !== undefined ? { maintenanceNote: note.slice(0, 160) } : {}),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'housekeepingLogs', logId), {
          roomId: room.id,
          roomNumber: room.roomNumber,
          previousStatus: room.status,
          newStatus: status,
          staffName: actorName.slice(0, 80),
          ...(note ? { note: note.slice(0, 200) } : {}),
          createdAt: serverTimestamp(),
        });
        await batch.commit().catch(() => undefined);
      }
      notify(`Room ${room.roomNumber} marked ${status.toUpperCase()}.`);
    },
    [rooms, actorName, isStaffAuthorized, usingStarterHotel, notify]
  );

  const assignHousekeeper = useCallback(
    async (roomId: string, staffName: string) => {
      setLocalRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, assignedStaffName: staffName } : r)));
      if (isStaffAuthorized && !usingStarterHotel) {
        await updateDoc(doc(db, 'rooms', roomId), {
          assignedStaffName: staffName.slice(0, 60),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Assigned ${staffName || 'unassigned'}.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const postFolioItem = useCallback(
    async (input: PostFolioInput) => {
      const now = new Date();
      const bsDate = adToBs(now).iso;
      const adDate = businessDate;
      const id = makeId('FOL');
      const raw = Math.abs(Number(input.qty) * Number(input.unitPrice));
      const amountNpr = Number((input.isCredit ? -raw : raw).toFixed(2));
      const entry: FolioItem = {
        id,
        reservationId: input.reservationId,
        roomNumber: input.roomNumber,
        folioBucket: input.folioBucket,
        category: input.category,
        description: input.description.trim().slice(0, 140),
        qty: Math.max(1, Number(input.qty) || 1),
        unitPrice: Number(input.unitPrice) || 0,
        amountNpr,
        posOrderId: input.posOrderId,
        paymentMethod: input.paymentMethod,
        nightAuditDate: input.nightAuditDate,
        postedBy: actorName,
        voided: false,
        bsDate,
        adDate,
        createdAt: now,
      };
      setLocalFolio((prev) => [entry, ...prev]);

      if (isStaffAuthorized && !usingStarterHotel) {
        await setDoc(doc(db, 'guestFolioItems', id), {
          reservationId: entry.reservationId,
          roomNumber: entry.roomNumber,
          folioBucket: entry.folioBucket,
          category: entry.category,
          description: entry.description,
          qty: entry.qty,
          unitPrice: entry.unitPrice,
          amountNpr: entry.amountNpr,
          ...(entry.posOrderId ? { posOrderId: entry.posOrderId } : {}),
          ...(entry.paymentMethod ? { paymentMethod: entry.paymentMethod } : {}),
          ...(entry.nightAuditDate ? { nightAuditDate: entry.nightAuditDate } : {}),
          postedBy: entry.postedBy.slice(0, 80),
          voided: false,
          bsDate: entry.bsDate,
          adDate: entry.adDate,
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Posted ${entry.description} to Room ${entry.roomNumber}.`);
    },
    [actorName, businessDate, isStaffAuthorized, usingStarterHotel, notify]
  );

  const switchFolioBucket = useCallback(
    async (item: FolioItem, nextBucket: FolioBucket) => {
      setLocalFolio((prev) => prev.map((f) => (f.id === item.id ? { ...f, folioBucket: nextBucket } : f)));
      if (isStaffAuthorized && !usingStarterHotel) {
        await updateDoc(doc(db, 'guestFolioItems', item.id), { folioBucket: nextBucket }).catch(() => undefined);
      }
      notify(`Moved to ${nextBucket === 'master_agency' ? 'Master Agency Folio' : 'Guest Extras Folio'}.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const voidFolioItem = useCallback(
    async (item: FolioItem, reason: string) => {
      setLocalFolio((prev) => prev.map((f) => (f.id === item.id ? { ...f, voided: true, voidReason: reason } : f)));
      if (isStaffAuthorized && !usingStarterHotel) {
        await updateDoc(doc(db, 'guestFolioItems', item.id), {
          voided: true,
          voidReason: reason.slice(0, 120),
        }).catch(() => undefined);
      }
      void logAuditEvent('void_folio_item', `Voided Room ${item.roomNumber} item "${item.description}" — ${reason}`);
      notify(`Voided "${item.description}".`, 'amber');
    },
    [isStaffAuthorized, usingStarterHotel, logAuditEvent, notify]
  );

  const createReservation = useCallback(
    async (input: CreateReservationInput): Promise<HotelReservation | null> => {
      const room = rooms.find((r) => r.id === input.roomId);
      if (!room) {
        notify('Please select a room.', 'amber');
        return null;
      }
      if (room.status === 'ooo') {
        notify(`Room ${room.roomNumber} is Out of Order (maintenance).`, 'crimson');
        return null;
      }
      if (input.checkOutDate <= input.checkInDate) {
        notify('Check-out date must be after check-in date.', 'amber');
        return null;
      }
      const conflict = reservations.find(
        (r) =>
          r.roomId === room.id &&
          (r.status === 'confirmed' || r.status === 'checked_in') &&
          hasDateOverlap(input.checkInDate, input.checkOutDate, r.checkInDate, r.checkOutDate)
      );
      if (conflict) {
        notify(
          `Double-booking blocked: Room ${room.roomNumber} already booked by ${conflict.guestName} (${conflict.checkInDate} → ${conflict.checkOutDate}).`,
          'crimson'
        );
        return null;
      }

      const now = new Date();
      const id = makeId('RES');
      const resNo = `HRES-${1001 + reservations.length + Math.floor(Math.random() * 20)}`;
      const nights = calcNights(input.checkInDate, input.checkOutDate);
      const nextStatus = input.immediateCheckIn ? 'checked_in' : 'confirmed';

      const newRes: HotelReservation = {
        id,
        reservationNo: resNo,
        roomId: room.id,
        roomNumber: room.roomNumber,
        roomTypeId: room.roomTypeId,
        guestName: input.guestName.trim(),
        guestPhone: input.guestPhone.trim(),
        guestEmail: input.guestEmail?.trim() || undefined,
        guestPan: input.guestPan?.trim() || undefined,
        nationality: input.nationality.trim() || 'Nepali',
        isForeign: input.isForeign,
        source: input.source,
        externalRef: input.externalRef?.trim() || undefined,
        commissionPct: Math.max(0, Math.min(50, Number(input.commissionPct) || 0)),
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        checkInBs: adToBs(new Date(`${input.checkInDate}T00:00:00Z`)).iso,
        checkOutBs: adToBs(new Date(`${input.checkOutDate}T00:00:00Z`)).iso,
        nights,
        adults: Math.max(1, Number(input.adults) || 1),
        children: Math.max(0, Number(input.children) || 0),
        extraBeds: Math.max(0, Number(input.extraBeds) || 0),
        mealPlan: input.mealPlan,
        nightlyRateNpr: Math.max(0, Number(input.nightlyRateNpr) || 0),
        advancePaid: Math.max(0, Number(input.advancePaid) || 0),
        status: nextStatus,
        groupName: input.groupName?.trim() || undefined,
        agencyCustomerId: input.agencyCustomerId || undefined,
        currency: input.currency,
        exchangeRate: Number(input.exchangeRate) || 1,
        notes: input.notes?.trim() || undefined,
        checkedInAt: input.immediateCheckIn ? now : null,
        createdAt: now,
        updatedAt: now,
      };

      setLocalReservations((prev) => [newRes, ...prev]);
      if (input.immediateCheckIn) {
        setLocalRooms((prev) =>
          prev.map((r) => (r.id === room.id ? { ...r, status: 'occupied', activeReservationId: id } : r))
        );
      }

      if (isStaffAuthorized && !usingStarterHotel) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'hotelReservations', id), {
          reservationNo: newRes.reservationNo,
          roomId: newRes.roomId,
          roomNumber: newRes.roomNumber,
          roomTypeId: newRes.roomTypeId,
          guestName: newRes.guestName.slice(0, 80),
          guestPhone: newRes.guestPhone.slice(0, 32),
          ...(newRes.guestEmail ? { guestEmail: newRes.guestEmail.slice(0, 120) } : {}),
          ...(newRes.guestPan ? { guestPan: newRes.guestPan.slice(0, 20) } : {}),
          nationality: newRes.nationality.slice(0, 40),
          isForeign: newRes.isForeign,
          source: newRes.source,
          ...(newRes.externalRef ? { externalRef: newRes.externalRef.slice(0, 40) } : {}),
          commissionPct: newRes.commissionPct,
          checkInDate: newRes.checkInDate,
          checkOutDate: newRes.checkOutDate,
          checkInBs: newRes.checkInBs,
          checkOutBs: newRes.checkOutBs,
          nights: newRes.nights,
          adults: newRes.adults,
          children: newRes.children,
          extraBeds: newRes.extraBeds,
          mealPlan: newRes.mealPlan,
          nightlyRateNpr: newRes.nightlyRateNpr,
          advancePaid: newRes.advancePaid,
          status: newRes.status,
          ...(newRes.groupName ? { groupName: newRes.groupName.slice(0, 80) } : {}),
          ...(newRes.agencyCustomerId ? { agencyCustomerId: newRes.agencyCustomerId } : {}),
          currency: newRes.currency,
          exchangeRate: newRes.exchangeRate,
          ...(newRes.notes ? { notes: newRes.notes.slice(0, 240) } : {}),
          ...(newRes.checkedInAt ? { checkedInAt: serverTimestamp() } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (input.immediateCheckIn) {
          batch.update(doc(db, 'rooms', room.id), {
            status: 'occupied',
            activeReservationId: id,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit().catch(() => undefined);
      }

      if (newRes.advancePaid > 0) {
        await postFolioItem({
          reservationId: id,
          roomNumber: room.roomNumber,
          folioBucket: newRes.groupName ? 'master_agency' : 'guest_extras',
          category: 'advance_deposit',
          description: `Advance Deposit / बैना (${(input.advanceMethod || 'fonepay').toUpperCase()})`,
          qty: 1,
          unitPrice: newRes.advancePaid,
          isCredit: true,
          paymentMethod: input.advanceMethod || 'fonepay',
        });
      }

      notify(
        input.immediateCheckIn
          ? `Checked in ${newRes.guestName} to Room ${newRes.roomNumber}.`
          : `Reservation ${newRes.reservationNo} confirmed for Room ${newRes.roomNumber}.`
      );
      return newRes;
    },
    [rooms, reservations, isStaffAuthorized, usingStarterHotel, postFolioItem, notify]
  );

  const checkInGuest = useCallback(
    async (
      reservation: HotelReservation,
      kyc: Omit<GuestKycRecord, 'id' | 'reservationId' | 'roomNumber' | 'checkInDate' | 'checkOutDate' | 'createdAt'>
    ) => {
      const now = new Date();
      const kycId = makeId('KYC');
      const kycRec: GuestKycRecord = {
        ...kyc,
        id: kycId,
        reservationId: reservation.id,
        roomNumber: reservation.roomNumber,
        checkInDate: reservation.checkInDate,
        checkInBs: reservation.checkInBs || adToBs(now).iso,
        checkOutDate: reservation.checkOutDate,
        createdAt: now,
      };
      setLocalKyc((prev) => [kycRec, ...prev]);
      setLocalReservations((prev) =>
        prev.map((r) => (r.id === reservation.id ? { ...r, status: 'checked_in', checkedInAt: now } : r))
      );
      setLocalRooms((prev) =>
        prev.map((r) =>
          r.id === reservation.roomId ? { ...r, status: 'occupied', activeReservationId: reservation.id } : r
        )
      );

      if (isStaffAuthorized && !usingStarterHotel) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'guestKyc', kycId), {
          reservationId: kycRec.reservationId,
          roomNumber: kycRec.roomNumber,
          fullName: kycRec.fullName.slice(0, 80),
          phone: kycRec.phone.slice(0, 32),
          nationality: kycRec.nationality.slice(0, 40),
          isForeign: kycRec.isForeign,
          idType: kycRec.idType,
          idNumber: kycRec.idNumber.slice(0, 40),
          ...(kycRec.visaNumber ? { visaNumber: kycRec.visaNumber.slice(0, 40) } : {}),
          ...(kycRec.visaExpiry ? { visaExpiry: kycRec.visaExpiry } : {}),
          ...(kycRec.entryPort ? { entryPort: kycRec.entryPort.slice(0, 60) } : {}),
          ...(kycRec.comingFrom ? { comingFrom: kycRec.comingFrom.slice(0, 60) } : {}),
          ...(kycRec.goingTo ? { goingTo: kycRec.goingTo.slice(0, 60) } : {}),
          purpose: kycRec.purpose,
          ...(kycRec.vehicleNo ? { vehicleNo: kycRec.vehicleNo.slice(0, 24) } : {}),
          checkInDate: kycRec.checkInDate,
          checkInBs: kycRec.checkInBs,
          checkOutDate: kycRec.checkOutDate,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'hotelReservations', reservation.id), {
          status: 'checked_in',
          checkedInAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'rooms', reservation.roomId), {
          status: 'occupied',
          activeReservationId: reservation.id,
          updatedAt: serverTimestamp(),
        });
        await batch.commit().catch(() => undefined);
      }

      notify(`KYC saved & ${reservation.guestName} checked into Room ${reservation.roomNumber}.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const moveRoom = useCallback(
    async (reservation: HotelReservation, targetRoom: HotelRoom): Promise<boolean> => {
      if (targetRoom.status === 'ooo' || targetRoom.status === 'occupied') {
        notify(`Room ${targetRoom.roomNumber} is not available for move.`, 'amber');
        return false;
      }
      const oldRoomId = reservation.roomId;
      setLocalReservations((prev) =>
        prev.map((r) =>
          r.id === reservation.id
            ? { ...r, roomId: targetRoom.id, roomNumber: targetRoom.roomNumber, roomTypeId: targetRoom.roomTypeId }
            : r
        )
      );
      setLocalRooms((prev) =>
        prev.map((r) => {
          if (r.id === oldRoomId) return { ...r, status: 'dirty', activeReservationId: undefined };
          if (r.id === targetRoom.id) return { ...r, status: 'occupied', activeReservationId: reservation.id };
          return r;
        })
      );

      if (isStaffAuthorized && !usingStarterHotel) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'hotelReservations', reservation.id), {
          roomId: targetRoom.id,
          roomNumber: targetRoom.roomNumber,
          roomTypeId: targetRoom.roomTypeId,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'rooms', oldRoomId), {
          status: 'dirty',
          activeReservationId: '',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'rooms', targetRoom.id), {
          status: 'occupied',
          activeReservationId: reservation.id,
          updatedAt: serverTimestamp(),
        });
        await batch.commit().catch(() => undefined);
      }
      notify(`Moved ${reservation.guestName} from Room ${reservation.roomNumber} → Room ${targetRoom.roomNumber}.`);
      return true;
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const cancelReservation = useCallback(
    async (reservation: HotelReservation, markNoShow = false) => {
      const nextStatus = markNoShow ? 'no_show' : 'cancelled';
      setLocalReservations((prev) =>
        prev.map((r) => (r.id === reservation.id ? { ...r, status: nextStatus } : r))
      );
      if (isStaffAuthorized && !usingStarterHotel) {
        await updateDoc(doc(db, 'hotelReservations', reservation.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`${reservation.reservationNo} marked ${nextStatus.replace('_', ' ')}.`, 'amber');
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const checkOutGuest = useCallback(
    async (params: {
      reservation: HotelReservation;
      method: PaymentMethod;
      settlementAmount: number;
      currency?: HotelReservation['currency'];
      fxRate?: number;
      guestPan?: string;
    }): Promise<string> => {
      const { reservation, method, settlementAmount, currency, fxRate, guestPan } = params;
      const now = new Date();
      const fiscalYear = settings.fiscalYear || getBsFiscalYear(now);
      const seq = reservations.filter((r) => r.invoiceNo).length + 1;
      const invoiceNo = buildFiscalInvoiceNo(`H${settings.invoicePrefix || 'INV-'}`, fiscalYear, seq);

      if (settlementAmount > 0) {
        const fxNote =
          currency && currency !== 'NPR' && fxRate
            ? ` (${currency} ${(settlementAmount / fxRate).toFixed(2)} @ ${fxRate})`
            : '';
        await postFolioItem({
          reservationId: reservation.id,
          roomNumber: reservation.roomNumber,
          folioBucket: 'guest_extras',
          category: 'payment',
          description: `Checkout Settlement (${method.toUpperCase()})${fxNote}`,
          qty: 1,
          unitPrice: settlementAmount,
          isCredit: true,
          paymentMethod: method,
        });
      }

      setLocalReservations((prev) =>
        prev.map((r) =>
          r.id === reservation.id
            ? { ...r, status: 'checked_out', invoiceNo, guestPan: guestPan || r.guestPan, checkedOutAt: now }
            : r
        )
      );
      setLocalRooms((prev) =>
        prev.map((r) => (r.id === reservation.roomId ? { ...r, status: 'dirty', activeReservationId: undefined } : r))
      );

      if (isStaffAuthorized && !usingStarterHotel) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'hotelReservations', reservation.id), {
          status: 'checked_out',
          invoiceNo,
          ...(guestPan ? { guestPan: guestPan.slice(0, 20) } : {}),
          checkedOutAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'rooms', reservation.roomId), {
          status: 'dirty',
          activeReservationId: '',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffAlerts', makeId('ALR')), {
          type: 'housekeeping_request',
          roomNumber: reservation.roomNumber,
          message: `Checkout complete — Room ${reservation.roomNumber} needs cleaning.`,
          read: false,
          createdAt: serverTimestamp(),
        });
        await batch.commit().catch(() => undefined);
      }
      notify(`Checked out Room ${reservation.roomNumber} · Invoice ${invoiceNo}. Housekeeping alerted!`);
      return invoiceNo;
    },
    [settings.fiscalYear, settings.invoicePrefix, reservations, isStaffAuthorized, usingStarterHotel, postFolioItem, notify]
  );

  const saveLostFound = useCallback(
    async (item: Omit<LostFoundItem, 'id' | 'createdAt'>) => {
      const id = makeId('LNF');
      const rec: LostFoundItem = { ...item, id, createdAt: new Date() };
      setLocalLostFound((prev) => [rec, ...prev]);
      if (isStaffAuthorized && !usingStarterHotel) {
        await setDoc(doc(db, 'lostFound', id), {
          roomNumber: rec.roomNumber,
          itemDescription: rec.itemDescription.slice(0, 160),
          foundBy: rec.foundBy.slice(0, 60),
          status: rec.status,
          foundDate: rec.foundDate,
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Logged Lost & Found item for Room ${rec.roomNumber}.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const updateLostFoundStatus = useCallback(
    async (id: string, status: LostFoundItem['status'], claimedBy?: string) => {
      setLocalLostFound((prev) => prev.map((x) => (x.id === id ? { ...x, status, claimedBy } : x)));
      if (isStaffAuthorized && !usingStarterHotel) {
        await updateDoc(doc(db, 'lostFound', id), {
          status,
          ...(claimedBy ? { claimedBy: claimedBy.slice(0, 80) } : {}),
        }).catch(() => undefined);
      }
      notify(`Lost & Found item marked ${status}.`);
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const runNightAudit = useCallback(
    async (notes?: string): Promise<NightAuditRecord | null> => {
      const alreadyDone = nightAudits.some((a) => a.businessDateAd === businessDate);
      if (alreadyDone) {
        notify(`Night Audit for ${businessDate} is already closed & locked.`, 'amber');
        return null;
      }
      const bsInfo = adToBs(new Date(`${businessDate}T00:00:00Z`));
      const fiscalYear = settings.fiscalYear || getBsFiscalYear(new Date(`${businessDate}T00:00:00Z`));
      let chargesPostedCount = 0;
      let roomRevenue = 0;

      for (const res of activeCheckedInReservations) {
        const alreadyPosted = folioItems.some(
          (f) =>
            !f.voided &&
            f.reservationId === res.id &&
            f.category === 'room_rent' &&
            f.nightAuditDate === businessDate
        );
        if (!alreadyPosted) {
          const rt = roomTypes.find((t) => t.id === res.roomTypeId);
          await postFolioItem({
            reservationId: res.id,
            roomNumber: res.roomNumber,
            folioBucket: res.groupName ? 'master_agency' : 'guest_extras',
            category: 'room_rent',
            description: `Night Audit Tariff — ${rt?.name || 'Room'} (${res.mealPlan}) · ${businessDate}`,
            qty: 1,
            unitPrice: res.nightlyRateNpr,
            nightAuditDate: businessDate,
          });
          chargesPostedCount++;
        }
        roomRevenue += res.nightlyRateNpr;
      }

      const dayFbOrders = orders.filter(
        (o) => o.createdAt.toISOString().slice(0, 10) === businessDate && o.status !== 'cancelled'
      );
      const fbRevenue = dayFbOrders.reduce((s, o) => s + o.total, 0);
      const otherRevenue = folioItems
        .filter(
          (f) =>
            !f.voided &&
            f.adDate === businessDate &&
            f.amountNpr > 0 &&
            !['room_rent', 'meal_plan', 'pos_fb', 'room_service'].includes(f.category)
        )
        .reduce((s, f) => s + f.amountNpr, 0);

      const forecast = computeMealPlanForecast(reservations);
      const sellable = Math.max(1, rooms.filter((r) => r.status !== 'ooo').length);
      const occupiedRooms = rooms.filter((r) => r.status === 'occupied').length;
      const auditId = makeId('AUD');
      const record: NightAuditRecord = {
        id: auditId,
        businessDateAd: businessDate,
        businessDateBs: bsInfo.iso,
        fiscalYear,
        totalRooms: rooms.length,
        occupiedRooms,
        occupancyPct: Number(((occupiedRooms / sellable) * 100).toFixed(1)),
        roomRevenue,
        fbRevenue: Number(fbRevenue.toFixed(2)),
        otherRevenue: Number(otherRevenue.toFixed(2)),
        totalRevenue: Number((roomRevenue + fbRevenue + otherRevenue).toFixed(2)),
        adr: occupiedRooms > 0 ? Math.round(roomRevenue / occupiedRooms) : 0,
        revpar: Math.round(roomRevenue / sellable),
        breakfastPax: forecast.breakfastPax,
        lunchPax: forecast.lunchPax,
        dinnerPax: forecast.dinnerPax,
        chargesPostedCount,
        closedBy: actorName,
        notes: notes?.trim() || undefined,
        createdAt: new Date(),
      };

      setLocalAudits((prev) => [record, ...prev]);
      if (isStaffAuthorized && !usingStarterHotel) {
        await setDoc(doc(db, 'nightAudits', auditId), {
          ...record,
          closedBy: actorName.slice(0, 80),
          ...(record.notes ? { notes: record.notes.slice(0, 240) } : {}),
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      const nextDate = addDaysIso(businessDate, 1);
      await saveSettings({ ...settings, hotelBusinessDate: nextDate });
      void logAuditEvent('night_audit', `Closed ${businessDate} (${chargesPostedCount} room charges posted) → rolled to ${nextDate}`);
      notify(`Night Audit closed! Business date rolled to ${nextDate}.`);
      return record;
    },
    [
      nightAudits,
      businessDate,
      settings,
      activeCheckedInReservations,
      folioItems,
      roomTypes,
      postFolioItem,
      orders,
      reservations,
      rooms,
      actorName,
      isStaffAuthorized,
      usingStarterHotel,
      saveSettings,
      logAuditEvent,
      notify,
    ]
  );

  const saveBanquetBooking = useCallback(
    async (
      b: Omit<BanquetBooking, 'id' | 'createdAt' | 'bookingNo'> & { id?: string; bookingNo?: string }
    ) => {
      const id = sanitizeId(b.id || makeId('BNQ'));
      const bookingNo = b.bookingNo || `BNQ-${101 + banquets.length}`;
      const rec: BanquetBooking = { ...b, id, bookingNo, createdAt: new Date() };
      setLocalBanquets((prev) => (prev.some((x) => x.id === id) ? prev.map((x) => (x.id === id ? rec : x)) : [rec, ...prev]));
      if (isStaffAuthorized && !usingStarterHotel) {
        await setDoc(doc(db, 'banquetBookings', id), {
          bookingNo: rec.bookingNo,
          hallName: rec.hallName.slice(0, 60),
          eventTitle: rec.eventTitle.slice(0, 80),
          clientName: rec.clientName.slice(0, 80),
          clientPhone: rec.clientPhone.slice(0, 32),
          ...(rec.clientPan ? { clientPan: rec.clientPan.slice(0, 20) } : {}),
          eventDateAd: rec.eventDateAd,
          eventDateBs: rec.eventDateBs,
          slot: rec.slot,
          pax: rec.pax,
          plateRate: rec.plateRate,
          hallHireFee: rec.hallHireFee,
          avCharges: rec.avCharges,
          advancePaid: rec.advancePaid,
          totalAmount: rec.totalAmount,
          status: rec.status,
          ...(rec.notes ? { notes: rec.notes.slice(0, 240) } : {}),
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Saved Banquet booking ${bookingNo}.`);
    },
    [banquets.length, isStaffAuthorized, usingStarterHotel, notify]
  );

  const deleteBanquetBooking = useCallback(
    async (id: string) => {
      setLocalBanquets((prev) => prev.filter((x) => x.id !== id));
      if (isStaffAuthorized && !usingStarterHotel) {
        await deleteDoc(doc(db, 'banquetBookings', id)).catch(() => undefined);
      }
      notify('Banquet booking removed.');
    },
    [isStaffAuthorized, usingStarterHotel, notify]
  );

  const saveFxRate = useCallback(
    async (rate: FxRate) => {
      setLocalFx((prev) => prev.map((r) => (r.code === rate.code ? { ...rate, updatedAt: new Date() } : r)));
      if (isStaffAuthorized) {
        await setDoc(doc(db, 'fxRates', rate.code), {
          code: rate.code,
          name: rate.name,
          rateToNpr: Math.max(0.1, Number(rate.rateToNpr) || 1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      notify(`Updated ${rate.code} exchange rate to रू ${rate.rateToNpr}.`);
    },
    [isStaffAuthorized, notify]
  );

  const syncStarterHotelData = useCallback(async () => {
    if (!isStaffAuthorized) {
      notify('Sign in as staff/admin to sync starter hotel rooms to Firestore.', 'amber');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const rt of STARTER_ROOM_TYPES) {
        batch.set(doc(db, 'roomTypes', rt.id), { ...rt, updatedAt: serverTimestamp() });
      }
      for (const rm of STARTER_HOTEL_ROOMS) {
        batch.set(doc(db, 'rooms', rm.id), {
          roomNumber: rm.roomNumber,
          floor: rm.floor,
          wing: rm.wing,
          roomTypeId: rm.roomTypeId,
          status: rm.status,
          ...(rm.activeReservationId ? { activeReservationId: rm.activeReservationId } : {}),
          ...(rm.assignedStaffName ? { assignedStaffName: rm.assignedStaffName } : {}),
          ...(rm.maintenanceNote ? { maintenanceNote: rm.maintenanceNote } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      for (const fx of DEFAULT_FX_RATES) {
        batch.set(doc(db, 'fxRates', fx.code), {
          code: fx.code,
          name: fx.name,
          rateToNpr: fx.rateToNpr,
          updatedAt: serverTimestamp(),
        });
      }
      for (const rt of STARTER_ROOM_TYPES) {
        const ofType = STARTER_HOTEL_ROOMS.filter((r) => r.roomTypeId === rt.id);
        const avail = ofType.filter((r) => r.status !== 'occupied' && r.status !== 'ooo' && r.status !== 'oos').length;
        batch.set(doc(db, 'publicRooms', rt.id), {
          code: rt.code,
          name: rt.name,
          ...(rt.nameNp ? { nameNp: rt.nameNp } : {}),
          baseRateNpr: rt.baseRateNpr,
          extraBedRate: rt.extraBedRate,
          maxAdults: rt.maxAdults,
          maxChildren: rt.maxChildren,
          cpAddon: rt.cpAddon,
          mapAddon: rt.mapAddon,
          apAddon: rt.apAddon,
          amenities: rt.amenities,
          totalUnits: ofType.length,
          availableNow: avail,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      notify('Starter Hotel rooms, types, public showcase & FX rates synced to Firestore!');
    } catch {
      notify('Could not sync starter hotel data (deploy Firestore rules first).', 'crimson');
    }
  }, [isStaffAuthorized, notify]);

  const submitPublicRoomBooking = useCallback(
    async (input: SubmitPublicBookingInput): Promise<RoomBookingRequest> => {
      const id = makeId('RBR');
      const nights = calcNights(input.checkInDate, input.checkOutDate);
      const req: RoomBookingRequest = {
        id,
        guestName: input.guestName.trim().slice(0, 80),
        guestPhone: input.guestPhone.trim().slice(0, 32),
        guestEmail: input.guestEmail?.trim().slice(0, 120) || undefined,
        roomTypeId: input.roomTypeId,
        roomTypeName: input.roomTypeName,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        nights,
        adults: Math.max(1, Math.min(20, Math.round(input.adults || 2))),
        children: Math.max(0, Math.min(20, Math.round(input.children || 0))),
        mealPlan: input.mealPlan,
        estimatedTotalNpr: Math.max(0, Number(input.estimatedTotalNpr.toFixed(2))),
        advancePaymentMethod: input.advancePaymentMethod,
        advancePaymentRef: input.advancePaymentRef?.trim().slice(0, 60) || undefined,
        advanceAmount:
          input.advanceAmount && input.advanceAmount > 0
            ? Math.max(0, Number(input.advanceAmount.toFixed(2)))
            : undefined,
        notes: input.notes?.trim().slice(0, 300) || undefined,
        status: 'pending',
        createdAt: new Date(),
      };
      setLocalBookingReqs((prev) => [req, ...prev]);
      try {
        const batch = writeBatch(db);
        const payload: Record<string, unknown> = {
          guestName: req.guestName,
          guestPhone: req.guestPhone,
          roomTypeId: req.roomTypeId,
          roomTypeName: req.roomTypeName,
          checkInDate: req.checkInDate,
          checkOutDate: req.checkOutDate,
          nights: req.nights,
          adults: req.adults,
          children: req.children,
          mealPlan: req.mealPlan,
          estimatedTotalNpr: req.estimatedTotalNpr,
          status: 'pending',
          createdAt: serverTimestamp(),
        };
        if (req.guestEmail) payload.guestEmail = req.guestEmail;
        if (req.notes) payload.notes = req.notes;
        if (req.advancePaymentMethod) payload.advancePaymentMethod = req.advancePaymentMethod;
        if (req.advancePaymentRef) payload.advancePaymentRef = req.advancePaymentRef;
        if (req.advanceAmount && req.advanceAmount > 0) payload.advanceAmount = req.advanceAmount;
        batch.set(doc(db, 'roomBookingRequests', id), payload);
        batch.set(doc(db, 'staffAlerts', makeId('ALR')), {
          type: 'reservation',
          message: `Online Room Booking: ${req.guestName} requested ${req.roomTypeName} (${req.checkInDate} to ${req.checkOutDate}, ${req.mealPlan})${req.advancePaymentRef ? ` · Advance ${req.advancePaymentMethod?.toUpperCase()} Ref: ${req.advancePaymentRef}` : ''}.`.slice(0, 240),
          read: false,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch {
        // Optimistic local state preserved if offline or preview
      }
      notify(`Room booking request received for ${req.roomTypeName}! Our front desk will confirm shortly.`);
      return req;
    },
    [notify]
  );

  const confirmBookingRequest = useCallback(
    async (req: RoomBookingRequest, preferredRoomId?: string): Promise<HotelReservation | null> => {
      const candidates = rooms.filter((r) => r.roomTypeId === req.roomTypeId && r.status !== 'ooo' && r.status !== 'oos');
      const freeRoom =
        (preferredRoomId ? candidates.find((r) => r.id === preferredRoomId) : undefined) ||
        candidates.find(
          (r) =>
            !reservations.some(
              (res) =>
                res.roomId === r.id &&
                (res.status === 'confirmed' || res.status === 'checked_in') &&
                hasDateOverlap(res.checkInDate, res.checkOutDate, req.checkInDate, req.checkOutDate)
            )
        );
      if (!freeRoom) {
        notify(`No available ${req.roomTypeName} room for ${req.checkInDate} – ${req.checkOutDate}.`, 'amber');
        return null;
      }
      const rt = roomTypes.find((t) => t.id === req.roomTypeId);
      const nightlyRateNpr = req.nights > 0 ? Math.round(req.estimatedTotalNpr / req.nights) : (rt?.baseRateNpr ?? 4500);
      const created = await createReservation({
        roomId: freeRoom.id,
        guestName: req.guestName,
        guestPhone: req.guestPhone,
        guestEmail: req.guestEmail,
        nationality: 'Nepal',
        isForeign: false,
        source: 'direct',
        commissionPct: 0,
        checkInDate: req.checkInDate,
        checkOutDate: req.checkOutDate,
        adults: req.adults,
        children: req.children,
        extraBeds: 0,
        mealPlan: req.mealPlan,
        nightlyRateNpr,
        advancePaid: req.advanceAmount && req.advanceAmount > 0 ? req.advanceAmount : 0,
        currency: 'NPR',
        exchangeRate: 1,
        notes: [
          req.notes || 'Booked directly via website storefront',
          req.advancePaymentRef
            ? `QR Advance (${(req.advancePaymentMethod || 'fonepay').toUpperCase()} Ref: ${req.advancePaymentRef})`
            : '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
      if (!created) return null;
      setLocalBookingReqs((prev) =>
        prev.map((x) => (x.id === req.id ? { ...x, status: 'confirmed', assignedReservationId: created.id } : x))
      );
      if (isStaffAuthorized) {
        await updateDoc(doc(db, 'roomBookingRequests', req.id), {
          status: 'confirmed',
          assignedReservationId: created.id,
        }).catch(() => undefined);
      }
      return created;
    },
    [createReservation, isStaffAuthorized, notify, reservations, roomTypes, rooms]
  );

  const declineBookingRequest = useCallback(
    async (reqId: string) => {
      setLocalBookingReqs((prev) => prev.map((x) => (x.id === reqId ? { ...x, status: 'declined' } : x)));
      if (isStaffAuthorized) {
        await updateDoc(doc(db, 'roomBookingRequests', reqId), { status: 'declined' }).catch(() => undefined);
      }
      notify('Booking request declined.');
    },
    [isStaffAuthorized, notify]
  );

  // Keep PII-free publicRooms mirror aligned whenever staff updates roomTypes/rooms
  useEffect(() => {
    if (!isStaffAuthorized || usingStarterHotel || roomTypes.length === 0) return;
    const syncPublic = async () => {
      try {
        const batch = writeBatch(db);
        for (const rt of roomTypes) {
          const ofType = rooms.filter((r) => r.roomTypeId === rt.id);
          const avail = ofType.filter((r) => r.status !== 'occupied' && r.status !== 'ooo' && r.status !== 'oos').length;
          batch.set(doc(db, 'publicRooms', rt.id), {
            code: rt.code,
            name: rt.name,
            ...(rt.nameNp ? { nameNp: rt.nameNp } : {}),
            baseRateNpr: rt.baseRateNpr,
            extraBedRate: rt.extraBedRate,
            maxAdults: rt.maxAdults,
            maxChildren: rt.maxChildren,
            cpAddon: rt.cpAddon,
            mapAddon: rt.mapAddon,
            apAddon: rt.apAddon,
            amenities: rt.amenities,
            totalUnits: ofType.length,
            availableNow: avail,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch {
        // Non-blocking mirror sync
      }
    };
    const timer = setTimeout(() => void syncPublic(), 1500);
    return () => clearTimeout(timer);
  }, [isStaffAuthorized, usingStarterHotel, roomTypes, rooms]);

  return (
    <HotelContext.Provider
      value={{
        roomTypes,
        rooms,
        reservations,
        kycRecords,
        folioItems,
        housekeepingLogs,
        lostFound,
        nightAudits,
        banquets,
        fxRates,
        publicRoomTypes,
        roomBookingRequests,
        businessDate,
        usingStarterHotel,
        kpis,
        activeCheckedInReservations,
        saveRoomType,
        deleteRoomType,
        saveRoom,
        deleteRoom,
        updateRoomStatus,
        assignHousekeeper,
        createReservation,
        checkInGuest,
        moveRoom,
        cancelReservation,
        checkOutGuest,
        postFolioItem,
        switchFolioBucket,
        voidFolioItem,
        saveLostFound,
        updateLostFoundStatus,
        runNightAudit,
        saveBanquetBooking,
        deleteBanquetBooking,
        saveFxRate,
        submitPublicRoomBooking,
        confirmBookingRequest,
        declineBookingRequest,
        syncStarterHotelData,
      }}
    >
      {children}
    </HotelContext.Provider>
  );
}

export function useHotel() {
  const ctx = useContext(HotelContext);
  if (!ctx) throw new Error('useHotel must be used inside HotelProvider');
  return ctx;
}
