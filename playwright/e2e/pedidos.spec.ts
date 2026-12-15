
import { type InsertOrderInput, toOrderDetails } from '../support/database'
import { expect, test } from '../support/fixtures'
import ordersFixture from '../support/fixtures/orders.json' with { type: 'json' }
import { generateOrderCode } from '../support/helpers'

type OrderFixtureInput = Omit<InsertOrderInput, 'status'>
const ordersData = ordersFixture as Record<'approved' | 'rejected' | 'inAnalysis', OrderFixtureInput>

test.describe('Consulta de Pedido', () => {
  test.beforeEach(async ({ app }) => {
    await app.orderLookup.open()
  })

  test('deve consultar um pedido aprovado', async ({ app, ordersDb }) => {
    const insertedOrder = await ordersDb.insertApprovedOrder(ordersData.approved)
    const order = toOrderDetails(insertedOrder)

    await app.orderLookup.searchOrder(order.number)
    await app.orderLookup.validateOrderDetails(order)
    await app.orderLookup.validateStatusBadge(order.status)
  })

  test('deve consultar um pedido reprovado', async ({ app, ordersDb }) => {
    const insertedOrder = await ordersDb.insertRejectedOrder(ordersData.rejected)
    const order = toOrderDetails(insertedOrder)

    await app.orderLookup.searchOrder(order.number)
    await app.orderLookup.validateOrderDetails(order)
    await app.orderLookup.validateStatusBadge(order.status)
  })

  test('deve consultar um pedido em analise', async ({ app, ordersDb }) => {
    const insertedOrder = await ordersDb.insertInAnalysisOrder(ordersData.inAnalysis)
    const order = toOrderDetails(insertedOrder)

    await app.orderLookup.searchOrder(order.number)
    await app.orderLookup.validateOrderDetails(order)
    await app.orderLookup.validateStatusBadge(order.status)
  })

  test('deve exibir mensagem quando o pedido não é encontrado', async ({ app }) => {
    const order = generateOrderCode()
    await app.orderLookup.searchOrder(order)
    await app.orderLookup.validateOrderNotFound()
  })

  test('deve exibir mensagem quando o pedido em qualquer formato não é encontrado', async ({ app }) => {
    await app.orderLookup.searchOrder('ABC123')
    await app.orderLookup.validateOrderNotFound()
  })

  test('deve manter o botão desabilitado com campo vazio ou apenas espacos', async ({ app }) => {
    const button = app.orderLookup.elements.searchButton
    await expect(button).toBeDisabled()
    await app.orderLookup.elements.orderInput.fill('   ')
    await expect(button).toBeDisabled()
  })

  test('CT18 - deve consultar um pedido digitando código em minúsculas e com espaços extras', async ({
    app,
    ordersDb,
  }) => {
    const insertedOrder = await ordersDb.insertApprovedOrder(ordersData.approved)
    const order = toOrderDetails(insertedOrder)

    await app.orderLookup.searchOrder(`  ${order.number.toLowerCase()}  `)
    await app.orderLookup.validateOrderDetails(order)
    await app.orderLookup.validateStatusBadge(order.status)
  })
})
