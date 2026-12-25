import { expect, type Locator } from '@playwright/test'

/**
 * Chooses from a list in the admin. A page that was only just compiled can lose the first choice,
 * because it is made before the form is ready.
 */
export async function pick(field: Locator, option: string) {
  await expect(async () => {
    if (!(await field.locator('.rs__control').innerText()).includes(option)) {
      await field.locator('.rs__control').click({ timeout: 2000 })
      await field.page().getByRole('option', { name: option }).click({ timeout: 2000 })
    }
    await field.page().waitForTimeout(500)
    await expect(field.locator('.rs__control')).toContainText(option, { timeout: 500 })
  }).toPass({ timeout: 20_000 })
}
