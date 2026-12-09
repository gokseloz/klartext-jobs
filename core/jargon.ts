// German job ad terms with a plain-English explanation. A fixed list, no LLM:
// the explanations are written once, checked once and never change between runs.

export type JargonEntry = {
  term: string;
  meaning: string;
  pattern: RegExp;
};

export type JargonHit = {
  term: string;
  meaning: string;
  /** The text as it appears in the posting. */
  match: string;
};

// `\b` doesn't know umlauts, so word edges are letter/digit lookarounds.
const word = (source: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, 'iu');

export const JARGON: JargonEntry[] = [
  {
    term: 'm/w/d',
    meaning: 'männlich/weiblich/divers: the role is open to all genders. Required by German anti-discrimination law, not a detail of the job.',
    pattern: /\(\s*[mwdfx]\s*\/\s*[mwdfx]\s*\/\s*[mwdfx]\s*\)|(?<![\p{L}])[mwdfx]\/[mwdfx]\/[mwdfx](?![\p{L}])/iu,
  },
  { term: 'unbefristet', meaning: 'Permanent contract, no end date.', pattern: word('unbefristet\\p{L}*') },
  { term: 'befristet', meaning: 'Fixed-term contract: it ends on a set date unless it is extended.', pattern: word('befristet\\p{L}*') },
  { term: 'Festanstellung', meaning: 'Permanent employment, as opposed to freelance or temporary agency work.', pattern: word('festanstellung') },
  { term: 'Probezeit', meaning: 'Probation period, usually 6 months. Either side can end the contract with 2 weeks\' notice during it.', pattern: word('probezeit') },
  { term: 'Kündigungsfrist', meaning: 'Notice period: how long before leaving you must resign. Employers often ask for yours.', pattern: word('kündigungsfrist\\p{L}*') },
  { term: 'Vollzeit', meaning: 'Full-time, usually 37–40 hours a week.', pattern: word('vollzeit') },
  { term: 'Teilzeit', meaning: 'Part-time.', pattern: word('teilzeit') },
  { term: 'Werkstudent', meaning: 'Working student: a part-time job for enrolled university students, up to 20 hours a week during the semester.', pattern: word('werkstudent\\p{L}*') },
  { term: 'Quereinsteiger', meaning: 'Career changer: people without the usual degree or background are welcome.', pattern: word('quereinsteiger\\p{L}*|quereinstieg') },
  { term: 'Berufserfahrung', meaning: 'Professional work experience.', pattern: word('berufserfahrung') },
  { term: 'verhandlungssicher', meaning: 'Business fluent: good enough to negotiate in the language. Read it as C1 or higher.', pattern: word('verhandlungssicher\\p{L}*') },
  { term: 'fließend', meaning: 'Fluent. With "Deutsch" it usually means C1.', pattern: word('fließend\\p{L}*|fliessend\\p{L}*') },
  { term: 'Muttersprache', meaning: 'Native language. "Deutsch auf Muttersprachniveau" means native-level German.', pattern: word('muttersprach\\p{L}*') },
  { term: 'Grundkenntnisse', meaning: 'Basic knowledge, roughly A2.', pattern: word('grundkenntnisse\\p{L}*') },
  { term: 'Homeoffice / mobiles Arbeiten', meaning: 'Working from home. Check how many days: it is often limited.', pattern: word('home-?office|mobiles? arbeiten|mobile arbeit') },
  { term: 'Vertrauensarbeitszeit', meaning: 'Trust-based working time: hours are not tracked. Overtime is usually not paid.', pattern: word('vertrauensarbeitszeit') },
  { term: 'Gleitzeit', meaning: 'Flexitime: you choose start and end times around fixed core hours.', pattern: word('gleitzeit\\p{L}*') },
  { term: 'Überstunden', meaning: 'Overtime. Check whether it is paid, compensated with time off, or included in the salary.', pattern: word('überstunden') },
  { term: 'Rufbereitschaft', meaning: 'On-call duty.', pattern: word('rufbereitschaft') },
  { term: 'Reisebereitschaft', meaning: 'Willingness to travel for work.', pattern: word('reisebereitschaft') },
  { term: 'Urlaubsgeld', meaning: 'Holiday bonus: extra pay, usually in summer.', pattern: word('urlaubsgeld') },
  { term: 'Weihnachtsgeld', meaning: 'Christmas bonus: extra pay in November or December.', pattern: word('weihnachtsgeld') },
  { term: '13. Monatsgehalt', meaning: 'A 13th monthly salary: one extra month of pay a year. Check whether the stated salary already includes it.', pattern: /13\.\s*monatsgehalt/iu },
  { term: 'betriebliche Altersvorsorge (bAV)', meaning: 'Company pension plan, often with an employer contribution.', pattern: word('betriebliche altersvorsorge|bav') },
  { term: 'VWL', meaning: 'Vermögenswirksame Leistungen: a small monthly employer contribution to a savings plan.', pattern: word('vermögenswirksame leistungen|vwl') },
  { term: 'JobRad', meaning: 'Bike leasing through the employer, paid from gross salary.', pattern: word('jobrad|dienstrad|bikeleasing') },
  { term: 'Deutschlandticket', meaning: 'Monthly public transport pass valid across Germany. Often subsidised by the employer.', pattern: word('deutschland-?ticket|jobticket') },
  { term: 'Tarifvertrag', meaning: 'Collective agreement: salary and conditions follow a union contract (e.g. IG Metall, TVöD), with fixed pay grades.', pattern: word('tarifvertrag\\p{L}*|tarifgebunden\\p{L}*|tvöd|tv-l|ig metall') },
  { term: 'Arbeitnehmerüberlassung', meaning: 'Temporary agency work: the agency employs you and lends you to the client company.', pattern: word('arbeitnehmerüberlassung|anü') },
  { term: 'Personaldienstleister', meaning: 'Staffing agency. The posting is not from the employer itself.', pattern: word('personaldienstleist\\p{L}*|personalvermittlung|personalberatung') },
  { term: 'Direktvermittlung', meaning: 'Direct placement: an agency places you, but the client company employs you.', pattern: word('direktvermittlung|direkte vermittlung') },
  { term: 'Sicherheitsüberprüfung', meaning: 'Security clearance. Often requires German or EU citizenship and years of residence in Germany.', pattern: word('sicherheitsüberprüfung|sicherheitsfreigabe|ü[123]') },
  { term: 'Eintrittstermin', meaning: 'Start date. "Frühestmöglicher Eintrittstermin" means they ask when you can start.', pattern: word('eintrittstermin\\p{L}*|eintrittsdatum') },
  { term: 'Gehaltsvorstellung', meaning: 'Salary expectation. German applications often ask you to state it, as a yearly gross amount.', pattern: word('gehaltsvorstellung\\p{L}*|gehaltswunsch') },
  { term: 'aussagekräftige Bewerbungsunterlagen', meaning: 'A complete application: CV, cover letter and often references (Arbeitszeugnisse).', pattern: word('aussagekräftige\\p{L}* bewerbung\\p{L}*') },
  { term: 'Anschreiben', meaning: 'Cover letter.', pattern: word('anschreiben') },
  { term: 'Arbeitszeugnis', meaning: 'Written reference from a former employer, in a coded formal language. Common in German applications.', pattern: word('arbeitszeugnis\\p{L}*|zeugnisse') },
  { term: 'Führerschein Klasse B', meaning: 'Car driving licence.', pattern: word('führerschein\\p{L}*') },
];

/** Jargon in `text`, in the order it first appears. Each term at most once. */
export function findJargon(text: string, entries: JargonEntry[] = JARGON): JargonHit[] {
  const hits: (JargonHit & { at: number })[] = [];
  for (const { term, meaning, pattern } of entries) {
    const m = pattern.exec(text);
    if (m) hits.push({ term, meaning, match: m[0], at: m.index });
  }
  return hits.sort((a, b) => a.at - b.at).map(({ at: _, ...hit }) => hit);
}
