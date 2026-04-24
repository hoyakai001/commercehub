import React, { useState, useMemo } from 'react';
import { saleService, decrementProductStock } from '../services/firestoreService';
import { deletionService } from '../services/deletionService';
import { summaryService } from '../services/summaryService';
import { Sale, Product, Agent, Customer, CartItem } from '../types';
import { handleFirestoreError } from '../lib/firestoreUtils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Plus, Download, Trash2, ShoppingCart, Package, User, CreditCard, Truck, Tag } from 'lucide-react';
import { format } from 'date-fns';
import { getServerNow } from '../lib/serverTime';
import { filterProductsByText, filterCustomersByText } from '../services/searchService';
import { SEARCH_CONFIG } from '../config/searchConfig';
import { exportSales } from '../lib/exportUtils';

import RecycleBin from './RecycleBin';

interface SaleListProps {
  sales: Sale[];
  products: Product[];
  agents: Agent[];
  customers: Customer[];
  canDo?: (permission: string) => boolean;
}

function SaleList({ sales, products, agents, customers, canDo }: SaleListProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedChannel, setSelectedChannel] = useState<'蝦皮' | '官網' | '實體' | 'Facebook' | 'Instagram' | 'Threads' | '其他'>('實體');
  const [selectedDelivery, setSelectedDelivery] = useState<'面交' | '自取' | '超商' | '宅配' | '其他'>('實體' as any);
  const [shippingFee, setShippingFee] = useState(0);
  const [shippingFeeType, setShippingFeeType] = useState<'賣家付' | '買家付'>('買家付');
  const [discount, setDiscount] = useState(0);
  const [shippingStatus, setShippingStatus] = useState<'待發貨' | '已發貨' | '已送達' | '無須發貨'>('無須發貨');
  const [saleDate, setSaleDate] = useState(() => format(getServerNow(), 'yyyy-MM-dd'));

  const [productSearch, setProductSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');

  const filteredProducts = filterProductsByText(products, productSearch);
  const filteredCustomers = filterCustomersByText(customers, customerSearch);

  const addToCart = (productId: string) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const existing = cart.find(item => item.productId === productId);
    if (existing) {
      setCart(cart.map(item => 
        item.productId === productId 
          ? { ...item, quantity: item.quantity + 1 } 
          : item
      ));
    } else {
      setCart([...cart, {
        productId: product.id!,
        productName: product.name,
        quantity: 1,
        unitPrice: product.sellingPrice,
        distributorPrice: product.distributorPrice,
        agentPrice: product.agentPrice
      }]);
    }
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter(item => item.productId !== productId));
  };

  const updateCartQty = (productId: string, qty: number) => {
    if (qty < 1) return;
    setCart(cart.map(item => 
      item.productId === productId ? { ...item, quantity: qty } : item
    ));
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      alert('購物車是空的！');
      return;
    }

    const orderId = `ORD-${getServerNow().getTime()}`;
    const customer = customers.find(c => c.id === selectedCustomerId);
    
    try {
      for (const item of cart) {
        const product = products.find(p => p.id === item.productId);
        const agent = agents.find(a => a.id === product?.agentId);
        
        const basePrice = item.unitPrice * item.quantity;
        
        const saleData = {
          orderId,
          productId: item.productId,
          productName: item.productName,
          customerId: selectedCustomerId,
          customerName: customer?.name || '散客',
          channel: selectedChannel,
          status: '已完成' as const,
          deliveryMethod: selectedDelivery,
          shippingFee: item === cart[0] ? shippingFee : 0,
          shippingFeeType,
          discount: item === cart[0] ? discount : 0,
          shippingStatus,
          quantity: item.quantity,
          distributorPrice: item.distributorPrice,
          agentPrice: item.agentPrice,
          unitPrice: item.unitPrice,
          totalPrice: basePrice + (item === cart[0] ? (shippingFeeType === '買家付' ? shippingFee : 0) - discount : 0),
          saleDate: new Date(saleDate).toISOString(),
          agentId: product?.agentId || '',
          agentName: agent?.name || '',
        };

        await saleService.save(saleData);
        summaryService.addSaleToSummary(saleData).catch(() => {});

        if (product?.id) {
          await decrementProductStock(product.id, item.quantity);
        }
      }

      alert('訂單已成功建立！');
      setCart([]);
      setIsAddOpen(false);
    } catch (error) {
      console.error('Checkout error:', error);
      alert('建立訂單失敗');
    }
  };

  const handleExport = () => {
    exportSales(sales);
  };

  const handleAddSale = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const productId = formData.get('productId') as string;
    const customerId = formData.get('customerId') as string;
    const channel = formData.get('channel') as any;
    const status = formData.get('status') as any || '已完成';
    const deliveryMethod = formData.get('deliveryMethod') as any || '實體';
    const shippingFee = Number(formData.get('shippingFee')) || 0;
    const shippingFeeType = formData.get('shippingFeeType') as any || '買家付';
    const discount = Number(formData.get('discount')) || 0;
    const shippingStatus = formData.get('shippingStatus') as any || '無須發貨';
    const quantity = Number(formData.get('quantity'));
    
    const product = products.find(p => p.id === productId);
    if (!product) return;

    // Only check stock for '已完成' status
    if (status === '已完成' && product.stock < quantity) {
      alert('庫存不足！');
      return;
    }

    const customer = customers.find(c => c.id === customerId);
    const agent = agents.find(a => a.id === product.agentId);

    const basePrice = (product.sellingPrice || 0) * quantity;
    const finalTotalPrice = basePrice + (shippingFeeType === '買家付' ? shippingFee : 0) - discount;

    const saleData = {
      productId,
      productName: product.name,
      customerId: customerId || '',
      customerName: customer?.name || '散客',
      channel: channel || '實體',
      status,
      deliveryMethod,
      shippingFee,
      shippingFeeType,
      discount,
      shippingStatus,
      quantity,
      distributorPrice: product.distributorPrice || 0,
      agentPrice: product.agentPrice || 0,
      unitPrice: product.sellingPrice || 0,
      totalPrice: finalTotalPrice,
      saleDate: new Date(saleDate).toISOString(),
      agentId: product.agentId || '',
      agentName: agent?.name || '',
    };

    try {
      // 1. Add sale record
      await saleService.save(saleData);
      summaryService.addSaleToSummary(saleData).catch(() => {});

      // 2. Update product stock
      await decrementProductStock(productId, quantity);

      alert('銷售紀錄已儲存，庫存已扣除。');
      setIsAddOpen(false);
    } catch (error) {
      console.error('Save error:', error);
      alert('銷售儲存失敗，請檢查權限或網路連線。');
    }
  };

  const handleDelete = async (sale: Sale, force: boolean = false) => {
    if (!force && !confirm('確定要刪除此銷售紀錄嗎？(注意：軟刪除後可還原，硬刪除不可逆)')) return;
    try {
      if (sale.id) {
        const result = await deletionService.deleteItem('sale', sale.id, { force });
        if (!result.success && result.type === 'blocked' && result.canForce) {
          if (confirm(`${result.message}\n\n是否要【強制刪除】？`)) {
            handleDelete(sale, true);
          }
        } else {
          if (result.success) summaryService.removeSaleFromSummary(sale).catch(() => {});
          alert(result.message);
        }
      }
    } catch (error) {
      console.error('Delete error:', error);
      alert('刪除失敗。');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold flex items-center gap-2 text-text-main">
          <ShoppingCart className="h-6 w-6 text-accent" /> 銷售紀錄
        </h2>
        <div className="flex gap-2">
          <RecycleBin type="sale" />
          <Button variant="outline" onClick={handleExport} className="rounded-full border-border-natural text-text-muted hover:bg-accent/10">
            <Download className="mr-2 h-4 w-4" /> 匯出銷售 Excel
          </Button>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger
              render={
                <Button className="btn-natural" />
              }
            >
              <Plus className="mr-2 h-4 w-4" /> 建立新訂單 (購物車)
            </DialogTrigger>
            <DialogContent className="w-[95vw] sm:max-w-6xl max-h-[95vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-2xl font-black">
                  <ShoppingCart className="h-6 w-6 text-accent" /> 建立新訂單
                </DialogTitle>
                <DialogDescription className="text-sm">
                  選擇客戶並添加多個產品到購物車，最後一次結帳。
                </DialogDescription>
              </DialogHeader>
              
              <div className="grid grid-cols-1 md:grid-cols-[5fr_7fr] gap-6 py-4">
                {/* Left Side: Product Selection */}
                <div className="space-y-4 md:border-r md:border-border-natural md:pr-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold flex items-center gap-2 text-base text-text-main"><Package className="h-5 w-5" /> 1. 選擇產品</h3>
                    <div className="relative w-48">
                      <Input 
                        placeholder="搜尋產品..." 
                        className="h-8 text-xs pl-8" 
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                      />
                      <Plus className="absolute left-2.5 top-2 h-3 w-3 text-text-muted" />
                    </div>
                  </div>
                  <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                    {filteredProducts.map(product => (
                      <div key={product.id} className="flex items-center justify-between p-4 border rounded-2xl hover:bg-slate-50 transition-all group border-border-natural">
                        <div className="flex-1">
                          <div className="font-bold text-sm text-text-main">{product.name}</div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${product.stock < SEARCH_CONFIG.dashboard.lowStockThreshold ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                              庫存: {product.stock}
                            </span>
                            <span className="text-[10px] text-text-muted font-bold">售價: ${product.sellingPrice}</span>
                          </div>
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="h-9 px-4 text-xs font-bold rounded-xl group-hover:bg-accent group-hover:text-white transition-colors" 
                          onClick={() => addToCart(product.id!)} 
                          disabled={product.stock <= 0}
                        >
                          加入購物車
                        </Button>
                      </div>
                    ))}
                    {filteredProducts.length === 0 && (
                      <div className="text-center py-12 text-text-muted text-sm italic">找不到相關產品</div>
                    )}
                  </div>
                </div>

                {/* Right Side: Cart & Order Details */}
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h3 className="font-bold flex items-center gap-2 text-base text-text-main"><ShoppingCart className="h-5 w-5" /> 2. 購物車內容</h3>
                    <div className="space-y-3 bg-sidebar-bg/50 p-4 rounded-3xl border border-border-natural">
                      {cart.map(item => (
                        <div key={item.productId} className="flex items-center justify-between p-3 bg-white rounded-2xl border border-border-natural shadow-sm">
                          <div className="flex-1">
                            <div className="text-sm font-bold text-text-main">{item.productName}</div>
                            <div className="text-[11px] text-text-muted font-bold mt-0.5">${item.unitPrice.toLocaleString()} / 單位</div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
                              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg" onClick={() => updateCartQty(item.productId, item.quantity - 1)}>
                                <span className="text-lg">-</span>
                              </Button>
                              <Input 
                                type="number" 
                                className="w-12 h-7 text-center text-xs border-none bg-transparent focus-visible:ring-0 font-bold" 
                                value={item.quantity} 
                                onChange={(e) => updateCartQty(item.productId, Number(e.target.value))}
                              />
                              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg" onClick={() => updateCartQty(item.productId, item.quantity + 1)}>
                                <span className="text-lg">+</span>
                              </Button>
                            </div>
                            <div className="text-sm font-bold text-accent w-20 text-right">
                              ${(item.unitPrice * item.quantity).toLocaleString()}
                            </div>
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500 hover:bg-red-50 rounded-lg" onClick={() => removeFromCart(item.productId)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      {cart.length === 0 && (
                        <div className="text-center py-12 text-text-muted text-sm italic flex flex-col items-center gap-2">
                          <ShoppingCart className="h-8 w-8 opacity-20" />
                          購物車是空的，請從左側選擇產品
                        </div>
                      )}
                    </div>
                  </div>

                  <form onSubmit={handleCheckout} className="space-y-6 pt-6 border-t border-border-natural">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider"><User className="h-3.5 w-3.5" /> 客戶選擇</Label>
                          <Input 
                            placeholder="搜尋客戶..." 
                            className="h-7 w-32 text-[10px]" 
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                          />
                        </div>
                        <select 
                          className="w-full h-11 rounded-xl border border-border-natural bg-white px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-accent/20 transition-all"
                          value={selectedCustomerId}
                          onChange={(e) => setSelectedCustomerId(e.target.value)}
                        >
                          <option value="">散客 (預設)</option>
                          {filteredCustomers.map(c => <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>)}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider"><CreditCard className="h-3.5 w-3.5" /> 銷售通路</Label>
                        <select 
                          className="w-full h-11 rounded-xl border border-border-natural bg-white px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-accent/20 transition-all"
                          value={selectedChannel}
                          onChange={(e) => setSelectedChannel(e.target.value as any)}
                        >
                          <option value="實體">實體店面</option>
                          <option value="蝦皮">蝦皮購物</option>
                          <option value="官網">官方網站</option>
                          <option value="Facebook">Facebook</option>
                          <option value="Instagram">Instagram</option>
                          <option value="Threads">Threads</option>
                          <option value="其他">其他通路</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider"><Truck className="h-3.5 w-3.5" /> 取貨方式</Label>
                        <select 
                          className="w-full h-11 rounded-xl border border-border-natural bg-white px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-accent/20 transition-all"
                          value={selectedDelivery}
                          onChange={(e) => setSelectedDelivery(e.target.value as any)}
                        >
                          <option value="面交">面交</option>
                          <option value="自取">自取</option>
                          <option value="超商">超商取貨</option>
                          <option value="宅配">宅配到府</option>
                          <option value="其他">其他方式</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider"><Truck className="h-3.5 w-3.5" /> 發貨狀態</Label>
                        <select 
                          className="w-full h-11 rounded-xl border border-border-natural bg-white px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-accent/20 transition-all"
                          value={shippingStatus}
                          onChange={(e) => setShippingStatus(e.target.value as any)}
                        >
                          <option value="無須發貨">無須發貨</option>
                          <option value="待發貨">待發貨</option>
                          <option value="已發貨">已發貨</option>
                          <option value="已送達">已送達</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2 md:col-span-2">
                        <Label className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider">銷售日期</Label>
                        <Input
                          type="date"
                          className="h-11 rounded-xl border-border-natural font-bold"
                          value={saleDate}
                          onChange={e => setSaleDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-2">運費金額 (NT$)</Label>
                        <div className="flex gap-2">
                          <Input 
                            type="number" 
                            className="h-11 rounded-xl border-border-natural font-bold" 
                            value={shippingFee} 
                            onChange={(e) => setShippingFee(Number(e.target.value))} 
                          />
                          <select 
                            className="h-11 rounded-xl border border-border-natural bg-white px-3 text-xs font-bold"
                            value={shippingFeeType}
                            onChange={(e) => setShippingFeeType(e.target.value as any)}
                          >
                            <option value="買家付">買家付</option>
                            <option value="賣家付">賣家付</option>
                          </select>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider"><Tag className="h-3.5 w-3.5" /> 訂單折扣 (NT$)</Label>
                        <Input 
                          type="number" 
                          className="h-11 rounded-xl border-border-natural font-bold text-red-500" 
                          value={discount} 
                          onChange={(e) => setDiscount(Number(e.target.value))} 
                        />
                      </div>
                    </div>

                    <div className="pt-6 bg-accent/5 p-6 rounded-[2rem] border border-dashed border-accent/20">
                      <div className="flex justify-between items-center">
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-text-muted uppercase tracking-widest">最終應付總額</span>
                          <div className="text-sm text-text-muted">
                            小計: ${cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toLocaleString()} 
                            {shippingFee > 0 && ` | 運費: +$${shippingFee}`}
                            {discount > 0 && ` | 折扣: -$${discount}`}
                          </div>
                        </div>
                        <div className="text-4xl font-black text-accent tracking-tighter">
                          ${(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) + (shippingFeeType === '買家付' ? shippingFee : 0) - discount).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4">
                      <Button type="button" variant="outline" className="h-12 px-8 rounded-2xl font-bold border-border-natural" onClick={() => setIsAddOpen(false)}>取消</Button>
                      <Button type="submit" className="btn-natural px-12 h-12 rounded-2xl text-lg font-black shadow-lg shadow-accent/20" disabled={cart.length === 0}>
                        確認結帳並扣庫存
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="rounded-md border border-border-natural bg-white overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-sidebar-bg">
            <TableRow>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">日期/通路/配送</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">產品名稱</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">客戶/折扣</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">數量</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">單價/運費</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">總金額</TableHead>
              <TableHead className="text-center text-text-muted uppercase text-xs font-bold tracking-wider">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
                {sales.map((sale) => {
                  const profit = sale.totalPrice - (sale.distributorPrice * sale.quantity) - (sale.shippingFeeType === '賣家付' ? sale.shippingFee : 0);
                  return (
                    <TableRow key={sale.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-4 px-4">
                        <div className="text-sm text-text-muted">{format(new Date(sale.saleDate), 'yyyy-MM-dd')}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <div className={`text-[9px] font-bold px-1 py-0.5 rounded ${
                            sale.channel === '蝦皮' ? 'bg-orange-100 text-orange-700' :
                            sale.channel === '官網' ? 'bg-blue-100 text-blue-700' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {sale.channel || '實體'}
                          </div>
                          <div className={`text-[9px] font-bold px-1 py-0.5 rounded ${
                            sale.shippingStatus === '待發貨' ? 'bg-yellow-100 text-yellow-700' :
                            sale.shippingStatus === '已發貨' ? 'bg-blue-100 text-blue-700' :
                            sale.shippingStatus === '已送達' ? 'bg-green-100 text-green-700' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {sale.shippingStatus || '無須發貨'}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-bold text-text-main">{sale.productName}</div>
                        <div className="text-[10px] text-text-muted">{sale.deliveryMethod || '實體'}</div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="text-sm font-medium">{sale.customerName || '散客'}</div>
                        {sale.discount > 0 && (
                          <div className="text-[10px] text-red-500 font-bold">折扣: -${sale.discount}</div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-bold">{sale.quantity}</td>
                      <td className="py-4 px-4 text-right">
                        <div className="text-sm font-mono text-slate-500">${sale.unitPrice.toLocaleString()}</div>
                        {sale.shippingFee > 0 && (
                          <div className={`text-[10px] ${sale.shippingFeeType === '賣家付' ? 'text-red-400' : 'text-blue-400'}`}>
                            運費: ${sale.shippingFee} ({sale.shippingFeeType})
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <div className="font-bold text-accent">${sale.totalPrice.toLocaleString()}</div>
                        <div className="text-[10px] text-green-600 font-bold">利潤: +${profit.toLocaleString()}</div>
                      </td>
                      <td className="py-4 px-4 text-center">
                        {(!canDo || canDo('sales.delete')) && (
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-red-500 hover:bg-red-50 hover:text-red-600" onClick={() => handleDelete(sale)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </td>
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default React.memo(SaleList);
