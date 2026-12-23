// Cocokkan saldo: selisih antara saldo asli (dilihat di aplikasi e-wallet atau bank) dan saldo menurut Buku Kas.
import { balances } from './calc.js';

export function reconcile(s, walletId, actual) {
  const book = balances(s).bal[walletId] || 0;
  return { book, actual, diff: actual - book };
}
