import { describe, expect, it } from 'vitest';
import { companyKey, type History, historyNotices, MAX_RECORDS, recordKey, recordNames, recordSeen, setApplied, titleKey, VISIT_GAP } from './history';
import type { SeenJob } from './types';

const DAY = 24 * 60 * 60_000;
const T0 = Date.UTC(2026, 11, 1, 10);

const header = (company: string, title: string, meta = 'Nuremberg, Bavaria, Germany · 2 days ago · 19 applicants') =>
  `${company}\n\n${title}\n\n${meta}\n\nHybrid\nFull-time\n\nAbout the job\n\nWe build things.`;

const seen = (jobId: string, text: string, seenAt: number): SeenJob => ({
  site: 'linkedin',
  jobId,
  url: `https://www.linkedin.com/jobs/view/${jobId}/`,
  text,
  seenAt,
});

const visit = (history: History, jobId: string, at: number, company = 'Acme GmbH', title = 'Senior Engineer (m/w/d)') =>
  recordSeen(history, seen(jobId, header(company, title), at));

const notices = (history: History, jobId: string) => historyNotices(history[`linkedin:${jobId}`]!, history);

describe('recordSeen', () => {
  it('reads title and company from the header', () => {
    const h = visit({}, '1', T0);
    expect(h['linkedin:1']).toMatchObject({
      title: 'Senior Engineer (m/w/d)',
      company: 'Acme GmbH',
      firstSeenAt: T0,
      lastSeenAt: T0,
      visits: 1,
      previousVisitAt: null,
      appliedAt: null,
      reposted: false,
      postedAgo: '2 days ago',
    });
  });

  it('counts re-renders within the gap as the same visit', () => {
    let h = visit({}, '1', T0);
    h = visit(h, '1', T0 + 60_000);
    h = visit(h, '1', T0 + 20 * 60_000);
    expect(h['linkedin:1']).toMatchObject({ visits: 1, previousVisitAt: null, lastSeenAt: T0 + 20 * 60_000 });
  });

  it('starts a new visit after the gap and remembers the previous one', () => {
    let h = visit({}, '1', T0);
    h = visit(h, '1', T0 + VISIT_GAP + 1);
    h = visit(h, '1', T0 + VISIT_GAP + 60_000);
    expect(h['linkedin:1']).toMatchObject({ visits: 2, previousVisitAt: T0, firstSeenAt: T0 });
  });

  it('keeps known names when the header is unreadable', () => {
    let h = visit({}, '1', T0);
    h = recordSeen(h, seen('1', 'Some redesigned pane\nwithout the usual header', T0 + DAY));
    expect(h['linkedin:1']).toMatchObject({ title: 'Senior Engineer (m/w/d)', company: 'Acme GmbH', postedAgo: '2 days ago' });
  });

  it('keeps the applied date across visits', () => {
    let h = visit({}, '1', T0);
    h = setApplied(h, 'linkedin:1', T0 + 1);
    h = visit(h, '1', T0 + DAY);
    expect(h['linkedin:1']!.appliedAt).toBe(T0 + 1);
  });

  it('drops the oldest records past the limit, but never applied ones', () => {
    let h: History = {};
    for (let i = 0; i < MAX_RECORDS; i++) {
      const key = recordKey({ site: 'linkedin', jobId: String(i) });
      h[key] = { ...visit({}, String(i), T0 + i)[key]! };
    }
    h = setApplied(h, 'linkedin:0', T0);
    h = visit(h, 'new', T0 + DAY);
    expect(Object.keys(h)).toHaveLength(MAX_RECORDS);
    expect(h['linkedin:0']).toBeDefined(); // applied: kept although oldest
    expect(h['linkedin:1']).toBeUndefined();
    expect(h['linkedin:new']).toBeDefined();
  });
});

describe('recordNames', () => {
  it('fills names the header did not have', () => {
    let h = recordSeen({}, seen('1', 'no header here', T0));
    h = recordNames(h, 'linkedin:1', { title: 'Data Engineer', company: 'Tidewater' });
    expect(h['linkedin:1']).toMatchObject({ title: 'Data Engineer', company: 'Tidewater' });
  });

  it("doesn't overwrite LinkedIn's names", () => {
    let h = visit({}, '1', T0);
    h = recordNames(h, 'linkedin:1', { title: 'Something else', company: 'Other' });
    expect(h['linkedin:1']).toMatchObject({ title: 'Senior Engineer (m/w/d)', company: 'Acme GmbH' });
  });
});

describe('companyKey and titleKey', () => {
  it.each([
    ['Brightwave SE', 'brightwave'],
    ['Acme Mobility GmbH & Co. KG', 'acme mobility'],
    ['Siemens Healthineers AG', 'siemens healthineers'],
    ['Müller Group', 'muller'],
    ['GmbH', ''],
    ['FERCHAU – Connecting People and Technologies', 'ferchau'],
    ['Mercedes-Benz Tech Innovation GmbH', 'mercedes benz tech innovation'],
  ])('company %s → %s', (name, key) => {
    expect(companyKey(name)).toBe(key);
  });

  it.each([
    ['Senior Engineer (m/w/d)', 'senior engineer'],
    ['Senior Engineer (all genders)', 'senior engineer'],
    ['Senior Engineer (f/m/x)', 'senior engineer'],
    ['Senior Engineer (gn)', 'senior engineer'],
    ['Senior-Engineer', 'senior engineer'],
  ])('title %s → %s', (title, key) => {
    expect(titleKey(title)).toBe(key);
  });
});

describe('historyNotices', () => {
  it('says nothing on the first visit', () => {
    expect(notices(visit({}, '1', T0), '1')).toEqual([]);
  });

  it('notes an earlier visit', () => {
    let h = visit({}, '1', T0);
    h = visit(h, '1', T0 + 2 * DAY);
    expect(notices(h, '1')).toEqual([expect.objectContaining({ kind: 'seen', tone: 'info' })]);
    expect(notices(h, '1')[0]!.text).toMatch(/^You opened this job before, last on 1 Dec\.$/);
  });

  it('counts earlier visits from the third on', () => {
    let h = visit({}, '1', T0);
    h = visit(h, '1', T0 + DAY);
    h = visit(h, '1', T0 + 2 * DAY);
    expect(notices(h, '1')[0]!.text).toBe('You opened this job before (2 times), last on 2 Dec.');
  });

  it('warns about a job already applied to, instead of "seen"', () => {
    let h = visit({}, '1', T0);
    h = setApplied(h, 'linkedin:1', T0);
    h = visit(h, '1', T0 + 2 * DAY);
    expect(notices(h, '1')).toEqual([expect.objectContaining({ kind: 'applied', tone: 'warn', text: 'You applied to this job on 1 Dec.' })]);
  });

  it("passes on LinkedIn's repost label", () => {
    const h = recordSeen({}, seen('1', header('Brightwave SE', 'Forward Deployed Engineer', 'Nuremberg · Reposted 5 days ago · 19 people clicked apply'), T0));
    expect(notices(h, '1')).toEqual([expect.objectContaining({ kind: 'linkedinRepost', text: expect.stringContaining('Reposted 5 days ago') })]);
  });

  it('finds the same title at the same company under a new ID', () => {
    let h = visit({}, 'old', T0, 'Acme GmbH', 'Senior Engineer (m/w/d)');
    h = visit(h, 'new', T0 + 10 * DAY, 'Acme', 'Senior Engineer (all genders)');
    const [n] = notices(h, 'new');
    expect(n).toMatchObject({ kind: 'repost', tone: 'info', jobs: [{ title: 'Senior Engineer (m/w/d)', url: 'https://www.linkedin.com/jobs/view/old/' }] });
  });

  it('warns when the earlier posting of the same job was applied to', () => {
    let h = visit({}, 'old', T0);
    h = setApplied(h, 'linkedin:old', T0 + DAY);
    h = visit(h, 'new', T0 + 10 * DAY);
    expect(notices(h, 'new')).toEqual([
      expect.objectContaining({ kind: 'repost', tone: 'warn', text: 'Looks like a new posting of a job you applied to on 2 Dec.' }),
    ]);
  });

  describe('the same job on another site', () => {
    const onStepStone = (h: History, jobId: string, at: number, company = 'Acme – Engineering for People', title = 'Senior Engineer (m/w/d)') =>
      recordSeen(h, {
        site: 'stepstone',
        jobId,
        url: `https://www.stepstone.de/stellenangebote--x--${jobId}-inline.html`,
        text: `${company}\n${title}\nNürnberg · Feste Anstellung · 3 days ago\n\nWir bauen Dinge.`,
        seenAt: at,
      });

    it('says where it was opened, instead of "posted again"', () => {
      let h = visit({}, '1', T0, 'Acme GmbH', 'Senior Engineer');
      h = onStepStone(h, '1', T0 + DAY);
      expect(historyNotices(h['stepstone:1']!, h)).toEqual([
        expect.objectContaining({
          kind: 'otherSite',
          tone: 'info',
          text: 'You opened this job on LinkedIn on 1 Dec.',
          jobs: [expect.objectContaining({ url: 'https://www.linkedin.com/jobs/view/1/' })],
        }),
      ]);
    });

    it('warns when it was applied to there', () => {
      let h = onStepStone({}, '9', T0);
      h = setApplied(h, 'stepstone:9', T0 + DAY);
      h = visit(h, '2', T0 + 3 * DAY);
      expect(notices(h, '2')).toEqual([
        expect.objectContaining({ kind: 'otherSite', tone: 'warn', text: 'You applied to this job on StepStone on 2 Dec.' }),
      ]);
    });

    it('still finds a repost on the same site', () => {
      let h = visit({}, 'old', T0);
      h = onStepStone(h, '9', T0 + DAY);
      h = visit(h, 'new', T0 + 10 * DAY);
      expect(notices(h, 'new').map((n) => n.kind)).toEqual(['otherSite', 'repost']);
    });
  });

  it('lists other jobs at the company: applied ones as a warning', () => {
    let h = visit({}, 'a', T0, 'Acme GmbH', 'Backend Engineer');
    h = visit(h, 'b', T0 + DAY, 'Acme GmbH', 'Frontend Engineer');
    h = setApplied(h, 'linkedin:a', T0 + DAY);
    h = visit(h, 'c', T0 + 2 * DAY, 'ACME GmbH', 'Platform Engineer');
    expect(notices(h, 'c')).toEqual([
      expect.objectContaining({ kind: 'appliedCompany', tone: 'warn', text: 'You applied to another job at ACME GmbH.', jobs: [expect.objectContaining({ title: 'Backend Engineer' })] }),
      expect.objectContaining({ kind: 'seenCompany', tone: 'info', text: 'You opened another job at ACME GmbH.', jobs: [expect.objectContaining({ title: 'Frontend Engineer' })] }),
    ]);
  });

  it('lists at most five jobs, newest first', () => {
    let h: History = {};
    for (let i = 0; i < 8; i++) h = visit(h, String(i), T0 + i * DAY, 'Acme GmbH', `Role ${i}`);
    h = visit(h, 'x', T0 + 9 * DAY, 'Acme GmbH', 'Another role');
    const [n] = notices(h, 'x');
    expect(n!.text).toBe('You opened 8 other jobs at Acme GmbH.');
    expect(n!.jobs.map((j) => j.title)).toEqual(['Role 7', 'Role 6', 'Role 5', 'Role 4', 'Role 3']);
  });

  it('does not match companies without a name', () => {
    let h = recordSeen({}, seen('a', 'no header', T0));
    h = recordSeen(h, seen('b', 'no header either', T0 + DAY));
    expect(notices(h, 'b')).toEqual([]);
  });
});
