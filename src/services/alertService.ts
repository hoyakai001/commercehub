import { ALERT_CONFIG } from '../config/env';
import { logService } from './logService';

export type AlertLevel = 'info' | 'warn' | 'error';

export interface AlertPayload {
  level: AlertLevel;
  message: string;
  source?: string;
  detail?: string;
}

/**
 * 系統異常通知入口。
 * 目前只寫 console + errorLog；provider 設定好後再接真實 webhook。
 * VITE_ALERT_ENABLED=false 時完全靜默，不影響主流程。
 */
export async function sendAlert(payload: AlertPayload): Promise<void> {
  if (!ALERT_CONFIG.enabled) return;

  const { level, message, source = 'system', detail } = payload;
  const text = `[${level.toUpperCase()}] ${source}: ${message}${detail ? ` — ${detail}` : ''}`;

  try {
    if (level === 'error') {
      await logService.logError(message, source, detail);
    }

    if (ALERT_CONFIG.provider === 'none') {
      console.warn('[alertService]', text);
      return;
    }

    // 預留接口：之後根據 ALERT_CONFIG.provider 分流
    // case 'telegram': await sendTelegramAlert(text);
    // case 'slack':    await sendSlackAlert(text);
    // case 'webhook':  await sendWebhookAlert(text);
    console.warn('[alertService] provider not yet wired:', ALERT_CONFIG.provider, text);
  } catch (err) {
    // 通知失敗不能拖垮主流程
    console.error('[alertService] failed to send alert:', err);
  }
}
