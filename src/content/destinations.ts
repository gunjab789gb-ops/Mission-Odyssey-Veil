// Destination data. Values marked `placeholder` are NOT approved facts — see docs/content-data.md.
// Names are working names carried over from Odyssey-Veil-Flight.html. Distances (from the
// arrival point, in light-years) were set at the product owner's request.

export interface Destination {
  id: string;
  /** Working display name — TEMPORARY until approved (see docs/content-data.md). */
  name: string;
  nameStatus: 'temporary';
  /** Distance from the arrival point, in light-years. */
  distanceLy: number;
  description: string;
  /** Marker position in galaxy-disk coordinates (set during scene composition). */
  angle: number;
  radius: number;
  placeholder: true;
}

export const destinations: Destination[] = [
  { id: 'vela-mere', name: 'Vela Mere', nameStatus: 'temporary', distanceLy: 4.2, description: 'Description to be written.', angle: -0.7, radius: 0.64, placeholder: true },
  { id: 'iris', name: 'Iris', nameStatus: 'temporary', distanceLy: 11.6, description: 'Description to be written.', angle: 2.3, radius: 0.78, placeholder: true },
  { id: 'orison', name: 'Orison', nameStatus: 'temporary', distanceLy: 7.9, description: 'Description to be written.', angle: 0.88, radius: 0.48, placeholder: true },
];

export function formatDistance(d: Destination): string {
  return `Distance: ${d.distanceLy.toLocaleString('en')} light-years`;
}

export function accessibleLabel(d: Destination): string {
  return `${d.name} (temporary name). ${formatDistance(d)}. Select to name and approach this system.`;
}
