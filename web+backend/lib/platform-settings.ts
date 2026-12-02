import type { PlatformSettings } from '@prisma/client';
import prisma from '@/lib/prisma';

const SETTINGS_CACHE_TTL_MS = 60_000;

type SettingsCacheEntry = {
  value: PlatformSettings;
  expiresAt: number;
};

let cachedSettings: SettingsCacheEntry | null = null;

export function invalidatePlatformSettingsCache(): void {
  cachedSettings = null;
}

export function setCachedPlatformSettings(settings: PlatformSettings, ttlMs = SETTINGS_CACHE_TTL_MS): void {
  cachedSettings = {
    value: settings,
    expiresAt: Date.now() + ttlMs,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const now = Date.now();
  if (cachedSettings && cachedSettings.expiresAt > now) {
    return cachedSettings.value;
  }

  const existing = await prisma.platformSettings.findUnique({
    where: { id: 'default' },
  });

  if (existing) {
    setCachedPlatformSettings(existing);
    return existing;
  }

  const created = await prisma.platformSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  setCachedPlatformSettings(created);
  return created;
}
