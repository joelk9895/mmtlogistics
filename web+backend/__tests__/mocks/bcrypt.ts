export const bcryptState = {
  compareResult: true,
};

export async function compare(_plain: string, _hash: string) {
  return bcryptState.compareResult;
}

export default {
  compare,
};
