// Robot records (milestone 7). Five entries for the activities in docs/story.md, plus three added
// at the product owner's request: the workshop shopkeeper, a robot that builds pets, and the
// robot dog it is building (made on this planet; it has never been to Earth).
// - `unitType` and `activity` come from the approved story text.
// - `timeMissing`, `currentWork` and `recordCopy` (what each robot has been doing on this
//   planet since it went missing) were written at the product owner's request. They follow
//   docs/story.md: the first explorers were sent twenty years before 2092, and the community built
//   "shelters, paths, workshops, and small mechanical companions". Why they never came home
//   stays a mystery (docs/content-data.md, decision 6).
// - Names, AI generations, launch dates and last recorded tasks on Earth were also written at
//   the product owner's request. NASA kept sending explorers after the first in 2072, so
//   launches run from 2072 to 2090 (missing from about 20 years down to about 1), AI
//   generations rise in launch order (1-7), and each last task on Earth foreshadows its work here.
// - originalTask and lastKnownSignal are not shown and stay null.

export interface RobotRecord {
  id: string;
  /** How the story refers to this unit (docs/story.md). */
  unitType: string;
  /** Observed activity, taken from the story text (the short caption). */
  activity: string;
  /** Where the activity comes from in docs/story.md. */
  source: 'Landing' | 'Clearing' | 'Added';
  units: number;
  /** 'pet' entries were made on this planet: no launch, never missing. */
  kind?: 'robot' | 'pet';
  /** How long it has been missing from Earth (robots only). */
  timeMissing: string | null;
  /** What it has been working on here (one line). */
  currentWork: string;
  /** Pets: who built it, where it was made, and its age. */
  builtBy?: string;
  origin?: string;
  age?: string;
  /** Its life on this planet since it went missing (record copy). */
  recordCopy: string;
  name: string | null;
  aiGeneration: string | null;
  launchDate: string | null;
  originalTask: string | null;
  lastRecordedTask: string | null;
  lastKnownSignal: string | null;
}

export const robots: RobotRecord[] = [
  {
    id: 'path-robot', unitType: 'Robot on the path', activity: 'Picks up a ball with its two crooked fingers and throws it to a friend, snowball-fight style.', source: 'Landing', units: 1,
    timeMissing: 'About 8 years',
    currentWork: 'Building the stone road around the lake.',
    recordCopy: 'Since it went missing, this robot has been building roads. A stone road now runs from the lake shore to the clearing and most of the way around the water, every flat stone set by hand. It walks the road each day, picking seeds out of the gaps before their roots can lift the stones.',
    name: "Juniper", aiGeneration: "Odyssey AI, generation 4", launchDate: "9 June 2084",
    lastRecordedTask: "Walked a 10 km rock-field test course to prove its ground sensors.",
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'survey-robot', unitType: 'Survey robot', activity: 'Ducks behind a tree.', source: 'Clearing', units: 1,
    timeMissing: 'About 20 years',
    currentWork: 'Mapping the shores and ridges around the lake.',
    recordCopy: 'Since it went missing, this robot has been mapping the planet. Every shore, ridge and tree within a day’s walk is scratched into a flat stone wall beside the workshop, and the map grows a little every season. It watches anything new from cover for a long time before coming closer.',
    name: "Lumen", aiGeneration: "Odyssey AI, generation 1", launchDate: "2 March 2072",
    lastRecordedTask: "Calibrated its cameras on the night sky above the launch site.",
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'husk-robot', unitType: 'Robot in the clearing', activity: 'Presses seed husks into a ball.', source: 'Clearing', units: 1,
    timeMissing: 'About 5 years',
    currentWork: 'Pressing husk bricks for a new shelter.',
    recordCopy: 'Since it went missing, this robot has been building shelters. It found that seed husks, pressed tight and dried in the sun, set as hard as brick. Every shelter in the clearing is made from them: thousands of husk balls, each pressed by hand. The pile beside it is for the next one.',
    name: "Thatch", aiGeneration: "Odyssey AI, generation 6", launchDate: "17 August 2087",
    lastRecordedTask: "Built a test shelter from desert sand and clay in under six hours.",
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'sampling-rovers', unitType: 'Two sampling rovers', activity: 'Build a figure with a round belly and absurdly long arms.', source: 'Clearing', units: 2,
    timeMissing: 'About 13 years',
    currentWork: 'Building a figure in the middle of the clearing.',
    recordCopy: 'Since they went missing, these rovers have been building. With no way to carry their samples home, they built the workshop first, then the small mechanical companions that roam the clearing. The figure is their newest project. What it is for, they have not said.',
    name: "Pip and Moss", aiGeneration: "Odyssey AI, generation 3", launchDate: "30 April 2079",
    lastRecordedTask: "Collected and sealed soil samples from the Mojave Desert, for comparison with whatever they found.",
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'maintenance-unit', unitType: 'Maintenance unit', activity: 'Each time the rovers fit the figure’s head, sneaks over and turns it backward.', source: 'Clearing', units: 1,
    timeMissing: 'About 1 year',
    currentWork: 'Keeping every machine in the community repaired.',
    recordCopy: 'Since it went missing, this unit has kept every machine in the clearing running: patching joints, swapping parts and rewiring the lamps along the road. Somewhere along the way it also picked up a sense of humour that no engineer ever programmed.',
    name: "Wren", aiGeneration: "Odyssey AI, generation 7", launchDate: "1 November 2090",
    lastRecordedTask: "Repaired a damaged rover in a timed drill, then loaded its spare parts.",
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'shopkeeper', unitType: 'Shopkeeper', activity: 'Keeps a stall at the workshop and waves at anyone passing by.', source: 'Added', units: 1,
    timeMissing: 'About 16 years',
    currentWork: 'Running the workshop stall: spare parts, seed jars and husk bricks.',
    recordCopy: 'Since it went missing, this robot has kept the community’s stall. Nobody here uses money, so it trades: a jar of seeds for a repaired joint, a husk brick for a spare gear. It keeps careful track of who owes what, and greets everyone who passes as a customer.',
    name: 'Tally', aiGeneration: 'Odyssey AI, generation 2', launchDate: '14 May 2076',
    lastRecordedTask: 'Logged and packed every spare part on the supply manifest.',
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'pet-builder', unitType: 'Pet builder', activity: 'Building a robot dog, and switching it on to test it.', source: 'Added', units: 1,
    timeMissing: 'About 6 years',
    currentWork: 'Building a robot dog.',
    recordCopy: 'Since it went missing, this robot has been building pets. The rovers’ little companions gave it the idea; its dogs are the first here that can sit, follow and fetch. It works on them part by part, switching each one on again and again until it moves just right.',
    name: 'Rivet', aiGeneration: 'Odyssey AI, generation 5', launchDate: '22 September 2086',
    lastRecordedTask: 'Rebuilt its own hand from spare parts in a field-repair test.',
    originalTask: null, lastKnownSignal: null,
  },
  {
    id: 'pet-dog', unitType: 'Robot dog', kind: 'pet', activity: 'Wags its tail and looks up at its builder each time it is switched on.', source: 'Added', units: 1,
    timeMissing: null,
    currentWork: 'Learning to stand, wag and follow.',
    builtBy: 'Rivet, the pet builder',
    origin: 'Built on this planet. It has never been to Earth.',
    age: 'A few weeks',
    recordCopy: 'Bolt was made here, from spare parts traded at the workshop stall. It has never seen Earth and never will; this planet is the only home it has ever known. Every time it is switched on, the first thing it does is look for Rivet.',
    name: 'Bolt', aiGeneration: null, launchDate: null, lastRecordedTask: null,
    originalTask: null, lastKnownSignal: null,
  },
];

export const TBD = 'TBD';
export const tbd = (value: string | null) => value ?? TBD;

/** The two facts shown on the card when a robot is selected. */
export function cardFacts(r: RobotRecord): [string, string][] {
  if (r.kind === 'pet') return [['Built by', tbd(r.builtBy ?? null)], ['Made', 'On this planet']];
  return [['Missing from Earth', tbd(r.timeMissing)], ['Working on now', r.currentWork]];
}

/** Record fields shown in the record panel, in order. */
export function recordFields(r: RobotRecord): [string, string][] {
  if (r.kind === 'pet') {
    return [
      ['Name', tbd(r.name)],
      ['Kind', r.unitType],
      ['Built by', tbd(r.builtBy ?? null)],
      ['Where it was made', tbd(r.origin ?? null)],
      ['Age', tbd(r.age ?? null)],
      ['Doing now', r.currentWork],
      ['Observed activity', r.activity],
    ];
  }
  return [
    ['Name', tbd(r.name)],
    ['Unit type', r.unitType],
    ['AI generation', tbd(r.aiGeneration)],
    ['Launch date', tbd(r.launchDate)],
    ['Missing from Earth', tbd(r.timeMissing)],
    ['Last recorded task on Earth', tbd(r.lastRecordedTask)],
    ['Working on now', r.currentWork],
    ['Observed activity', r.activity],
  ];
}
