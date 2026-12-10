
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 20,
  duration: '30m',

  // Ne pas conserver les réponses en mémoire :
  // le contenu des réponses n'est pas nécessaire ici.
  discardResponseBodies: true,

  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3001';

export default function () {
  const corps = JSON.stringify({
    depart: {
      lat: 4.05 + Math.random() * 0.02,
      lon: 9.76 + Math.random() * 0.02,
    },
    arrivee: {
      lat: 4.06 + Math.random() * 0.02,
      lon: 9.78 + Math.random() * 0.02,
    },
  });

  const response = http.post(
    `${BASE_URL}/api/estimations`,
    corps,
    {
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

  check(response, {
    'statut HTTP 200': (r) => r.status === 200,
  });
}
