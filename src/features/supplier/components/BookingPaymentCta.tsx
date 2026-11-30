import { Button } from '@/shared/buttons/Button';
import { 
  PAYMENT_STATUS_FALLBACK_MESSAGES, 
  type BookingDetail,
  type PaymentStatus, 
} from '@/features/supplier/bookings/bookingsUtils';

type PaymentState =
  | 'hidden'
  | 'banner'
  | 'awaiting-approval'
  | 'awaiting-link'
  | 'awaiting-payment'
  | 'awaiting-buyer';

type CtaBooking = Pick<BookingDetail, 'paymentStatus' | 'paymentMessage' | 'paymentLink' | 'status'>;

const BANNER: Partial<Record<PaymentStatus, {title: string; tone: string}>> = {
  InEscrow: { title: 'Payment received', tone: 'border-emerald-100 bg-emerald-50 text-emerald-800' },
  PartiallyReleased: { title: 'Payment in escrow', tone: 'border-sky-100 bg-sky-50 text-sky-800' },
  Released: { title: 'Funds released', tone: 'border-emerald-100 bg-emerald-50 text-emerald-800' },
  Disputed: { title: 'Dispute open', tone: 'border-orange-100 bg-orange-50 text-orange-800' },
  RefundPending: { title: 'Refund in progress', tone: 'border-sky-100 bg-sky-50 text-sky-800' },
  Refunded: { title: 'Payment refunded', tone: 'border-slate-200 bg-slate-50 text-slate-700' },
  Failed: { title: 'Payment failed', tone: 'border-red-100 bg-red-50 text-red-700' },
};

function getPaymentState(booking: CtaBooking, role: 'buyer' | 'supplier'): PaymentState {
  if (booking.paymentStatus !== 'AwaitingPayment') return 'banner';

  if (booking.status === 'pending' || booking.status === 'approved') {
    if (role === 'supplier') return 'awaiting-buyer';
    if (booking.status === 'pending') return 'awaiting-approval';
    return booking.paymentLink ? 'awaiting-payment' : 'awaiting-link';
  }

  return 'hidden';
}

/** True when the payment panel should render (message and/or pay actions). */
export function shouldShowPaymentCta(booking: CtaBooking, role: 'buyer' | 'supplier' = 'buyer'
): boolean {
  return getPaymentState(booking, role) !== 'hidden';
}

export function BookingPaymentCta({ booking, role='buyer' }: { booking: BookingDetail, role?: 'buyer' | 'supplier' }) {
  const state = getPaymentState(booking, role);

  if (state === 'hidden') return null;

  if (state === 'banner') {
    const banner = BANNER[booking.paymentStatus];
    if (!banner) return null
    return (
      <div className={`rounded-lg border px-4 py-3 ${banner.tone}`} role="status">
        <h3 className="font-semibold">{banner.title}</h3>
        <p className="text-sm">
          {booking.paymentMessage || PAYMENT_STATUS_FALLBACK_MESSAGES[booking.paymentStatus]}
        </p>
      </div>
    );
  }

  if (state === 'awaiting-buyer') {
    return (
      <div className="flex flex-col items-start gap-1">
        <h3 className="font-semibold">Waiting for buyer payment</h3>
        <p className="text-sm text-slate-500">
          The buyer hasn&apos;t paid into escrow yet. You&apos;ll be notified once payment is received.
        </p>
      </div>
    );
  }

  if (state === 'awaiting-approval') {
    return (
      <div className="flex flex-col items-start gap-1">
        <h3 className="font-semibold">Awaiting supplier approval</h3>
        <p className="text-sm text-slate-500">
          Your booking is awaiting approval. Once the supplier approves it, you can pay into the
          escrow account.
        </p>
      </div>
    );
  }

  if (state === 'awaiting-link') {
    return (
      <>
        <h3 className="font-semibold">Preparing your payment</h3>
        <p className="text-sm text-slate-500">
          Your booking is approved. We&apos;re generating your secure PayScrow payment link — this
          usually takes only a few moments.
        </p>
      </>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <h3 className="font-semibold">Complete payment to continue</h3>
      <p className="text-sm text-slate-500">
        Your booking has been approved. Fund escrow via PayScrow to continue processing.
      </p>
      <Button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          window.open(booking.paymentLink as string, '_blank', 'noopener,noreferrer');
        }}
      >
        Complete payment
      </Button>
    </div>
  );
}
