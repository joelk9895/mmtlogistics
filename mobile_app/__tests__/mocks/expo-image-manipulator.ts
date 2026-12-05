export const SaveFormat = {
  JPEG: 'jpeg',
  PNG: 'png',
  WEBP: 'webp',
} as const;

export const manipulatorState = {
  calls: [] as Array<{ uri: string; actions: unknown[]; options: unknown }>,
  shouldFail: false,
};

export async function manipulateAsync(
  uri: string,
  actions: unknown[] = [],
  options: unknown = {}
): Promise<{ uri: string; width: number; height: number }> {
  manipulatorState.calls.push({ uri, actions, options });
  if (manipulatorState.shouldFail) {
    throw new Error('Manipulation failed');
  }
  return {
    uri: `${uri}?compressed=1`,
    width: 1200,
    height: 900,
  };
}
