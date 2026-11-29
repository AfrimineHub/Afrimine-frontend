import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/shared/buttons/Button';
import { Input } from '@/shared/inputs/Input';
import { 
  useRequestWithdrawalMutation,
  useRequestWithdrawalOtpMutation,
  } from '@/features/supplier/wallet/walletQueries';
import { 
  formatWalletAmount,
  isWithdrawalCodeInvalidated,
  parseWaitSeconds,
  readApiError, 
} from '@/features/supplier/wallet/walletUtils';
import { getApiErrorMessage } from '@/lib/api/errors';

interface RequestPayoutProps {
  availableAmount?: number;
  currency?: string | null;
  hasBankDetails: boolean;
}

interface LockedWithdrawal {
  amount: number;
  currency?: string;
}

const RESEND_COOLDOWN_MS = 60_000;
const OTP_PATTERN = /^\d{6}$/;

function secondsLeft(target: number | null, now: number): number {
  return target === null ? 0 : Math.max(0, Math.ceil((target - now) / 1000));
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const RequestPayout = ({ availableAmount, currency, hasBankDetails }: RequestPayoutProps) => {
  const [amount, setAmount] = useState('');
  const [otp, setOtp] = useState('');
  const [locked, setLocked] = useState<LockedWithdrawal | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const otpMutation = useRequestWithdrawalOtpMutation();
  const withdrawalMutation = useRequestWithdrawalMutation();

  const inOtpStep = locked !== null;
  const needsTick = inOtpStep || resendAt !== null;

  useEffect(() => {
    if (!needsTick) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [needsTick]);

  const resendSeconds = secondsLeft(resendAt, now);
  const expirySeconds = secondsLeft(expiresAt, now);
  const codeExpired = inOtpStep && expiresAt !== null && expirySeconds === 0;

  const resetToAmountStep = () => {
    setLocked(null);
    setOtp('');
    setSentTo('');
    setExpiresAt(null);
  };

  const requestCode = async (target: LockedWithdrawal) => {
    setError(null);
    setMessage(null);
    try {
      const res = await otpMutation.mutateAsync(target);
      const expiry = res.expiresAt ? new Date(res.expiresAt).getTime() : NaN;
      setLocked(target);
      setSentTo(res.sentTo);
      setExpiresAt(Number.isNaN(expiry) ? null : expiry);
      setOtp('');
      setNow(Date.now());
      setResendAt(Date.now() + RESEND_COOLDOWN_MS);
    } catch (err) {
      const { status, message: msg } = readApiError(err, 'Could not send verification code.');
      if (status === 429) {
        const wait = parseWaitSeconds(msg);
        if (wait) {
          setNow(Date.now());
          setResendAt(Date.now() + wait * 1000);
        }
      }
      setError(msg);
    }
  };

  const validateAmount = (): LockedWithdrawal | null => {
    if (!hasBankDetails) {
      setError('Add your bank account details before requesting a withdrawal.');
      return null;
    }
    const parsedAmount = Number(amount.replace(/,/g, ''));
    if (!parsedAmount || parsedAmount <= 0) {
      setError('Enter a valid withdrawal amount.');
      return null;
    }
    if (availableAmount != null && parsedAmount > availableAmount) {
      setError('Amount exceeds your available balance.');
      return null;
    }
    return { amount: parsedAmount, currency: currency ?? undefined };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);

    // Step 1: validate and email the code.
    if (!locked) {
      const target = validateAmount();
      if (target) await requestCode(target);
      return;
    }

    // Step 2: submit the withdrawal with the code.
    if (!OTP_PATTERN.test(otp)) {
      setError('Enter the 6-digit verification code.');
      return;
    }

    if (!hasBankDetails) {
      setError('Add your bank account details before requesting a withdrawal.');
      return;
    }

    const parsedAmount = Number(amount.replace(/,/g, ''));
    if (!parsedAmount || parsedAmount <= 0) {
      setError('Enter a valid withdrawal amount.');
      return;
    }

    if (availableAmount != null && parsedAmount > availableAmount) {
      setError('Amount exceeds your available balance.');
      return;
    }

    try {
      const result = await withdrawalMutation.mutateAsync({ ...locked, otp });
      setMessage(result || 'Withdrawal request submitted successfully.');
      resetToAmountStep();
      setAmount('');
    } catch (err) {
      const { message: msg } = readApiError(err, 'Could not submit withdrawal request.');
      if (isWithdrawalCodeInvalidated(msg)) {
        resetToAmountStep();
      }
      setError(msg);
    }
  };

  const handleResend = () => {
    if (locked) void requestCode(locked);
  };

  const handleChangeAmount = () => {
    // A new code request later invalidates this one server-side.
    resetToAmountStep();
    setError(null);
  };

  const busy = otpMutation.isPending || withdrawalMutation.isPending;

  return (
    <div className="bg-gray-500/10 p-8">
      <div className="p-4">
        <h3 className="font-bold text-3l text-gray-700">Request Withdrawal</h3>
        <p className="text-gray-500">
          Withdraw your available balance
          {availableAmount != null ? ` (${formatWalletAmount(availableAmount, currency)})` : ''}
        </p>
        <p className="mt-1 text-xs text-gray-400">
          Funds are sent to the bank account on file in your supplier profile.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g. 50000"
          disabled={inOtpStep}
        />

        {inOtpStep ? (
          <>
            <p className="text-sm text-gray-600">
              We sent a 6-digit code to <span className="font-medium">{sentTo || 'your email'}</span>.{' '}
              {codeExpired ? (
                <span className="text-red-600">The code has expired. Request a new one.</span>
              ) : expiresAt !== null ? (
                <>Expires in {formatClock(expirySeconds)}.</>
              ) : null}
            </p>
            <Input
              label="Verification code"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
            />
          </>
        ) : null}

        {message ? (
          <p className="text-sm text-green-700 rounded-lg border border-green-100 bg-green-50 px-4 py-3" role="status">
            {message}
          </p>
        ) : null}

        {error ? (
          <p className="text-sm text-red-600 rounded-lg border border-red-100 bg-red-50 px-4 py-3" role="alert">
            {error}
          </p>
        ) : null}

        <Button 
          type="submit" 
          fullWidth 
          disabled={busy || !hasBankDetails || (inOtpStep && (codeExpired || otp.length !== 6))}
        >
          {otpMutation.isPending
            ? 'Sending code…'
            : withdrawalMutation.isPending
              ? 'Submitting…'
              : inOtpStep
                ? 'Confirm withdrawal'
                : 'Send verification code'}
        </Button>
        {inOtpStep ? (
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={handleResend}
              disabled={busy || resendSeconds > 0}
            >
              {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
            </Button>
            <Button type="button" variant="secondary" onClick={handleChangeAmount} disabled={busy}>
              Change amount
            </Button>
          </div>
        ) : null}
      </form>
    </div>
  );
};