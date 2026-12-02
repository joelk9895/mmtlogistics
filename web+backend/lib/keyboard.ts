type KeyboardEventTargetLike = {
  tagName?: unknown;
  isContentEditable?: unknown;
};

const EDITABLE_TAG_NAMES = new Set(['input', 'textarea', 'select']);

export function isEditableKeyboardTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  const candidate = target as KeyboardEventTargetLike;

  if (candidate.isContentEditable === true) {
    return true;
  }

  if (typeof candidate.tagName !== 'string') {
    return false;
  }

  return EDITABLE_TAG_NAMES.has(candidate.tagName.toLowerCase());
}
