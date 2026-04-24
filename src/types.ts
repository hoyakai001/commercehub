export interface Product {
  id?: string;
  name: string;
  sku?: string;
  category?: string;
  distributorPrice: number;
  agentPrice: number;
  sellingPrice: number;
  stock: number;
  agentId?: string;
  description?: string;
  createdAt?: string;
  deleted?: boolean;
  deletedAt?: string;
}

export interface Agent {
  id?: string;
  name: string;
  contact?: string;
  commissionRate?: number;
  commissionAmount?: number;
  level?: 'VIP' | '總代' | '一般';
  region?: string;
  createdAt?: string;
  deleted?: boolean;
  deletedAt?: string;
}

export interface Customer {
  id?: string;
  name: string;
  category: '散戶' | '朋友' | '親友' | '網路' | '其他';
  phone?: string;
  address?: string;
  email?: string;
  createdAt?: string;
  deleted?: boolean;
  deletedAt?: string;
}

export interface CartItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  distributorPrice: number;
  agentPrice: number;
}

export interface Sale {
  id?: string;
  orderId?: string;
  productId: string;
  productName: string;
  customerId?: string;
  customerName?: string;
  channel: '蝦皮' | '官網' | '實體' | 'Facebook' | 'Instagram' | 'Threads' | '其他';
  status: '已完成' | '退貨' | '銷毀';
  deliveryMethod: '面交' | '自取' | '超商' | '宅配' | '其他';
  shippingFee: number;
  shippingFeeType: '賣家付' | '買家付';
  discount: number;
  shippingStatus: '待發貨' | '已發貨' | '已送達' | '無須發貨';
  quantity: number;
  distributorPrice: number;
  agentPrice: number;
  unitPrice: number;
  totalPrice: number;
  saleDate: string;
  agentId?: string;
  agentName?: string;
  createdAt?: string;
  deleted?: boolean;
  deletedAt?: string;
}

// ─── Subscription & Auth ──────────────────────────────────
export type AccountStatus = 'pending' | 'active' | 'expired' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'staff';
  // Account lifecycle
  status: AccountStatus;
  expireAt?: string;          // ISO 8601 date string — when the account expires
  isLifetime?: boolean;       // true = never expires (ignores expireAt)
  // Permissions (array of permission keys from PERMISSIONS config)
  permissions?: string[];
  // Security
  mfaEnabled?: boolean;
  mfaResetRequired?: boolean; // Admin-triggered force re-enroll
  // Audit
  approvedAt?: any;
  approvedBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AppLog {
  id?: string;
  type: 'CREATE' | 'DELETE' | 'UPDATE' | 'RESTORE';
  collection: string;
  targetId: string;
  user: string;
  createdAt: any;
  detail: string;
  ipAddress?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface ErrorLog {
  id?: string;
  errorMessage: string;
  functionName: string;
  user: string;
  createdAt: any;
  stack?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}
