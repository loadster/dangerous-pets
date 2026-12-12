import { test, expect } from '@playwright/test';
import bot from '@loadster/bot';

/*
 * Adopts a pet through the real checkout: log in, shop, pick shipping, buy insurance inside an iframe, sign the
 * waiver, and wait for the receipt. Paste it into a Loadster Playwright script, or play it locally with:
 *
 *   loadster play -f ./examples/playwright/adopt-a-pet.spec.ts -t playwright
 *
 * Attach a dataset named "credentials" (username, password) to log in as particular accounts. Without one, each
 * bot logs in as one of the house bots, bot0001 to bot9999, which all share the password "dangerous".
 */

const BASE_URL = 'https://dangerouspetstore.dev';

function credentials (): [string, string] {
    const fromDataset = bot.getVariable('credentials');

    if (Array.isArray(fromDataset) && fromDataset[0]) {
        return [fromDataset[0], fromDataset[1]];
    }

    const houseBot = `bot${String((bot.getBotNumber() % 9999) + 1).padStart(4, '0')}`;

    return [houseBot, 'dangerous'];
}

test('adopt a pet', async ({ page }) => {
    const [username, password] = credentials();

    await test.step('log in', async () => {
        await page.goto(BASE_URL);
        await page.getByTestId('login-username').fill(username);
        await page.getByTestId('login-password').fill(password);
        await page.getByTestId('login-submit').click();
        await expect(page.getByTestId('shop')).toBeVisible();
    });

    await test.step('shop for something reasonably safe', async () => {
        await page.getByTestId('type-filter').selectOption('Mammal');
        await page.getByTestId('search-input').fill('poodle');
        await page.getByTestId('add-to-bag-pampered_poodle').click();
        await expect(page.getByTestId('bag-item-pampered_poodle')).toBeVisible();
        await page.getByTestId('checkout-button').click();
    });

    await test.step('check out', async () => {
        await expect(page.getByTestId('checkout-screen')).toBeVisible();
        await page.getByTestId('shipping-select').selectOption('armored_crate');

        // The insurance widget is a third-party iframe that posts the chosen plan back to the page
        const insurance = page.frameLocator('[data-testid="insurance-iframe"]');

        await insurance.getByTestId('insurance-plan-bite').check();
        await insurance.getByTestId('insurance-apply').click();
        await expect(page.getByTestId('checkout-insurance-cost')).not.toHaveText('@0');

        await page.getByTestId('waiver-checkbox').check();
        await page.getByTestId('waiver-signed-by').fill(username);
        await page.getByTestId('buy-pets-button').click();
    });

    await test.step('wait for the receipt', async () => {
        // The order can sit in the vault queue for a while when the store is busy
        await expect(page.getByTestId('order-receipt')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('order-number')).toHaveText(/DP-\d+/);
    });
});
