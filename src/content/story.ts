// Approved narrative copy from docs/story.md. Keep copy here, not in rendering code.

/** Opening title (layout from the Figma title frame). Typed in line by line. */
export const title = {
  year: 'Year 2092',
  mission: 'NASA Mission: Odyssey Veil',
  facts: [
    { label: 'Spaceship', value: 'ISV Asteria' },
    { label: 'Wormhole', value: 'The Veil' },
  ],
  exploreLabel: 'Explore Story',
  scrollCue: 'scroll',
};

export const briefing = {
  headline: 'None came back.',
  paragraphs: [
    'Twenty years ago, scientists detected the first wormhole humankind had ever found. NASA sent AI explorers through to learn how the passage worked and what lay beyond it. Each machine was instructed to explore, record what it found, and come home.',
    'For twenty years, every signal NASA sent through went unanswered. No one on Earth knew whether the machines had survived the crossing.',
    'Now NASA is asking for volunteers. Anyone who crosses must be prepared to spend the rest of their life on the other side.',
  ],
  nameLabel: 'Your name (optional)',
  nameHint: 'Leave it blank to continue as an explorer.',
  volunteerLabel: 'Volunteer',
  skipLabel: 'Continue without a name',
};

/** Fallback form of address when the visitor skips the name (docs/story.md). */
export const DEFAULT_EXPLORER = 'explorer';

export function welcomeLine(name: string | null): string {
  return name ? `Welcome aboard, ${name}.` : `Welcome aboard, ${DEFAULT_EXPLORER}.`;
}

export const welcome = {
  body: 'The wormhole is ahead. Mission control will keep the line open for as long as it can.',
  cue: 'Scroll to begin the crossing',
};

/**
 * Radio/text signal shown during the approach to the rim. It degrades and is lost
 * during the crossing. Interface flavor copy, not mission data.
 */
export const radio = {
  channel: 'MISSION CONTROL · DEEP SPACE LINK',
  transmissions: [
    'Odyssey, we read you loud and clear.',
    'Telemetry nominal. Approaching the rim.',
    'Odyssey, signal is breaking up — say again —',
  ],
  degradingAnnouncement: 'Radio signal degrading.',
  lostLabel: 'NO SIGNAL',
  lostAnnouncement: 'Radio signal lost. The ship is intact.',
};

export const arrival = {
  lines: [
    'The radio falls silent. The ship is intact.',
    'Ahead lies a galaxy no one on Earth has ever seen.',
  ],
};

/** Galaxy destinations interface copy (milestone 5). */
export const galaxy = {
  prompt: 'Choose a destination',
  promptHint: 'Hover, focus or tap a point of light. Drag or use ← → to look around.',
  temporaryBadge: 'Temporary name',
  chartLabel: 'Chart this system',
  namingTitle: 'Name the system',
  namingIntro: 'No one has charted this solar system. You are the first to see it.',
  namingLabel: 'Solar system name',
  namingHint: 'Optional. Leave blank to keep it uncharted for now.',
  beginLabel: 'Begin approach',
  cancelLabel: 'Back to the galaxy',
  unnamedSystem: 'the uncharted system',
  approaching: (system: string) => `Approaching ${system}`,
  arrived: (system: string) => `Entering ${system}`,
  backLabel: 'Choose another destination',
};

/** Solar system scene copy (milestone 6). Planet names and data are placeholders. */
export const system = {
  unnamedTitle: 'Uncharted system',
  starLine: (destinationName: string) => `Star: ${destinationName} (temporary name)`,
  planetsLine: (count: number) => `${count} planets — procedurally generated, details TBD (placeholder)`,
  targetLabel: 'Planet name TBD (placeholder)',
  targetDescription: 'Description to be written (placeholder)',
  lookHint: 'Drag, swipe or use ← → to look around',
  scrollHint: 'Scroll to descend',
  lookLeft: 'Look left',
  lookRight: 'Look right',
  descending: 'Entering the atmosphere',
  /** Shown only if WebGL is unavailable (simplified presentation). */
  fallbackSystem: 'A pale violet star with five orbiting worlds (procedural view unavailable on this device).',
  fallbackDescent: 'The ship descends through a luminous purple atmosphere.',
};

/** Landing narration — approved copy from docs/story.md (robot encounter follows in milestone 7). */
export const landing = {
  paragraphs: [
    'The ship settles beside a copper-colored lake. Trees rise from the shallows, their branches bending until their tips touch the water. Small six-legged animals step from branch to branch without ever coming ashore. Almost everything around you is alive.',
  ],
};

/** Robot encounter and clearing — approved copy from docs/story.md (milestone 7). */
export const encounter = {
  seed: 'Something on the path ahead is trying to pick up a seed with two crooked fingers.',
  turns: 'The robot turns.',
  runs: 'It drops the seed and runs.',
  followCue: 'Scroll to follow it',
};
export const clearing = {
  paragraphs: [
    'Across the clearing, a survey robot ducks behind a tree. Another presses seed husks into a ball. Two sampling rovers build a figure with a round belly and absurdly long arms. Each time they fit its head, a maintenance unit sneaks over and turns it backward.',
    'Around the lake, the missing machines have made a life together: shelters, paths, workshops, and small mechanical companions. They have been here all along.',
  ],
};
/** Robot exploration interface copy. */
export const community = {
  prompt: 'Choose a robot',
  hint: 'Hover, focus or tap a marker to see what it is doing.',
  listTitle: 'Robots in the clearing',
  viewRecord: 'View mission record',
  backToClearing: 'Back to the clearing',
  recordTitle: 'Mission record',
  recordBadge: 'NASA mission archive',
  portraitAlt: (unitType: string) => `${unitType} — placeholder model render`,
  portraitPlaceholder: 'Image TBD',
  recordCopyLabel: 'On this planet',
  close: 'Close record',
};
/** Sound control copy (docs/sound.md). Sound is never needed to follow the story. */
export const sound = {
  muteLabel: 'Mute sound',
  /** Shown while the browser holds audio until the visitor interacts. */
  waiting: 'Sound is on and will start with your first click, tap or key press.',
  started: 'Sound on',
};
