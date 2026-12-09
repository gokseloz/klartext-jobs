import type { JobAnalysis } from './analysis';
import { LEVELS, type Level, type Profile } from './profile';
import { coveringSkill } from './skills';
import { yearlySalary } from './salary';
import { fold } from './text';

export { yearlySalary };

// The fit score: 100 minus fixed penalties, each with a reason. Pure code, no
// LLM: the same analysis and profile always give the same score, every point
// can be explained, and a posting can't talk its way to a better score.
//
// The score is computed when the panel shows a job, not cached: change the
// profile and every job is scored again, with no API call.
//
// Unknowns cost nothing. A posting that doesn't state the salary is not
// punished; the reason list says it is unknown instead.

export const PENALTY = {
  /** German required one level above the user's. */
  germanSlightlyShort: 15,
  /** German required two or more levels above, or the user has none. */
  germanShort: 30,
  /** Written in German or for German-speaking clients, user below B2. */
  germanImplicit: 15,
  /** German is a plus and the user doesn't have it. */
  germanPlus: 5,
  /** All must-have skills missing; fewer missing cost proportionally less. */
  mustHave: 35,
  niceToHave: 5,
  /** Per seniority step the job is above the user. */
  seniorityUp: 10,
  seniorityUpMax: 20,
  /** Per step below: overqualified, likely paid less. */
  seniorityDown: 5,
  seniorityDownMax: 10,
  workplace: 15,
  location: 15,
  salary: 15,
  visa: 30,
  contract: 10,
  english: 10,
} as const;

/** Assumed when a posting requires German without naming a level. */
export const DEFAULT_GERMAN_LEVEL: Level = 'B2';

export type ReasonTone = 'bad' | 'good' | 'unknown';

export type FitReason = {
  topic: 'german' | 'mustHave' | 'niceToHave' | 'seniority' | 'workplace' | 'location' | 'salary' | 'visa' | 'contract' | 'english';
  tone: ReasonTone;
  /** 0 or negative. */
  points: number;
  text: string;
  /**
   * The posting's value behind this reason was found in the posting. False
   * marks a reason that rests on an unverified quote: the panel flags it.
   */
  verified: boolean;
};

export type Fit = {
  score: number;
  band: 'strong' | 'good' | 'fair' | 'weak';
  reasons: FitReason[];
  skills: { matched: SkillMatch[]; missing: string[]; niceMatched: SkillMatch[]; niceMissing: string[] };
};

export type SkillMatch = { job: string; profile: string };

const levelRank = (level: Level | null) => (level === null ? -1 : LEVELS.indexOf(level));
const SENIORITY_RANK = { intern: 0, junior: 1, mid: 2, senior: 3, lead: 4, principal: 5 } as const;

export function scoreFit(a: JobAnalysis, p: Profile): Fit {
  const reasons: FitReason[] = [];
  const add = (topic: FitReason['topic'], tone: ReasonTone, points: number, text: string, verified = true) =>
    reasons.push({ topic, tone, points: points === 0 ? 0 : -Math.abs(points), text, verified });

  // German
  const g = a.german;
  // The language rule is code, so its verdict counts as verified.
  const germanVerified = g.rule !== null || g.evidence.some((e) => e.verified);
  const userGerman = p.german ? `you have ${p.german}` : 'you have none';
  if (g.requirement === 'required') {
    const need = g.level ?? DEFAULT_GERMAN_LEVEL;
    const gap = levelRank(need) - levelRank(p.german);
    const needText = g.level ? `German ${need} required` : `German required (no level stated, read as ${need})`;
    if (gap <= 0) add('german', 'good', 0, `${needText}, you have ${p.german}`, germanVerified);
    else if (gap === 1 && p.german) add('german', 'bad', PENALTY.germanSlightlyShort, `${needText}, ${userGerman}`, germanVerified);
    else add('german', 'bad', PENALTY.germanShort, `${needText}, ${userGerman}`, germanVerified);
  } else if (g.requirement === 'implicit') {
    if (levelRank(p.german) < levelRank('B2')) add('german', 'bad', PENALTY.germanImplicit, `German implicitly needed, ${userGerman}`, germanVerified);
    else add('german', 'good', 0, `German implicitly needed, you have ${p.german}`, germanVerified);
  } else if (g.requirement === 'nice_to_have') {
    const want = g.level ?? 'B1';
    if (levelRank(p.german) < levelRank(want)) add('german', 'bad', PENALTY.germanPlus, `German is a plus, ${userGerman}`, germanVerified);
    else add('german', 'good', 0, 'German is a plus, and you have it', germanVerified);
  } else {
    add('german', 'good', 0, 'No German needed', true);
  }

  // Skills
  const required = a.stack.filter((s) => s.requirement === 'required');
  const nice = a.stack.filter((s) => s.requirement === 'nice_to_have');
  const split = (items: typeof a.stack) => {
    const matched: SkillMatch[] = [];
    const missing: string[] = [];
    for (const s of items) {
      const hit = coveringSkill(s.value, p.skills);
      if (hit) matched.push({ job: s.value, profile: hit });
      else missing.push(s.value);
    }
    return { matched, missing, verified: items.every((s) => s.verified) };
  };
  const must = split(required);
  const plus = split(nice);

  if (required.length === 0) {
    add('mustHave', 'unknown', 0, 'No must-have skills listed');
  } else if (must.missing.length === 0) {
    add('mustHave', 'good', 0, `All ${required.length} must-have skills match`, must.verified);
  } else {
    const points = Math.round((PENALTY.mustHave * must.missing.length) / required.length);
    add('mustHave', 'bad', points, `Missing ${must.missing.length} of ${required.length} must-haves: ${must.missing.join(', ')}`, must.verified);
  }
  if (plus.missing.length > 0) {
    const points = Math.round((PENALTY.niceToHave * plus.missing.length) / nice.length);
    add('niceToHave', 'bad', points, `Missing ${plus.missing.length} of ${nice.length} nice-to-haves: ${plus.missing.join(', ')}`, plus.verified);
  } else if (nice.length > 0) {
    add('niceToHave', 'good', 0, `All ${nice.length} nice-to-have skills match`, plus.verified);
  }

  // Seniority
  const job = a.seniority.value;
  if (job !== 'unspecified' && p.seniority !== 'unspecified') {
    const steps = SENIORITY_RANK[job] - SENIORITY_RANK[p.seniority];
    if (steps > 0) {
      add('seniority', 'bad', Math.min(steps * PENALTY.seniorityUp, PENALTY.seniorityUpMax), `${cap(SENIORITY_TEXT[job])} role, you are ${SENIORITY_TEXT[p.seniority]}`, a.seniority.verified);
    } else if (steps < 0) {
      add('seniority', 'bad', Math.min(-steps * PENALTY.seniorityDown, PENALTY.seniorityDownMax), `${cap(SENIORITY_TEXT[job])} role, below your level (${SENIORITY_TEXT[p.seniority]})`, a.seniority.verified);
    } else {
      add('seniority', 'good', 0, `${cap(SENIORITY_TEXT[job])} role, matches your level`, a.seniority.verified);
    }
  }

  // Workplace and location
  const place = a.workplace.value;
  if (place === 'unspecified') {
    add('workplace', 'unknown', 0, 'Workplace not stated');
  } else if (p.workplaces.includes(place)) {
    add('workplace', 'good', 0, `${cap(place === 'onsite' ? 'on-site' : place)}, as you want`, a.workplace.verified);
  } else {
    add('workplace', 'bad', PENALTY.workplace, `${cap(place === 'onsite' ? 'on-site' : place)}, you want ${p.workplaces.join(' or ') || 'nothing set'}`, a.workplace.verified);
  }
  if (place !== 'remote' && p.locations.length > 0) {
    if (!a.location.value) add('location', 'unknown', 0, 'Location not stated');
    else if (sameCity(a.location.value, p.locations)) add('location', 'good', 0, `In ${a.location.value}`, a.location.verified);
    else add('location', 'bad', PENALTY.location, `In ${a.location.value}, not in ${p.locations.join(', ')}`, a.location.verified);
  }

  // Salary
  if (p.minSalary !== null) {
    const yearly = yearlySalary(a.salary.value);
    if (!yearly) add('salary', 'unknown', 0, 'Salary not stated');
    else if (yearly.top < p.minSalary) {
      add('salary', 'bad', PENALTY.salary, `Pays up to ${euro(yearly.top)}, below your ${euro(p.minSalary)}`, a.salary.verified);
    } else {
      add('salary', 'good', 0, `Pays up to ${euro(yearly.top)}, reaches your ${euro(p.minSalary)}`, a.salary.verified);
    }
  }

  // Visa
  if (p.needsVisa) {
    const v = a.visaSponsorship.value;
    if (v === 'not_offered') add('visa', 'bad', PENALTY.visa, 'No visa sponsorship, you need one', a.visaSponsorship.verified);
    else if (v === 'offered') add('visa', 'good', 0, 'Visa sponsorship offered', a.visaSponsorship.verified);
    else add('visa', 'unknown', 0, 'Visa sponsorship not mentioned');
  }

  // Contract: silent when unknown, most postings don't say.
  const contract = a.contract.value;
  if (contract !== 'unspecified' && !p.contracts.includes(contract)) {
    add('contract', 'bad', PENALTY.contract, `${CONTRACT_TEXT[contract]} contract, you want ${p.contracts.map((c) => CONTRACT_TEXT[c].toLowerCase()).join(' or ')}`, a.contract.verified);
  }

  // English: only worth a line when it is a problem.
  if (a.english.value === 'required' && levelRank(p.english) < levelRank('B2')) {
    add('english', 'bad', PENALTY.english, `English required, ${p.english ? `you have ${p.english}` : 'you have none'}`, a.english.verified);
  }

  const score = Math.max(0, 100 + reasons.reduce((sum, r) => sum + r.points, 0));
  // Worst first, then the good news, then what is unknown.
  const order = { bad: 0, good: 1, unknown: 2 };
  reasons.sort((x, y) => order[x.tone] - order[y.tone] || x.points - y.points);
  return {
    score,
    band: score >= 80 ? 'strong' : score >= 60 ? 'good' : score >= 40 ? 'fair' : 'weak',
    reasons,
    skills: { matched: must.matched, missing: must.missing, niceMatched: plus.matched, niceMissing: plus.missing },
  };
}

const CONTRACT_TEXT = {
  permanent: 'Permanent',
  fixed_term: 'Fixed-term',
  freelance: 'Freelance',
  internship: 'Internship',
  working_student: 'Working student',
} as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const SENIORITY_TEXT = { intern: 'intern', junior: 'junior', mid: 'mid-level', senior: 'senior', lead: 'lead', principal: 'principal' } as const;
const euro = (n: number) => `€${Math.round(n / 1000)}k`;

// German and English names of the same city. Postings mix them ("München",
// "Munich Metropolitan Area"); the model writes English but not always.
const CITY_NAMES = [
  ['nuremberg', 'nurnberg', 'nuernberg'],
  ['munich', 'munchen', 'muenchen'],
  ['cologne', 'koln', 'koeln'],
  ['frankfurt', 'frankfurt am main'],
  ['dusseldorf', 'duesseldorf'],
  ['hanover', 'hannover'],
  ['brunswick', 'braunschweig'],
];

const canonicalCity = (name: string) => {
  const f = fold(name).trim();
  return CITY_NAMES.find((names) => names.includes(f))?.[0] ?? f;
};

/**
 * True if the posting's location names one of the user's cities, e.g.
 * "Munich, Bavaria, Germany" or "Nürnberg oder Berlin" for "Munich".
 */
export function sameCity(jobLocation: string, cities: readonly string[]): boolean {
  const wanted = new Set(cities.map(canonicalCity).filter(Boolean));
  const words = fold(jobLocation).split(/[^a-z]+/).filter(Boolean);
  // Single words and pairs, for two-word cities like "Bad Homburg".
  const names = [...words, ...words.slice(1).map((w, i) => `${words[i]} ${w}`)].map(canonicalCity);
  return names.some((n) => wanted.has(n));
}
