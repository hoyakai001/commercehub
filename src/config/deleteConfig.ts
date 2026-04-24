export interface DeletionRelation {
  collection: string;
  field: string;
  label: string;
}

export interface CollectionConfig {
  collectionName: string;
  label: string;
  related: DeletionRelation[];
  /** Permission key from PERMISSIONS registry required to delete items in this collection */
  deletePermission: string;
  /** Permission key required to restore soft-deleted items */
  restorePermission: string;
}

export interface DeleteConfig {
  softDelete: boolean;
  collections: {
    [key: string]: CollectionConfig;
  };
}

export const deleteConfig: DeleteConfig = {
  softDelete: true,
  collections: {
    product: {
      collectionName:    'products',
      label:             '商品',
      deletePermission:  'products.delete',
      restorePermission: 'products.edit',
      related: [
        { collection: 'sales', field: 'productId', label: '銷售訂單' },
      ],
    },
    customer: {
      collectionName:    'customers',
      label:             '客戶',
      deletePermission:  'customers.delete',
      restorePermission: 'customers.edit',
      related: [
        { collection: 'sales', field: 'customerId', label: '銷售訂單' },
      ],
    },
    agent: {
      collectionName:    'agents',
      label:             '代理商',
      deletePermission:  'agents.manage',
      restorePermission: 'agents.manage',
      related: [
        { collection: 'products', field: 'agentId', label: '商品' },
      ],
    },
    sale: {
      collectionName:    'sales',
      label:             '銷售訂單',
      deletePermission:  'sales.delete',
      restorePermission: 'sales.edit',
      related: [],
    },
  },
};
