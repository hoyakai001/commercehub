/**
 * Search Service — all filter / search functions for the application.
 *
 * UI components must NOT build filter logic inline. They call these functions
 * and render whatever is returned. Empty arrays → show Empty State in the UI.
 */

import { startOfDay, endOfDay, isWithinInterval, parseISO } from 'date-fns';
import type { Sale, Product, Customer, Agent, AppLog, UserProfile } from '../types';

// ─── Primitive ───────────────────────────────────────────────────────────────

/** Case-insensitive substring match. */
function matches(value: string | undefined | null, term: string): boolean {
  if (!term) return true;
  return (value ?? '').toLowerCase().includes(term.toLowerCase());
}

// ─── Sales ───────────────────────────────────────────────────────────────────

/**
 * Filter sales by an inclusive date range (ISO date strings).
 * Returns all sales when startDate or endDate is absent.
 */
export function filterSalesByDateRange(
  sales: Sale[],
  startDate: string,
  endDate: string,
): Sale[] {
  if (!startDate || !endDate) return sales;
  try {
    const start = startOfDay(parseISO(startDate));
    const end   = endOfDay(parseISO(endDate));
    return sales.filter(s => {
      try {
        return isWithinInterval(parseISO(s.saleDate), { start, end });
      } catch {
        return false;
      }
    });
  } catch {
    return sales;
  }
}

/**
 * Filter sales by a free-text term across productName, customerName, agentName.
 */
export function filterSalesByText(sales: Sale[], term: string): Sale[] {
  if (!term) return sales;
  return sales.filter(s =>
    matches(s.productName, term) ||
    matches(s.customerName, term) ||
    matches(s.agentName, term),
  );
}

// ─── Products ────────────────────────────────────────────────────────────────

/**
 * Filter products by name or SKU (case-insensitive).
 */
export function filterProductsByText(products: Product[], term: string): Product[] {
  if (!term) return products;
  return products.filter(p =>
    matches(p.name, term) ||
    matches(p.sku, term),
  );
}

// ─── Customers ───────────────────────────────────────────────────────────────

/**
 * Filter customers by name (case-insensitive) or exact phone substring.
 */
export function filterCustomersByText(customers: Customer[], term: string): Customer[] {
  if (!term) return customers;
  return customers.filter(c =>
    matches(c.name, term) ||
    (c.phone ?? '').includes(term),
  );
}

// ─── Logs ────────────────────────────────────────────────────────────────────

/**
 * Filter logs by free text (user / detail / targetId) AND optional type / collection.
 * Pass 'ALL' to skip type or collection filtering.
 */
export function filterLogs(
  logs: AppLog[],
  term: string,
  type: string,
  collection: string,
): AppLog[] {
  return logs.filter(log => {
    const matchesText =
      !term ||
      matches(log.user, term) ||
      matches(log.detail, term) ||
      matches(log.targetId, term);
    const matchesType = type === 'ALL' || log.type === type;
    const matchesCol  = collection === 'ALL' || log.collection === collection;
    return matchesText && matchesType && matchesCol;
  });
}

// ─── Agents ──────────────────────────────────────────────────────────────────

/**
 * Filter agents by name (case-insensitive).
 */
export function filterAgentsByText(agents: Agent[], term: string): Agent[] {
  if (!term) return agents;
  return agents.filter(a => matches(a.name, term));
}

// ─── Users (AdminPanel) ───────────────────────────────────────────────────────

/**
 * Filter user profiles by name or email (case-insensitive).
 */
export function filterUsers(users: UserProfile[], query: string): UserProfile[] {
  const q = query.trim();
  if (!q) return users;
  return users.filter(u =>
    matches(u.name, q) ||
    matches(u.email, q),
  );
}
