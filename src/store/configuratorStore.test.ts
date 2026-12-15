import { describe, it, expect } from 'vitest';
import {
  calculateTotalPrice,
  calculateInstallment,
  formatPrice,
  type CarConfiguration,
} from './configuratorStore';

const baseConfig: CarConfiguration = {
  exteriorColor: 'glacier-blue',
  interiorColor: 'carbon-black',
  wheelType: 'aero',
  optionals: [],
};

describe('configuratorStore pure functions', () => {
  describe('calculateTotalPrice', () => {
    it('returns the base price for default configuration', () => {
      expect(calculateTotalPrice(baseConfig)).toBe(40000);
    });

    it('adds sport wheels price when wheelType is sport', () => {
      expect(
        calculateTotalPrice({
          ...baseConfig,
          wheelType: 'sport',
        })
      ).toBe(42000);
    });

    it('adds single optional feature price', () => {
      expect(
        calculateTotalPrice({
          ...baseConfig,
          optionals: ['precision-park'],
        })
      ).toBe(45500);

      expect(
        calculateTotalPrice({
          ...baseConfig,
          optionals: ['flux-capacitor'],
        })
      ).toBe(45000);
    });

    it('sums base price, sport wheels, and all optionals', () => {
      expect(
        calculateTotalPrice({
          ...baseConfig,
          wheelType: 'sport',
          optionals: ['precision-park', 'flux-capacitor'],
        })
      ).toBe(52500);
    });
  });

  describe('calculateInstallment', () => {
    it('calculates 12x installment with 2% monthly compound interest rounded to 2 decimals', () => {
      expect(calculateInstallment(40000)).toBe(3782.38);
      expect(calculateInstallment(52500)).toBe(4964.38);
    });

    it('returns 0 when total is 0', () => {
      expect(calculateInstallment(0)).toBe(0);
    });
  });

  describe('formatPrice', () => {
    it('formats values in Brazilian Real (BRL)', () => {
      expect(formatPrice(40000).replace(/\u00a0/g, ' ')).toBe('R$ 40.000,00');
      expect(formatPrice(3782.38).replace(/\u00a0/g, ' ')).toBe('R$ 3.782,38');
      expect(formatPrice(0).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
    });
  });
});
