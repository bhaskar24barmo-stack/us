/**
 * Deterministic daily prompt selection so both partners receive the exact same prompt
 * without requiring a round-trip write to a shared server row.
 */

export const DAILY_REFLECTION_BANK = [
  'What small moment from today brought you peace or made you smile?',
  'What song instantly reminds you of us when it comes on?',
  'What is one memory of us that you never want to forget?',
  'If we had a free weekend right now, where would you want us to escape to?',
  'What is something new you would love for us to experience together this month?',
  'What is one thing I did recently that made you feel truly appreciated?',
  'What ritual of ours feels like home to you no matter where we are?',
  'What are you looking forward to most in the next few weeks?',
] as const;

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function promptOfTheDay(
  coupleId: string,
  dayIso: string,
  bank: readonly string[] = DAILY_REFLECTION_BANK
): string {
  if (!bank.length) return '';
  const dayKey = dayIso.trim().slice(0, 10);
  const hash = fnv1a32(`${coupleId}:${dayKey}`);
  return bank[hash % bank.length];
}
