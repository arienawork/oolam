export type UlamId =
  | 'sabah_snake_grass'
  | 'winged_bean'
  | 'brazilian_spinach'
  | 'vietnamese_coriander'
  | 'kings_salad';

export interface UlamPlant {
  id: UlamId;
  name: string;
  malayName: string;
  scientificName: string;
  levelUnlocked: 1 | 2 | 3;
  image: string;
  alt: string;
  facts: [string, string, string];
}

export interface QuizQuestionDef {
  id: string;
  ulamId: UlamId;
  correctAnswer: string;
  distractors: [string, string, string];
}

export const ULAM_PLANTS: Record<UlamId, UlamPlant> = {
  sabah_snake_grass: {
    id: 'sabah_snake_grass',
    name: 'Sabah Snake Grass',
    malayName: 'Belalai Gajah',
    scientificName: 'Clinacanthus nutans',
    levelUnlocked: 1,
    image: './assets/plants/sabah_snake_grass.png',
    alt: 'Sabah Snake Grass (Clinacanthus nutans), slender pointed green leaves growing in a small pot',
    facts: [
      'Contains dietary fibre, which supports digestive health.',
      'Contains calcium, which helps maintain healthy bones and teeth.',
      'Contains potassium, which supports normal muscle and nerve function.',
    ],
  },
  winged_bean: {
    id: 'winged_bean',
    name: 'Winged Bean',
    malayName: 'Kacang Botol',
    scientificName: 'Psophocarpus tetragonolobus',
    levelUnlocked: 2,
    image: './assets/plants/winged_bean.png',
    alt: 'Winged Bean (Psophocarpus tetragonolobus), bright green four-angled frilled pod',
    facts: [
      'Provides fibre, which supports healthy digestion.',
      'Provides plant protein, which helps the body build and repair tissues.',
      'Contains beta-carotene, which the body can convert into vitamin A for normal vision.',
    ],
  },
  brazilian_spinach: {
    id: 'brazilian_spinach',
    name: 'Brazilian Spinach',
    malayName: 'Bayam Brazil',
    scientificName: 'Alternanthera sissoo',
    levelUnlocked: 2,
    image: './assets/plants/brazilian_spinach.png',
    alt: 'Brazilian Spinach (Alternanthera sissoo), crisp crinkled bright green leaves in a bowl',
    facts: [
      'Contains iron, which helps the body transport oxygen.',
      'Contains magnesium, which supports normal muscle function.',
      'Contains zinc, which supports normal immune function.',
    ],
  },
  vietnamese_coriander: {
    id: 'vietnamese_coriander',
    name: 'Vietnamese Coriander',
    malayName: 'Daun Kesum',
    scientificName: 'Persicaria odorata',
    levelUnlocked: 3,
    image: './assets/plants/vietnamese_coriander.png',
    alt: 'Vietnamese Coriander (Persicaria odorata), narrow pointed dark green aromatic leaves',
    facts: [
      'Contains vitamin C, which supports normal immune function.',
      'Contains magnesium, which supports muscle and nerve function.',
      'Contains plant compounds such as flavonoids; laboratory studies have investigated their antioxidant activity.',
    ],
  },
  kings_salad: {
    id: 'kings_salad',
    name: "King's Salad",
    malayName: 'Ulam Raja',
    scientificName: 'Cosmos caudatus',
    levelUnlocked: 3,
    image: './assets/plants/kings_salad.png',
    alt: "King's Salad (Cosmos caudatus), finely divided feathery green leaves with pale pink cosmos flowers",
    facts: [
      'Contains beta-carotene, which the body can convert into vitamin A for normal vision.',
      'Contains vitamin C, which helps maintain healthy connective tissue.',
      'Contains plant polyphenols studied for antioxidant activity in laboratory research.',
    ],
  },
};

export const ULAM_ORDER: UlamId[] = [
  'sabah_snake_grass',
  'winged_bean',
  'brazilian_spinach',
  'vietnamese_coriander',
  'kings_salad',
];

export const QUIZ_QUESTIONS: QuizQuestionDef[] = [
  {
    id: 'Q1',
    ulamId: 'sabah_snake_grass',
    correctAnswer: 'Sabah Snake Grass',
    distractors: ['Winged Bean', "King's Salad", 'Vietnamese Coriander'],
  },
  {
    id: 'Q2',
    ulamId: 'winged_bean',
    correctAnswer: 'Winged Bean',
    distractors: ['Brazilian Spinach', "King's Salad", 'Sabah Snake Grass'],
  },
  {
    id: 'Q3',
    ulamId: 'brazilian_spinach',
    correctAnswer: 'Brazilian Spinach',
    distractors: ['Winged Bean', 'Vietnamese Coriander', 'Sabah Snake Grass'],
  },
  {
    id: 'Q4',
    ulamId: 'vietnamese_coriander',
    correctAnswer: 'Vietnamese Coriander',
    distractors: ["King's Salad", 'Sabah Snake Grass', 'Brazilian Spinach'],
  },
  {
    id: 'Q5',
    ulamId: 'kings_salad',
    correctAnswer: "King's Salad",
    distractors: ['Vietnamese Coriander', 'Winged Bean', 'Brazilian Spinach'],
  },
];
