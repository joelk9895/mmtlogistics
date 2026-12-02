import React from 'react';

export function AppleSymbol(props: { iosName?: string; fallbackName?: string }) {
  return React.createElement('span', { 'data-icon': props.iosName || props.fallbackName || '' });
}
