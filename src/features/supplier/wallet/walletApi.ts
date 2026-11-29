import { apiClient } from '@/lib/api/client';
import type { 
  WithdrawalRequestPayload,
  WithdrawalOtpResponse,
  WithdrawalOtpPayload,
} from './walletTypes';

const WALLET_BASE = '/wallet';

export async function fetchWalletBalance(): Promise<unknown> {
  const res = await apiClient.get(`${WALLET_BASE}/balance`);
  return res.data?.data ?? res.data;
}

export async function fetchWalletTransactions(): Promise<unknown> {
  const res = await apiClient.get(`${WALLET_BASE}/transactions`);
  return res.data?.data ?? res.data;
}

export async function requestWithdrawal(payload: WithdrawalRequestPayload): Promise<string> {
  const res = await apiClient.post(`${WALLET_BASE}/withdrawal`, payload);
  return res.data?.data ?? res.data?.message ?? 'Withdrawal request submitted.';
}

export async function requestWithdrawalOtp(
  payload: WithdrawalOtpPayload,
): Promise<WithdrawalOtpResponse> {
  const res = await apiClient.post(`${WALLET_BASE}/withdrawal/otp`, payload);
  const d = (res.data?.data ?? res.data ?? {}) as Record<string, unknown>;
  return {
    sentTo: typeof d.sentTo === 'string' ? d.sentTo : '',
    expiresAt: typeof d.expiresAt === 'string' ? d.expiresAt : '',
  };
}