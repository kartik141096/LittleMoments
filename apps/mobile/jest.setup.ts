// Native modules that have no JS implementation under Jest.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      store.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      store.delete(k);
    }),
  };
});

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    exists = false;
    size = 0;
    constructor(...parts: unknown[]) {
      this.uri = parts.map(String).join('/');
    }
    async text() {
      return '{}';
    }
    create() {}
    write() {}
    delete() {}
  }
  return { File, Paths: { document: 'document', cache: 'cache' }, UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 } };
});

// Reanimated 4 / Worklets have no native runtime under Jest, and the bundled mock currently
// fails to initialise in this environment, so we provide a minimal manual mock.
jest.mock('react-native-reanimated', () => {
  const { View, Text, ScrollView, Image } = require('react-native');
  // Layout animation builders (FadeIn.duration(200).delay(40) …) — chainable no-ops.
  const builder: unknown = new Proxy(function () {}, {
    get: (_t, prop) => (prop === 'then' ? undefined : () => builder),
    apply: () => builder,
  });
  const identity = (v: unknown) => v;
  const Easing = new Proxy({}, { get: () => () => identity });
  const AnimatedNs = { View, Text, ScrollView, Image, createAnimatedComponent: identity };
  return new Proxy(
    {
      __esModule: true,
      default: AnimatedNs,
      ...AnimatedNs,
      Easing,
      useSharedValue: (v: unknown) => ({ value: v }),
      useAnimatedStyle: (fn: () => unknown) => fn(),
      useReducedMotion: () => false,
      withTiming: identity,
      withSpring: identity,
      withRepeat: identity,
      withDelay: (_d: number, v: unknown) => v,
      cancelAnimation: () => undefined,
      runOnJS: identity,
    },
    { get: (target, prop: string) => (prop in target ? (target as Record<string, unknown>)[prop] : builder) },
  );
});
