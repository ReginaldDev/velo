import { expect, test } from '../support/fixtures'
import { calculateFinancingBreakdown } from '../support/helpers'
import type { CheckoutCustomerData, PaymentMethod } from '../support/actions/checkoutActions'
import type { VehicleColor, VehicleOptional, VehicleWheel } from '../support/actions/configuratorActions'

const validCustomer: CheckoutCustomerData = {
  name: 'João',
  surname: 'Silva',
  email: 'cliente@email.com',
  phone: '11999999999',
  cpf: '52998224725',
  store: 'Velô Paulista - Av. Paulista, 1000',
}

test.describe('Checkout - Validação de Campos Obrigatórios e Dados Inválidos (CT04)', () => {
  test.beforeEach(async ({ app }) => {
    await app.configurator.open()
    await app.configurator.proceedToCheckout('R$ 40.000,00')
  })

  test('deve exibir erros em todos os campos obrigatórios ao confirmar com formulário em branco', async ({
    app,
  }) => {
    await app.checkout.submit()

    await app.checkout.validateStillOnCheckout()
    await app.checkout.validateFieldError('Nome', 'Nome deve ter pelo menos 2 caracteres')
    await app.checkout.validateFieldError('Sobrenome', 'Sobrenome deve ter pelo menos 2 caracteres')
    await app.checkout.validateFieldError('Email', 'Email inválido')
    await app.checkout.validateFieldError('Telefone', 'Telefone inválido')
    await app.checkout.validateFieldError('CPF', 'CPF inválido')
    await app.checkout.validateFieldError('Loja para Retirada', 'Selecione uma loja')
    await app.checkout.validateFieldError('Termos', 'Aceite os termos')
  })

  test('deve exibir erro ao inserir apenas 1 caractere em Nome e Sobrenome', async ({ app }) => {
    await app.checkout.fillCustomerData({
      name: 'A',
      surname: 'B',
    })

    await app.checkout.submit()

    await app.checkout.validateStillOnCheckout()
    await app.checkout.validateFieldError('Nome', 'Nome deve ter pelo menos 2 caracteres')
    await app.checkout.validateFieldError('Sobrenome', 'Sobrenome deve ter pelo menos 2 caracteres')
  })

  test('deve exibir erro de Email inválido ao inserir formato de e-mail inválido', async ({
    app,
  }) => {
    await app.checkout.fillCustomerData({
      name: validCustomer.name,
      surname: validCustomer.surname,
      email: 'cliente@teste',
    })

    await app.checkout.submit()

    await app.checkout.validateStillOnCheckout()
    await app.checkout.validateNoFieldError('Nome')
    await app.checkout.validateNoFieldError('Sobrenome')
    await app.checkout.validateFieldError('Email', 'Email inválido')
  })

  test('deve exibir erro de CPF inválido quando o CPF não for preenchido', async ({ app }) => {
    await app.checkout.fillCustomerData({
      name: validCustomer.name,
      surname: validCustomer.surname,
      email: validCustomer.email,
      phone: validCustomer.phone,
      store: validCustomer.store,
    })
    await app.checkout.acceptTerms()

    await app.checkout.submit()

    await app.checkout.validateStillOnCheckout()
    await app.checkout.validateFieldError('CPF', 'CPF inválido')
  })

  test('deve exibir erro ao preencher todos os campos corretamente sem aceitar os termos', async ({
    app,
  }) => {
    await app.checkout.fillCustomerData(validCustomer)

    await app.checkout.submit()

    await app.checkout.validateStillOnCheckout()
    await app.checkout.validateFieldError('Termos', 'Aceite os termos')
    await app.checkout.validateNoFieldError('Nome')
    await app.checkout.validateNoFieldError('Sobrenome')
    await app.checkout.validateNoFieldError('Email')
    await app.checkout.validateNoFieldError('Telefone')
    await app.checkout.validateNoFieldError('CPF')
    await app.checkout.validateNoFieldError('Loja para Retirada')
  })
})

test.describe('Checkout, Pagamento e Análise de Crédito (CT05 a CT09)', () => {
  test('CT05 - deve realizar o fluxo ponta a ponta da página principal até a confirmação do pedido aprovado à vista', async ({
    app,
    ordersDb,
  }) => {
    const cashOrderData = {
      customer: {
        name: 'Marina',
        surname: 'Costa',
        email: 'marina.costa@velo.com.br',
        phone: '11987654321',
        cpf: '39053344705',
        store: 'Velô Paulista - Av. Paulista, 1000',
      } satisfies CheckoutCustomerData,
      paymentMethod: 'À Vista' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        totalPrice: 'R$ 40.000,00',
      },
      expectedStatus: 'Pedido Aprovado!',
    } as const

    // Arrange
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: cashOrderData.vehicle.color,
      wheels: cashOrderData.vehicle.wheels,
      expectedPrice: cashOrderData.vehicle.totalPrice,
    })

    await app.configurator.proceedToCheckout(cashOrderData.vehicle.totalPrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(cashOrderData.customer)
    await app.checkout.validateNoValidationErrors()

    await app.checkout.selectPaymentMethod(cashOrderData.paymentMethod)
    await app.checkout.validateCashPaymentSummary(cashOrderData.vehicle.totalPrice)

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: cashOrderData.expectedStatus,
      vehicleModel: cashOrderData.vehicle.model,
      vehicleColor: cashOrderData.vehicle.color,
      vehicleWheels: cashOrderData.vehicle.summaryWheels,
      totalPrice: cashOrderData.vehicle.totalPrice,
      customerName: `${cashOrderData.customer.name} ${cashOrderData.customer.surname}`,
      customerEmail: cashOrderData.customer.email,
      store: cashOrderData.customer.store,
    })
  })

  test('CT06 - deve aprovar automaticamente o pedido financiado quando o score de crédito for maior que 700', async ({
    app,
    ordersDb,
  }) => {
    const financingHighScoreData = {
      customer: {
        name: 'Lucas',
        surname: 'Almeida',
        email: 'lucas.almeida@velo.com.br',
        phone: '11991234567',
        cpf: '71428793860',
        store: 'Velô Faria Lima - Av. Faria Lima, 2500',
      } satisfies CheckoutCustomerData,
      creditScore: 780,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: {
        entryValue: 0,
        amountToFinance: 'R$ 40.000,00',
        installmentValue: 'R$ 3.400,00',
        interestRate: '2% a.m.',
        totalFinanced: 'R$ 40.800,00',
        totalInterest: 'R$ 800,00',
        installmentSummary: '(12x de R$ 3.400,00)',
      },
      expectedStatus: 'Pedido Aprovado!',
      expectedDbStatus: 'APROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(financingHighScoreData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: financingHighScoreData.vehicle.color,
      wheels: financingHighScoreData.vehicle.wheels,
      expectedPrice: financingHighScoreData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(financingHighScoreData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(financingHighScoreData.customer)
    await app.checkout.validateNoValidationErrors()

    await app.checkout.selectPaymentMethod(financingHighScoreData.paymentMethod)
    await app.checkout.fillEntryValue(financingHighScoreData.financing.entryValue)
    await app.checkout.validateFinancingSummary({
      amountToFinance: financingHighScoreData.financing.amountToFinance,
      installmentValue: financingHighScoreData.financing.installmentValue,
      interestRate: financingHighScoreData.financing.interestRate,
      totalFinanced: financingHighScoreData.financing.totalFinanced,
      totalInterest: financingHighScoreData.financing.totalInterest,
    })

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: financingHighScoreData.expectedStatus,
      vehicleModel: financingHighScoreData.vehicle.model,
      vehicleColor: financingHighScoreData.vehicle.color,
      vehicleWheels: financingHighScoreData.vehicle.summaryWheels,
      totalPrice: financingHighScoreData.financing.totalFinanced,
      installmentSummary: financingHighScoreData.financing.installmentSummary,
      customerName: `${financingHighScoreData.customer.name} ${financingHighScoreData.customer.surname}`,
      customerEmail: financingHighScoreData.customer.email,
      store: financingHighScoreData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(financingHighScoreData.expectedDbStatus)
    expect(persistedOrder?.payment_method).toBe('financiamento')
  })

  test('CT07 - deve registrar o pedido financiado com status EM_ANALISE quando o score de crédito estiver entre 501 e 700', async ({
    app,
    ordersDb,
  }) => {
    const financingMediumScoreData = {
      customer: {
        name: 'Rafael',
        surname: 'Mendes',
        email: 'rafael.mendes@velo.com.br',
        phone: '11988776655',
        cpf: '28541936015',
        store: 'Velô Morumbi - Av. Morumbi, 1500',
      } satisfies CheckoutCustomerData,
      creditScore: 620,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: {
        entryValue: 0,
        amountToFinance: 'R$ 40.000,00',
        installmentValue: 'R$ 3.400,00',
        interestRate: '2% a.m.',
        totalFinanced: 'R$ 40.800,00',
        totalInterest: 'R$ 800,00',
        installmentSummary: '(12x de R$ 3.400,00)',
      },
      expectedStatusTitle: 'Pedido em Análise',
      expectedStatusDescription: 'Seu pedido está em análise de crédito. Em breve entraremos em contato.',
      expectedDbStatus: 'EM_ANALISE',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(financingMediumScoreData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: financingMediumScoreData.vehicle.color,
      wheels: financingMediumScoreData.vehicle.wheels,
      expectedPrice: financingMediumScoreData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(financingMediumScoreData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(financingMediumScoreData.customer)
    await app.checkout.validateNoValidationErrors()

    await app.checkout.selectPaymentMethod(financingMediumScoreData.paymentMethod)
    await app.checkout.fillEntryValue(financingMediumScoreData.financing.entryValue)
    await app.checkout.validateFinancingSummary({
      amountToFinance: financingMediumScoreData.financing.amountToFinance,
      installmentValue: financingMediumScoreData.financing.installmentValue,
      interestRate: financingMediumScoreData.financing.interestRate,
      totalFinanced: financingMediumScoreData.financing.totalFinanced,
      totalInterest: financingMediumScoreData.financing.totalInterest,
    })

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: financingMediumScoreData.expectedStatusTitle,
      statusDescription: financingMediumScoreData.expectedStatusDescription,
      vehicleModel: financingMediumScoreData.vehicle.model,
      vehicleColor: financingMediumScoreData.vehicle.color,
      vehicleWheels: financingMediumScoreData.vehicle.summaryWheels,
      totalPrice: financingMediumScoreData.financing.totalFinanced,
      installmentSummary: financingMediumScoreData.financing.installmentSummary,
      customerName: `${financingMediumScoreData.customer.name} ${financingMediumScoreData.customer.surname}`,
      customerEmail: financingMediumScoreData.customer.email,
      store: financingMediumScoreData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(financingMediumScoreData.expectedDbStatus)
    expect(persistedOrder?.payment_method).toBe('financiamento')
  })

  test('CT08 - deve reprovar o pedido financiado sem entrada quando o score de crédito for menor ou igual a 500', async ({
    app,
    ordersDb,
  }) => {
    const financingLowScoreNoEntryData = {
      customer: {
        name: 'Pedro',
        surname: 'Santos',
        email: 'pedro.santos@velo.com.br',
        phone: '11987654322',
        cpf: '52998224725',
        store: 'Velô Paulista - Av. Paulista, 1000',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: {
        entryValue: 0,
        amountToFinance: 'R$ 40.000,00',
        installmentValue: 'R$ 3.400,00',
        interestRate: '2% a.m.',
        totalFinanced: 'R$ 40.800,00',
        totalInterest: 'R$ 800,00',
        confirmationTotal: 'R$ 40.800,00',
        installmentSummary: '(12x de R$ 3.400,00)',
      },
      expectedStatusTitle: 'Crédito Reprovado',
      expectedStatusDescription:
        'Infelizmente seu crédito não foi aprovado. Tente novamente com pagamento à vista.',
      expectedDbStatus: 'REPROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(financingLowScoreNoEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: financingLowScoreNoEntryData.vehicle.color,
      wheels: financingLowScoreNoEntryData.vehicle.wheels,
      expectedPrice: financingLowScoreNoEntryData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(financingLowScoreNoEntryData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(financingLowScoreNoEntryData.customer)
    await app.checkout.validateNoValidationErrors()

    await app.checkout.selectPaymentMethod(financingLowScoreNoEntryData.paymentMethod)
    await app.checkout.fillEntryValue(financingLowScoreNoEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary({
      amountToFinance: financingLowScoreNoEntryData.financing.amountToFinance,
      installmentValue: financingLowScoreNoEntryData.financing.installmentValue,
      interestRate: financingLowScoreNoEntryData.financing.interestRate,
      totalFinanced: financingLowScoreNoEntryData.financing.totalFinanced,
      totalInterest: financingLowScoreNoEntryData.financing.totalInterest,
    })

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: financingLowScoreNoEntryData.expectedStatusTitle,
      statusDescription: financingLowScoreNoEntryData.expectedStatusDescription,
      vehicleModel: financingLowScoreNoEntryData.vehicle.model,
      vehicleColor: financingLowScoreNoEntryData.vehicle.color,
      vehicleWheels: financingLowScoreNoEntryData.vehicle.summaryWheels,
      totalPrice: financingLowScoreNoEntryData.financing.confirmationTotal,
      installmentSummary: financingLowScoreNoEntryData.financing.installmentSummary,
      customerName: `${financingLowScoreNoEntryData.customer.name} ${financingLowScoreNoEntryData.customer.surname}`,
      customerEmail: financingLowScoreNoEntryData.customer.email,
      store: financingLowScoreNoEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(financingLowScoreNoEntryData.expectedDbStatus)
    expect(persistedOrder?.payment_method).toBe('financiamento')
  })

  test('CT08 - deve reprovar o pedido financiado com entrada menor que 50% quando o score de crédito for menor ou igual a 500', async ({
    app,
    ordersDb,
  }) => {
    const financingLowScorePartialEntryData = {
      customer: {
        name: 'Camila',
        surname: 'Ferreira',
        email: 'camila.ferreira@velo.com.br',
        phone: '11986543210',
        cpf: '52998224725',
        store: 'Velô Ibirapuera - Av. Ibirapuera, 3000',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: {
        entryValue: 10000,
        amountToFinance: 'R$ 30.000,00',
        installmentValue: 'R$ 2.550,00',
        interestRate: '2% a.m.',
        totalFinanced: 'R$ 30.600,00',
        totalInterest: 'R$ 600,00',
        confirmationTotal: 'R$ 40.600,00',
        installmentSummary: '(12x de R$ 2.550,00)',
      },
      expectedStatusTitle: 'Crédito Reprovado',
      expectedStatusDescription:
        'Infelizmente seu crédito não foi aprovado. Tente novamente com pagamento à vista.',
      expectedDbStatus: 'REPROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(financingLowScorePartialEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: financingLowScorePartialEntryData.vehicle.color,
      wheels: financingLowScorePartialEntryData.vehicle.wheels,
      expectedPrice: financingLowScorePartialEntryData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(financingLowScorePartialEntryData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(financingLowScorePartialEntryData.customer)
    await app.checkout.validateNoValidationErrors()

    await app.checkout.selectPaymentMethod(financingLowScorePartialEntryData.paymentMethod)
    await app.checkout.fillEntryValue(financingLowScorePartialEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary({
      amountToFinance: financingLowScorePartialEntryData.financing.amountToFinance,
      installmentValue: financingLowScorePartialEntryData.financing.installmentValue,
      interestRate: financingLowScorePartialEntryData.financing.interestRate,
      totalFinanced: financingLowScorePartialEntryData.financing.totalFinanced,
      totalInterest: financingLowScorePartialEntryData.financing.totalInterest,
    })

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: financingLowScorePartialEntryData.expectedStatusTitle,
      statusDescription: financingLowScorePartialEntryData.expectedStatusDescription,
      vehicleModel: financingLowScorePartialEntryData.vehicle.model,
      vehicleColor: financingLowScorePartialEntryData.vehicle.color,
      vehicleWheels: financingLowScorePartialEntryData.vehicle.summaryWheels,
      totalPrice: financingLowScorePartialEntryData.financing.confirmationTotal,
      installmentSummary: financingLowScorePartialEntryData.financing.installmentSummary,
      customerName: `${financingLowScorePartialEntryData.customer.name} ${financingLowScorePartialEntryData.customer.surname}`,
      customerEmail: financingLowScorePartialEntryData.customer.email,
      store: financingLowScorePartialEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(financingLowScorePartialEntryData.expectedDbStatus)
    expect(persistedOrder?.payment_method).toBe('financiamento')
  })

  test('CT09 - deve aprovar o pedido financiado com entrada igual ou maior que 50% mesmo com score de crédito baixo', async ({
    app,
    ordersDb,
  }) => {
    const financingLowScoreHighEntryData = {
      customer: {
        name: 'Bruno',
        surname: 'Oliveira',
        email: 'bruno.oliveira@velo.com.br',
        phone: '11985432109',
        cpf: '52998224725',
        store: 'Velô Ibirapuera - Av. Ibirapuera, 3000',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: {
        entryValue: 30000,
        amountToFinance: 'R$ 10.000,00',
        installmentValue: 'R$ 850,00',
        interestRate: '2% a.m.',
        totalFinanced: 'R$ 10.200,00',
        totalInterest: 'R$ 200,00',
        confirmationTotal: 'R$ 40.200,00',
        installmentSummary: '(12x de R$ 850,00)',
      },
      expectedStatusTitle: 'Pedido Aprovado!',
      expectedStatusDescription:
        'Seu pedido foi processado com sucesso. Em breve entraremos em contato.',
      expectedDbStatus: 'APROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(financingLowScoreHighEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: financingLowScoreHighEntryData.vehicle.color,
      wheels: financingLowScoreHighEntryData.vehicle.wheels,
      expectedPrice: financingLowScoreHighEntryData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(financingLowScoreHighEntryData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(financingLowScoreHighEntryData.customer)
    await app.checkout.validateNoValidationErrors()

    await app.checkout.selectPaymentMethod(financingLowScoreHighEntryData.paymentMethod)
    await app.checkout.fillEntryValue(financingLowScoreHighEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary({
      amountToFinance: financingLowScoreHighEntryData.financing.amountToFinance,
      installmentValue: financingLowScoreHighEntryData.financing.installmentValue,
      interestRate: financingLowScoreHighEntryData.financing.interestRate,
      totalFinanced: financingLowScoreHighEntryData.financing.totalFinanced,
      totalInterest: financingLowScoreHighEntryData.financing.totalInterest,
    })

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: financingLowScoreHighEntryData.expectedStatusTitle,
      statusDescription: financingLowScoreHighEntryData.expectedStatusDescription,
      vehicleModel: financingLowScoreHighEntryData.vehicle.model,
      vehicleColor: financingLowScoreHighEntryData.vehicle.color,
      vehicleWheels: financingLowScoreHighEntryData.vehicle.summaryWheels,
      totalPrice: financingLowScoreHighEntryData.financing.confirmationTotal,
      installmentSummary: financingLowScoreHighEntryData.financing.installmentSummary,
      customerName: `${financingLowScoreHighEntryData.customer.name} ${financingLowScoreHighEntryData.customer.surname}`,
      customerEmail: financingLowScoreHighEntryData.customer.email,
      store: financingLowScoreHighEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(financingLowScoreHighEntryData.expectedDbStatus)
    expect(persistedOrder?.payment_method).toBe('financiamento')
  })
})

test.describe('Consulta de Pedidos (CT10 e CT11)', () => {
  test('CT10 - deve consultar com sucesso um pedido recém-criado no checkout', async ({
    app,
    ordersDb,
  }) => {
    const orderLookupSuccessData = {
      customer: {
        name: 'Fernanda',
        surname: 'Lima',
        email: 'fernanda.lima@velo.com.br',
        phone: '11984321098',
        cpf: '39053344705',
        store: 'Velô Paulista - Av. Paulista, 1000',
      } satisfies CheckoutCustomerData,
      paymentMethod: 'À Vista' as PaymentMethod,
      vehicle: {
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        lookupWheels: 'aero Wheels',
        totalPrice: 'R$ 40.000,00',
      },
      expectedStatus: 'APROVADO',
      expectedPaymentLabel: 'À Vista',
    } as const

    // Arrange
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: orderLookupSuccessData.vehicle.color,
      wheels: orderLookupSuccessData.vehicle.wheels,
      expectedPrice: orderLookupSuccessData.vehicle.totalPrice,
    })

    await app.configurator.proceedToCheckout(orderLookupSuccessData.vehicle.totalPrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(orderLookupSuccessData.customer)
    await app.checkout.selectPaymentMethod(orderLookupSuccessData.paymentMethod)
    await app.checkout.acceptTerms()
    await app.checkout.submit()

    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.goToOrderLookup()
    await app.orderLookup.searchOrder(orderNumber)

    // Assert
    await app.orderLookup.validateOrderDetails({
      number: orderNumber,
      status: orderLookupSuccessData.expectedStatus,
      color: orderLookupSuccessData.vehicle.color,
      wheels: orderLookupSuccessData.vehicle.lookupWheels,
      customer: {
        name: `${orderLookupSuccessData.customer.name} ${orderLookupSuccessData.customer.surname}`,
        email: orderLookupSuccessData.customer.email,
      },
      payment: orderLookupSuccessData.expectedPaymentLabel,
    })
    await app.orderLookup.validateStatusBadge(orderLookupSuccessData.expectedStatus)
  })

  test('CT11 - deve exibir pedido não encontrado para código inválido e manter botão desabilitado com campo vazio', async ({
    app,
  }) => {
    const invalidOrderLookupData = {
      invalidOrderCode: 'VLO-INEXISTENTE',
    } as const

    // Arrange
    await app.orderLookup.open()

    // Assert (campo vazio)
    await expect(app.orderLookup.elements.searchButton).toBeDisabled()

    // Act
    await app.orderLookup.searchOrder(invalidOrderLookupData.invalidOrderCode)

    // Assert (pedido inexistente)
    await app.orderLookup.validateOrderNotFound()
  })
})

test.describe('Checkout - Fronteiras de Score, Edge Cases Financeiros e Resiliência (CT12 a CT17)', () => {
  const scoreBoundaryCases = [
    {
      label: 'score 500 (limite máximo de reprovação)',
      score: 500,
      expectedStatusTitle: 'Crédito Reprovado',
      expectedStatusDescription:
        'Infelizmente seu crédito não foi aprovado. Tente novamente com pagamento à vista.',
      expectedDbStatus: 'REPROVADO',
    },
    {
      label: 'score 501 (limite mínimo de análise)',
      score: 501,
      expectedStatusTitle: 'Pedido em Análise',
      expectedStatusDescription:
        'Seu pedido está em análise de crédito. Em breve entraremos em contato.',
      expectedDbStatus: 'EM_ANALISE',
    },
    {
      label: 'score 700 (limite máximo de análise)',
      score: 700,
      expectedStatusTitle: 'Pedido em Análise',
      expectedStatusDescription:
        'Seu pedido está em análise de crédito. Em breve entraremos em contato.',
      expectedDbStatus: 'EM_ANALISE',
    },
  ] as const

  for (const boundaryCase of scoreBoundaryCases) {
    test(`CT12 - deve classificar corretamente o financiamento na fronteira de ${boundaryCase.label}`, async ({
      app,
      ordersDb,
    }) => {
      const boundaryOrderData = {
        customer: {
          name: 'Henrique',
          surname: 'Bastos',
          email: 'henrique.bastos@velo.com.br',
          phone: '11983210987',
          cpf: '39053344705',
          store: 'Velô Paulista - Av. Paulista, 1000',
        } satisfies CheckoutCustomerData,
        creditScore: boundaryCase.score,
        paymentMethod: 'Financiamento' as PaymentMethod,
        vehicle: {
          model: 'Velô Sprint',
          color: 'Glacier Blue' as VehicleColor,
          wheels: 'Aero Wheels' as VehicleWheel,
          summaryWheels: 'aero wheels',
          basePrice: 'R$ 40.000,00',
        },
        financing: calculateFinancingBreakdown(40000, 0),
        expectedStatusTitle: boundaryCase.expectedStatusTitle,
        expectedStatusDescription: boundaryCase.expectedStatusDescription,
        expectedDbStatus: boundaryCase.expectedDbStatus,
      } as const

      // Arrange
      await app.checkout.mockCreditAnalysis(boundaryOrderData.creditScore)
      await app.configurator.openLandingPage()

      // Act
      await app.configurator.goToConfigurator()
      await app.configurator.configureVehicle({
        color: boundaryOrderData.vehicle.color,
        wheels: boundaryOrderData.vehicle.wheels,
        expectedPrice: boundaryOrderData.vehicle.basePrice,
      })

      await app.configurator.proceedToCheckout(boundaryOrderData.vehicle.basePrice)
      await app.checkout.validateStillOnCheckout()

      await app.checkout.fillCustomerData(boundaryOrderData.customer)
      await app.checkout.selectPaymentMethod(boundaryOrderData.paymentMethod)
      await app.checkout.fillEntryValue(boundaryOrderData.financing.entryValue)
      await app.checkout.validateFinancingSummary(boundaryOrderData.financing)

      await app.checkout.acceptTerms()
      await app.checkout.submit()

      // Assert
      const orderNumber = await app.checkout.getCreatedOrderNumber()
      ordersDb.trackOrderNumber(orderNumber)

      await app.checkout.validateOrderConfirmation({
        statusTitle: boundaryOrderData.expectedStatusTitle,
        statusDescription: boundaryOrderData.expectedStatusDescription,
        vehicleModel: boundaryOrderData.vehicle.model,
        vehicleColor: boundaryOrderData.vehicle.color,
        vehicleWheels: boundaryOrderData.vehicle.summaryWheels,
        totalPrice: boundaryOrderData.financing.confirmationTotal,
        installmentSummary: boundaryOrderData.financing.installmentSummary,
        customerName: `${boundaryOrderData.customer.name} ${boundaryOrderData.customer.surname}`,
        customerEmail: boundaryOrderData.customer.email,
        store: boundaryOrderData.customer.store,
      })

      const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
      expect(persistedOrder?.status).toBe(boundaryOrderData.expectedDbStatus)
    })
  }

  test('CT13 - deve aprovar financiamento com entrada exata de 50% (R$ 20.000,00) mesmo com score baixo', async ({
    app,
    ordersDb,
  }) => {
    const exactHalfEntryData = {
      customer: {
        name: 'Juliana',
        surname: 'Ribeiro',
        email: 'juliana.ribeiro@velo.com.br',
        phone: '11982109876',
        cpf: '52998224725',
        store: 'Velô Faria Lima - Av. Faria Lima, 2500',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: calculateFinancingBreakdown(40000, 20000),
      expectedStatusTitle: 'Pedido Aprovado!',
      expectedStatusDescription:
        'Seu pedido foi processado com sucesso. Em breve entraremos em contato.',
      expectedDbStatus: 'APROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(exactHalfEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: exactHalfEntryData.vehicle.color,
      wheels: exactHalfEntryData.vehicle.wheels,
      expectedPrice: exactHalfEntryData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(exactHalfEntryData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(exactHalfEntryData.customer)
    await app.checkout.selectPaymentMethod(exactHalfEntryData.paymentMethod)
    await app.checkout.fillEntryValue(exactHalfEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary(exactHalfEntryData.financing)

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: exactHalfEntryData.expectedStatusTitle,
      statusDescription: exactHalfEntryData.expectedStatusDescription,
      vehicleModel: exactHalfEntryData.vehicle.model,
      vehicleColor: exactHalfEntryData.vehicle.color,
      vehicleWheels: exactHalfEntryData.vehicle.summaryWheels,
      totalPrice: exactHalfEntryData.financing.confirmationTotal,
      installmentSummary: exactHalfEntryData.financing.installmentSummary,
      customerName: `${exactHalfEntryData.customer.name} ${exactHalfEntryData.customer.surname}`,
      customerEmail: exactHalfEntryData.customer.email,
      store: exactHalfEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(exactHalfEntryData.expectedDbStatus)
  })

  test('CT14 - deve reprovar financiamento com entrada logo abaixo de 50% (R$ 19.999,00) e score baixo', async ({
    app,
    ordersDb,
  }) => {
    const justBelowHalfEntryData = {
      customer: {
        name: 'Thiago',
        surname: 'Nunes',
        email: 'thiago.nunes@velo.com.br',
        phone: '11981098765',
        cpf: '52998224725',
        store: 'Velô Morumbi - Av. Morumbi, 1500',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: calculateFinancingBreakdown(40000, 19999),
      expectedStatusTitle: 'Crédito Reprovado',
      expectedStatusDescription:
        'Infelizmente seu crédito não foi aprovado. Tente novamente com pagamento à vista.',
      expectedDbStatus: 'REPROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(justBelowHalfEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: justBelowHalfEntryData.vehicle.color,
      wheels: justBelowHalfEntryData.vehicle.wheels,
      expectedPrice: justBelowHalfEntryData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(justBelowHalfEntryData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(justBelowHalfEntryData.customer)
    await app.checkout.selectPaymentMethod(justBelowHalfEntryData.paymentMethod)
    await app.checkout.fillEntryValue(justBelowHalfEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary(justBelowHalfEntryData.financing)

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: justBelowHalfEntryData.expectedStatusTitle,
      statusDescription: justBelowHalfEntryData.expectedStatusDescription,
      vehicleModel: justBelowHalfEntryData.vehicle.model,
      vehicleColor: justBelowHalfEntryData.vehicle.color,
      vehicleWheels: justBelowHalfEntryData.vehicle.summaryWheels,
      totalPrice: justBelowHalfEntryData.financing.confirmationTotal,
      installmentSummary: justBelowHalfEntryData.financing.installmentSummary,
      customerName: `${justBelowHalfEntryData.customer.name} ${justBelowHalfEntryData.customer.surname}`,
      customerEmail: justBelowHalfEntryData.customer.email,
      store: justBelowHalfEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(justBelowHalfEntryData.expectedDbStatus)
  })

  test('CT15 - deve zerar financiamento e aprovar pedido quando a entrada for 100% do valor', async ({
    app,
    ordersDb,
  }) => {
    const fullEntryData = {
      customer: {
        name: 'Beatriz',
        surname: 'Cardoso',
        email: 'beatriz.cardoso@velo.com.br',
        phone: '11980987654',
        cpf: '52998224725',
        store: 'Velô Ibirapuera - Av. Ibirapuera, 3000',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        summaryWheels: 'aero wheels',
        basePrice: 'R$ 40.000,00',
      },
      financing: calculateFinancingBreakdown(40000, 40000),
      expectedStatusTitle: 'Pedido Aprovado!',
      expectedStatusDescription:
        'Seu pedido foi processado com sucesso. Em breve entraremos em contato.',
      expectedDbStatus: 'APROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(fullEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: fullEntryData.vehicle.color,
      wheels: fullEntryData.vehicle.wheels,
      expectedPrice: fullEntryData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(fullEntryData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(fullEntryData.customer)
    await app.checkout.selectPaymentMethod(fullEntryData.paymentMethod)
    await app.checkout.fillEntryValue(fullEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary(fullEntryData.financing)

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: fullEntryData.expectedStatusTitle,
      statusDescription: fullEntryData.expectedStatusDescription,
      vehicleModel: fullEntryData.vehicle.model,
      vehicleColor: fullEntryData.vehicle.color,
      vehicleWheels: fullEntryData.vehicle.summaryWheels,
      totalPrice: fullEntryData.financing.confirmationTotal,
      installmentSummary: fullEntryData.financing.installmentSummary,
      customerName: `${fullEntryData.customer.name} ${fullEntryData.customer.surname}`,
      customerEmail: fullEntryData.customer.email,
      store: fullEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(fullEntryData.expectedDbStatus)
  })

  test('CT16 - deve aplicar a exceção de 50% sobre o total configurado com rodas Sport e opcionais', async ({
    app,
    ordersDb,
  }) => {
    const fullConfigHalfEntryData = {
      customer: {
        name: 'Gustavo',
        surname: 'Teixeira',
        email: 'gustavo.teixeira@velo.com.br',
        phone: '11979876543',
        cpf: '52998224725',
        store: 'Velô Paulista - Av. Paulista, 1000',
      } satisfies CheckoutCustomerData,
      creditScore: 450,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        model: 'Velô Sprint',
        color: 'Midnight Black' as VehicleColor,
        wheels: 'Sport Wheels' as VehicleWheel,
        optionals: ['Precision Park', 'Flux Capacitor'] as readonly VehicleOptional[],
        summaryWheels: 'sport wheels',
        configuredPrice: 'R$ 52.500,00',
      },
      financing: calculateFinancingBreakdown(52500, 26250),
      expectedStatusTitle: 'Pedido Aprovado!',
      expectedStatusDescription:
        'Seu pedido foi processado com sucesso. Em breve entraremos em contato.',
      expectedDbStatus: 'APROVADO',
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysis(fullConfigHalfEntryData.creditScore)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: fullConfigHalfEntryData.vehicle.color,
      wheels: fullConfigHalfEntryData.vehicle.wheels,
      optionals: fullConfigHalfEntryData.vehicle.optionals,
      expectedPrice: fullConfigHalfEntryData.vehicle.configuredPrice,
    })

    await app.configurator.proceedToCheckout(fullConfigHalfEntryData.vehicle.configuredPrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(fullConfigHalfEntryData.customer)
    await app.checkout.selectPaymentMethod(fullConfigHalfEntryData.paymentMethod)
    await app.checkout.fillEntryValue(fullConfigHalfEntryData.financing.entryValue)
    await app.checkout.validateFinancingSummary(fullConfigHalfEntryData.financing)

    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    const orderNumber = await app.checkout.getCreatedOrderNumber()
    ordersDb.trackOrderNumber(orderNumber)

    await app.checkout.validateOrderConfirmation({
      statusTitle: fullConfigHalfEntryData.expectedStatusTitle,
      statusDescription: fullConfigHalfEntryData.expectedStatusDescription,
      vehicleModel: fullConfigHalfEntryData.vehicle.model,
      vehicleColor: fullConfigHalfEntryData.vehicle.color,
      vehicleWheels: fullConfigHalfEntryData.vehicle.summaryWheels,
      totalPrice: fullConfigHalfEntryData.financing.confirmationTotal,
      installmentSummary: fullConfigHalfEntryData.financing.installmentSummary,
      customerName: `${fullConfigHalfEntryData.customer.name} ${fullConfigHalfEntryData.customer.surname}`,
      customerEmail: fullConfigHalfEntryData.customer.email,
      store: fullConfigHalfEntryData.customer.store,
    })

    const persistedOrder = await ordersDb.findOrderByNumber(orderNumber)
    expect(persistedOrder?.status).toBe(fullConfigHalfEntryData.expectedDbStatus)
    expect(persistedOrder?.optionals).toEqual(['precision-park', 'flux-capacitor'])
  })

  test('CT17 - deve exibir erro e manter usuário no checkout quando a API de crédito falhar', async ({
    app,
  }) => {
    const creditApiErrorData = {
      customer: {
        name: 'Larissa',
        surname: 'Moraes',
        email: 'larissa.moraes@velo.com.br',
        phone: '11978765432',
        cpf: '71428793860',
        store: 'Velô Faria Lima - Av. Faria Lima, 2500',
      } satisfies CheckoutCustomerData,
      paymentMethod: 'Financiamento' as PaymentMethod,
      vehicle: {
        color: 'Glacier Blue' as VehicleColor,
        wheels: 'Aero Wheels' as VehicleWheel,
        basePrice: 'R$ 40.000,00',
      },
      entryValue: 0,
    } as const

    // Arrange
    await app.checkout.mockCreditAnalysisFailure(503)
    await app.configurator.openLandingPage()

    // Act
    await app.configurator.goToConfigurator()
    await app.configurator.configureVehicle({
      color: creditApiErrorData.vehicle.color,
      wheels: creditApiErrorData.vehicle.wheels,
      expectedPrice: creditApiErrorData.vehicle.basePrice,
    })

    await app.configurator.proceedToCheckout(creditApiErrorData.vehicle.basePrice)
    await app.checkout.validateStillOnCheckout()

    await app.checkout.fillCustomerData(creditApiErrorData.customer)
    await app.checkout.selectPaymentMethod(creditApiErrorData.paymentMethod)
    await app.checkout.fillEntryValue(creditApiErrorData.entryValue)
    await app.checkout.acceptTerms()
    await app.checkout.submit()

    // Assert
    await app.checkout.validateCreditAnalysisErrorToast()
    await app.checkout.validateStillOnCheckout()
    await expect(app.checkout.elements.submitButton).toBeEnabled()
  })
})

