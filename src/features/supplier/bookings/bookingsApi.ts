import { apiClient } from '@/lib/api/client';
import { extractApiData } from '@/lib/api/extractApiData';
import { supplierBookingsApiPaths } from './bookingsConfig';
import {
  normalizeBookingPaymentStatus,
  type BookingPaymentStatusInfo,
} from '@/features/supplier/bookings/bookingsUtils';


/** Query param values for GET /bookings?status= — PascalCase per API docs. */
export type BookingStatusFilter =
  | 'Pending'
  | 'Approved'
  | 'Declined'
  | 'Active'
  | 'Completed'
  | 'Disputed'
  | 'Cancelled';

export type LogisticsType = 0 | 1;

export interface CreateBookingPayload {
  assetId: string; // uuid
  startDate: string; // ISO date-time
  endDate: string; // ISO date-time
  siteAddress: string;
  siteLatitude?: number | null;
  siteLongitude?: number | null;
  distanceKm?: number;
  currency?: string | null;
  minerPhone: string;
  logisticsType?: LogisticsType;
}

export async function fetchBookings(status?: BookingStatusFilter): Promise<unknown> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.bookings, {
    params: status ? { status } : undefined,
  });
  return extractApiData<unknown>(data);
}

export async function fetchBookingPaymentStatus(bookingId: string): Promise<BookingPaymentStatusInfo> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.paymentStatus(bookingId));
  const normalized = normalizeBookingPaymentStatus(extractApiData<unknown>(data));
  if (!normalized) throw new Error('Unexpected payment status response.');
  return normalized;
}

export async function fetchBooking(bookingId: string): Promise<unknown> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.booking(bookingId));
  return extractApiData<unknown>(data);
}

export async function createBooking(payload: CreateBookingPayload): Promise<unknown> {
  const { data } = await apiClient.post(supplierBookingsApiPaths.bookings, payload);
  return extractApiData<unknown>(data);
}

export async function approveBooking(bookingId: string): Promise<void> {
  await apiClient.put(supplierBookingsApiPaths.approve(bookingId));
}

export interface DeclineBookingPayload {
  reason: string;
}

export async function declineBooking(bookingId: string, reason: string): Promise<void> {
  const payload: DeclineBookingPayload = { reason };
  await apiClient.put(supplierBookingsApiPaths.decline(bookingId), payload);
}

export async function dispatchBooking(bookingId: string): Promise<string | null> {
  const { data } = await apiClient.post(supplierBookingsApiPaths.dispatch(bookingId));
  return extractApiMessage(data);
}

export async function confirmSiteArrival(bookingId: string): Promise<string | null> {
  const { data } = await apiClient.post(supplierBookingsApiPaths.siteArrival(bookingId));
  return extractApiMessage(data);
}

export async function confirmReturnClearance(bookingId: string): Promise<string | null> {
  const { data} = await apiClient.post(supplierBookingsApiPaths.returnClearance(bookingId));
  return extractApiMessage(data);
}

export interface DailyCheckPayload {
  engineOilChecked: boolean;
  hydraulicFluidChecked: boolean;
  coolingSystemChecked: boolean;
  undercarriageChecked: boolean;
  greaseChecked: boolean;
  notes?: string | null;
  checkedByOperatorId: string;
}

export async function submitDailyCheck(bookingId: string, payload: DailyCheckPayload): Promise<string | null> {
  const { data } = await apiClient.post(supplierBookingsApiPaths.dailyCheck(bookingId), payload);
  return extractApiMessage(data);
}

export type InsuranceType = 'GIT' | 'PAR';

export interface TriggerInsurancePayload {
  type: InsuranceType;
}

export async function triggerBookingInsurance(
  bookingId: string,
  payload: TriggerInsurancePayload,
): Promise<string | null | void> {
  const { data } = await apiClient.post(supplierBookingsApiPaths.insurance(bookingId), payload);
  return extractApiMessage(data);
}

export interface LogisticsStatusDto {
  status: string | null;
  trackingData: string | null;
  gitInsuranceActive: boolean;
  insuranceCertificateUrl: string | null;
  parInsuranceActive?: boolean;
}

export async function fetchLogisticsStatus(bookingId: string): Promise<LogisticsStatusDto> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.logisticsStatus(bookingId));
  const extracted = extractApiData<LogisticsStatusDto | null>(data);
  return (
    extracted ?? {
      status: null,
      trackingData: null,
      gitInsuranceActive: false,
      insuranceCertificateUrl: null,
    }
  );
}

export interface TrackingDto {
  latitude?: number | null;
  longitude?: number | null;
  lastUpdated?: string | null;
  message?: string | null;
}

export async function fetchBookingTracking(bookingId: string): Promise<TrackingDto | string> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.tracking(bookingId));
  return extractApiData<TrackingDto | string>(data);
}

export async function fetchBookingMilestones(bookingId: string): Promise<unknown[]> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.milestones(bookingId));
  const extracted = extractApiData<unknown[] | null>(data);
  return extracted ?? [];
}

export async function fetchPaymentBreakdown(bookingId: string): Promise<unknown> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.paymentBreakdown(bookingId));
  return extractApiData<unknown>(data);
}

export async function fetchInsuranceCertificate(bookingId: string): Promise<string | null> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.insuranceCertificate(bookingId));
  const extracted = extractApiData<unknown>(data);
  return normalizeInsuranceCertificateUrl(extracted);
}

/** Spec: use `insuranceCertificateUrl` from the response (or a bare URL string). */
export function normalizeInsuranceCertificateUrl(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    // Envelope sometimes nests the URL as JSON text.
    if (trimmed.startsWith('{')) {
      try {
        return normalizeInsuranceCertificateUrl(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const url = r.insuranceCertificateUrl ?? r.certificateUrl ?? r.url ?? r.data;
  return typeof url === 'string' && url.trim() ? url.trim() : null;
}

export async function fetchBookingContract(bookingId: string): Promise<unknown> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.contract(bookingId));
  return extractApiData<unknown>(data);
}

export type BookingDisputeRaisedByRole = 'miner' | 'supplier';

export interface RaiseBookingDisputePayload {
  description: string;
  raisedByRole: BookingDisputeRaisedByRole;
}

export interface BookingDispute {
  id: string;
  orderId: string;
  raisedByName: string | null;
  reason: string | null;
  status: string | null;
  adminNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export async function fetchBookingDisputes(bookingId: string): Promise<BookingDispute[]> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.disputes(bookingId));
  const extracted = extractApiData<BookingDispute[] | null>(data);
  return extracted ?? [];
}

export async function raiseBookingDispute(
  bookingId: string,
  payload: RaiseBookingDisputePayload,
): Promise<void> {
  await apiClient.post(supplierBookingsApiPaths.disputes(bookingId), payload);
}

export async function fetchSupplierDisputes(): Promise<BookingDispute[]> {
  const { data } = await apiClient.get(supplierBookingsApiPaths.allDisputes);
  const extracted = extractApiData<BookingDispute[] | null>(data);
  return extracted ?? [];
}

export async function confirmDelivery(bookingId: string): Promise<string | null> {
  const { data } = await apiClient.patch(supplierBookingsApiPaths.confirmDelivery(bookingId));
  return extractApiMessage(data);
}

function extractApiMessage(body: unknown): string | null {
  if (typeof body === 'string' && body.trim()) return body.trim();
  if (!body || typeof body !== 'object') return null;
  const { data, message } = body as { data?: unknown; message?: unknown };
  if (typeof data === 'string' && data.trim()) return data.trim();
  // "Successful" is generic noise
  if (typeof message === 'string' && message.trim() && message !== 'Successful') {
    return message.trim();
  }
  return null;
}