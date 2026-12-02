import React from 'react';

export const SymbolView = (props: any) =>
  React.createElement('span', { 'data-symbol': props.name, style: { fontSize: props.size, color: props.tintColor } });
