import { expect, type Page } from '@playwright/test';

export class ConnexionPage {
  constructor(private readonly page: Page) {}

  async ouvrir() {
    await this.page.goto('/connexion');
  }

  async connecter(telephone: string, motDePasse: string, role: string) {
    await this.page.getByTestId('telephone').fill(telephone);
    await this.page.getByTestId('mot-de-passe').fill(motDePasse);
    await this.page.getByTestId('bouton-connexion').click();
    await expect(this.page.getByTestId('message-connexion')).toHaveText(`Connecté (${role})`);
  }
}

export class EstimationPage {
  constructor(private readonly page: Page) {}

  async ouvrir() {
    await this.page.goto('/');
  }

  async estimer() {
    await this.page.getByTestId('bouton-estimer').click();
    await expect(this.page.getByTestId('resultat-estimation')).toBeVisible();
  }
}

export class InscriptionChauffeurPage {
  constructor(private readonly page: Page) {}

  async ouvrir() {
    await this.page.goto('/inscription-chauffeur');
  }

  async remplir(champs: Record<string, string>) {
    for (const [nom, valeur] of Object.entries(champs)) {
      await this.page.getByTestId(`champ-${nom}`).fill(valeur);
    }
  }

  async envoyer() {
    await this.page.getByTestId('bouton-inscrire').click();
  }
}

export class NouvelleCoursePage {
  constructor(private readonly page: Page) {}

  async ouvrir() {
    await this.page.goto('/courses/nouvelle');
  }

  async commander(depart: { lat: number; lon: number }, arrivee: { lat: number; lon: number }) {
    await this.page.getByTestId('depLat').fill(String(depart.lat));
    await this.page.getByTestId('depLon').fill(String(depart.lon));
    await this.page.getByTestId('arrLat').fill(String(arrivee.lat));
    await this.page.getByTestId('arrLon').fill(String(arrivee.lon));
    await this.page.getByTestId('bouton-commander').click();
    await this.page.waitForURL(url => /^\/courses\/[^/]+$/.test(url.pathname) && url.pathname !== '/courses/nouvelle');
  }
}

export class CoursePage {
  constructor(private readonly page: Page) {}

  async ouvrir(id: string) {
    await this.page.goto(`/courses/${id}`);
    await expect(this.page.getByTestId('etat-course')).toBeVisible();
  }

  async etat(attendu: string) {
    await expect(this.page.getByTestId('etat-course')).toHaveText(attendu);
  }

  async attribuer() {
    const responsePromise = this.page.waitForResponse(response =>
      response.request().method() === 'POST' && response.url().includes('/attribuer'));
    await this.page.getByTestId('action-attribuer').click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const body: unknown = await response.json();
    return body;
  }

  async arriver() {
    await this.page.getByTestId('action-arriver').click();
    await this.etat('ARRIVEE');
  }

  async demarrer() {
    await this.page.getByTestId('action-demarrer').click();
    await this.etat('EN_COURS');
  }

  async terminer() {
    await this.page.getByTestId('action-terminer').click();
    await this.etat('TERMINEE');
  }

  async payer() {
    await this.page.getByTestId('action-payer-mtn').click();
    await this.etat('PAYEE');
  }

  async noter(note: number, commentaire: string) {
    await this.page.getByTestId('note').selectOption(String(note));
    await this.page.getByTestId('commentaire').fill(commentaire);
    await this.page.getByTestId('action-noter').click();
    await expect(this.page.getByTestId('message-action')).toContainText('noter');
  }
}

export class ProfilChauffeurPage {
  constructor(private readonly page: Page) {}

  async ouvrir(id: string) {
    await this.page.goto(`/chauffeurs/${id}`);
  }
}

export class AdminPage {
  constructor(private readonly page: Page) {}

  async ouvrir() {
    await this.page.goto('/admin');
    await expect(this.page.getByTestId('table-courses')).toBeVisible();
    await expect(this.page.getByTestId('stats')).toBeVisible();
  }

  async filtrerParStatut(statut: string) {
    await this.page.getByTestId('filtre-statut').selectOption(statut);
  }
}
