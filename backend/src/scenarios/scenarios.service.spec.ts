import { Test, TestingModule } from '@nestjs/testing';
import { ScenariosService } from './scenarios.service';
import { SimulateScenarioDto } from './dto/simulate-scenario.dto';

describe('ScenariosService', () => {
  let service: ScenariosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ScenariosService],
    }).compile();

    service = module.get<ScenariosService>(ScenariosService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('simulate', () => {
    it('should calculate deterministic retention outcomes accurately', () => {
      const dto: SimulateScenarioDto = {
        budget: 5000,
        costPerContact: 25,
        minRiskThreshold: 0.5,
        assumedResponseRate: 0.2, // 20%
        assumedCustomerValue: 1200,
        customerProbabilities: [0.8, 0.7, 0.6, 0.4, 0.3], // 3 eligible customers
      };

      const result = service.simulate(dto);

      expect(result.isHypothetical).toBe(true);
      expect(result.eligibleAtRiskCount).toBe(3);
      expect(result.contactedCustomers).toBe(3); // 3 <= floor(5000/25) = 200
      expect(result.actualCost).toBe(75); // 3 * 25
      expect(result.remainingBudget).toBe(4925);
      expect(result.expectedRetainedCustomers).toBe(1); // round(3 * 0.2) = 1
      expect(result.expectedSavedRevenue).toBe(1200);
      expect(result.netValue).toBe(1125); // 1200 - 75
      expect(result.estimatedRoiPct).toBe(1500); // (1125 / 75) * 100 = 1500%
      expect(result.assumptions.disclaimer).toBeDefined();
    });

    it('should respect budget capacity when eligible customers exceed budget', () => {
      const dto: SimulateScenarioDto = {
        budget: 1000,
        costPerContact: 50, // allows max 20 contacts
        minRiskThreshold: 0.5,
        assumedResponseRate: 0.1,
        totalAtRiskPool: 100, // 100 eligible customers
      };

      const result = service.simulate(dto);

      expect(result.eligibleAtRiskCount).toBe(100);
      expect(result.contactedCustomers).toBe(20); // capped by budget
      expect(result.actualCost).toBe(1000);
      expect(result.remainingBudget).toBe(0);
      expect(result.expectedRetainedCustomers).toBe(2); // round(20 * 0.1) = 2
    });

    it('should handle zero budget gracefully', () => {
      const dto: SimulateScenarioDto = {
        budget: 0,
        costPerContact: 20,
        minRiskThreshold: 0.5,
        assumedResponseRate: 0.2,
        totalAtRiskPool: 50,
      };

      const result = service.simulate(dto);

      expect(result.contactedCustomers).toBe(0);
      expect(result.actualCost).toBe(0);
      expect(result.expectedRetainedCustomers).toBe(0);
      expect(result.estimatedRoiPct).toBe(0);
    });
  });
});
