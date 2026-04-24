import type { Sale } from '../types';

// ─── Enriched type ────────────────────────────────────────────────────────────

/**
 * Sale enriched with all derived business fields.
 * This is the canonical shape for any business calculation.
 * Do NOT recompute these fields elsewhere — use enrichSale().
 */
export interface SaleCalc extends Sale {
  salesCost:          number; // distributorPrice × quantity
  sellerShippingCost: number; // shippingFee if seller pays, else 0
  profit:             number; // totalPrice - salesCost - sellerShippingCost
  grossMargin:        number; // profit / totalPrice (0–1 ratio)
}

// ─── Core calculation (single source of truth) ───────────────────────────────

/**
 * Derives all business metrics for a single sale.
 * Every profit/margin value in the system must trace back here.
 */
export function enrichSale(s: Sale): SaleCalc {
  const salesCost          = s.distributorPrice * s.quantity;
  const sellerShippingCost = s.shippingFeeType === '賣家付' ? (s.shippingFee || 0) : 0;
  const profit             = s.totalPrice - salesCost - sellerShippingCost;
  const grossMargin        = s.totalPrice === 0 ? 0 : profit / s.totalPrice;
  return { ...s, salesCost, sellerShippingCost, profit, grossMargin };
}

// ─── Consistency detection ────────────────────────────────────────────────────

export interface SaleCalcDrift {
  id:         string | undefined;
  orderId:    string | undefined;
  uiProfit:   number;
  calcProfit: number;
  delta:      number;
}

/**
 * Compares UI-computed profit values against the canonical enrichSale formula.
 * Returns only rows where the values diverge (delta > 0.001).
 * Use this in dev/admin tooling to detect formula drift between layers.
 */
export function detectProfitDrift(
  rows: Array<Sale & { profit: number }>,
): SaleCalcDrift[] {
  return rows
    .map(r => {
      const calcProfit = enrichSale(r).profit;
      return {
        id:         r.id,
        orderId:    r.orderId,
        uiProfit:   r.profit,
        calcProfit,
        delta:      r.profit - calcProfit,
      };
    })
    .filter(d => Math.abs(d.delta) > 0.001);
}

// ─── Future UI adapter (not active) ──────────────────────────────────────────

/**
 * Future-ready adapter: maps a raw Sale to the enriched shape UI components need.
 *
 * NOT active — UI (ReportPage useMemo) still computes profit inline.
 * When UI migration is ready, replace the inline useMemo transform with this.
 *
 * Calling this function has no side effects and is safe to call from anywhere.
 */
export function adaptSaleForUI(sale: Sale): SaleCalc {
  return enrichSale(sale);
}
