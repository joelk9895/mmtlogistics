export const Accuracy = { High: 4, Balanced: 3 };

export const locationState = {
  foregroundGranted: true,
  requestedGranted: true,
  coords: { latitude: 24.7136, longitude: 46.6753 },
  geocodeResult: [] as Array<{ latitude: number; longitude: number }>,
};

export async function getForegroundPermissionsAsync() {
  return { granted: locationState.foregroundGranted };
}

export async function requestForegroundPermissionsAsync() {
  return { granted: locationState.requestedGranted };
}

export async function getCurrentPositionAsync() {
  return { coords: locationState.coords };
}

export async function geocodeAsync() {
  return locationState.geocodeResult;
}
