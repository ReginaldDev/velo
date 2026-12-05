import { test } from '../support/fixtures'
import type { CheckoutCustomerData, PaymentMethod } from '../support/actions/checkoutActions'
import type { VehicleColor, VehicleWheel } from '../support/actions/configuratorActions'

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

test.describe('Checkout e Confirmação - Pagamento à Vista (CT05)', () => {
  test('deve realizar o fluxo ponta a ponta da página principal até a confirmação do pedido aprovado à vista', async ({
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
    await app.configurator.selectColor(cashOrderData.vehicle.color)
    await app.configurator.selectWheels(cashOrderData.vehicle.wheels)
    await app.configurator.validateOptionalUnchecked('Precision Park')
    await app.configurator.validateOptionalUnchecked('Flux Capacitor')
    await app.configurator.validatePreview(
      cashOrderData.vehicle.color,
      cashOrderData.vehicle.wheels
    )
    await app.configurator.validatePrice(cashOrderData.vehicle.totalPrice)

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
})
