import React, { useState } from 'react';
import { customerService } from '../services/firestoreService';
import { deletionService } from '../services/deletionService';
import { Customer, Sale } from '../types';
import { handleFirestoreError } from '../lib/firestoreUtils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Plus, Edit, Trash2, Users, Download } from 'lucide-react';
import { exportCustomers } from '../lib/exportUtils';

import RecycleBin from './RecycleBin';

interface CustomerListProps {
  customers: Customer[];
  sales: Sale[];
}

function CustomerList({ customers, sales }: CustomerListProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const handleExport = () => {
    exportCustomers(customers, sales);
  };

  const handleAddCustomer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const customerData = {
      name: formData.get('name') as string,
      category: formData.get('category') as any,
      phone: formData.get('phone') as string,
      email: formData.get('email') as string,
      address: formData.get('address') as string,
    };

    console.log('Attempting to save customer:', customerData);
    try {
      if (editingCustomer?.id) {
        await customerService.save(customerData, editingCustomer.id);
      } else {
        await customerService.save(customerData);
      }
      console.log('Customer saved successfully');
      alert('儲存成功！');
      setIsAddOpen(false);
      setEditingCustomer(null);
    } catch (error) {
      console.error('Save error:', error);
      alert('儲存失敗，請檢查權限或網路連線。');
    }
  };

  const handleDelete = async (id: string, force: boolean = false) => {
    if (!force && !confirm('確定要執行此操作嗎？')) return;
    try {
      const result = await deletionService.deleteItem('customer', id, { force });
      if (!result.success && result.type === 'blocked' && result.canForce) {
        if (confirm(`${result.message}\n\n是否要【強制刪除】？`)) {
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
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold flex items-center gap-2 text-text-main">
          <Users className="h-6 w-6 text-accent" /> 客戶管理
        </h2>
        <div className="flex gap-2">
          <RecycleBin type="customer" />
          <Button variant="outline" onClick={handleExport} className="rounded-lg border-border-natural text-text-muted hover:bg-accent/10">
            <Download className="mr-2 h-4 w-4" /> 匯出客戶 Excel
          </Button>
          <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingCustomer(null); }}>
            <DialogTrigger
              render={
                <Button onClick={() => setIsAddOpen(true)} className="btn-natural" />
              }
            >
              <Plus className="mr-2 h-4 w-4" /> 新增客戶
            </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>{editingCustomer ? '編輯客戶' : '新增客戶'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAddCustomer} className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">客戶名稱*</Label>
                <Input id="name" name="name" defaultValue={editingCustomer?.name} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">客戶分類</Label>
                <select id="category" name="category" defaultValue={editingCustomer?.category || '散戶'} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  <option value="散戶">散戶</option>
                  <option value="朋友">朋友</option>
                  <option value="親友">親友</option>
                  <option value="網路">網路</option>
                  <option value="其他">其他</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">電話</Label>
                <Input id="phone" name="phone" defaultValue={editingCustomer?.phone} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" defaultValue={editingCustomer?.email} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">地址</Label>
                <Input id="address" name="address" defaultValue={editingCustomer?.address} />
              </div>
              <Button type="submit" className="w-full btn-natural">儲存</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>

    <div className="rounded-md border border-border-natural bg-white overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-sidebar-bg">
            <TableRow>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">客戶名稱</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">分類</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">電話</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">Email</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">地址</TableHead>
              <TableHead className="text-center text-text-muted uppercase text-xs font-bold tracking-wider">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((customer) => (
              <TableRow key={customer.id} className="hover:bg-slate-50 transition-colors">
                <TableCell className="font-bold text-text-main">{customer.name}</TableCell>
                <TableCell>
                  <span className={`badge-neutral ${
                    customer.category === '朋友' ? 'bg-green-100 text-green-700' : 
                    customer.category === '親友' ? 'bg-pink-100 text-pink-700' : 
                    customer.category === '網路' ? 'bg-blue-100 text-blue-700' : 
                    'bg-slate-100 text-slate-700'
                  }`}>
                    {customer.category || '散戶'}
                  </span>
                </TableCell>
                <TableCell className="text-sm">{customer.phone || '-'}</TableCell>
                <TableCell>{customer.email || '-'}</TableCell>
                <TableCell>{customer.address || '-'}</TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditingCustomer(customer); setIsAddOpen(true); }}>
                      <Edit className="h-4 w-4 text-accent" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(customer.id!)}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {customers.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-text-muted">暫無客戶資料</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default React.memo(CustomerList);
