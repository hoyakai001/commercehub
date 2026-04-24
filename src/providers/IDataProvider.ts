/**
 * DataProvider Interface — Business logic talks to this, not Firestore directly.
 * To migrate to Supabase / PostgreSQL, create a new class implementing this interface
 * and swap the provider in firestoreService.ts.
 */
export interface QueryOptions {
  orderField?: string;
  orderDir?: 'asc' | 'desc';
  limitTo?: number;
  includeDeleted?: boolean;
}

export interface WriteResult {
  success: boolean;
  message?: string;
}

export interface BulkResult extends WriteResult {
  count: number;
}

export interface IDataProvider<T = any> {
  /** Fetch all documents (excludes soft-deleted by default) */
  getAll(opts?: QueryOptions): Promise<T[]>;

  /** Fetch single document by ID */
  getById(id: string): Promise<T | null>;

  /** Create (no id) or update (with id) a document. Returns doc id. */
  save(data: Partial<T>, id?: string): Promise<string>;

  /** Partial field update */
  updateFields(id: string, fields: Partial<T>): Promise<string>;

  /** Hard delete — permanent */
  delete(id: string): Promise<WriteResult>;

  /** Soft delete — sets deleted:true */
  softDelete(id: string): Promise<WriteResult>;

  /** Restore soft-deleted document */
  restore(id: string): Promise<WriteResult>;

  /** Batch hard-delete */
  deleteMultiple(ids: string[]): Promise<BulkResult>;

  /** Count documents where field == value */
  countByField(field: string, value: any, excludeDeleted?: boolean): Promise<number>;

  /** Real-time subscription. Returns unsubscribe function. */
  subscribe(
    callback: (data: T[]) => void,
    opts?: QueryOptions
  ): () => void;
}
