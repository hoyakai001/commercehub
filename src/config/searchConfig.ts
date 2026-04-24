/**
 * Search & display configuration — single source of truth for all limits,
 * thresholds, and field mappings used by searchService and UI components.
 *
 * Change values here; never hardcode them in components or services.
 */

export const SEARCH_CONFIG = {
  dashboard: {
    /** How many trailing days to show on the sales trend chart */
    chartDays: 7,
    /** Max items in the "Top Selling Products" list */
    topProductsLimit: 5,
    /** Max items in the "Agent Performance" list */
    topAgentsLimit: 5,
    /** Max items in the inventory distribution chart */
    inventoryPreviewLimit: 5,
    /** Max rows in the recent-sales table on the dashboard */
    recentSalesLimit: 50,
    /** Stock level below which a product is flagged as "low stock" */
    lowStockThreshold: 10,
    /** Inventory name truncation length (chars) */
    inventoryNameMaxLength: 8,
  },
  reports: {
    /** Max rows rendered in the sales report table */
    salesTableLimit: 300,
  },
  logs: {
    /** Rows per page in the log viewer */
    itemsPerPage: 10,
    /** How many recent log entries to fetch from Firestore */
    fetchLimit: 200,
  },
} as const;
