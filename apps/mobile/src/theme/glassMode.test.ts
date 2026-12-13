import { resolveGlassMode } from './glassMode';

const base = { glassApiAvailable: true, liquidGlassAvailable: true, reduceTransparency: false, androidApi: 0 };

describe('resolveGlassMode', () => {
  it('activates Liquid Glass only when every iOS check passes', () => {
    expect(resolveGlassMode({ ...base, os: 'ios' })).toBe('liquid');
  });

  it('falls back to blur on iOS when the API is missing or Liquid Glass is unavailable', () => {
    expect(resolveGlassMode({ ...base, os: 'ios', glassApiAvailable: false })).toBe('blur');
    expect(resolveGlassMode({ ...base, os: 'ios', liquidGlassAvailable: false })).toBe('blur');
  });

  it('never activates Liquid Glass on Android, even if checks claim support', () => {
    expect(resolveGlassMode({ ...base, os: 'android', androidApi: 35 })).not.toBe('liquid');
  });

  it('uses real blur on Android 12+ and Fresh Glass on older Android', () => {
    expect(resolveGlassMode({ ...base, os: 'android', androidApi: 31 })).toBe('blur');
    expect(resolveGlassMode({ ...base, os: 'android', androidApi: 35 })).toBe('blur');
    expect(resolveGlassMode({ ...base, os: 'android', androidApi: 30 })).toBe('fresh');
    expect(resolveGlassMode({ ...base, os: 'android', androidApi: 0 })).toBe('fresh');
  });

  it('uses real (CSS backdrop-filter) blur in web browsers, never Liquid Glass', () => {
    expect(resolveGlassMode({ ...base, os: 'web' })).toBe('blur');
  });

  it('respects Reduce Transparency on every platform', () => {
    expect(resolveGlassMode({ ...base, os: 'ios', reduceTransparency: true })).toBe('solid');
    expect(resolveGlassMode({ ...base, os: 'android', androidApi: 35, reduceTransparency: true })).toBe('solid');
  });
});
