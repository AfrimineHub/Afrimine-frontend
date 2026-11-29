import type { WalletBalance, WalletTransaction } from './walletTypes';
import { isAxiosError } from 'axios';
import { getApiErrorMessage } from '@/lib/api/errors';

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

export function normalizeWalletBalance(raw: unknown): WalletBalance {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    availableBalance: pickNumber(r, ['availableBalance', 'available']) ?? 0,
    pendingBalance: pickNumber(r, ['pendingBalance', 'pending']) ?? 0,
    currency: pickString(r, ['currency']) ?? 'NGN',
  };
}

function normalizeWalletTransaction(raw: unknown): WalletTransaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = pickString(r, ['id']);
  if (!id) return null;
  const typeRaw = pickString(r, ['type'])?.toLowerCase();
  const type: WalletTransaction['type'] = typeRaw === 'debit' ? 'debit' : 'credit';
  return {
    id,
    type,
    amount: pickNumber(r, ['amount']) ?? 0,
    description: pickString(r, ['description']) ?? '—',
    reference: pickString(r, ['reference']) ?? '—',
    currency: pickString(r, ['currency']) ?? 'NGN',
    createdAt: pickString(r, ['createdAt']) ?? '',
  };
}

export function normalizeWalletTransactionsList(raw: unknown): WalletTransaction[] {
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).items)
      ? ((raw as Record<string, unknown>).items as unknown[])
      : [];
  return items.map(normalizeWalletTransaction).filter((t): t is WalletTransaction => t !== null);
}

export function formatWalletAmount(amount: number, currency?: string | null): string {
  const symbol = currency?.trim().toUpperCase() === 'USD' ? '$' : '₦';
  return `${symbol}${amount.toLocaleString()}`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return iso || '—';
  return d.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export interface WalletTransactionRow {
  id: string;
  date: string;
  createdAt: string;
  description: string;
  reference: string;
  amount: string;
  type: 'credit' | 'debit';
}

export function mapWalletTransactionToRow(tx: WalletTransaction): WalletTransactionRow {
  const sign = tx.type === 'debit' ? '-' : '+';
  return {
    id: tx.id,
    date: formatDateTime(tx.createdAt),
    createdAt: tx.createdAt,
    description: tx.description,
    reference: tx.reference,
    amount: `${sign}${formatWalletAmount(tx.amount, tx.currency)}`,
    type: tx.type,
  };
}

export const WALLET_TRANSACTION_TYPE_STYLES: Record<'credit' | 'debit', string> = {
  credit: 'bg-emerald-50 text-emerald-800',
  debit: 'bg-red-50 text-red-700',
};

/** Status + message from an Axios error. Checks message, then detail, then title. */
export function readApiError(err: unknown, fallback: string): { status?: number; message: string } {
  if (isAxiosError(err)) {
    const body = err.response?.data as unknown;
    let message: string | undefined;
    if (typeof body === 'string' && body.trim()) {
      message = body.trim();
    } else if (body && typeof body === 'object') {
      for (const key of ['message', 'detail', 'title']) {
        const v = (body as Record<string, unknown>)[key];
        if (typeof v === 'string' && v.trim()) {
          message = v.trim();
          break;
        }
      }
    }
    return { status: err.response?.status, message: message ?? getApiErrorMessage(err, fallback) };
  }
  return { message: getApiErrorMessage(err, fallback) };
}

/** "Please wait N seconds before requesting another code." → N */
export function parseWaitSeconds(message: string): number | null {
  const m = message.match(/(\d+)\s*second/i);
  return m ? Number(m[1]) : null;
}

/** Errors after which the code is dead and the user must request a new one. */
export function isWithdrawalCodeInvalidated(message: string): boolean {
  const s = message.toLowerCase();
  return (
    s.startsWith('verification code expired') ||
    s.startsWith('too many invalid attempts') ||
    s.startsWith('verification code required')
  );
}