/**
 * Centralized date preset calculator.
 * All presets are computed from getServerNow() — never from client Date.
 *
 * Definitions:
 *   today     = today 00:00 → 23:59:59
 *   yesterday = yesterday 00:00 → 23:59:59
 *   week      = this week's start → today 23:59:59
 *   month     = 1st of this month → today 23:59:59
 */

import { startOfDay, endOfDay, startOfWeek, startOfMonth, subDays } from 'date-fns';
import { getServerNow } from './serverTime';

export type DatePreset = 'today' | 'yesterday' | 'week' | 'month';

export interface DateRange {
  start: Date;
  end: Date;
}

export function getPresetRange(preset: DatePreset): DateRange {
  const now = getServerNow();

  switch (preset) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) };

    case 'yesterday': {
      const yesterday = subDays(now, 1);
      return { start: startOfDay(yesterday), end: endOfDay(yesterday) };
    }

    case 'week':
      // 本週起始日 → 今天結束 (週一為起始)
      return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfDay(now) };

    case 'month':
      // 本月 1 日 → 今天結束
      return { start: startOfMonth(now), end: endOfDay(now) };
  }
}
