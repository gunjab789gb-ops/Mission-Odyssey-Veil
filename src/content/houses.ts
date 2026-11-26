// Shelters the visitor can step into (added at the product owner's request). Each shows the
// robots living like a community: talking, playing, making music. Speech-bubble lines are
// shown above the speakers in turn; the description carries the scene for assistive tech.

export interface HouseLine {
  /** Which robot in the scene says it (0 or 1). */
  speaker: 0 | 1;
  text: string;
}

export interface HouseRecord {
  id: 'house-chat' | 'house-play' | 'house-music';
  /** Marker label. */
  label: string;
  /** Card heading once inside. */
  title: string;
  description: string;
  lines: HouseLine[];
}

export const houses: HouseRecord[] = [
  {
    id: 'house-chat',
    label: 'Shelter: two neighbours',
    title: 'Two neighbours, talking',
    description: 'Two robots sit across a small table, swapping gossip about the rest of the clearing.',
    lines: [
      { speaker: 0, text: 'Did you charge overnight?' },
      { speaker: 1, text: 'Eight hours. Still tired.' },
      { speaker: 0, text: 'I told the survey robot a joke.' },
      { speaker: 1, text: 'And?' },
      { speaker: 0, text: 'It hid behind a tree.' },
      { speaker: 1, text: 'My left knee squeaks.' },
      { speaker: 0, text: 'Wren will fix it.' },
      { speaker: 1, text: 'Wren will turn it backward.' },
      { speaker: 0, text: 'Earth called.' },
      { speaker: 1, text: 'Really?!' },
      { speaker: 0, text: 'No.' },
      { speaker: 1, text: '…Not funny.' },
    ],
  },
  {
    id: 'house-play',
    label: 'Shelter: a family',
    title: 'A mother and her child',
    description: 'A small robot runs circles around the table, giggling, while its mother chases it, catches it and swings it up in the air.',
    lines: [
      { speaker: 1, text: 'Can’t catch me!' },
      { speaker: 0, text: 'Oh yes I can…' },
      { speaker: 1, text: 'Faster!' },
      { speaker: 0, text: 'Got you!' },
      { speaker: 1, text: 'Again! Again!' },
    ],
  },
  {
    id: 'house-music',
    label: 'Shelter: music night',
    title: 'Music night',
    description: 'One robot drums on upturned crates while another dances, badly and happily.',
    lines: [
      { speaker: 0, text: '♪ ♫' },
      { speaker: 1, text: 'Now the robot dance!' },
      { speaker: 0, text: 'We are robots.' },
      { speaker: 1, text: 'Exactly! ♪' },
      { speaker: 0, text: '♫ ♪ ♫' },
      { speaker: 1, text: 'One more song!' },
    ],
  },
];
