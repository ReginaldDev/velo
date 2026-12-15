import { expect, type Page } from '@playwright/test'

export type VehicleColor = 'Glacier Blue' | 'Midnight Black' | 'Lunar White'
export type VehicleWheel = 'Aero Wheels' | 'Sport Wheels'
export type VehicleOptional = 'Precision Park' | 'Flux Capacitor'

const COLOR_SLUGS: Record<VehicleColor, string> = {
  'Glacier Blue': 'glacier-blue',
  'Midnight Black': 'midnight-black',
  'Lunar White': 'lunar-white',
}

const WHEEL_SLUGS: Record<VehicleWheel, string> = {
  'Aero Wheels': 'aero',
  'Sport Wheels': 'sport',
}

export function createConfiguratorActions(page: Page) {
  const configureLink = page.getByRole('link', { name: 'Configure Agora' })
  const heading = page.getByRole('heading', { name: 'Velô Sprint', level: 1 })
  const checkoutButton = page.getByRole('button', { name: 'Monte o Seu' })

  async function validatePreview(color: VehicleColor, wheel: VehicleWheel): Promise<void> {
    const imageName = `Velô Sprint - ${COLOR_SLUGS[color]} with ${WHEEL_SLUGS[wheel]} wheels`
    await expect(page.getByRole('img', { name: imageName })).toBeVisible()
  }

  async function validatePrice(price: string): Promise<void> {
    await expect(page.getByText(price)).toBeVisible()
  }

  async function openLandingPage(): Promise<void> {
    await page.goto('/')
    await expect(page).toHaveURL('/')
    await expect(heading).toBeVisible()
    await expect(configureLink).toBeVisible()
  }

  async function goToConfigurator(): Promise<void> {
    await expect(configureLink).toBeVisible()
    await configureLink.click()

    await expect(page).toHaveURL('/configure')
    await expect(heading).toBeVisible()
  }

  async function validateOptionalUnchecked(optional: VehicleOptional): Promise<void> {
    const checkbox = page.getByRole('checkbox', { name: new RegExp(optional, 'i') })
    await expect(checkbox).toBeVisible()
    await expect(checkbox).not.toBeChecked()
  }

  async function selectColor(color: VehicleColor): Promise<void> {
    const colorButton = page.getByRole('button', { name: color })
    await expect(colorButton).toBeVisible()
    await colorButton.click()
  }

  async function selectWheels(wheel: VehicleWheel): Promise<void> {
    const wheelButton = page.getByRole('button', { name: new RegExp(wheel, 'i') })
    await expect(wheelButton).toBeVisible()
    await wheelButton.click()
  }

  async function checkOptional(optional: VehicleOptional): Promise<void> {
    const checkbox = page.getByRole('checkbox', { name: new RegExp(optional, 'i') })
    await expect(checkbox).toBeVisible()
    await checkbox.check()
    await expect(checkbox).toBeChecked()
  }

  async function configureVehicle(options: {
    color: VehicleColor
    wheels: VehicleWheel
    optionals?: readonly VehicleOptional[]
    expectedPrice: string
  }): Promise<void> {
    const allOptionals: VehicleOptional[] = ['Precision Park', 'Flux Capacitor']
    const selectedOptionals = options.optionals ?? []

    await selectColor(options.color)
    await selectWheels(options.wheels)

    for (const optional of allOptionals) {
      if (selectedOptionals.includes(optional)) {
        await checkOptional(optional)
      } else {
        await validateOptionalUnchecked(optional)
      }
    }

    await validatePreview(options.color, options.wheels)
    await validatePrice(options.expectedPrice)
  }

  return {
    elements: {
      configureLink,
      heading,
      checkoutButton,
    },

    openLandingPage,
    goToConfigurator,
    validateOptionalUnchecked,
    configureVehicle,

    async open(): Promise<void> {
      await openLandingPage()
      await goToConfigurator()
      await validatePreview('Glacier Blue', 'Aero Wheels')
      await validatePrice('R$ 40.000,00')
    },

    selectColor,

    selectWheels,

    checkOptional,

    async uncheckOptional(optional: VehicleOptional): Promise<void> {
      const checkbox = page.getByRole('checkbox', { name: new RegExp(optional, 'i') })
      await expect(checkbox).toBeVisible()
      await checkbox.uncheck()
      await expect(checkbox).not.toBeChecked()
    },

    async proceedToCheckout(expectedCashPrice?: string): Promise<void> {
      await expect(checkoutButton).toBeVisible()
      await checkoutButton.click()

      await expect(page).toHaveURL('/order')
      await expect(page.getByRole('heading', { name: 'Finalizar Pedido', level: 1 })).toBeVisible()
      if (expectedCashPrice) {
        await expect(page.getByRole('button', { name: new RegExp(`À Vista.*${expectedCashPrice.replace('$', '\\$')}`) })).toBeVisible()
      }
    },

    validatePreview,
    validatePrice,
  }
}
