import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { JobRecord, Notice } from '@/core/history';
import { Notices } from './Notices';

const record = (appliedAt: number | null): JobRecord => ({
  site: 'linkedin',
  jobId: '1',
  url: 'https://www.linkedin.com/jobs/view/1/',
  title: 'Engineer',
  company: 'Acme',
  firstSeenAt: 0,
  lastSeenAt: 0,
  visits: 1,
  previousVisitAt: null,
  appliedAt,
  reposted: false,
  postedAgo: null,
});

const notice: Notice = {
  kind: 'appliedCompany',
  tone: 'warn',
  text: 'You applied to another job at Acme.',
  jobs: [{ title: 'Backend Engineer', url: 'https://www.linkedin.com/jobs/view/2/', at: Date.UTC(2026, 11, 3, 12) }],
};

describe('Notices', () => {
  it('renders notices with links to the other jobs', () => {
    const html = renderToStaticMarkup(<Notices notices={[notice]} />);
    expect(html).toContain('You applied to another job at Acme.');
    expect(html).toContain('href="https://www.linkedin.com/jobs/view/2/"');
    expect(html).toContain('3 Dec');
    expect(html).not.toContain('Mark as applied');
  });

  it('offers the applied button, and undo once applied', () => {
    const noop = () => {};
    expect(renderToStaticMarkup(<Notices notices={[]} record={record(null)} onApplied={noop} />)).toContain('Mark as applied');
    const applied = renderToStaticMarkup(<Notices notices={[]} record={record(Date.UTC(2026, 11, 9, 12))} onApplied={noop} />);
    expect(applied).toContain('Applied on 9 Dec');
    expect(applied).toContain('Undo');
  });

  it('renders nothing without notices or button', () => {
    expect(renderToStaticMarkup(<Notices notices={[]} />)).toBe('');
  });
});
