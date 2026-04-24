import type { Agent, Sale } from '../types';

export interface AgentSettlement {
  agentId: string;
  agentName: string;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  orderCount: number;
  commissionByRate: number;
  commissionFixed: number;
  commissionTotal: number;
}

/**
 * 計算單筆代理商佣金。
 * 規則：佣金率 × 銷售額  +  固定佣金（每筆訂單）。
 * 未來若要改規則，只改這一處。
 */
export function calculateCommission(
  agent: Pick<Agent, 'commissionRate' | 'commissionAmount'>,
  totalRevenue: number,
  orderCount: number,
): { byRate: number; fixed: number; total: number } {
  const byRate  = (agent.commissionRate  || 0) / 100 * totalRevenue;
  const fixed   = (agent.commissionAmount || 0) * orderCount;
  return { byRate, fixed, total: byRate + fixed };
}

/**
 * 計算代理商結算摘要。
 * 傳入該代理商期間內的銷售紀錄，回傳完整結算數據。
 */
export function getAgentSettlement(agent: Agent, sales: Sale[]): AgentSettlement {
  const agentSales = sales.filter(s => s.agentId === agent.id);
  const totalRevenue = agentSales.reduce((sum, s) => sum + s.totalPrice, 0);
  const totalCost    = agentSales.reduce((sum, s) => sum + s.distributorPrice * s.quantity, 0);
  const totalProfit  = totalRevenue - totalCost;
  const orderIds     = new Set(agentSales.map(s => s.orderId || s.id));
  const orderCount   = orderIds.size;

  const { byRate, fixed, total } = calculateCommission(agent, totalRevenue, orderCount);

  return {
    agentId:          agent.id || '',
    agentName:        agent.name,
    totalRevenue,
    totalCost,
    totalProfit,
    orderCount,
    commissionByRate: byRate,
    commissionFixed:  fixed,
    commissionTotal:  total,
  };
}

/**
 * 批次計算所有代理商結算。
 */
export function getAllAgentSettlements(agents: Agent[], sales: Sale[]): AgentSettlement[] {
  return agents.map(a => getAgentSettlement(a, sales));
}
