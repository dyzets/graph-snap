/**
 * A sum for the user, without the noise of binary fractions: 0.1 + 0.2 gives 0.3 and not
 * 0.30000000000000004.
 */
export const showNumber = (value: number): string =>
  String(Number(value.toPrecision(12)));
