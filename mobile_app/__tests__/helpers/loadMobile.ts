import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import React from 'react';

(globalThis as any).React = React;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const mobileRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(mobileRoot, '..');

const webRequire = createRequire(path.join(repoRoot, 'web+backend/package.json'));
const { createJiti } = webRequire('jiti');

export const mobileJiti = createJiti(import.meta.url, {
  jsx: true,
  alias: {
    'expo-symbols': path.join(mobileRoot, '__tests__/mocks/expo-symbols.ts'),
    '@expo/vector-icons': path.join(mobileRoot, '__tests__/mocks/vector-icons.ts'),
    'react-native-safe-area-context': path.join(mobileRoot, '__tests__/mocks/safe-area.ts'),
    '@': path.join(mobileRoot, 'src'),
    'react-native': path.join(mobileRoot, '__tests__/mocks/react-native.ts'),
    'expo-location': path.join(mobileRoot, '__tests__/mocks/expo-location.ts'),
    'expo-linking': path.join(mobileRoot, '__tests__/mocks/expo-linking.ts'),
    'expo-image-picker': path.join(mobileRoot, '__tests__/mocks/expo-image-picker.ts'),
    'expo-image-manipulator': path.join(mobileRoot, '__tests__/mocks/expo-image-manipulator.ts'),
    'expo-secure-store': path.join(mobileRoot, '__tests__/mocks/expo-secure-store.ts'),
  },
});
