export function generateOrderCode() {
  const prefix = 'VLO-'
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let code = ''

  for (let i = 0; i < 6; i++) {
    const randomIndex = Math.floor(Math.random() * chars.length)
    code += chars[randomIndex]
  }

  return prefix + code
}

export function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
    .format(value)
    .replace(/\u00a0/g, ' ')
}

export interface FinancingBreakdown {
  entryValue: number
  amountToFinance: string
  installmentValue: string
  interestRate: '2% a.m.'
  totalFinanced: string
  totalInterest: string
  confirmationTotal: string
  installmentSummary: string
}

export function calculateFinancingBreakdown(
  totalPrice: number,
  entryValue: number
): FinancingBreakdown {
  const amountToFinance = Math.max(0, totalPrice - entryValue)
  const installmentValue = (amountToFinance / 12) * 1.02
  const totalFinanced = installmentValue * 12
  const totalInterest = totalFinanced - amountToFinance
  const confirmationTotal = entryValue + totalFinanced
  const formattedInstallment = formatBrl(installmentValue)

  return {
    entryValue,
    amountToFinance: formatBrl(amountToFinance),
    installmentValue: formattedInstallment,
    interestRate: '2% a.m.',
    totalFinanced: formatBrl(totalFinanced),
    totalInterest: formatBrl(totalInterest),
    confirmationTotal: formatBrl(confirmationTotal),
    installmentSummary: `(12x de ${formattedInstallment})`,
  }
}
