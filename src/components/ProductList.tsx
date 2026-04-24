import React, { useState } from 'react';
import { productService } from '../services/firestoreService';
import { deletionService } from '../services/deletionService';
import { Product, Agent, Sale } from '../types';
import { handleFirestoreError } from '../lib/firestoreUtils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Plus, Edit, Trash2, Search, Download, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { exportProducts } from '../lib/exportUtils';
import { analyzeInventory } from '../lib/inventoryAnalysis';
import { filterProductsByText } from '../services/searchService';
import { SEARCH_CONFIG } from '../config/searchConfig';
import { format } from 'date-fns';

import RecycleBin from './RecycleBin';

interface ProductListProps {
  products: Product[];
  agents: Agent[];
  sales: Sale[];
}

function ProductList({ products, agents, sales }: ProductListProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const handleExport = () => {
    exportProducts(products, agents);
  };

  const filteredProducts = filterProductsByText(products, searchTerm);

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const productData = {
      name: formData.get('name') as string,
      sku: formData.get('sku') as string,
      category: formData.get('category') as string,
      distributorPrice: formData.get('distributorPrice') ? Number(formData.get('distributorPrice')) : 0,
      agentPrice: formData.get('agentPrice') ? Number(formData.get('agentPrice')) : 0,
      sellingPrice: formData.get('sellingPrice') ? Number(formData.get('sellingPrice')) : 0,
      stock: formData.get('stock') ? Number(formData.get('stock')) : 0,
      agentId: formData.get('agentId') as string,
      description: formData.get('description') as string,
    };

    console.log('Attempting to save product:', productData);
    try {
      if (editingProduct?.id) {
        await productService.save(productData, editingProduct.id);
      } else {
        await productService.save(productData);
      }
      console.log('Product saved successfully');
      alert('儲存成功！');
      setIsAddOpen(false);
      setEditingProduct(null);
    } catch (error) {
      console.error('Save error:', error);
      alert('儲存失敗，請檢查權限或網路連線。');
    }
  };

  const handleDelete = async (id: string, force: boolean = false) => {
    if (!force && !confirm('確定要執行項目操作嗎？')) return;
    try {
      const result = await deletionService.deleteItem('product', id, { force });
      
      if (!result.success && result.type === 'blocked' && result.canForce) {
        if (confirm(`${result.message}\n\n是否要【強制刪除】？這動作不可逆轉，且可能導致資料不一致。`)) {
          handleDelete(id, true);
        }
      } else {
        alert(result.message);
      }
    } catch (error) {
      console.error('Delete error:', error);
      alert('刪除失敗。');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜尋產品名稱或 SKU..."
            className="pl-8"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <RecycleBin type="product" />
          <Button variant="outline" onClick={handleExport} className="rounded-lg border-border-natural text-text-muted hover:bg-accent/10">
            <Download className="mr-2 h-4 w-4" /> 匯出產品 Excel
          </Button>
          <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingProduct(null); }}>
            <DialogTrigger
              render={
                <Button onClick={() => setIsAddOpen(true)} className="btn-natural" />
              }
            >
              <Plus className="mr-2 h-4 w-4" /> 新增產品
            </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>{editingProduct ? '編輯產品' : '新增產品'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="name" className="text-right">名稱*</Label>
                <Input id="name" name="name" defaultValue={editingProduct?.name} className="col-span-3" required />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="sku" className="text-right">SKU</Label>
                <Input id="sku" name="sku" defaultValue={editingProduct?.sku} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="category" className="text-right">分類</Label>
                <Input id="category" name="category" defaultValue={editingProduct?.category} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="distributorPrice" className="text-right text-xs">經銷價(成本)</Label>
                <Input id="distributorPrice" name="distributorPrice" type="number" step="0.01" defaultValue={editingProduct?.distributorPrice} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="agentPrice" className="text-right text-xs">代理價</Label>
                <Input id="agentPrice" name="agentPrice" type="number" step="0.01" defaultValue={editingProduct?.agentPrice} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="sellingPrice" className="text-right text-xs">零售價</Label>
                <Input id="sellingPrice" name="sellingPrice" type="number" step="0.01" defaultValue={editingProduct?.sellingPrice} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="stock" className="text-right">庫存</Label>
                <Input id="stock" name="stock" type="number" defaultValue={editingProduct?.stock} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="agentId" className="text-right">代理商</Label>
                <select id="agentId" name="agentId" defaultValue={editingProduct?.agentId} className="col-span-3 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  <option value="">選擇代理商</option>
                  {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="description" className="text-right">備註</Label>
                <Input id="description" name="description" defaultValue={editingProduct?.description} className="col-span-3" />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>取消</Button>
                <Button type="submit" className="btn-natural">儲存</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>

    <div className="rounded-md border border-border-natural bg-white overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-sidebar-bg">
            <TableRow>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">產品名稱</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">SKU</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">庫存狀態</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">經銷價(成本)</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">代理價</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">零售價</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">庫存</TableHead>
              <TableHead className="text-center text-text-muted uppercase text-xs font-bold tracking-wider">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredProducts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  找不到產品資料
                </TableCell>
              </TableRow>
            ) : (
              filteredProducts.map((product) => {
                // 準備銷售數據進行分析
                const productSales = sales.filter(s => s.productId === product.id);
                const salesDataMap = productSales.reduce((acc, sale) => {
                  const date = format(new Date(sale.saleDate), 'yyyy-MM-dd');
                  acc[date] = (acc[date] || 0) + sale.quantity;
                  return acc;
                }, {} as Record<string, number>);
                const salesData = Object.entries(salesDataMap).map(([date, qty]) => ({ date, qty }));
                
                const analysis = analyzeInventory({ currentStock: product.stock, salesData });

                return (
                  <TableRow key={product.id} className="hover:bg-slate-50 transition-colors">
                    <TableCell>
                      <div>
                        <div className="font-bold text-text-main">{product.name}</div>
                        {product.category && (
                          <span className="badge-neutral mt-1 inline-block">{product.category}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <code className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-600">
                        {product.sku || 'NO-SKU'}
                      </code>
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="flex flex-col gap-1">
                        <div className={`flex items-center gap-1.5 text-[11px] font-black ${
                          analysis.status === 'danger' ? 'text-red-600' :
                          analysis.status === 'trending' ? 'text-orange-600' :
                          analysis.status === 'warning' ? 'text-yellow-600' :
                          'text-green-600'
                        }`}>
                          {analysis.status === 'danger' && <AlertTriangle className="h-3 w-3" />}
                          {analysis.status === 'trending' && <TrendingUp className="h-3 w-3" />}
                          {analysis.status === 'normal' && <CheckCircle2 className="h-3 w-3" />}
                          {analysis.statusLabel}
                        </div>
                        {analysis.warning && (
                          <div className="text-[9px] font-bold text-text-muted bg-slate-100 px-1.5 py-0.5 rounded-md inline-block w-fit">
                            {analysis.warning}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-500">${product.distributorPrice.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-mono text-accent font-medium">${product.agentPrice.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-mono font-bold">${product.sellingPrice.toLocaleString()}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end">
                        <span className={`font-mono font-bold ${product.stock < SEARCH_CONFIG.dashboard.lowStockThreshold ? 'text-red-500' : 'text-text-main'}`}>
                          {product.stock}
                        </span>
                        {analysis.shouldRestock && (
                          <span className="text-[10px] text-orange-500 font-bold uppercase">建議補貨: {analysis.restockQty}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex justify-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent/10 hover:text-accent" onClick={() => { setEditingProduct(product); setIsAddOpen(true); }}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-red-500 hover:bg-red-50 hover:text-red-600" onClick={() => handleDelete(product.id!)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default React.memo(ProductList);
