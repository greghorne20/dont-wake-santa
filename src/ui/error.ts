import { h, type Screen } from './dom';

export type SensorProblem = 'denied' | 'unavailable' | 'insecure';

const MESSAGES: Record<SensorProblem, { title: string; body: string[] }> = {
  denied: {
    title: 'Santa needs to feel the wobbles',
    body: [
      'This game uses the phone’s motion sensor, and access was turned down.',
      'On iPhone, Safari may not ask again until you close this tab and open the link in a new one.',
    ],
  },
  unavailable: {
    title: 'No motion detected',
    body: ['This phone isn’t sending motion. Try another phone.'],
  },
  insecure: {
    title: 'Secure link needed',
    body: ['Open this over HTTPS. Phones only share motion with secure pages.'],
  },
};

export function errorScreen(problem: SensorProblem): Screen {
  return (root) => {
    const m = MESSAGES[problem];
    root.append(
      h(
        'section',
        { class: 'screen error', role: 'alert' },
        h('h1', {}, m.title),
        ...m.body.map((p) => h('p', {}, p)),
        h('button', { class: 'btn primary', type: 'button', onClick: () => location.reload() }, 'Try again'),
      ),
    );
    return { destroy() {} };
  };
}
