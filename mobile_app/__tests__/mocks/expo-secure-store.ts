export const secureStoreMap = new Map<string, string>();

export async function getItemAsync(key: string) {
  return secureStoreMap.get(key) ?? null;
}

export async function setItemAsync(key: string, value: string) {
  secureStoreMap.set(key, value);
}

export async function deleteItemAsync(key: string) {
  secureStoreMap.delete(key);
}
