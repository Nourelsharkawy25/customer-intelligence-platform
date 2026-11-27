import { Injectable } from '@nestjs/common';
import { SimulateScenarioDto } from './dto/simulate-scenario.dto';

export interface SimulationResultDto {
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

@Injectable()
export class ScenariosService {
  /**
   * Deterministically calculates customer retention simulation outcomes
   * with explicit hypothetical assumption labeling.
   */
  simulate(dto: SimulateScenarioDto): SimulationResultDto {
    const budget = Math.max(0, dto.budget);
    const costPerContact = Math.max(0.01, dto.costPerContact);
    const minThreshold = Math.min(Math.max(0, dto.minRiskThreshold), 1);
    const responseRate = Math.min(Math.max(0, dto.assumedResponseRate), 1);
    const customerValue = dto.assumedCustomerValue ?? 1000;

    // Calculate eligible pool based on provided probabilities or fallback count
    let eligibleCount: number;
    if (dto.customerProbabilities && Array.isArray(dto.customerProbabilities) && dto.customerProbabilities.length > 0) {
      eligibleCount = dto.customerProbabilities.filter((p) => typeof p === 'number' && p >= minThreshold).length;
    } else {
      eligibleCount = dto.totalAtRiskPool ?? 500;
    }

    // Capacity constraint: how many customers budget allows contacting
    const maxContactable = Math.floor(budget / costPerContact);
    const contactedCustomers = Math.min(eligibleCount, maxContactable);

    const actualCost = contactedCustomers * costPerContact;
    const remainingBudget = Math.round((budget - actualCost) * 100) / 100;

    // Deterministic projection based on assumed retention response rate
    const expectedRetainedCustomers = Math.round(contactedCustomers * responseRate);
    const expectedSavedRevenue = Math.round(expectedRetainedCustomers * customerValue * 100) / 100;
    const netValue = Math.round((expectedSavedRevenue - actualCost) * 100) / 100;

    const estimatedRoiPct =
      actualCost > 0
        ? Math.round(((expectedSavedRevenue - actualCost) / actualCost) * 10000) / 100
        : 0;

    return {
      scenarioId: `sim-${Date.now()}`,
      isHypothetical: true,
      budgetAllocated: budget,
      costPerContact,
      minRiskThreshold: minThreshold,
      eligibleAtRiskCount: eligibleCount,
      contactedCustomers,
      actualCost,
      remainingBudget,
      expectedRetainedCustomers,
      expectedSavedRevenue,
      netValue,
      estimatedRoiPct,
      assumptions: {
        assumedResponseRate: responseRate,
        assumedCustomerValue: customerValue,
        disclaimer:
          'This simulation relies on hypothetical user-specified response rates and customer valuations for decision modeling. Actual retention outcomes will vary.',
      },
      simulatedAt: new Date().toISOString(),
    };
  }
}
