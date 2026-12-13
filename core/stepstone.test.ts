import { describe, expect, it } from 'vitest';
import { recordSeen } from './history';
import { parseJobHeader } from './linkedin';
import { postedAgo } from './site-text';
import { stepstoneJobId, stepstoneJobUrl, stepstoneText, type StepStonePage } from './stepstone';

const JOB_URL = 'https://www.stepstone.de/stellenangebote--Frontend-Entwickler-m-w-d-Nuernberg-Brightwave-GmbH--14858099-inline.html';

describe('stepstoneJobId', () => {
  it.each([
    [JOB_URL, '14858099'],
    [`${JOB_URL}?rltr=1_1_25_seorl_m_1_0_0_0_1_0`, '14858099'],
    ['https://www.stepstone.de/stellenangebote--Full-Stack-Developer-Nuernberg-Brightwave-GmbH--14784761.html', '14784761'],
  ])('%s → %s', (url, id) => {
    expect(stepstoneJobId(url)).toBe(id);
  });

  it.each([
    'https://www.stepstone.de/jobs/frontend-developer/in-nuernberg',
    'https://www.stepstone.de/stellenangebote--Frontend-Entwickler.html',
    'https://www.stepstone.at/stellenangebote--Frontend-Entwickler-Wien-Brightwave--14858099-inline.html',
  ])('%s → null', (url) => {
    expect(stepstoneJobId(url)).toBeNull();
  });
});

describe('stepstoneJobUrl', () => {
  it('drops tracking parameters', () => {
    expect(stepstoneJobUrl(`${JOB_URL}?rltr=1_1_25`)).toBe(JOB_URL);
  });
});

describe('postedAgo', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');

  it.each([
    ['Erschienen: vor 23 Stunden', '23 hours ago'],
    ['Erschienen: vor 1 Tag', '1 day ago'],
    ['Erschienen: vor 3 Tagen', '3 days ago'],
    ['Erschienen: vor 1 Woche', '1 week ago'],
    ['Erschienen: vor einem Monat', '1 month ago'],
    ['Published: 2 weeks ago', '2 weeks ago'],
  ])('%s → %s', (online, expected) => {
    expect(postedAgo(online, null, now)).toBe(expected);
  });

  it('falls back to the JSON-LD date when the text has another shape', () => {
    expect(postedAgo('Erschienen: heute', '2026-12-08T04:03:17.013Z', now)).toBe('2 days ago');
    expect(postedAgo(null, '2026-11-12T12:00:00Z', now)).toBe('4 weeks ago');
  });

  it('is null without a usable date', () => {
    expect(postedAgo('Erschienen: heute', null, now)).toBeNull();
    expect(postedAgo(null, 'not a date', now)).toBeNull();
  });
});

describe('stepstoneText', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const page: StepStonePage = {
    title: 'Frontend-Entwickler (m/w/d) Angular & TypeScript',
    company: 'Brightwave GmbH',
    facts: ['Nürnberg', 'Feste Anstellung', 'Homeoffice möglich, Vollzeit', 'Gehalt anzeigen'],
    online: 'Erschienen: vor 3 Tagen',
    datePosted: null,
    description: 'Deine Aufgaben\n\n\n\n  Entwicklung moderner Webanwendungen  \nWas Sie mitbringen\nSehr gute Deutschkenntnisse',
  };

  it('writes the header in the shape parseJobHeader reads, without the salary estimate button', () => {
    const text = stepstoneText(page, now);
    expect(text).toBe(
      'Brightwave GmbH\nFrontend-Entwickler (m/w/d) Angular & TypeScript\n' +
        'Nürnberg · Feste Anstellung · Homeoffice möglich, Vollzeit · 3 days ago\n\n' +
        'Deine Aufgaben\n\nEntwicklung moderner Webanwendungen\nWas Sie mitbringen\nSehr gute Deutschkenntnisse',
    );
    expect(parseJobHeader(text)).toEqual({
      company: 'Brightwave GmbH',
      title: 'Frontend-Entwickler (m/w/d) Angular & TypeScript',
      postedAgo: '3 days ago',
      reposted: false,
    });
  });

  it('keeps a salary the employer stated', () => {
    const text = stepstoneText({ ...page, facts: ['Nürnberg', '55.000 – 65.000 € / Jahr'] }, now);
    expect(text.split('\n')[2]).toBe('Nürnberg · 55.000 – 65.000 € / Jahr · 3 days ago');
  });

  it('names the job in the history', () => {
    const job = { site: 'stepstone' as const, jobId: '14858099', url: JOB_URL, text: stepstoneText(page, now), seenAt: now };
    expect(recordSeen({}, job)['stepstone:14858099']).toMatchObject({
      title: 'Frontend-Entwickler (m/w/d) Angular & TypeScript',
      company: 'Brightwave GmbH',
      postedAgo: '3 days ago',
      reposted: false,
    });
  });
});
