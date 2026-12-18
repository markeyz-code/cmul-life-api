import type { AvatarConfig, BadgeDefinition } from './types';

export const GAME_NAME = 'CMUL Life';
export const SAFETY_DISCLAIMER =
  'This game is for orientation and education, not medical advice. In an emergency go to the nearest emergency unit.';
export const UNOFFICIAL_NOTICE =
  'CMUL Life is an independent, unofficial educational project. It is not endorsed by the College of Medicine, University of Lagos (CMUL) or the Lagos University Teaching Hospital (LUTH).';
export const VERIFY_FLAG =
  'Sample layout and route. Verify with official LUTH or CMUL signage and staff before relying on it.';
export const MONEY_NOTICE =
  'Game Naira (₲) is fictional in-game currency. It cannot be bought, sold, exchanged, withdrawn or redeemed for real money.';
export const GAME_MINUTES_PER_REAL_SECOND = 1;
export const START_HOUR = 8;
export const MAX_LEVEL = 50;

export const AVATAR_PALETTE = {
  skin: ['#2E1A12', '#3B2219', '#4A2C1A', '#5C3317', '#6B4226', '#7A4A2B', '#8D5524', '#A86B3C', '#C68642'],
  outfit: ['#0B3D2E', '#D7FF3F', '#FF5A36', '#FFC53D', '#1D4ED8', '#7C3AED', '#F7F1E3', '#111310'],
  accessory: ['none', 'glasses', 'headwrap', 'cap', 'stethoscope', 'lanyard', 'earrings'],
  hair: ['afro', 'braids', 'fade', 'bun', 'locs', 'covered', 'short'],
  hairColor: ['#0B0B0B', '#1A120C', '#2B1B12', '#4A2C1A', '#6B4A2F', '#8A6A4A', '#C9C3B8'],
  facialHair: ['none', 'beard', 'moustache', 'goatee'],
  pattern: ['solid', 'ankara', 'stripes'],
};

export const COSMETICS = [
  { id: 'fit-forest', name: 'Forest Green Scrub', kind: 'outfit', color: '#0B3D2E', unlockLevel: 1 },
  { id: 'fit-lime', name: 'Lime Hustle Tee', kind: 'outfit', color: '#D7FF3F', unlockLevel: 1 },
  { id: 'fit-terracotta', name: 'Terracotta Ankara', kind: 'outfit', color: '#FF5A36', unlockLevel: 2 },
  { id: 'fit-sunshine', name: 'Sunshine Agbada', kind: 'outfit', color: '#FFC53D', unlockLevel: 3 },
  { id: 'fit-indigo', name: 'Indigo Night Kit', kind: 'outfit', color: '#1D4ED8', unlockLevel: 5 },
  { id: 'fit-violet', name: 'Violet Call-Room Fit', kind: 'outfit', color: '#7C3AED', unlockLevel: 7 },
  { id: 'accessory-steth', name: 'Stethoscope', kind: 'accessory', color: '#F7F1E3', unlockLevel: 2 },
  { id: 'accessory-lanyard', name: 'CMUL Lanyard', kind: 'accessory', color: '#D7FF3F', unlockLevel: 1 },
  { id: 'accessory-glasses', name: 'Focus Frames', kind: 'accessory', color: '#111310', unlockLevel: 1 },
  { id: 'trail-lime', name: 'Lime Footsteps', kind: 'trail', color: '#D7FF3F', unlockLevel: 4 },
  { id: 'trail-sun', name: 'Sunshine Footsteps', kind: 'trail', color: '#FFC53D', unlockLevel: 6 },
] as const;

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: '#5C3317',
  outfit: '#0B3D2E',
  accessory: 'lanyard',
  hair: 'afro',
  hairColor: '#1A120C',
  facialHair: 'none',
  pattern: 'solid',
};

export const BADGES: BadgeDefinition[] = [
  { id: 'first-step', name: 'First Step', description: 'Finish your first wayfinding journey.', icon: 'footprints', tier: 'bronze' },
  { id: 'road-scholar', name: 'Road Scholar', description: 'Answer your first quiz question correctly.', icon: 'book', tier: 'bronze' },
  { id: 'sharp-shooter', name: 'Sharp Shooter', description: 'Score 100% on a quiz.', icon: 'target', tier: 'gold' },
  { id: 'steady-attender', name: 'Steady Attender', description: 'Attend 10 lectures.', icon: 'calendar', tier: 'silver' },
  { id: 'campus-regular', name: 'Campus Regular', description: 'Reach a 3-day streak.', icon: 'flame', tier: 'silver' },
  { id: 'navigator', name: 'Navigator', description: 'Complete a journey with 900+ wayfinding score.', icon: 'compass', tier: 'gold' },
  { id: 'handover-hero', name: 'Handover Hero', description: 'Complete a practitioner shift.', icon: 'clipboard', tier: 'silver' },
  { id: 'social-butterfly', name: 'Social Butterfly', description: 'Send 10 campus chat messages.', icon: 'messages', tier: 'bronze' },
  { id: 'study-machine', name: 'Study Machine', description: 'Complete 15 study sessions.', icon: 'brain', tier: 'silver' },
  { id: 'hustler', name: 'Certified Hustler', description: 'Earn your first side-hustle pay.', icon: 'banknote', tier: 'bronze' },
  { id: 'mentor', name: 'Senior Footprints', description: 'Accept a mentorship.', icon: 'users', tier: 'special' },
  { id: 'level-10', name: 'Campus Legend', description: 'Reach level 10.', icon: 'star', tier: 'special' },
  { id: 'graduation', name: 'Dr. Finish Line', description: 'Complete the in-game MBBS pathway and graduate.', icon: 'award', tier: 'special' },
];

export const DAILY_QUEST_TEMPLATES = [
  { metric: 'lectures', title: 'Show up', description: 'Attend 1 lecture or practical.', target: 1, xp: 25 },
  { metric: 'questions', title: 'Ten-minute drill', description: 'Answer 5 quiz questions.', target: 5, xp: 30 },
  { metric: 'journeys', title: 'Find your way', description: 'Complete 1 wayfinding journey.', target: 1, xp: 40 },
  { metric: 'study', title: 'Library mode', description: 'Complete 1 study session.', target: 1, xp: 25 },
  { metric: 'meals', title: 'Fuel up', description: 'Buy a meal.', target: 1, xp: 15 },
  { metric: 'rests', title: 'Rest is revision', description: 'Rest once before burnout.', target: 1, xp: 15 },
  { metric: 'chats', title: 'Say hello', description: 'Send 1 campus chat message.', target: 1, xp: 15 },
  { metric: 'correct', title: 'Accuracy check', description: 'Get 3 quiz answers right.', target: 3, xp: 30 },
  { metric: 'conversations', title: 'Ask somebody', description: 'Talk to 2 people in the campus or hospital.', target: 2, xp: 20 },
] as const;

export const WEEKLY_QUEST_TEMPLATES = [
  { metric: 'xp', title: 'Weekly XP climb', description: 'Earn 300 XP this week.', target: 300, xp: 100 },
  { metric: 'questions', title: 'Question bank raid', description: 'Answer 30 questions this week.', target: 30, xp: 80 },
  { metric: 'journeys', title: 'Wayfinding week', description: 'Complete 2 journeys this week.', target: 2, xp: 90 },
  { metric: 'shifts', title: 'On the wards', description: 'Complete 1 practitioner shift this week.', target: 1, xp: 90 },
] as const;

export const MODE_LABEL: Record<string, string> = {
  student: 'Medical Student',
  patient: 'Hospital Patient',
  visitor: 'Visitor / Caregiver',
  practitioner: 'Practitioner',
};

export const MODE_BLURB: Record<string, string> = {
  student: 'Lectures, dissection, postings, quizzes, exams, allowance and the beautiful chaos of medical school.',
  patient: 'Live a hospital visit: find the entrance, queue at records, pay, see triage, do labs, collect drugs and book follow-up.',
  visitor: 'Locate wards, learn visiting rules and find the facilities a relative needs.',
  practitioner: 'Run shifts, triage, refer, write handovers and keep the ward moving.',
};

export const REPUTABLE_ACTIONS = ['eat', 'rest', 'shower', 'toilet', 'fun', 'study', 'work', 'transport'] as const;
