import type { ActiveLeaseRow, BookingStatus } from '@/features/supplier/types';

function pickString(obj: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'string' && v) return v;
  }
  return undefined;
}

function pickNumber(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'number' && !Number.isNaN(v)) return v;
  }
  return undefined;
}

export type PaymentStatus =
  | 'AwaitingPayment'
  | 'InEscrow'
  | 'PartiallyReleased'
  | 'Released'
  | 'Disputed'
  | 'RefundPending'
  | 'Refunded'
  | 'Failed';

const PAYMENT_STATUSES: PaymentStatus[] = [
  'AwaitingPayment', 'InEscrow', 'PartiallyReleased', 'Released',
  'Disputed', 'RefundPending', 'Refunded', 'Failed',
];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  AwaitingPayment: 'Awaiting payment',
  InEscrow: 'In escrow',
  PartiallyReleased: 'Partially released',
  Released: 'Released',
  Disputed: 'Disputed',
  RefundPending: 'Refund pending',
  Refunded: 'Refunded',
  Failed: 'Failed',
};

export const PAYMENT_STATUS_STYLES: Record<PaymentStatus, string> = {
  AwaitingPayment: 'bg-amber-50 text-amber-800',
  InEscrow: 'bg-emerald-50 text-emerald-800',
  PartiallyReleased: 'bg-sky-50 text-sky-800',
  Released: 'bg-emerald-50 text-emerald-800',
  Disputed: 'bg-orange-50 text-orange-800',
  RefundPending: 'bg-sky-50 text-sky-800',
  Refunded: 'bg-slate-100 text-slate-600',
  Failed: 'bg-red-50 text-red-700',
};

/** Unknown values fall back to AwaitingPayment so a future status can't break the UI. */
export function normalizePaymentStatus(raw: unknown): PaymentStatus {
  if (typeof raw === 'string') {
    const key = raw.replace(/\s+/g, '').toLowerCase();
    const match = PAYMENT_STATUSES.find((s) => s.toLowerCase() === key);
    if (match) return match;
  }
  return 'AwaitingPayment';
}

export const PAYMENT_STATUS_FALLBACK_MESSAGES: Record<PaymentStatus, string> = {
  AwaitingPayment: 'Awaiting payment. Complete payment with the payment link to secure this booking.',
  InEscrow: 'Payment received and held securely in escrow.',
  PartiallyReleased: 'Payment in escrow. Some milestones have been released to the supplier.',
  Released: 'All funds have been released to the supplier.',
  Disputed: 'A dispute is open on this booking. Funds are frozen until it is resolved.',
  RefundPending: "The dispute was resolved in the buyer's favour. The refund is being processed.",
  Refunded: 'Payment has been refunded to the buyer.',
  Failed: 'Payment failed or the transaction was cancelled.',
};

/** True for every status from InEscrow onward (matches the API's isPaid). */
export function isPaidPaymentStatus(s: PaymentStatus): boolean {
  return s !== 'AwaitingPayment' && s !== 'Failed';
}

/** Hide milestone/release actions while funds are frozen or being refunded. */
export function shouldHideReleaseActions(b: {
  paymentStatus: PaymentStatus;
  fundsFrozen: boolean;
}): boolean {
  return (
    b.fundsFrozen ||
    b.paymentStatus === 'Disputed' ||
    b.paymentStatus === 'RefundPending' ||
    b.paymentStatus === 'Refunded'
  );
}

export interface BookingPaymentStatusInfo {
  bookingId: string;
  paymentStatus: PaymentStatus;
  paymentMessage: string;
  isPaid: boolean;
  bookingStatus?: string;
  payscrowStatus?: string;
  payscrowTransactionNumber?: string;
  paymentLink?: string;
  totalAmount?: number;
  amountPaid: number | null;
  paidAt: string | null;
  fundsFrozen: boolean;
  currency: string;
  updatedAt?: string;
}

export function normalizeBookingPaymentStatus(raw: unknown): BookingPaymentStatusInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const bookingId = pickString(r, ['bookingId']);
  if (!bookingId) return null;
  const paymentStatus = normalizePaymentStatus(r.paymentStatus);
  return {
    bookingId,
    paymentStatus,
    paymentMessage: pickString(r, ['paymentMessage']) ?? PAYMENT_STATUS_FALLBACK_MESSAGES[paymentStatus],
    isPaid: typeof r.isPaid === 'boolean' ? r.isPaid : isPaidPaymentStatus(paymentStatus),
    bookingStatus: pickString(r, ['bookingStatus']),
    payscrowStatus: pickString(r, ['payscrowStatus']),
    payscrowTransactionNumber: pickString(r, ['payscrowTransactionNumber']),
    paymentLink: pickString(r, ['paymentLink']),
    totalAmount: pickNumber(r, ['totalAmount']),
    amountPaid: pickNumber(r, ['amountPaid']) ?? null,
    paidAt: pickString(r, ['paidAt']) ?? null,
    fundsFrozen: r.fundsFrozen === true,
    currency: pickString(r, ['currency']) ?? 'NGN',
    updatedAt: pickString(r, ['updatedAt']),
  };
}

/** Map API status strings to normalized BookingStatus (spec filter values). */
export function normalizeBookingStatus(raw: unknown): BookingStatus {
  const s = typeof raw === 'string' ? raw.toLowerCase().replace(/\s+/g, '') : '';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  if (s === 'approved' || s.includes('approved')) return 'approved';
  if (s === 'active' || s.includes('progress') || s.includes('ongoing')) return 'active';
  if (s === 'completed' || s.includes('complete') || s.includes('closed') || s.includes('return')) {
    return 'completed';
  }
  if (s.includes('declin') || s.includes('reject')) return 'declined';
  if (s.includes('disputed') || s.includes('dispute')) return 'disputed';
  if (s === 'pending' || s.includes('pending')) return 'pending';
  return 'pending';
}

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  active: 'Active',
  completed: 'Completed',
  declined: 'Declined',
  disputed: 'Disputed',
  cancelled: 'Cancelled',
};

export interface BookingMilestone {
  name: string;
  amount: number;
  status: 'Locked' | 'Pending' | 'Released' | string;
  releasedAt?: string | null;
  description?: string;
}

export interface BookingPaymentBreakdown {
  totalEscrow: number;
  platformFee: number;
  supplierShare: number;
  milestone1Amount: number;
  milestone2Amount: number;
  milestone3Amount: number;
  currency: string;
}

function normalizeMilestone(raw: unknown): BookingMilestone | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = pickString(r, ['name']);
  if (!name) return null;
  return {
    name,
    amount: pickNumber(r, ['amount']) ?? 0,
    status: pickString(r, ['status']) ?? 'Locked',
    releasedAt: pickString(r, ['releasedAt']) ?? null,
    description: pickString(r, ['description']),
  };
}

export function normalizeMilestonesList(raw: unknown): BookingMilestone[] {
  const items = Array.isArray(raw) ? raw : [];
  return items.map(normalizeMilestone).filter((m): m is BookingMilestone => m !== null);
}

export function normalizePaymentBreakdown(raw: unknown): BookingPaymentBreakdown | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return {
    totalEscrow: pickNumber(r, ['totalEscrow']) ?? 0,
    platformFee: pickNumber(r, ['platformFee']) ?? 0,
    supplierShare: pickNumber(r, ['supplierShare']) ?? 0,
    milestone1Amount: pickNumber(r, ['milestone1Amount']) ?? 0,
    milestone2Amount: pickNumber(r, ['milestone2Amount']) ?? 0,
    milestone3Amount: pickNumber(r, ['milestone3Amount']) ?? 0,
    currency: pickString(r, ['currency']) ?? 'NGN',
  };
}

export interface BookingDetail extends ActiveLeaseRow {
  supplierName: string;
  assetId?: string;
  siteAddress?: string;
  minerPhone?: string;
  declineReason?: string;
  startDate?: string;
  endDate?: string;
  distanceKm?: number;
  totalAmount?: number;
  currency?: string;
  logisticsType?: string;
  paymentLink?: string;
  payscrowTransactionNumber?: string;
  paymentStatus: PaymentStatus;
  paymentMessage?: string;
  isPaid: boolean;
  amountPaid: number|null;
  paidAt: string|null
  fundsFrozen: boolean
  milestones?: BookingMilestone[];
  paymentBreakdown?: BookingPaymentBreakdown;
  logisticsStatus?: string;
  gitInsuranceActive?: boolean;
  parInsuranceActive?: boolean;
  insurancePolicyNumber?: string | null;
  insuranceCertificateUrl?: string | null;
}

export function normalizeBooking(raw: unknown): BookingDetail | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = pickString(r, ['id', 'bookingId']);
  if (!id) return null;

  const machineName =
    pickString(r, ['machineName', 'assetName', 'assetTitle', 'listingTitle']) ?? 'Machine';
  const minerName =
    pickString(r, ['minerName', 'buyerName', 'customerName', 'clientName']) ?? 'Miner';
  const supplierName =
    pickString(r, ['supplierName', 'vendorName',]) ?? 'Supplier';
  const startDate = pickString(r, ['startDate', 'leaseStart']);
  const endDate = pickString(r, ['endDate', 'leaseEnd']);
  const leasePeriod =
    pickString(r, ['leasePeriod']) ??
    (startDate && endDate
      ? `${formatDate(startDate)} – ${formatDate(endDate)}`
      : startDate
        ? formatDate(startDate)
        : '—');

  // Milestone data only exists on the detail endpoint (GET /bookings/{id}), not the list.
  const milestones = [r.milestone1, r.milestone2, r.milestone3]
    .map(normalizeMilestone)
    .filter((m): m is BookingMilestone => m !== null);
  const paymentBreakdown = normalizePaymentBreakdown(r.paymentBreakdown);
  const nextMilestoneFromDetail = milestones.find((m) => m.status !== 'Released')?.name;

  const nextMilestone =
    nextMilestoneFromDetail ?? pickString(r, ['nextMilestone', 'currentMilestone']) ?? '—';

  const status = normalizeBookingStatus(r.status);
  const paymentLink = pickString(r, ['paymentLink']);
  const payscrowTransactionNumber = pickString(r, ['payscrowTransactionNumber']);

  const logisticsRaw = r.logisticsType;
  let logisticsType: string | undefined;
  if (typeof logisticsRaw === 'string') logisticsType = logisticsRaw;
  else if (logisticsRaw === 0) logisticsType = 'Supplier-owned logistics';
  else if (logisticsRaw === 1) logisticsType = 'Third-party logistics';

  const paymentStatus = normalizePaymentStatus(r.paymentStatus);

  return {
    id,
    machineName,
    minerName,
    supplierName,
    leasePeriod,
    nextMilestone,
    status,
    assetId: pickString(r, ['assetId', 'machineId']),
    siteAddress: pickString(r, ['siteAddress', 'deliveryAddress', 'address']),
    minerPhone: pickString(r, ['minerPhone', 'buyerPhone', 'phone', 'contactPhone']),
    declineReason: pickString(r, ['declineReason', 'rejectionReason', 'reason']),
    startDate,
    endDate,
    distanceKm: pickNumber(r, ['distanceKm', 'distance']),
    totalAmount: pickNumber(r, ['totalAmount', 'estimatedTotal', 'amount']),
    currency: pickString(r, ['currency']) ?? 'NGN',
    logisticsType,
    paymentLink,
    payscrowTransactionNumber,
    paymentStatus,
    paymentMessage:
      pickString(r, ['paymentMessage']) ?? PAYMENT_STATUS_FALLBACK_MESSAGES[paymentStatus],
    isPaid: typeof r.isPaid === 'boolean' ? r.isPaid : isPaidPaymentStatus(paymentStatus),
    amountPaid: pickNumber(r, ['amountPaid']) ?? null,
    paidAt: pickString(r, ['paidAt']) ?? null,
    fundsFrozen: r.fundsFrozen === true,
    milestones: milestones.length ? milestones : undefined,
    paymentBreakdown: paymentBreakdown ?? undefined,
    logisticsStatus: pickString(r, ['logisticsStatus']),
    gitInsuranceActive:
      typeof r.gitInsuranceActive === 'boolean' ? (r.gitInsuranceActive as boolean) : undefined,
    parInsuranceActive:
      typeof r.parInsuranceActive === 'boolean' ? (r.parInsuranceActive as boolean) : undefined,
    insurancePolicyNumber: pickString(r, ['insurancePolicyNumber']) ?? null,
    insuranceCertificateUrl: pickString(r, ['insuranceCertificateUrl']) ?? null,
  };
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function normalizeBookingsList(raw: unknown): BookingDetail[] {
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).items)
      ? ((raw as Record<string, unknown>).items as unknown[])
      : [];
  return items.map(normalizeBooking).filter((b): b is BookingDetail => b !== null);
}

export const BOOKING_STATUS_STYLES: Record<BookingStatus, string> = {
  pending: 'bg-amber-50 text-amber-800',
  approved: 'bg-sky-50 text-sky-800',
  active: 'bg-emerald-50 text-emerald-800',
  completed: 'bg-slate-100 text-slate-600',
  declined: 'bg-red-50 text-red-700',
  disputed: 'bg-orange-50 text-orange-800',
  cancelled: 'bg-slate-100 text-slate-500',
};

export function normalizeLogisticsStage(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return 'NotStarted';
  const s = raw.replace(/\s+/g, '');
  if (/notstarted/i.test(s)) return 'NotStarted';
  if (/dispatched/i.test(s)) return 'Dispatched';
  if (/enroute/i.test(s)) return 'EnRoute';
  if (/arrived/i.test(s)) return 'Arrived';
  if (/returned/i.test(s)) return 'Returned';
  return raw;
}

export function getApiSuccessMessage(res: unknown): string | null {
  if (typeof res === 'string' && res.trim()) return res;
  if (res && typeof res === 'object') {
    const { data, message } = res as { data?: unknown; message?: unknown };
    if (typeof data === 'string' && data.trim()) return data;
    // "Successful" is generic noise, so ignore it
    if (typeof message === 'string' && message.trim() && message !== 'Successful') return message;
  }
  return null;
}