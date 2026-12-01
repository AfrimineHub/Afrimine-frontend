import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  approveBooking,
  confirmReturnClearance,
  confirmSiteArrival,
  declineBooking,
  dispatchBooking,
  fetchBooking,
  fetchBookingDisputes,
  fetchBookingMilestones,
  fetchBookingTracking,
  fetchBookings,
  fetchInsuranceCertificate,
  fetchLogisticsStatus,
  fetchPaymentBreakdown,
  fetchSupplierDisputes,
  raiseBookingDispute,
  submitDailyCheck,
  triggerBookingInsurance,
  type BookingStatusFilter,
  type DailyCheckPayload,
  type InsuranceType,
  type RaiseBookingDisputePayload,
  confirmDelivery,
  fetchBookingPaymentStatus,
} from './bookingsApi';
import { normalizePaymentStatus } from './bookingsUtils';

/** Shared with buyer + supplier — GET bookings is role-scoped on the backend. */
export const BOOKINGS_QUERY_KEY = ['bookings'] as const;

export const PAYMENT_POLL_INTERVAL_MS =4_000;
export const PAYMENT_POLL_WINDOW_MS = 60_000; 

/** @deprecated Use BOOKINGS_QUERY_KEY */
export const SUPPLIER_BOOKINGS_QUERY_KEY = BOOKINGS_QUERY_KEY;

function invalidateBookingQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  bookingId?: string,
) {
  queryClient.invalidateQueries({ queryKey: BOOKINGS_QUERY_KEY });
  if (bookingId) {
    queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'detail', bookingId] });
    queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'logistics', bookingId] });
    queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'milestones', bookingId] });
    queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'payment-breakdown', bookingId] });
    queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'tracking', bookingId] });
    queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'disputes', bookingId] });
    queryClient.invalidateQueries({
      queryKey: [...BOOKINGS_QUERY_KEY, 'insurance-certificate', bookingId],
    });
  }
}

export function useBookingsQuery(status?: BookingStatusFilter) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, status ?? 'all'],
    queryFn: () => fetchBookings(status),
    staleTime: 30 * 1000,
  });
}

/** @deprecated Use useBookingsQuery */
export const useSupplierBookingsQuery = useBookingsQuery;

export function useBookingQuery(bookingId: string | undefined) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'detail', bookingId],
    queryFn: () => fetchBooking(bookingId as string),
    enabled: Boolean(bookingId),
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const raw = query.state.data as Record<string, unknown> | undefined;
      const status = typeof raw?.status === 'string' ? raw.status.toLowerCase() : '';
      const awaitingPayment = normalizePaymentStatus(raw?.paymentStatus) === 'AwaitingPayment' && 
        raw?.isPaid !== true && !raw?.payscrowTransactionNumber
      return status.includes('approved') && awaitingPayment ? 8000 : false;
    },
  });
}

/** @deprecated Use useBookingQuery */
export const useSupplierBookingQuery = useBookingQuery;

export function useLogisticsStatusQuery(bookingId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'logistics', bookingId],
    queryFn: () => fetchLogisticsStatus(bookingId as string),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 15 * 1000,
  });
}

export function useBookingMilestonesQuery(bookingId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'milestones', bookingId],
    queryFn: () => fetchBookingMilestones(bookingId as string),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 30 * 1000,
  });
}

export function usePaymentBreakdownQuery(bookingId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'payment-breakdown', bookingId],
    queryFn: () => fetchPaymentBreakdown(bookingId as string),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 60 * 1000,
  });
}

export function useBookingTrackingQuery(bookingId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'tracking', bookingId],
    queryFn: () => fetchBookingTracking(bookingId as string),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 10 * 1000,
    refetchInterval: enabled ? 20_000 : false,
  });
}

export function useApproveBookingMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) => approveBooking(bookingId),
    onSuccess: (_data, bookingId) => {
      invalidateBookingQueries(queryClient, bookingId);
    },
  });
}

export function useDeclineBookingMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookingId, reason }: { bookingId: string; reason: string }) =>
      declineBooking(bookingId, reason),
    onSuccess: (_data, variables) => {
      invalidateBookingQueries(queryClient, variables.bookingId);
    },
  });
}

export function useDispatchBookingMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) => dispatchBooking(bookingId),
    onSuccess: (_data, bookingId) => {
      invalidateBookingQueries(queryClient, bookingId);
    },
  });
}

export function useSiteArrivalMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) => confirmSiteArrival(bookingId),
    onSuccess: (_data, bookingId) => {
      invalidateBookingQueries(queryClient, bookingId);
    },
  });
}

export function useReturnClearanceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) => confirmReturnClearance(bookingId),
    onSuccess: (_data, bookingId) => {
      invalidateBookingQueries(queryClient, bookingId);
    },
  });
}

export function useDailyCheckMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      bookingId,
      ...payload
    }: DailyCheckPayload & { bookingId: string }) => submitDailyCheck(bookingId, payload),
    onSuccess: (_data, variables) => {
      invalidateBookingQueries(queryClient, variables.bookingId);
    },
  });
}

export function useInsuranceCertificateQuery(bookingId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'insurance-certificate', bookingId],
    queryFn: () => fetchInsuranceCertificate(bookingId as string),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 60 * 1000,
    retry: false,
  });
}

export function useTriggerInsuranceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookingId, type }: { bookingId: string; type: InsuranceType }) =>
      triggerBookingInsurance(bookingId, { type }),
    onSuccess: (_data, variables) => {
      invalidateBookingQueries(queryClient, variables.bookingId);
    },
  });
}

export function useBookingDisputesQuery(bookingId: string | undefined) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'disputes', bookingId],
    queryFn: () => fetchBookingDisputes(bookingId as string),
    enabled: Boolean(bookingId),
    staleTime: 30 * 1000,
  });
}

export function useSupplierDisputesQuery(enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'supplier-disputes'],
    queryFn: () => fetchSupplierDisputes(),
    enabled,
    staleTime: 30 * 1000,
  });
}

export function useRaiseBookingDisputeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      bookingId,
      ...payload
    }: RaiseBookingDisputePayload & { bookingId: string }) => raiseBookingDispute(bookingId, payload),
    onSuccess: (_, variables) => {
      invalidateBookingQueries(queryClient, variables.bookingId);
      queryClient.invalidateQueries({ queryKey: [...BOOKINGS_QUERY_KEY, 'supplier-disputes'] });
    },
  });
}

export function useConfirmDeliveryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) => confirmDelivery(bookingId),
    onSuccess: (_data, bookingId) => {
      invalidateBookingQueries(queryClient, bookingId);
    },
  });
}

export function useBookingPaymentStatusQuery(bookingId: string|undefined, enabled=true) {
  const queryClient = useQueryClient();
  const pollStartAt = useRef(Date.now());

  const query = useQuery({
    queryKey: [...BOOKINGS_QUERY_KEY, 'payment-status', bookingId],
    queryFn: () => fetchBookingPaymentStatus(bookingId as string),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 0,
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d || d.isPaid || d.paymentStatus !== 'AwaitingPayment') return false;
      return Date.now() - pollStartAt.current < PAYMENT_POLL_WINDOW_MS
        ? PAYMENT_POLL_INTERVAL_MS
        : false;
    }
  });

  const isPaid = query.data?.isPaid === true;
  useEffect(() => {
    if (!isPaid || !bookingId) return;
    // refresh booking list/detail/wallet-related caches once payment is confirmed
    queryClient.invalidateQueries({
      queryKey: BOOKINGS_QUERY_KEY,
      predicate: (q) => q.queryKey[1] !== 'payment-status',
    });
  }, [isPaid, bookingId, queryClient]);

  const stillWaiting = query.data?.paymentStatus === 'AwaitingPayment' && !query.data?.isPaid;
  const timedOut = stillWaiting && !query.isFetching && Date.now() - pollStartAt.current >= PAYMENT_POLL_WINDOW_MS

  const refresh = () => {
    pollStartAt.current = Date.now();
    return query.refetch();
  };

  return { query, timedOut, refresh };
}