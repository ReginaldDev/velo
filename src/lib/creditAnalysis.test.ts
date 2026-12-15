import { describe, it, expect } from 'vitest';
import { calculateFinancing, evaluateCreditStatus } from './creditAnalysis';

describe('creditAnalysis', () => {
  describe('evaluateCreditStatus', () => {
    it('approves when down payment is at least 50% even if score is below 700', () => {
      expect(evaluateCreditStatus(400, 20000, 40000)).toBe('APROVADO');
      expect(evaluateCreditStatus(650, 25000, 40000)).toBe('APROVADO');
    });

    it('approves when score is above 700 regardless of down payment', () => {
      expect(evaluateCreditStatus(701, 0, 40000)).toBe('APROVADO');
    });

    it('returns EM_ANALISE when score is between 501 and 700 with down payment below 50%', () => {
      expect(evaluateCreditStatus(501, 10000, 40000)).toBe('EM_ANALISE');
      expect(evaluateCreditStatus(700, 19999, 40000)).toBe('EM_ANALISE');
    });

    it('rejects when score is 500 or below with down payment below 50%', () => {
      expect(evaluateCreditStatus(500, 19999, 40000)).toBe('REPROVADO');
      expect(evaluateCreditStatus(300, 0, 40000)).toBe('REPROVADO');
    });
  });

  describe('calculateFinancing', () => {
    it('calculates financed balance, installment, and final price with down payment', () => {
      const result = calculateFinancing(40000, 10000);

      expect(result.amountToFinance).toBe(30000);
      expect(result.installmentValue).toBeCloseTo(2550, 2);
      expect(result.totalFinanced).toBeCloseTo(30600, 2);
      expect(result.finalPrice).toBeCloseTo(40600, 2);
    });

    it('clamps financed balance to 0 when down payment covers or exceeds total price', () => {
      const result = calculateFinancing(40000, 45000);

      expect(result.amountToFinance).toBe(0);
      expect(result.installmentValue).toBe(0);
      expect(result.totalFinanced).toBe(0);
      expect(result.finalPrice).toBe(45000);
    });
  });
});
