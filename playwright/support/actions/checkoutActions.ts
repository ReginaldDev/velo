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
  vehicleModel: string
  vehicleColor: string
  vehicleWheels: string
  totalPrice: string
  customerName: string
  customerEmail: string
  store: PickupStore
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

  async function validateOrderConfirmation(expected: CheckoutConfirmationData): Promise<string> {
    const orderNumber = await getCreatedOrderNumber()

    const statusHeading = page.getByRole('heading', { name: expected.statusTitle, level: 1 })
    await expect(statusHeading).toBeVisible()
    await expect(
      page.getByText('Seu pedido foi processado com sucesso. Em breve entraremos em contato.')
    ).toBeVisible()

    await expect(page.getByRole('heading', { name: expected.vehicleModel, level: 3 })).toBeVisible()
    await expect(
      page.getByText(new RegExp(`${expected.vehicleColor}.*${expected.vehicleWheels}`, 'i'))
    ).toBeVisible()
    await expect(page.getByText(expected.totalPrice)).toBeVisible()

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
    acceptTerms,
    submit,
    getFieldAlert,
    validateFieldError,
    validateNoFieldError,
    validateNoValidationErrors,
    validateStillOnCheckout,
    getCreatedOrderNumber,
    validateOrderConfirmation,
  }
}
