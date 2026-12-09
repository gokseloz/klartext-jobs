import { describe, expect, it } from 'vitest';
import { jobIdFromUrl, jobUrl, parseJobHeader, stripLinkedInWidgets } from './linkedin';

describe('jobIdFromUrl', () => {
  it.each([
    ['https://www.linkedin.com/jobs/search-results/?currentJobId=4498891475&keywords=x', '4498891475'],
    ['https://www.linkedin.com/jobs/search/?currentJobId=4498891475', '4498891475'],
    ['https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4498891475', '4498891475'],
    ['https://www.linkedin.com/jobs/view/4498891475/', '4498891475'],
    ['https://www.linkedin.com/jobs/view/4498891475', '4498891475'],
    ['https://www.linkedin.com/jobs/view/full-stack-developer-at-acme-sensors-4498891475/', '4498891475'],
  ])('%s → %s', (url, id) => {
    expect(jobIdFromUrl(url)).toBe(id);
  });

  it.each([
    'https://www.linkedin.com/feed/',
    'https://www.linkedin.com/jobs/',
    'https://www.linkedin.com/jobs/search-results/?keywords=x',
    'https://www.linkedin.com/jobs/search/?currentJobId=abc',
    'https://www.linkedin.com/jobs/view/4498891475/apply/',
    'https://www.linkedin.com/in/someone/?currentJobId=4498891475',
  ])('%s → null', (url) => {
    expect(jobIdFromUrl(url)).toBeNull();
  });
});

describe('jobUrl', () => {
  it('drops tracking parameters', () => {
    expect(jobUrl('4498891475')).toBe('https://www.linkedin.com/jobs/view/4498891475/');
  });
});

describe('stripLinkedInWidgets', () => {
  const pane = `Brightfield GmbH

Forward Deployed Engineer (m/w/d)

Nuremberg, Bavaria, Germany · 2 months ago · 75 people clicked apply

Responses managed off LinkedIn

On-site
Full-time
Apply
Save

Your profile and resume match some required qualifications

Show match details

BETA • Is this information helpful?

See how you compare to 75 others who clicked apply

Access exclusive applicant insights, see jobs where you have the highest chance of hearing back, and more.

Activate Premium for €0

People you can reach out to

Meet the hiring team

Jane Recruiter

• 2nd

HR & Recruiting @example

Message
Show all
About the job

Deine Aufgaben
Apply what you know. Save time.`;

  it('removes the hiring team and the Premium upsell, keeps the job', () => {
    expect(stripLinkedInWidgets(pane)).toBe(`Brightfield GmbH

Forward Deployed Engineer (m/w/d)

Nuremberg, Bavaria, Germany · 2 months ago · 75 people clicked apply

On-site
Full-time

About the job

Deine Aufgaben
Apply what you know. Save time.`);
  });

  it('removes a one-person hiring team that ends with "Job poster"', () => {
    const pane = `develop

Forward Deployed Engineer

Berlin, Germany · Reposted 1 week ago · Over 100 applicants

People you can reach out to

Meet the hiring team

Erika Muster

• 2nd

Senior Specialist @ develop | Building teams

Job poster

Use AI to assess how you fit

Get AI-powered advice on this job and more exclusive features with Premium. Activate Premium for €0

About the job

I'm hiring on behalf of a start-up.`;
    const out = stripLinkedInWidgets(pane);
    expect(out).not.toContain('Erika');
    expect(out).not.toContain('Job poster');
    expect(out).not.toContain('Premium');
    expect(out).toContain('Over 100 applicants\n\nAbout the job\n\nI\'m hiring on behalf of a start-up.');
  });

  it('stops the people widget at the description when it has no end line', () => {
    const out = stripLinkedInWidgets('Acme\n\nMeet the hiring team\n\nErika Muster\n\nAbout the job\n\nWe build.');
    expect(out).toBe('Acme\n\nAbout the job\n\nWe build.');
  });

  it('keeps a "Meet the hiring team" line that is not followed by the widget', () => {
    const text = 'Meet the hiring team\nWe are five people.';
    expect(stripLinkedInWidgets(text)).toBe(text);
  });
});

describe('parseJobHeader', () => {
  it('reads company, title and the posted line', () => {
    const text = `Brightwave SE

Forward Deployed Engineer (all genders)

Nuremberg, Bavaria, Germany · Reposted 5 days ago · 19 people clicked apply

Promoted by hirer · Responses managed off LinkedIn

Remote
Full-time

About the job
Wir gehören zu den Top-Adressen`;
    expect(parseJobHeader(text)).toEqual({
      company: 'Brightwave SE',
      title: 'Forward Deployed Engineer (all genders)',
      postedAgo: '5 days ago',
      reposted: true,
    });
  });

  it('reads a fresh posting', () => {
    expect(parseJobHeader('Acme\nEngineer\nMunich · 1 week ago · Over 100 applicants\nAbout the job')).toMatchObject({
      company: 'Acme',
      postedAgo: '1 week ago',
      reposted: false,
    });
  });

  it('reads "Posted" and singular units', () => {
    expect(parseJobHeader('Acme\nEngineer\nGermany · Posted 1 hour ago')).toMatchObject({ postedAgo: '1 hour ago', reposted: false });
  });

  it('gives no names when the shape is different', () => {
    // The fixture layout: title first, then "company · location · age".
    expect(parseJobHeader('Senior Engineer\nAcme GmbH · Nuremberg · 3 days ago\nAbout the job')).toEqual({
      company: null,
      title: null,
      postedAgo: '3 days ago',
      reposted: false,
    });
    expect(parseJobHeader('Some text without a header')).toEqual({ company: null, title: null, postedAgo: null, reposted: false });
  });
});
