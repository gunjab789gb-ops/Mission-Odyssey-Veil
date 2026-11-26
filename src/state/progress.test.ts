import { describe, expect, it } from 'vitest';
import { communityProgress, progressFromScroll, scrollLengthVh, signalIntegrity, worldProgress } from './progress';

describe('scroll progress mapping', () => {
  it('title stage only exposes the approach and caps at the title end', () => {
    expect(scrollLengthVh('title')).toBeCloseTo(2.2);
    expect(progressFromScroll(0, 1000, 'title')).toBe(0);
    expect(progressFromScroll(1100, 1000, 'title')).toBeCloseTo(0.15);
    expect(progressFromScroll(99999, 1000, 'title')).toBeCloseTo(0.3);
  });

  it('story stage does not unlock the crossing', () => {
    expect(scrollLengthVh('story')).toBe(scrollLengthVh('title'));
    expect(progressFromScroll(99999, 1000, 'story')).toBeCloseTo(0.3);
  });

  it('crossing stage continues seamlessly from the title end', () => {
    expect(progressFromScroll(2200, 1000, 'crossing')).toBeCloseTo(0.3);
    expect(progressFromScroll(2200 + 2800, 1000, 'crossing')).toBeCloseTo(0.65);
    expect(progressFromScroll(1e6, 1000, 'crossing')).toBe(1);
  });

  it('signal is clear before the rim and gone after entry', () => {
    expect(signalIntegrity(0.3)).toBe(1);
    expect(signalIntegrity(0.5)).toBeGreaterThan(0);
    expect(signalIntegrity(0.5)).toBeLessThan(1);
    expect(signalIntegrity(0.7)).toBe(0);
  });

  it('world segment exists only in the system stage and maps after the crossing', () => {
    expect(scrollLengthVh('approach')).toBeCloseTo(7.8);
    expect(scrollLengthVh('system')).toBeCloseTo(20.8);
    expect(progressFromScroll(1e6, 1000, 'system')).toBe(1);
    expect(worldProgress(7800, 1000)).toBe(0);
    expect(worldProgress(7800 + 3500, 1000)).toBeCloseTo(0.5);
    expect(worldProgress(1e6, 1000)).toBe(1);
  });

  it('community segment follows the landing', () => {
    expect(communityProgress(14800, 1000)).toBe(0);
    expect(worldProgress(14800, 1000)).toBe(1);
    expect(communityProgress(14800 + 3000, 1000)).toBeCloseTo(0.5);
    expect(communityProgress(1e6, 1000)).toBe(1);
  });
});
