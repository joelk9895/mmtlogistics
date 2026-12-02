export const pickerState = {
  cameraPermission: 'granted',
  libraryPermission: 'granted',
  cameraResult: { canceled: false, assets: [{ uri: 'file:///tmp/cam.jpg' }] } as any,
  libraryResult: { canceled: false, assets: [{ uri: 'file:///tmp/lib.jpg' }] } as any,
};

export async function requestCameraPermissionsAsync() {
  return { status: pickerState.cameraPermission };
}

export async function launchCameraAsync() {
  return pickerState.cameraResult;
}

export async function requestMediaLibraryPermissionsAsync() {
  return { status: pickerState.libraryPermission };
}

export async function launchImageLibraryAsync() {
  return pickerState.libraryResult;
}
