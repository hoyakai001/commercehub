import { doc, writeBatch, serverTimestamp, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS } from '../config/collections';
import type { Sale } from '../types';

type SummaryInput = Pick<Sale, 'totalPrice' | 'saleDate'>;
type Delta = 1 | -1;

function monthKey(saleDate: string): string {
  return saleDate.substring(0, 7); // 'YYYY-MM'
}

async function mutateSummary(sale: SummaryInput, delta: Delta): Promise<void> {
  const key = monthKey(sale.saleDate);
  const ref = doc(db, COLLECTIONS.reportsSummary, key);
  const batch = writeBatch(db);
  batch.set(ref, {
    totalRevenue: increment(sale.totalPrice * delta),
    totalOrders:  increment(delta),
    updatedAt:    serverTimestamp(),
  }, { merge: true });
  await batch.commit();
}

/**
 * Aggregation writes for reports_summary collection.
 * Called defensively (try-catch at call site) — never blocks the primary operation.
 */
export const summaryService = {
  addSaleToSummary(sale: SummaryInput): Promise<void> {
    return mutateSummary(sale, 1);
  },
  removeSaleFromSummary(sale: SummaryInput): Promise<void> {
    return mutateSummary(sale, -1);
  },
};
