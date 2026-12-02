export const openedUrls: string[] = [];

export const linkingState = {
  canOpen: (_url: string) => true,
};

export async function canOpenURL(url: string) {
  return linkingState.canOpen(url);
}

export async function openURL(url: string) {
  openedUrls.push(url);
}
