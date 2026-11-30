import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { FilterDropdown } from '../components/FilterDropDown';
import { AdminPagination } from '../components/AdminPagination';
import {
  useAdminEscrowQuery,
  useReleaseAdminBookingFundsMutation,
} from '@/features/admin/queries';
import { formatAdminAmount, formatAdminDateTime, titleCaseStatus } from '@/features/admin/utils';
import { getApiErrorMessage } from '@/lib/api/errors';

const ESCROW_STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Pending', value: 'pending' },
  { label: 'Funded', value: 'funded' },
  { label: 'Released', value: 'released' },
  { label: 'Frozen', value: 'frozen' },
  { label: 'Refunded', value: 'refunded' },
  { label: 'Disputed (bookings)', value: 'Disputed' },
  { label: 'Refund pending (bookings)', value: 'RefundPending' },
];

const humanize = (value: string | null | undefined) =>
  (value ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');

const EscrowPage = () => {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const queryParams = useMemo(
    () => ({ status: status || undefined, page, pageSize: 20 }),
    [status, page],
  );

  const escrowQuery = useAdminEscrowQuery(queryParams);
  const releaseMutation = useReleaseAdminBookingFundsMutation();
  const items = escrowQuery.data?.items ?? [];

  const loadError =
    escrowQuery.isError && getApiErrorMessage(escrowQuery.error, 'Could not load escrow transactions.');

  const handleMarkRefunded = async (bookingId: string) => {
    const confirmed = window.confirm(
      'Confirm you have already refunded the buyer on PayScrow.\n\nThis marks the booking as Refunded.',
    );
    if (!confirmed) return;

    setActionError(null);
    setActionSuccess(null);
    try {
      await releaseMutation.mutateAsync(bookingId);
      setActionSuccess('Booking marked as refunded.');
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Could not update this booking.'));
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] font-sans">
      <main className="w-full mx-auto p-8">
        <Link
          to="/admin"
          className="flex items-center gap-2 text-slate-400 hover:text-slate-600 font-bold text-xs uppercase tracking-widest mb-6 transition-all"
        >
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
        <div className="mb-8">
          <h1 className="text-2xl font-extrabold text-gray-900 mb-2">Escrow</h1>
          <p className="text-sm text-gray-500 font-medium">
            Every PayScrow escrow payment made on the platform, for bookings and orders, from funding through
            release.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 mb-8">
          <FilterDropdown
            placeholder="All Statuses"
            value={status}
            options={ESCROW_STATUS_OPTIONS}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
        </div>

        {loadError ? (
          <p className="mb-6 text-sm text-red-600 rounded-lg border border-red-100 bg-red-50 px-4 py-3" role="alert">
            {loadError}
          </p>
        ) : null}
        {actionError ? (
          <p className="mb-6 text-sm text-red-600 rounded-lg border border-red-100 bg-red-50 px-4 py-3" role="alert">
            {actionError}
          </p>
        ) : null}
        {actionSuccess ? (
          <p className="mb-6 text-sm text-green-700 rounded-lg border border-green-100 bg-green-50 px-4 py-3" role="status">
            {actionSuccess}
          </p>
        ) : null}

        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-100">
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Reference</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Type</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Buyer</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Vendor</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Amount</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Status</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Funded</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Released</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Created</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-700">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {escrowQuery.isLoading ? (
                Array.from({ length: 6 }).map((_, index) => (
                  <tr key={index}>
                    <td colSpan={10} className="py-4 px-4">
                      <div className="h-4 bg-gray-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-sm text-gray-500">
                    No escrow transactions found.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isBooking = item.source === 'Booking';
                  const statusLabel = titleCaseStatus(item.status);
                  const isFrozen = (item.status ?? '').toLowerCase() === 'frozen' || item.fundsFrozen;
                  const title = item.listingTitle ?? item.paymentReference ?? item.orderId;
                  const canMarkRefunded =
                    isBooking && item.paymentStatus === 'RefundPending' && Boolean(item.bookingId);

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="py-4 px-4 text-sm font-medium text-gray-900">
                        {/* No admin booking detail page exists yet, so only order rows link out. */}
                        {isBooking ? (
                          <span>{title}</span>
                        ) : (
                          <Link to={`/admin/orders/${item.orderId}`} className="text-blue-600 hover:underline">
                            {title}
                          </Link>
                        )}
                        {item.paymentReference ? (
                          <p className="text-[11px] font-normal text-gray-400">{item.paymentReference}</p>
                        ) : null}
                      </td>
                      <td className="py-4 px-4 text-xs font-bold uppercase tracking-wide text-gray-500">
                        {item.source ?? '—'}
                      </td>
                      <td className="py-4 px-4 text-sm text-gray-600">{item.buyerName ?? '—'}</td>
                      <td className="py-4 px-4 text-sm text-gray-600">{item.vendorName ?? '—'}</td>
                      <td className="py-4 px-4 text-sm font-bold text-gray-900">
                        {formatAdminAmount(item.amount, item.currency)}
                      </td>
                      <td className="py-4 px-4">
                        <StatusBadge type="escrow" value={statusLabel} forceRed={isFrozen} />
                        {isBooking && item.paymentStatus ? (
                          <p className="mt-1 text-[11px] text-gray-400">{humanize(item.paymentStatus)}</p>
                        ) : null}
                      </td>
                      <td className="py-4 px-4 text-sm text-gray-500">{formatAdminDateTime(item.fundedAt)}</td>
                      <td className="py-4 px-4 text-sm text-gray-500">{formatAdminDateTime(item.releasedAt)}</td>
                      <td className="py-4 px-4 text-sm text-gray-500">{formatAdminDateTime(item.createdAt)}</td>
                      <td className="py-4 px-4">
                        {canMarkRefunded ? (
                          <button
                            type="button"
                            onClick={() => handleMarkRefunded(item.bookingId as string)}
                            disabled={releaseMutation.isPending}
                            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {releaseMutation.isPending ? 'Updating…' : 'Mark refunded'}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {escrowQuery.data ? (
            <AdminPagination
              page={escrowQuery.data.page}
              pageSize={escrowQuery.data.pageSize}
              totalCount={escrowQuery.data.totalCount}
              totalPages={escrowQuery.data.totalPages}
              onPageChange={setPage}
              isLoading={escrowQuery.isFetching}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
};

export default EscrowPage;