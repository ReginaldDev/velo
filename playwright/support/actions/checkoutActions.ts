import { expect, type Page } from '@playwright/test'

export type PickupStore =
  | 'Velô Paulista - Av. Paulista, 1000'
  | 'Velô Faria Lima - Av. Faria Lima, 2500'
  | 'Velô Morumbi - Av. Morumbi, 1500'
  | 'Velô Ibirapuera - Av. Ibirapuera, 3000'

export type CheckoutField =
  | 'Nome'
  | 'Sobrenome'
  | 'Email'
  | 'Telefone'
  | 'CPF'
  | 'Loja para Retirada'
  | 'Termos'

export type PaymentMethod = 'À Vista' | 'Financiamento'

export interface CheckoutCustomerData {
  name: string
  surname: string
  email: string
  phone: string
  cpf: string
  store: PickupStore
}

export interface CheckoutConfirmationData {
  statusTitle: string
  statusDescription?: string
  vehicleModel: string
  vehicleColor: string
  vehicleWheels: string
  totalPrice: string
  installmentSummary?: string
  customerName: string
  customerEmail: string
  store: PickupStore
}

export interface FinancingSummaryData {
  amountToFinance: string
  installmentValue: string
  interestRate: string
  totalFinanced: string
  totalInterest: string
}

export function createCheckoutActions(page: Page) {
  const heading = page.getByRole('heading', { name: 'Finalizar Pedido', level: 1 })
  const nameInput = page.getByTestId('checkout-name')
  const surnameInput = page.getByTestId('checkout-lastname')
  const emailInput = page.getByTestId('checkout-email')
  const phoneInput = page.getByTestId('checkout-phone')
  const cpfInput = page.getByTestId('checkout-document')
  const storeCombobox = page.getByTestId('checkout-store')
  const cashPaymentButton = page.getByRole('button', { name: /À Vista/i })
  const financingPaymentButton = page.getByRole('button', { name: /Financiamento/i })
  const entryValueInput = page.getByRole('spinbutton', { name: 'Valor da Entrada' })
  const summaryTotalPrice = page.getByTestId('summary-total-price')
  const termsCheckbox = page.getByTestId('checkout-terms')
  const submitButton = page.getByTestId('checkout-submit')
  const orderNumberText = page.getByTestId('order-id')
  const lookupOrderButton = page.getByRole('button', { name: 'Consultar Pedido' })
  const configureAnotherButton = page.getByRole('button', { name: 'Configurar Outro' })

  async function fillCustomerData(data: Partial<CheckoutCustomerData>): Promise<void> {
    if (data.name !== undefined) {
      await expect(nameInput).toBeVisible()
      await nameInput.fill(data.name)
    }

    if (data.surname !== undefined) {
      await expect(surnameInput).toBeVisible()
      await surnameInput.fill(data.surname)
    }

    if (data.email !== undefined) {
      await expect(emailInput).toBeVisible()
      await emailInput.fill(data.email)
    }

    if (data.phone !== undefined) {
      await expect(phoneInput).toBeVisible()
      await phoneInput.fill(data.phone)
    }

    if (data.cpf !== undefined) {
      await expect(cpfInput).toBeVisible()
      await cpfInput.fill(data.cpf)
    }

    if (data.store !== undefined) {
      await selectStore(data.store)
    }
  }

  async function selectStore(store: PickupStore): Promise<void> {
    await expect(storeCombobox).toBeVisible()
    await storeCombobox.click()

    const option = page.getByRole('option', { name: store })
    await expect(option).toBeVisible()
    await option.click()
  }

  async function selectPaymentMethod(method: PaymentMethod): Promise<void> {
    const paymentButton = method === 'À Vista' ? cashPaymentButton : financingPaymentButton
    await expect(paymentButton).toBeVisible()
    await paymentButton.click()
  }

  async function validateCashPaymentSummary(expectedTotal: string): Promise<void> {
    await expect(cashPaymentButton).toBeVisible()
    await expect(cashPaymentButton).toContainText(expectedTotal)
    await expect(summaryTotalPrice).toBeVisible()
    await expect(summaryTotalPrice).toHaveText(expectedTotal)
  }

  async function mockCreditAnalysis(score: number): Promise<void> {
    await page.route('**/functions/v1/credit-analysis', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
            'access-control-allow-methods': 'POST, OPTIONS',
          },
        })
        return
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': '*',
        },
        body: JSON.stringify({
          status: 'Done',
          score,
        }),
      })
    })
  }

  async function mockCreditAnalysisFailure(status = 503): Promise<void> {
    await page.route('**/functions/v1/credit-analysis', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
            'access-control-allow-methods': 'POST, OPTIONS',
          },
        })
        return
      }

      await route.fulfill({
        status,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': '*',
        },
        body: JSON.stringify({ error: 'Falha na consulta de crédito' }),
      })
    })
  }

  async function validateCreditAnalysisErrorToast(): Promise<void> {
    await expect(
      page.getByText('Falha ao consultar análise de crédito. Verifique seus dados ou tente mais tarde.')
    ).toBeVisible()
  }

  async function fillEntryValue(value: number): Promise<void> {
    await expect(entryValueInput).toBeVisible()
    await entryValueInput.fill(String(value))
  }

  async function validateFinancingSummary(expected: FinancingSummaryData): Promise<void> {
    await expect(financingPaymentButton).toBeVisible()
    await expect(financingPaymentButton).toContainText(`12x de ${expected.installmentValue}`)
    await expect(page.getByText(`Valor a financiar: ${expected.amountToFinance}`)).toBeVisible()
    await expect(page.getByText(`Parcela (12x): ${expected.installmentValue}`)).toBeVisible()
    await expect(page.getByText(`Taxa de juros: ${expected.interestRate}`)).toBeVisible()
    await expect(page.getByText(`Total financiado: ${expected.totalFinanced}`)).toBeVisible()
    await expect(page.getByText(`Juros totais: ${expected.totalInterest}`)).toBeVisible()
    await expect(summaryTotalPrice).toBeVisible()
    await expect(summaryTotalPrice).toHaveText(expected.totalFinanced)
  }

  async function acceptTerms(): Promise<void> {
    await expect(termsCheckbox).toBeVisible()
    await termsCheckbox.check()
    await expect(termsCheckbox).toBeChecked()
  }

  async function submit(): Promise<void> {
    await expect(submitButton).toBeVisible()
    await expect(submitButton).toBeEnabled()
    await submitButton.click()
  }

  const fieldErrorTestIds: Record<CheckoutField, string> = {
    Nome: 'checkout-name-error',
    Sobrenome: 'checkout-lastname-error',
    Email: 'checkout-email-error',
    Telefone: 'checkout-phone-error',
    CPF: 'checkout-document-error',
    'Loja para Retirada': 'checkout-store-error',
    Termos: 'checkout-terms-error',
  }

  function getFieldAlert(field: CheckoutField) {
    return page.getByTestId(fieldErrorTestIds[field])
  }

  async function validateFieldError(field: CheckoutField, message: string): Promise<void> {
    await expect(getFieldAlert(field)).toHaveText(message)
  }

  async function validateNoFieldError(field: CheckoutField): Promise<void> {
    await expect(getFieldAlert(field)).toBeHidden()
  }

  async function validateNoValidationErrors(): Promise<void> {
    const fields: CheckoutField[] = [
      'Nome',
      'Sobrenome',
      'Email',
      'Telefone',
      'CPF',
      'Loja para Retirada',
      'Termos',
    ]

    for (const field of fields) {
      await validateNoFieldError(field)
    }
  }

  async function validateStillOnCheckout(): Promise<void> {
    await expect(page).toHaveURL('/order')
    await expect(heading).toBeVisible()
  }

  async function getCreatedOrderNumber(): Promise<string> {
    await expect(page).toHaveURL('/success')
    await expect(orderNumberText).toBeVisible()
    await expect(orderNumberText).toHaveText(/^VLO-[A-Z0-9]{6}$/)

    return (await orderNumberText.textContent())?.trim() ?? ''
  }

  async function goToOrderLookup(): Promise<void> {
    await expect(lookupOrderButton).toBeVisible()
    await lookupOrderButton.click()
    await expect(page).toHaveURL('/lookup')
    await expect(page.getByRole('heading', { name: 'Consultar Pedido' })).toBeVisible()
  }

  async function validateOrderConfirmation(expected: CheckoutConfirmationData): Promise<string> {
    const orderNumber = await getCreatedOrderNumber()

    const statusHeading = page.getByRole('heading', { name: expected.statusTitle, level: 1 })
    await expect(statusHeading).toBeVisible()
    await expect(
      page.getByText(
        expected.statusDescription ??
          'Seu pedido foi processado com sucesso. Em breve entraremos em contato.'
      )
    ).toBeVisible()

    await expect(page.getByRole('heading', { name: expected.vehicleModel, level: 3 })).toBeVisible()
    await expect(
      page.getByText(new RegExp(`${expected.vehicleColor}.*${expected.vehicleWheels}`, 'i'))
    ).toBeVisible()
    await expect(page.getByText(expected.totalPrice)).toBeVisible()
    if (expected.installmentSummary) {
      await expect(page.getByText(expected.installmentSummary)).toBeVisible()
    }

    await expect(page.getByText(expected.customerName)).toBeVisible()
    await expect(page.getByText(expected.customerEmail)).toBeVisible()
    await expect(page.getByText(expected.store)).toBeVisible()

    await expect(lookupOrderButton).toBeVisible()
    await expect(configureAnotherButton).toBeVisible()

    return orderNumber
  }

  return {
    elements: {
      heading,
      nameInput,
      surnameInput,
      emailInput,
      phoneInput,
      cpfInput,
      storeCombobox,
      cashPaymentButton,
      financingPaymentButton,
      entryValueInput,
      summaryTotalPrice,
      termsCheckbox,
      submitButton,
      orderNumberText,
      lookupOrderButton,
      configureAnotherButton,
    },
    fillCustomerData,
    selectStore,
    selectPaymentMethod,
    validateCashPaymentSummary,
    mockCreditAnalysis,
    mockCreditAnalysisFailure,
    validateCreditAnalysisErrorToast,
    fillEntryValue,
    validateFinancingSummary,
    acceptTerms,
    submit,
    getFieldAlert,
    validateFieldError,
    validateNoFieldError,
    validateNoValidationErrors,
    validateStillOnCheckout,
    getCreatedOrderNumber,
    goToOrderLookup,
    validateOrderConfirmation,
  }
}
