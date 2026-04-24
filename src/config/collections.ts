export const COLLECTIONS = {
  products:        'products',
  sales:           'sales',
  customers:       'customers',
  agents:          'agents',
  users:           'users',
  logs:            'logs',
  errorLogs:       'error_logs',
  backups:         'backups',
  backupsAlt:      '_backups',
  archiveSales:    'archive_sales',
  archiveProducts: 'archive_products',
  subscriptions:   'subscriptions',
  reports:         'reports',
  reportsSummary:  'reports_summary',
  test:            'test',
} as const;

export type CollectionName = typeof COLLECTIONS[keyof typeof COLLECTIONS];
