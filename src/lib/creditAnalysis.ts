export type CreditStatus = 'APROVADO' | 'REPROVADO' | 'EM_ANALISE';

export interface FinancingCalculation {
  amountToFinance: number;
  installmentValue: number;
  totalFinanced: number;
  finalPrice: number;
}

/**
 * Evaluates financing approval status based on credit score and down payment percentage.
 */
export function evaluateCreditStatus(
  score: number,
  entryValue: number,
  totalPrice: number
): CreditStatus {
  const entryPercentage = totalPrice > 0 ? entryValue / totalPrice : 0;

  if (entryPercentage >= 0.5 && score < 700) {
    return 'APROVADO';
  }
  if (score > 700) {
    return 'APROVADO';
  }
  if (score >= 501 && score <= 700) {
    return 'EM_ANALISE';
  }
  return 'REPROVADO';
}

/**
 * Calculates 12-month financing installments with 2% total markup on the financed balance.
 */
export function calculateFinancing(
  totalPrice: number,
  entryValue: number
): FinancingCalculation {
  const amountToFinance = Math.max(0, totalPrice - entryValue);
  const installmentValue = (amountToFinance / 12) * 1.02;
  const totalFinanced = installmentValue * 12;
  const finalPrice = entryValue + totalFinanced;

  return {
    amountToFinance,
    installmentValue,
    totalFinanced,
    finalPrice,
  };
}
