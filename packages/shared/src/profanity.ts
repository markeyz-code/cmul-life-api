const BLOCKED = [
  'fuck', 'fucking', 'shit', 'bullshit', 'bitch', 'bastard', 'asshole', 'dickhead',
  'cunt', 'motherfucker', 'slut', 'whore', 'stupid idiot', 'retard', 'nigger', 'nigga',
  'fag', 'faggot', 'kike', 'spic', 'chink', 'paki', 'wanker', 'twat', 'idiot fool',
  'oloshi', 'ode', 'werey', 'ashawo', 'mumu', 'yeye', 'gbege', 'oloriburuku', 'thunder fire',
];

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = new RegExp(`\\b(${BLOCKED.map(escapeRegex).join('|')})\\b`, 'gi');

export function containsProfanity(text: string): boolean {
  pattern.lastIndex = 0;
  return pattern.test(text);
}

export function filterProfanity(text: string): { text: string; filtered: boolean } {
  let filtered = false;
  const output = text.replace(pattern, (match) => {
    filtered = true;
    return `${match[0]}${'*'.repeat(Math.max(1, match.length - 1))}`;
  });
  return { text: output, filtered };
}

export function sanitizeChat(text: string): { text: string; filtered: boolean } {
  const noTags = text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 280);
  return filterProfanity(noTags);
}
