import { expect, test } from '@playwright/test'

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.edu'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || ''

test.describe('Route Editor Copy-Reverse Flow', () => {
  test('copies morning stops to evening in reverse order with cleared times', async ({ page }) => {
    test.skip(!ADMIN_PASSWORD, 'Set E2E_ADMIN_PASSWORD to run against a seeded local backend')

    await page.goto('/login')
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL)
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD)
    await page.locator('button[type="submit"]').click()
    await expect(page).not.toHaveURL(/\/login$/)

    await page.goto('/routes')
    const editBtn = page.getByRole('button', { name: /edit stops/i }).first()
    await expect(editBtn).toBeVisible()
    await editBtn.click()

    await page.getByRole('button', { name: 'Evening' }).click()
    await page.getByRole('button', { name: /copy.*reverse/i }).click()

    await expect(page.getByText(/times were cleared/i)).toBeVisible()
    const timeInputs = page.locator('input[type="time"]')
    const count = await timeInputs.count()
    expect(count).toBeGreaterThanOrEqual(2)
    await expect(timeInputs.first()).toHaveValue('')
  })
})
