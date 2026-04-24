import React, { useState, useEffect } from 'react';
import { deletionService } from '../services/deletionService';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Trash2, RotateCcw, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { deleteConfig } from '../config/deleteConfig';

interface RecycleBinProps {
  type: string;
  onRestore?: () => void;
}

export default function RecycleBin({ type, onRestore }: RecycleBinProps) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const config = deleteConfig.collections[type];

  const fetchDeletedItems = async () => {
    setLoading(true);
    const service = deletionService.getService(type);
    const data = await service.getAll(true); // Fetch all including deleted
    setItems(data.filter((item: any) => item.deleted === true));
    setLoading(false);
  };

  const handleRestore = async (id: string) => {
    if (!confirm('確定要還原此項目嗎？')) return;
    const result = await deletionService.restoreItem(type, id);
    alert(result.message);
    fetchDeletedItems();
    if (onRestore) onRestore();
  };

  const handleHardDelete = async (id: string) => {
    if (!confirm('警告：此操作將永久刪除資料且無法復原！確定要繼續嗎？')) return;
    const result = await deletionService.deleteItem(type, id, { force: true });
    alert(result.message);
    fetchDeletedItems();
  };

  return (
    <Dialog onOpenChange={(open) => { if(open) fetchDeletedItems(); }}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="h-9 px-4 rounded-xl border-dashed border-red-200 text-red-500 hover:bg-red-50" />
        }
      >
        <Trash2 className="mr-2 h-4 w-4" /> 查看資源回收桶
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto rounded-[2rem]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-2xl font-black text-red-600">
            <Trash2 className="h-6 w-6" /> {config.label} - 資源回收桶
          </DialogTitle>
          <DialogDescription>
            您可以從這裡還原誤刪的資料，或執行永久刪除。
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {loading ? (
            <div className="text-center py-12">載入中...</div>
          ) : items.length === 0 ? (
            <div className="text-center py-12 text-text-muted italic flex flex-col items-center gap-2">
              <AlertCircle className="h-8 w-8 opacity-20" />
              資源回收桶目前是空的
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名稱/詳情</TableHead>
                  <TableHead>刪除日期</TableHead>
                  <TableHead className="text-center">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-bold">{item.name || item.productName || item.customerName || `ID: ${item.id.slice(0,8)}`}</div>
                      <div className="text-[10px] text-text-muted font-mono">{item.id}</div>
                    </TableCell>
                    <TableCell className="text-xs text-text-muted">
                      {item.deletedAt?.toDate ? format(item.deletedAt.toDate(), 'yyyy/MM/dd HH:mm') : '未知'}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-center gap-2">
                        <Button variant="outline" size="sm" className="h-8 px-3 rounded-lg border-green-200 text-green-600 hover:bg-green-50" onClick={() => handleRestore(item.id)}>
                          <RotateCcw className="mr-2 h-3.5 w-3.5" /> 還原
                        </Button>
                        <Button variant="ghost" size="sm" className="h-8 px-3 rounded-lg text-red-500 hover:bg-red-50" onClick={() => handleHardDelete(item.id)}>
                          永久刪除
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
