import { expect, test } from '@playwright/test';
import { EstimationPage } from './pages';

test('un visiteur estime une course depuis la page d\'accueil', async ({ page }) => {
  const estimation = new EstimationPage(page);
  await estimation.ouvrir();
  await estimation.estimer();
  await expect(page.getByTestId('montant')).toHaveText(/^\d+$/);
});
