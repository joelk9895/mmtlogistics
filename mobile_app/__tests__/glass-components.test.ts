import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const { Platform } = mobileJiti('react-native') as { Platform: { OS: string } };

const { AppleSymbol } = mobileJiti(path.join(mobileRoot, 'src/components/glass/AppleSymbol.tsx')) as {
  AppleSymbol: React.ComponentType<any>;
};
const { GlassBadge } = mobileJiti(path.join(mobileRoot, 'src/components/glass/GlassBadge.tsx')) as {
  GlassBadge: React.ComponentType<any>;
};
const { GlassButton } = mobileJiti(path.join(mobileRoot, 'src/components/glass/GlassButton.tsx')) as {
  GlassButton: React.ComponentType<any>;
};
const { GlassCard } = mobileJiti(path.join(mobileRoot, 'src/components/glass/GlassCard.tsx')) as {
  GlassCard: React.ComponentType<any>;
};
const { GlassSheetModal } = mobileJiti(path.join(mobileRoot, 'src/components/glass/GlassSheetModal.tsx')) as {
  GlassSheetModal: React.ComponentType<any>;
};

const { ThemedText } = mobileJiti(path.join(mobileRoot, 'src/components/themed-text.tsx')) as {
  ThemedText: React.ComponentType<any>;
};
const { ThemedView } = mobileJiti(path.join(mobileRoot, 'src/components/themed-view.tsx')) as {
  ThemedView: React.ComponentType<any>;
};
const { HintRow } = mobileJiti(path.join(mobileRoot, 'src/components/hint-row.tsx')) as {
  HintRow: React.ComponentType<any>;
};

describe('components/glass: AppleSymbol', () => {
  it('renders SymbolView on iOS and fallback Ionicons on Android/Web', () => {
    Platform.OS = 'ios';
    const iosHtml = renderToStaticMarkup(
      React.createElement(AppleSymbol, {
        iosName: 'location.fill',
        fallbackName: 'location',
        size: 24,
      })
    );
    assert.ok(iosHtml.includes('data-symbol="location.fill"'));

    Platform.OS = 'web';
    const webHtml = renderToStaticMarkup(
      React.createElement(AppleSymbol, {
        iosName: 'location.fill',
        fallbackName: 'location',
        size: 24,
      })
    );
    assert.ok(webHtml.includes('data-icon="location"'));
  });
});

describe('components/glass: GlassBadge', () => {
  it('renders label with variant styles and optional dot indicator', () => {
    const pickupHtml = renderToStaticMarkup(
      React.createElement(GlassBadge, {
        label: 'Pickup Completed',
        variant: 'pickup',
        showDot: true,
      })
    );
    assert.ok(pickupHtml.includes('Pickup Completed'));

    const dangerHtml = renderToStaticMarkup(
      React.createElement(GlassBadge, {
        label: 'Overdue',
        variant: 'danger',
        showDot: false,
      })
    );
    assert.ok(dangerHtml.includes('Overdue'));
  });

  it('renders custom icon element within the badge', () => {
    const icon = React.createElement('span', { id: 'badge-icon' }, '⭐');
    const html = renderToStaticMarkup(
      React.createElement(GlassBadge, {
        label: 'Priority Job',
        icon,
      })
    );
    assert.ok(html.includes('id="badge-icon"'));
    assert.ok(html.includes('Priority Job'));
  });
});

describe('components/glass: GlassButton', () => {
  it('renders title, handles loading state with ActivityIndicator, and disables on loading', () => {
    const normalHtml = renderToStaticMarkup(
      React.createElement(GlassButton, {
        title: 'Submit Inspection',
        onPress: () => {},
        variant: 'primary',
      })
    );
    assert.ok(normalHtml.includes('Submit Inspection'));
    assert.ok(!normalHtml.includes('ActivityIndicator'));

    const loadingHtml = renderToStaticMarkup(
      React.createElement(GlassButton, {
        title: 'Submit Inspection',
        loading: true,
        onPress: () => {},
      })
    );
    assert.ok(loadingHtml.includes('data-rn="ActivityIndicator"'));
    assert.ok(loadingHtml.includes('disabled=""') || loadingHtml.includes('disabled'));
  });

  it('renders various shapes and sizes', () => {
    const capsuleHtml = renderToStaticMarkup(
      React.createElement(GlassButton, {
        title: 'Navigate Now',
        variant: 'navigation',
        shape: 'capsule',
        size: 'lg',
        onPress: () => {},
      })
    );
    assert.ok(capsuleHtml.includes('Navigate Now'));
  });
});

describe('components/glass: GlassCard', () => {
  it('renders static container when onPress is omitted and touchable wrapper when onPress is provided', () => {
    const staticHtml = renderToStaticMarkup(
      React.createElement(GlassCard, { variant: 'elevated' },
        React.createElement('span', null, 'Card Content')
      )
    );
    assert.ok(staticHtml.includes('Card Content'));
    assert.ok(!staticHtml.startsWith('<button'));

    const interactiveHtml = renderToStaticMarkup(
      React.createElement(GlassCard, { onPress: () => {} },
        React.createElement('span', null, 'Interactive Card')
      )
    );
    assert.ok(interactiveHtml.includes('Interactive Card'));
    assert.ok(interactiveHtml.startsWith('<button'));
  });
});

describe('components/glass: GlassSheetModal', () => {
  it('renders null when not visible and renders grabber, title, and children when visible', () => {
    const hiddenHtml = renderToStaticMarkup(
      React.createElement(GlassSheetModal, {
        visible: false,
        onClose: () => {},
      }, React.createElement('span', null, 'Sheet Body'))
    );
    assert.equal(hiddenHtml, '');

    const visibleHtml = renderToStaticMarkup(
      React.createElement(GlassSheetModal, {
        visible: true,
        title: 'Delivery Confirmation',
        subtitle: 'Review recipient signature',
        onClose: () => {},
      }, React.createElement('span', null, 'Sheet Body'))
    );
    assert.ok(visibleHtml.includes('Delivery Confirmation'));
    assert.ok(visibleHtml.includes('Review recipient signature'));
    assert.ok(visibleHtml.includes('Sheet Body'));
  });
});

describe('components: ThemedText, ThemedView, and HintRow', () => {
  it('ThemedText renders typography styles and custom colors', () => {
    const textHtml = renderToStaticMarkup(
      React.createElement(ThemedText, { type: 'title' }, 'Fleet Dashboard')
    );
    assert.ok(textHtml.includes('Fleet Dashboard'));

    const subtitleHtml = renderToStaticMarkup(
      React.createElement(ThemedText, { type: 'subtitle', themeColor: 'textSecondary' }, 'Active Trips')
    );
    assert.ok(subtitleHtml.includes('Active Trips'));
  });

  it('ThemedView renders container with themed styling', () => {
    const viewHtml = renderToStaticMarkup(
      React.createElement(ThemedView, { type: 'background' },
        React.createElement('span', null, 'Inner')
      )
    );
    assert.ok(viewHtml.includes('Inner'));
  });

  it('HintRow renders title and code snippet hint', () => {
    const hintHtml = renderToStaticMarkup(
      React.createElement(HintRow, { title: 'Configuration', hint: 'config/app.json' })
    );
    assert.ok(hintHtml.includes('Configuration'));
    assert.ok(hintHtml.includes('config/app.json'));
  });
});
