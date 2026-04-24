const get = (key: string, fallback = ''): string =>
  (import.meta.env[key] as string) || fallback;

export const AUTH_ERRORS: Record<string, string> = {
  'auth/email-already-in-use':    '此 Email 已被註冊，請直接登入或使用其他信箱。',
  'auth/invalid-email':           'Email 格式不正確，請重新輸入。',
  'auth/weak-password':           '密碼強度不足，請使用至少 6 個字元。',
  'auth/user-not-found':          '找不到此帳號，請確認 Email 或重新註冊。',
  'auth/wrong-password':          '密碼錯誤，請再試一次或使用忘記密碼。',
  'auth/invalid-credential':      'Email 或密碼錯誤，請再試一次。',
  'auth/too-many-requests':       '嘗試次數過多，帳號已暫時鎖定，請稍後再試。',
  'auth/user-disabled':           '此帳號已被停用，請聯絡系統管理員。',
  'auth/network-request-failed':  '網路連線失敗，請檢查網路後再試。',
  'auth/operation-not-allowed':   '此登入方式未啟用，請聯絡管理員。',
  'auth/requires-recent-login':   '此操作需要重新登入，請登出後再試。',
  'auth/popup-closed-by-user':    '登入視窗被關閉，請重新操作。',
};

export const mapAuthError = (code: string): string =>
  AUTH_ERRORS[code] ?? `登入失敗（${code}），請聯絡 ${ENV.supportContact}`;

export const ENV = {
  appTitle:             get('VITE_APP_TITLE',       '電商管理系統'),
  appDescription:       get('VITE_APP_DESCRIPTION', '電商後台管理平台'),
  exportPrefix:         get('VITE_EXPORT_PREFIX',   '電商管理系統'),
  supportContact:       get('VITE_SUPPORT_CONTACT', 'support@example.com'),
  adminBootstrapSecret: get('VITE_ADMIN_BOOTSTRAP_SECRET', ''),
  firebase: {
    apiKey: get('VITE_FIREBASE_API_KEY'),
    authDomain: get('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: get('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: get('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: get('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: get('VITE_FIREBASE_APP_ID'),
    databaseId: get('VITE_FIREBASE_DATABASE_ID'),
  },
} as const;

const VALID_ROLE_MOCKS = ['admin', 'trial', 'expired'] as const;
type RoleMock = typeof VALID_ROLE_MOCKS[number] | null;

export const DEV_CONTROL: {
  DEV_ADMIN_MODE: boolean;
  DEV_ROLE_MOCK: RoleMock;
} = {
  DEV_ADMIN_MODE: import.meta.env.VITE_DEV_ADMIN_MODE === 'true',
  DEV_ROLE_MOCK: (VALID_ROLE_MOCKS as readonly string[]).includes(import.meta.env.VITE_DEV_ROLE_MOCK)
    ? (import.meta.env.VITE_DEV_ROLE_MOCK as RoleMock)
    : null,
};

export const SUBSCRIPTION_UI = {
  warningThresholdMs: 3 * 24 * 60 * 60 * 1000, // 3 days in ms
  // Display precision tiers (in seconds). Controls which unit pair is shown.
  // > dayThresholdSec  → "X 天 Y 時"
  // > hourThresholdSec → "X 時 Y 分"
  // ≤ hourThresholdSec → "X 分 Y 秒"
  countdownTiers: {
    dayThresholdSec:  86400, // 1 day
    hourThresholdSec: 3600,  // 1 hour
  },
  labels: {
    permanent:    '永久授權',
    expired:      '授權已過期',
    upgrade:      '聯絡升級方案',
    expiringSoon: '即將到期',
    remaining:    '授權剩餘',
    status:       '授權狀態',
  },
} as const;

// Backup system — all automation is OFF by default.
// Set VITE_BACKUP_AUTO_ENABLED=true in .env to enable auto-backup.
export const BACKUP_CONFIG = {
  autoBackupEnabled:    import.meta.env.VITE_BACKUP_AUTO_ENABLED === 'true',
  maxVersionsRetained:  Number(get('VITE_BACKUP_MAX_VERSIONS', '30')),
} as const;

// ── Account registration defaults ────────────────────────────────────────────
export const AUTH_CONFIG = {
  /** Role assigned to every brand-new account. Never change without a migration. */
  newUserRole:   'staff'   as const,
  /** Status assigned to every brand-new account — requires admin approval to activate. */
  newUserStatus: 'pending' as const,
  /** Display name used when Firebase Auth provides no displayName. */
  fallbackDisplayName: 'Unnamed User',
} as const;

// ── RBAC error messages — role-split so admin sees technical detail, staff sees friendly text ──
export const RBAC_MESSAGES = {
  // Shown to staff when an operation is blocked
  deniedStaff:  '您沒有執行此操作的權限，請聯絡管理員。',
  // Shown to admin if a bug causes a permission check to fire against an admin account
  deniedAdmin:  '操作被拒絕：目前角色不具備此權限（管理員不應觸發此錯誤）。',
  // Appended to auth errors shown to admin for Firebase debugging
  authHintAdmin: '請至 Firebase 後台確認帳號角色與設定。',
  // Generic fallback shown to staff for unexpected auth errors
  authFallbackStaff: '系統發生異常，請聯絡管理員。',
} as const;

// ── AI Provider（前端只放公開設定，Key 絕對不放前端）────────────────────────
export const AI_CONFIG = {
  enabled:   import.meta.env.VITE_AI_ENABLED  === 'true',
  provider:  get('VITE_AI_PROVIDER',  'gemini') as 'openai' | 'anthropic' | 'gemini',
  proxyUrl:  get('VITE_AI_PROXY_URL', ''),
} as const;

// ── 系統異常通知（前端只放開關與 provider，webhook 在 server-only ENV）────
export const ALERT_CONFIG = {
  enabled:  import.meta.env.VITE_ALERT_ENABLED  === 'true',
  provider: get('VITE_ALERT_PROVIDER', 'none') as 'none' | 'telegram' | 'slack' | 'webhook',
} as const;

export const SERVER_TIME_CONFIG = {
  collection: '_system',
  docId:      'timesync',
  field:      'syncedAt',
} as const;

export const CONTACT_METHODS: {
  key: string;
  label: string;
  href: string;
  enabled: boolean;
}[] = [
  { key: 'email',     label: 'Email',     href: `mailto:${ENV.supportContact}`,         enabled: true  },
  { key: 'line',      label: 'Line',      href: get('VITE_CONTACT_LINE',      '#'),     enabled: false },
  { key: 'instagram', label: 'Instagram', href: get('VITE_CONTACT_IG',        '#'),     enabled: false },
  { key: 'facebook',  label: 'Facebook',  href: get('VITE_CONTACT_FB',        '#'),     enabled: false },
  { key: 'telegram',  label: 'Telegram',  href: get('VITE_CONTACT_TG',        '#'),     enabled: false },
  { key: 'phone',     label: '電話',       href: `tel:${get('VITE_CONTACT_PHONE', '')}`, enabled: false },
];
