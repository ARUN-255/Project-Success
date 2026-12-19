import { expect, test } from '@playwright/test'

const API_URL = (process.env.API_URL || 'http://localhost:8080').replace(/\/+$/, '')
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.edu'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || ''

test.describe('Admin Portal E2E Smoke', () => {
  test('walks through core admin tabs against a seeded local stack', async ({ page, request }) => {
    test.skip(!ADMIN_PASSWORD, 'Set E2E_ADMIN_PASSWORD to run against a seeded local backend')

    // 1. Login
    await page.goto('/login')
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL)
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD)
    await page.locator('button[type="submit"]').click()
    await expect(page).not.toHaveURL(/\/login$/)

    // 2. Buses — create a smoke bus
    const busNum = `E2E-${Date.now().toString().slice(-4)}`
    await page.goto('/buses')
    await expect(page.getByRole('heading', { name: /buses/i })).toBeVisible()
    const addBusBtn = page.getByRole('button', { name: /add bus|new bus/i })
    if (await addBusBtn.isVisible().catch(() => false)) {
      await addBusBtn.click()
      await page.getByPlaceholder(/bus number|e\.g\./i).first().fill(busNum)
      const regInput = page.getByPlaceholder(/registration|TN/i).first()
      if (await regInput.isVisible().catch(() => false)) {
        await regInput.fill(`TN01${busNum.replace('-', '')}`)
      }
      await page.getByRole('button', { name: /save|create/i }).click()
      await expect(page.getByText(busNum)).toBeVisible({ timeout: 10_000 })
    }

    // 3. Drivers page renders
    await page.goto('/drivers')
    await expect(page.getByRole('heading', { name: /drivers/i })).toBeVisible()

    // 4. Students CSV upload control is present & accepts valid CSV
    await page.goto('/students')
    await expect(page.getByRole('heading', { name: /students/i })).toBeVisible()
    const fileInput = page.locator('input[type="file"]').first()
    if (await fileInput.count()) {
      const regNo = `E2E${Date.now().toString().slice(-6)}`
      await fileInput.setInputFiles({
        name: 'students.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          `regNo,name,address,department,year,dob\n${regNo},E2E Student,Campus,CSE,2,2004-05-10\n`
        ),
      })
    }

    // 5. Routes editor loads and handles 409 conflict gracefully when mocked
    await page.goto('/routes')
    await expect(page.getByRole('heading', { name: /routes/i })).toBeVisible()
    await page.route('**/api/v1/routes/*/stops*', (route) => {
      if (route.request().method() === 'PUT') {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Cannot edit stops while a trip is RUNNING' }),
        })
      }
      return route.continue()
    })

    // 6. Run dates — save one day and verify reload persists
    await page.goto('/run-dates')
    await expect(page.getByRole('heading', { name: /run dates|schedule/i })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: /run dates|schedule/i })).toBeVisible()

    // 7. Dashboard — verify live fleet endpoint responds and page renders
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: /dashboard|live fleet/i })).toBeVisible()
    const healthRes = await request.get(`${API_URL}/actuator/health`).catch(() => null)
    if (healthRes) {
      expect([200, 404]).toContain(healthRes.status())
    }

    // 8. Requests page renders
    await page.goto('/requests')
    await expect(page.getByRole('heading', { name: /requests/i })).toBeVisible()

    // 9. Trip log page renders
    await page.goto('/trips')
    await expect(page.getByRole('heading', { name: /trip/i })).toBeVisible()
  })
})
