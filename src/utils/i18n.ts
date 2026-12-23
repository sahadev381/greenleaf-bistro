export type UiLang = 'en' | 'ne';

const DICT = {
  dashboard: { en: 'Dashboard', ne: 'ड्यासबोर्ड' },
  pos: { en: 'POS Register', ne: 'पीओएस काउन्टर' },
  floor_map: { en: 'Floor Map', ne: 'टेबल नक्सा' },
  kds: { en: 'Kitchen Display', ne: 'किचन डिस्प्ले' },
  qr_studio: { en: 'Table QR Studio', ne: 'टेबल क्यूआर स्टुडियो' },
  alerts: { en: 'Alerts & Voice', ne: 'अलर्ट र आवाज' },
  sales: { en: 'Sales & Invoices', ne: 'बिक्री र बीजक' },
  purchases: { en: 'Purchases (PO)', ne: 'खरिद अर्डर (PO)' },
  wastage: { en: 'Wastage & Stock', ne: 'खेर र स्टक मिलान' },
  customers: { en: 'Customers & Khata', ne: 'ग्राहक र खाता' },
  suppliers: { en: 'Suppliers', ne: 'आपूर्तिकर्ता' },
  staff_hr: { en: 'Staff, Peshki & Tips', ne: 'कर्मचारी र पेश्की' },
  accounting: { en: 'Accounting & IRD', ne: 'लेखा र आन्तरिक राजस्व' },
  excel: { en: 'Excel Workbook', ne: 'एक्सेल वर्कबुक' },
  branches: { en: 'Branches', ne: 'शाखा व्यवस्थापन' },
  frontpage: { en: 'Frontpage Builder', ne: 'वेबसाइट बिल्डर' },
  team: { en: 'Team & Audit', ne: 'टिम र अडिट लग' },
  settings: { en: 'Settings', ne: 'सेटिङ' },
  view_storefront: { en: 'View Live Storefront', ne: 'अनलाइन मेनु हेर्नुहोस्' },
  sign_out: { en: 'Sign Out', ne: 'साइन आउट' },
  voice_on: { en: 'Voice On', ne: 'आवाज चालु' },
  voice_off: { en: 'Voice Off', ne: 'आवाज बन्द' },
  operations: { en: 'Operations', ne: 'सञ्चालन' },
  all_branches: { en: 'All Branches', ne: 'सबै शाखा' },
  offline_banner: { en: 'Offline — POS orders queued locally', ne: 'अफलाइन — अर्डर स्थानीय रूपमा सुरक्षित' },
  install_app: { en: 'Install App', ne: 'एप इन्स्टल' },
  total: { en: 'Total', ne: 'जम्मा' },
  subtotal: { en: 'Subtotal', ne: 'उप-जम्मा' },
  discount: { en: 'Discount', ne: 'छुट' },
  cash: { en: 'Cash', ne: 'नगद' },
  card: { en: 'Card', ne: 'कार्ड' },
  khata: { en: 'Khata', ne: 'खाता' },
  split: { en: 'Split', ne: 'बाँडफाँड' },
  send_kot: { en: 'Send Open Ticket (KOT/BOT)', ne: 'किचनमा अर्डर पठाउनुहोस् (KOT/BOT)' },
  start_prep: { en: 'Start Preparing', ne: 'तयारी सुरु गर्नुहोस्' },
  mark_ready: { en: 'Mark Ready & Announce', ne: 'तयार भयो / घोषणा' },
  served: { en: 'Complete / Served', ne: 'सम्पन्न / सर्भ भयो' },
  hotel_frontdesk: { en: 'Front Desk & Rack', ne: 'फ्रन्ट डेस्क र कोठा' },
  hotel_housekeeping: { en: 'Housekeeping', ne: 'हाउसकिपिङ' },
  hotel_night_audit: { en: 'Night Audit & FX', ne: 'नाइट अडिट र मुद्रा' },
  hotel_kyc_register: { en: 'KYC & Police Register', ne: 'अतिथि दर्ता (KYC)' },
  hotel_banquet: { en: 'Banquet & Halls', ne: 'ब्याङ्क्वेट र हल' },
  hotel_qr: { en: 'Room QR & Wi-Fi', ne: 'कोठा क्यूआर र वाई-फाई' },
} as const;

export type I18nKey = keyof typeof DICT;

export function t(key: I18nKey, lang: UiLang = 'en'): string {
  return DICT[key][lang] || DICT[key].en;
}
