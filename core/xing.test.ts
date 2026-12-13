import { describe, expect, it } from 'vitest';
import { historyNotices, recordSeen } from './history';
import { parseJobHeader } from './linkedin';
import { xingFacts, xingJobId, xingJobUrl, xingText, type XingPage } from './xing';

const JOB_URL = 'https://www.xing.com/jobs/berlin-backend-developer-158000001';

describe('xingJobId', () => {
  it.each([
    [JOB_URL, '158000001'],
    [`${JOB_URL}?ijt=jb_55`, '158000001'],
    ['https://www.xing.com/jobs/muenchen-senior-cloud-engineer-158000002/', '158000002'],
  ])('%s → %s', (url, id) => {
    expect(xingJobId(url)).toBe(id);
  });

  it.each([
    'https://www.xing.com/jobs/search/ki?keywords=frontend&location=Berlin&id=1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d',
    'https://www.xing.com/jobs/search?keywords=frontend',
    'https://www.xing.com/jobs/find',
    'https://www.xing.com/pages/brightwave-gmbh-158000001',
    'https://www.xing.de/jobs/berlin-backend-developer-158000001',
  ])('%s → null', (url) => {
    expect(xingJobId(url)).toBeNull();
  });
});

describe('xingJobUrl', () => {
  it('drops tracking parameters', () => {
    expect(xingJobUrl(`${JOB_URL}?ijt=jb_55`)).toBe(JOB_URL);
  });
});

// The header's lines as XING shows them, English and German interface.
const HEADER_EN = [
  'Full-Stack Developer (m/w/d)', 'Brightwave GmbH', 'Software', 'Nürnberg', 'Nürnberg', '+ 0 more',
  'Full-time', 'Employment type: Full-time', '€70,000 – €100,000 (employer salary)', 'On-site', 'Easy apply', 'Save job', 'Create search alert',
];
const HEADER_DE = [
  'Full-Stack Developer (m/w/d)', 'Brightwave GmbH', 'Computer-Software', 'Nürnberg', '+ 0 weitere',
  'Vollzeit', 'Art der Beschäftigung: Vollzeit', '70.000 € – 100.000 € (Unternehmensangabe)', 'Vor Ort', 'Einfach bewerben', 'Job merken',
];

describe('xingFacts', () => {
  it('keeps locations, contract type, the employer salary and the workplace (English interface)', () => {
    expect(xingFacts({ header: HEADER_EN, locations: ['Nürnberg'] })).toEqual(['Nürnberg', 'Full-time', '€70,000 – €100,000', 'On-site']);
  });

  it('reads the German interface', () => {
    expect(xingFacts({ header: HEADER_DE, locations: ['Nürnberg'] })).toEqual(['Nürnberg', 'Vollzeit', '70.000 € – 100.000 €', 'Vor Ort']);
  });

  it("leaves out XING's salary estimate", () => {
    const header = HEADER_EN.map((l) => (l.includes('employer salary') ? '€52,000 – €72,500 (XING estimate)' : l));
    expect(xingFacts({ header, locations: ['Nürnberg'] })).toEqual(['Nürnberg', 'Full-time', 'On-site']);
  });

  it('lists every location once', () => {
    expect(xingFacts({ header: [], locations: ['München', 'Nürnberg', 'München', ' '] })).toEqual(['München, Nürnberg']);
  });
});

describe('xingText', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  const page: XingPage = {
    title: 'Full-Stack Developer (m/w/d)',
    company: 'Brightwave GmbH',
    header: HEADER_EN,
    locations: ['Nürnberg'],
    datePosted: '2026-12-08T09:30:00Z',
    description: 'Ihre Aufgaben:\n\n\n\n  Weiterentwicklung unserer Plattform  \nIhr Profil:\nSehr gute Deutschkenntnisse',
  };

  it('writes the header in the shape parseJobHeader reads', () => {
    const text = xingText(page, now);
    expect(text).toBe(
      'Brightwave GmbH\nFull-Stack Developer (m/w/d)\n' +
        'Nürnberg · Full-time · €70,000 – €100,000 · On-site · 5 days ago\n\n' +
        'Ihre Aufgaben:\n\nWeiterentwicklung unserer Plattform\nIhr Profil:\nSehr gute Deutschkenntnisse',
    );
    expect(parseJobHeader(text)).toEqual({
      company: 'Brightwave GmbH',
      title: 'Full-Stack Developer (m/w/d)',
      postedAgo: '5 days ago',
      reposted: false,
    });
  });

  it('names the job in the history and finds it on another site', () => {
    const xing = { site: 'xing' as const, jobId: '158000001', url: JOB_URL, text: xingText(page, now), seenAt: now };
    const stepstone = {
      site: 'stepstone' as const,
      jobId: '14858099',
      url: 'https://www.stepstone.de/stellenangebote--Full-Stack-Developer-Nuernberg-Brightwave-GmbH--14858099-inline.html',
      text: 'Brightwave GmbH\nFull-Stack Developer (m/w/d)\nNürnberg · Feste Anstellung · 2 days ago\n\nIhre Aufgaben',
      seenAt: now - 86_400_000,
    };
    const history = recordSeen(recordSeen({}, stepstone), xing);
    expect(history['xing:158000001']).toMatchObject({ title: 'Full-Stack Developer (m/w/d)', company: 'Brightwave GmbH', postedAgo: '5 days ago' });
    const notices = historyNotices(history['xing:158000001']!, history);
    expect(notices.find((n) => n.kind === 'otherSite')?.text).toMatch(/^You opened this job on StepStone on /);
  });
});
