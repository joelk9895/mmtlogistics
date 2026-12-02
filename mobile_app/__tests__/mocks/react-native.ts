import React from 'react';

export const Platform = {
  OS: 'ios' as 'ios' | 'android' | 'web',
  select: <T>(map: { ios?: T; android?: T; web?: T; default?: T }): T => {
    return (map as any)[Platform.OS] ?? map.default ?? (Object.values(map)[0] as T);
  },
};
export const useColorScheme = () => 'light';

export const alerts: Array<{ title: string; message?: string }> = [];

export const Alert = {
  alert: (title: string, message?: string) => {
    alerts.push({ title, message });
  },
};

export const Keyboard = {
  dismiss: () => {},
};

export const StyleSheet = {
  absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  create: <T extends Record<string, any>>(styles: T): T => styles,
};

export const PanResponder = {
  create: (config: any) => ({ panHandlers: config || {} }),
};

export const View = (props: any) => React.createElement('div', props, props.children);
export const Text = (props: any) => React.createElement('span', props, props.children);
export const TouchableOpacity = (props: any) => React.createElement('button', props, props.children);
export const Image = (props: any) =>
  React.createElement('img', { src: props.source?.uri || '', alt: 'rn-image' });
export const ScrollView = (props: any) => React.createElement('div', { ...props, 'data-rn': 'ScrollView' }, props.children);
export const Modal = (props: any) =>
  props.visible ? React.createElement('div', { 'data-rn': 'Modal' }, props.children) : null;
export const ActivityIndicator = (props: any) => React.createElement('div', { 'data-rn': 'ActivityIndicator', ...props });
export const KeyboardAvoidingView = (props: any) => React.createElement('div', { 'data-rn': 'KeyboardAvoidingView', ...props }, props.children);
export const TouchableWithoutFeedback = (props: any) => React.createElement('div', { 'data-rn': 'TouchableWithoutFeedback', ...props }, props.children);
