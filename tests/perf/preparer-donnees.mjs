
import { MongoClient } from 'mongodb';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const env = readFileSync('.env.local', 'utf8');
const ligne = env.match(/^MONGODB_URI=(.*)$/m);

if (!ligne) {
  throw new Error('MONGODB_URI introuvable dans .env.local');
}

const URI = ligne[1].trim().replace(/^["']|["']$/g, '');
const TOTAL_CIBLE = 10000;
const TAILLE_LOT = 500;

const client = new MongoClient(URI);

function genererCourse(i) {
  const maintenant = Date.now();
  const date = new Date(
    maintenant - i * 60 * 1000
  ).toISOString();

  return {
    id: randomUUID(),

    passagerId: `pas-${(i % 2) + 1}`,
    passagerNom: i % 2 === 0
      ? 'Aicha Mbarga'
      : 'Jean-Paul Essomba',

    chauffeurId: null,
    chauffeurNom: null,

    depart: {
      lat: 4.05 + (i % 100) * 0.0001,
      lon: 9.76 + (i % 100) * 0.0001
    },

    arrivee: {
      lat: 4.06 + (i % 100) * 0.0001,
      lon: 9.78 + (i % 100) * 0.0001
    },

    etat: 'DEMANDEE',
    creeeLe: date,
    accepteeLe: null,
    demarreeLe: null,
    termineeLe: null,

    distanceM: null,
    attenteSec: null,
    montant: null,
    commission: null,
    fraisAnnulation: null,
    annuleePar: null,

    dernierPaiement: null,
    operateur: null,
    note: null,
    commentaire: null
  };
}

async function preparerDonnees() {
  try {
    await client.connect();

    const db = client.db('bendskin');
    const collection = db.collection('courses');

    const existantes = await collection.countDocuments();

    console.log(`Courses existantes : ${existantes}`);

    if (existantes > TOTAL_CIBLE) {
      throw new Error(
        'La base contient déjà plus de 10 000 courses. Arrêt.'
      );
    }

    const restantes = TOTAL_CIBLE - existantes;

    if (restantes === 0) {
      console.log('La base contient déjà 10 000 courses.');
      return;
    }

    console.log(`Courses à créer : ${restantes}`);

    for (let debut = 0; debut < restantes; debut += TAILLE_LOT) {
      const taille = Math.min(
        TAILLE_LOT,
        restantes - debut
      );

      const courses = Array.from(
        { length: taille },
        (_, i) => genererCourse(existantes + debut + i)
      );

      await collection.insertMany(courses);

      console.log(
        `${debut + taille}/${restantes} courses ajoutées`
      );
    }

    const totalFinal = await collection.countDocuments();

    console.log('-----------------------------');
    console.log(`Total final : ${totalFinal} courses`);
    console.log('Préparation terminée.');

  } finally {
    await client.close();
  }
}

preparerDonnees().catch((erreur) => {
  console.error('Erreur :', erreur);
  process.exitCode = 1;
});
