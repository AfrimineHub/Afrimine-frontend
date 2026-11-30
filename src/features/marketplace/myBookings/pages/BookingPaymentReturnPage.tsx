import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/shared/buttons/Button';
import { useBookingPaymentStatusQuery } from '@/features/supplier/bookings/bookingsQueries';
import { getApiErrorMessage } from '@/lib/api/errors';
import { BUYER_BOOKINGS_PATH } from '@/features/supplier/constants';

const linkButton =
  'inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#EAB308] to-[#CA8A04] px-6 py-3 font-bold text-white shadow-md hover:opacity-90';

function formatMoney(amount: number | null, currency: string): string {
  if (amount == null) return '';
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto max-w-lg px-4 py-16">
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {children}
      </div>
    </section>
  );
}

export default function BookingPaymentReturnPage() {
  const { id } = useParams<{ id: string }>();
  const { query, timedOut, refresh } = useBookingPaymentStatusQuery(id);
  const data = query.data;
  const detailPath = id ? `${BUYER_BOOKINGS_PATH}/${id}` : '${BUYER_BOOKINGS_PATH}';

  if (query.isLoading) {
    return (
      <Shell title="Confirming your payment…">
        <p className="text-sm text-slate-500">This usually takes a few seconds. Please don&apos;t close this page.</p>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell title="We couldn't check your payment">
        <p className="text-sm text-red-600" role="alert">
          {getApiErrorMessage(query.error, 'Could not load the payment status.')}
        </p>
        <div className="flex gap-3">
          <Button type="button" fullWidth={false} onClick={() => void refresh()}>
            Try again
          </Button>
          <Link to="/my-bookings" className={linkButton}>
            My bookings
          </Link>
        </div>
      </Shell>
    );
  }

  if (data.isPaid) {
    return (
      <Shell title={data.paymentStatus === 'InEscrow' ? 'Payment received' : 'Payment status'}>
        <p className="text-sm text-slate-600">{data.paymentMessage}</p>
        {data.amountPaid != null ? (
          <p className="text-sm font-semibold text-slate-900">
            Amount paid: {formatMoney(data.amountPaid, data.currency)}
          </p>
        ) : null}
        <Link to={detailPath} className={linkButton}>
          View booking
        </Link>
      </Shell>
    );
  }

  if (data.paymentStatus === 'Failed') {
    return (
      <Shell title="Payment failed">
        <p className="text-sm text-red-600" role="alert">
          {data.paymentMessage}
        </p>
        <div className="flex gap-3">
          <Link to="/marketplace" className={linkButton}>
            Make a new booking
          </Link>
          <Link to="/my-bookings" className="inline-flex items-center px-2 text-sm font-semibold text-[#CA8A04]">
            My bookings
          </Link>
        </div>
      </Shell>
    );
  }

  // AwaitingPayment
  if (!timedOut) {
    return (
      <Shell title="Confirming your payment…">
        <p className="text-sm text-slate-500">
          We&apos;re waiting for PayScrow to confirm your payment. Please don&apos;t close this page.
        </p>
      </Shell>
    );
  }

  return (
    <Shell title="We haven't received your payment yet">
      <p className="text-sm text-slate-600">{data.paymentMessage}</p>
      <div className="flex gap-3">
        {data.paymentLink ? (
          <Button type="button" fullWidth={false} onClick={() => window.location.assign(data.paymentLink as string)}>
            Pay now
          </Button>
        ) : null}
        <Button type="button" variant="secondary" fullWidth={false} onClick={() => void refresh()}>
          Refresh
        </Button>
      </div>
    </Shell>
  );
}