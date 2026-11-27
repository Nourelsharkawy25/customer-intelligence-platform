import { apiFetch } from './client';

export interface ScenarioSimulationInput {
  budget: number;
  costPerContact: number;
  minRiskThreshold: number;
  assumedResponseRate: number;
  assumedCustomerValue?: number;
  customerProbabilities?: number[];
  totalAtRiskPool?: number;
}

export interface ScenarioSimulationResult {
  scenarioId: string;
  isHypothetical: true;
  budgetAllocated: number;
  costPerContact: number;
  minRiskThreshold: number;
  eligibleAtRiskCount: number;
  contactedCustomers: number;
  actualCost: number;
  remainingBudget: number;
  expectedRetainedCustomers: number;
  expectedSavedRevenue: number;
  netValue: number;
  estimatedRoiPct: number;
  assumptions: {
    assumedResponseRate: number;
    assumedCustomerValue: number;
    disclaimer: string;
  };
  simulatedAt: string;
}

/**
 * Execute retention campaign scenario simulation.
 */
export async function simulateRetentionScenario(
  input: ScenarioSimulationInput,
): Promise<ScenarioSimulationResult> {
  return apiFetch<ScenarioSimulationResult>('/scenarios/simulate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
