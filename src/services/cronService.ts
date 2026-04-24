import {
  runAutoBackup,
  cleanOldBackups,
  cleanOldOrders,
  cleanInactiveProducts,
  cleanDuplicateOrders,
} from './maintenanceService';
import { logService } from './logService';

export type MaintenanceTask =
  | 'backup'
  | 'cleanBackups'
  | 'archiveOldOrders'
  | 'cleanInactiveProducts'
  | 'cleanDuplicateOrders'
  | 'cleanLogs';

export interface TaskResult {
  task: MaintenanceTask;
  success: boolean;
  message: string;
  affectedCount: number;
}

export interface TriggerResult {
  success: boolean;
  tasks: TaskResult[];
  totalAffected: number;
}

type TaskFn = () => Promise<{ success: boolean; message: string; affectedCount: number }>;

const TASK_REGISTRY: Record<MaintenanceTask, TaskFn> = {
  backup:                () => runAutoBackup(),
  cleanBackups:          () => cleanOldBackups(),
  archiveOldOrders:      () => cleanOldOrders(),
  cleanInactiveProducts: () => cleanInactiveProducts(),
  cleanDuplicateOrders:  () => cleanDuplicateOrders(),
  cleanLogs:             () =>
    logService.cleanOldLogs(30).then(n => ({
      success: true,
      message: `清理 ${n} 筆日誌`,
      affectedCount: n,
    })),
};

const ALL_TASKS: MaintenanceTask[] = [
  'backup',
  'cleanBackups',
  'archiveOldOrders',
  'cleanInactiveProducts',
  'cleanDuplicateOrders',
  'cleanLogs',
];

/**
 * Unified maintenance entry point.
 * Admin UI and future Cloud Functions both call this — business logic stays here,
 * not duplicated in the caller.
 */
export async function triggerMaintenance(
  tasks: MaintenanceTask[] = ALL_TASKS,
): Promise<TriggerResult> {
  const results: TaskResult[] = [];

  for (const task of tasks) {
    const fn = TASK_REGISTRY[task];
    if (!fn) continue;
    try {
      const r = await fn();
      results.push({ task, ...r });
    } catch (err: any) {
      results.push({ task, success: false, message: err.message ?? '未知錯誤', affectedCount: 0 });
    }
  }

  return {
    success: results.every(r => r.success),
    tasks: results,
    totalAffected: results.reduce((sum, r) => sum + r.affectedCount, 0),
  };
}
