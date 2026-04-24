import React, { useState } from 'react';
import { agentService } from '../services/firestoreService';
import { deletionService } from '../services/deletionService';
import { Agent, Sale } from '../types';
import { handleFirestoreError } from '../lib/firestoreUtils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Plus, Edit, Trash2, Users, MapPin, Award, Download } from 'lucide-react';
import { exportAgents } from '../lib/exportUtils';

import RecycleBin from './RecycleBin';

interface AgentListProps {
  agents: Agent[];
  sales: Sale[];
}

function AgentList({ agents, sales }: AgentListProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);

  const handleExport = () => {
    exportAgents(agents, sales);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const agentData = {
      name: formData.get('name') as string,
      contact: formData.get('contact') as string,
      commissionRate: formData.get('commissionRate') ? Number(formData.get('commissionRate')) : 0,
      commissionAmount: formData.get('commissionAmount') ? Number(formData.get('commissionAmount')) : 0,
      level: formData.get('level') as any,
      region: formData.get('region') as string,
    };

    console.log('Attempting to save agent:', agentData);
    try {
      if (editingAgent?.id) {
        await agentService.save(agentData, editingAgent.id);
      } else {
        await agentService.save(agentData);
      }
      console.log('Agent saved successfully');
      alert('儲存成功！');
      setIsAddOpen(false);
      setEditingAgent(null);
    } catch (error) {
      console.error('Save error:', error);
      alert('儲存失敗，請檢查權限或網路連線。');
    }
  };

  const handleDelete = async (id: string, force: boolean = false) => {
    if (!force && !confirm('確定要執行此操作嗎？')) return;
    try {
      const result = await deletionService.deleteItem('agent', id, { force });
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

  const getLevelBadge = (level?: string) => {
    switch (level) {
      case 'VIP': return <span className="badge-warning">VIP</span>;
      case '總代': return <span className="badge-info">總代理</span>;
      default: return <span className="badge-neutral">一般</span>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2 text-text-main">
            <Users className="h-6 w-6 text-accent" /> 代理商管理
          </h2>
          <p className="text-sm text-text-muted">管理您的合作夥伴、佣金比例與區域分配</p>
        </div>
        <div className="flex gap-2">
          <RecycleBin type="agent" />
          <Button variant="outline" onClick={handleExport} className="rounded-lg border-border-natural text-text-muted hover:bg-accent/10">
            <Download className="mr-2 h-4 w-4" /> 匯出代理 Excel
          </Button>
          <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingAgent(null); }}>
            <DialogTrigger
              render={
                <Button onClick={() => setIsAddOpen(true)} className="btn-natural" />
              }
            >
              <Plus className="mr-2 h-4 w-4" /> 新增代理商
            </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>{editingAgent ? '編輯代理商' : '新增代理商'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="name" className="text-right">名稱*</Label>
                <Input id="name" name="name" defaultValue={editingAgent?.name} className="col-span-3" required />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="level" className="text-right">等級</Label>
                <select id="level" name="level" defaultValue={editingAgent?.level || '一般'} className="col-span-3 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="一般">一般</option>
                  <option value="總代">總代理</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="region" className="text-right">區域</Label>
                <Input id="region" name="region" defaultValue={editingAgent?.region} className="col-span-3" placeholder="例如: 台北市" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="contact" className="text-right">聯絡資訊</Label>
                <Input id="contact" name="contact" defaultValue={editingAgent?.contact} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="commissionRate" className="text-right text-xs">佣金率 (%)</Label>
                <Input id="commissionRate" name="commissionRate" type="number" step="0.1" defaultValue={editingAgent?.commissionRate} className="col-span-3" placeholder="例如: 10" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="commissionAmount" className="text-right text-xs">固定佣金</Label>
                <Input id="commissionAmount" name="commissionAmount" type="number" step="1" defaultValue={editingAgent?.commissionAmount} className="col-span-3" placeholder="例如: 500" />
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

    <div className="rounded-xl border border-border-natural bg-white overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">代理商</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">區域</TableHead>
              <TableHead className="text-text-muted uppercase text-xs font-bold tracking-wider">聯絡資訊</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">佣金率</TableHead>
              <TableHead className="text-right text-text-muted uppercase text-xs font-bold tracking-wider">固定佣金</TableHead>
              <TableHead className="text-center text-text-muted uppercase text-xs font-bold tracking-wider">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {agents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="h-8 w-8 opacity-20" />
                    <p>目前沒有代理商資料</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              agents.map((agent) => (
                <TableRow key={agent.id} className="hover:bg-slate-50 transition-colors">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-accent/10 flex items-center justify-center text-accent font-bold">
                        {agent.name.charAt(0)}
                      </div>
                      <div>
                        <div className="font-bold text-text-main">{agent.name}</div>
                        <div className="mt-1">{getLevelBadge(agent.level)}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 text-sm text-text-muted">
                      <MapPin className="h-3 w-3" />
                      {agent.region || '-'}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{agent.contact || '-'}</TableCell>
                  <TableCell className="text-right font-mono font-bold text-accent">{agent.commissionRate || 0}%</TableCell>
                  <TableCell className="text-right font-mono">${(agent.commissionAmount || 0).toLocaleString()}</TableCell>
                  <TableCell className="text-center">
                    <div className="flex justify-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent/10 hover:text-accent" onClick={() => { setEditingAgent(agent); setIsAddOpen(true); }}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-red-500 hover:bg-red-50 hover:text-red-600" onClick={() => handleDelete(agent.id!)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default React.memo(AgentList);
