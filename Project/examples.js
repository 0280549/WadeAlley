/* Historias de ejemplo que aparecen en el menú "Play". Usan el mismo formato
   que historia.schema.json (lo que viaja comprimido en el enlace). */
window.EXAMPLES = [
  {
    v: 1, title: 'The New Kid', lang: 'en', start: 's1',
    scenes: {
      s1: { bg: 'bg_entrance', ch: 'mia', ex: 'neutral',
        tx: "It's your first day at a new school. You walk through the main entrance and everyone turns to look at you.",
        choices: [{ tx: 'Smile and wave.', to: 's2' }, { tx: 'Look down and walk in quickly.', to: 's3' }] },
      s2: { bg: 'bg_entrance', ch: 'leo', ex: 'happy',
        tx: 'A boy waves back. "Hi! I\'m Leo. Want to sit with us at lunch?"',
        choices: [{ tx: 'Yes, sit with Leo.', to: 'end_good' }, { tx: 'Say thanks, but eat alone today.', to: 'end_lonely' }] },
      s3: { bg: 'bg_building', ch: 'mia', ex: 'surprised', props: ['prop_backpack'],
        tx: 'You hurry down the hallway and bump into someone. Your backpack falls to the floor!',
        choices: [{ tx: 'Say sorry and ask his name.', to: 'end_good' }, { tx: 'Grab your bag and keep walking.', to: 'end_lonely' }] },
      end_good: { bg: 'bg_campus', ch: 'mia', ex: 'happy',
        tx: "By lunchtime, you've already made a new friend.",
        ending: { id: 'good', label: 'New Friends' } },
      end_lonely: { bg: 'bg_campus', ch: 'mia', ex: 'angry',
        tx: 'You spend lunch alone, wishing you had said hello.',
        ending: { id: 'lonely', label: 'Missed Chance' } }
    }
  },
  {
    v: 1, title: 'The Lost Phone', lang: 'en', start: 's1',
    scenes: {
      s1: { bg: 'bg_campus', ch: 'max', ex: 'surprised', props: ['prop_phone'],
        tx: 'Max finds a phone on a bench in the garden. It is ringing. The screen says "Mom".',
        choices: [{ tx: 'Answer the call.', to: 's2' }, { tx: 'Take it to the front desk.', to: 's3' }] },
      s2: { bg: 'bg_campus', ch: 'max', ex: 'happy',
        tx: '"Hello? Yes, I found this phone. Your daughter can pick it up at the main entrance."',
        choices: [{ tx: 'Wait at the entrance.', to: 'end_hero' }, { tx: 'Leave the phone on the bench again.', to: 'end_lost' }] },
      s3: { bg: 'bg_entrance', ch: 'leo', ex: 'angry',
        tx: 'Leo is at the front desk. "We are closed! Come back tomorrow," he says.',
        choices: [{ tx: 'Explain that it is important.', to: 'end_hero' }, { tx: 'Keep the phone until tomorrow.', to: 'end_lost' }] },
      end_hero: { bg: 'bg_entrance', ch: 'mia', ex: 'happy', props: ['prop_phone'],
        tx: 'Mia runs to you. "My phone! Thank you so much!" You made her day.',
        ending: { id: 'hero', label: 'Campus Hero' } },
      end_lost: { bg: 'bg_building', ch: 'mia', ex: 'surprised',
        tx: 'The next day, Mia is still looking for her phone everywhere.',
        ending: { id: 'lost', label: 'Still Lost' } }
    }
  }
];
