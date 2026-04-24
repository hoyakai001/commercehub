export interface LogCleanupTarget {
  collection: string;
  label:      string;
  enabled:    boolean;
}

export interface LogCleanupConfig {
  allowedCollections: LogCleanupTarget[];
  confirmToken:       string;
  batchSize:          number;
  // Future extensions — NOT active. Flip _futureHooks.preBackupEnabled=true when ready.
  _futureHooks: {
    preBackupEnabled: boolean;
    ttlDays:          number | null; // null = delete all matching docs
    scheduleEnabled:  boolean;
  };
}

export const LOG_CLEANUP_CONFIG: LogCleanupConfig = {
  confirmToken: 'DELETE',
  batchSize:    400,
  allowedCollections: [
    { collection: 'logs',       label: '操作日誌 (logs)',       enabled: true },
    { collection: 'error_logs', label: '錯誤日誌 (error_logs)', enabled: true },
  ],
  _futureHooks: {
    preBackupEnabled: false, // set true to trigger backup before cleanup
    ttlDays:          null,  // future: only delete docs older than N days
    scheduleEnabled:  false, // future: cron-based auto cleanup
  },
};
