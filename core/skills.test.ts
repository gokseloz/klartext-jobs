import { describe, expect, it } from 'vitest';
import { coveringSkill, skillKey, skillMatches } from './skills';

describe('skillKey', () => {
  it.each([
    ['Node.js', 'node'],
    ['NodeJS', 'node'],
    ['node js', 'node'],
    ['Next.js', 'next'],
    ['JS', 'javascript'],
    ['TS', 'typescript'],
    ['Postgres', 'postgresql'],
    ['K8s', 'kubernetes'],
    ['CI/CD', 'cicd'],
    ['LLMs', 'llm'],
  ])('%s → %s', (name, key) => {
    expect(skillKey(name)).toBe(key);
  });
});

describe('skillMatches', () => {
  it.each([
    ['Node.js', 'Node.js|Node', true],
    ['NodeJS', 'Node.js', true],
    ['Java / Spring Boot', 'Spring Boot', true],
    ['PostgreSQL (database)', 'PostgreSQL', true],
    ['React or Vue', 'Vue.js', true],
    ['JavaScript', 'Java', false],
    ['C++', 'C', false],
    ['C/C++', 'C', true],
    ['C#', 'C', false],
  ])('%s vs %s → %s', (name, aliases, want) => {
    expect(skillMatches(name, aliases)).toBe(want);
  });
});

describe('coveringSkill', () => {
  const profile = ['TypeScript', 'React', 'NestJS', 'AWS Lambda', 'Postgres', 'Spring Boot', 'CI/CD'];

  it.each([
    ['TypeScript', 'TypeScript'],
    ['Nest.js', 'NestJS'],
    ['PostgreSQL', 'Postgres'],
    ['Cloud (AWS, Azure)', 'AWS Lambda'],
    ['AWS', 'AWS Lambda'],
    ['Spring', 'Spring Boot'],
    ['CI/CD pipelines', 'CI/CD'],
    ['CICD', 'CI/CD'],
    ['Java', null],
    ['JavaScript', null],
    ['React Native', null],
  ])('%s → %s', (jobSkill, want) => {
    expect(coveringSkill(jobSkill, profile)).toBe(want);
  });

  it.each([
    ['LLM applications', ['Large language models'], 'Large language models'],
    ['RAG pipelines', ['RAG'], 'RAG'],
    ['Fullstack development', ['Full-Stack Development'], 'Full-Stack Development'],
    ['Machine learning fundamentals', ['ML'], 'ML'],
    ['Microservices architecture', ['Microservices'], 'Microservices'],
    ['Cloud services', ['AWS'], 'AWS'],
    ['Web development', ['Webpack'], null],
  ])('ignores generic words: %s with %j → %s', (jobSkill, profile, want) => {
    expect(coveringSkill(jobSkill, profile)).toBe(want);
  });

  it.each([
    ['Relational databases', ['TypeScript', 'PostgreSQL'], 'PostgreSQL'],
    ['NoSQL', ['MongoDB'], 'MongoDB'],
    ['SQL', ['PostgreSQL'], 'PostgreSQL'],
    ['AI/Agentic systems', ['Large language models'], 'Large language models'],
    ['Version control', ['Git'], 'Git'],
    ['Relational databases', ['MongoDB'], null],
    ['PostgreSQL', ['Relational databases'], null],
  ])('lets a tool cover its kind: %s with %j → %s', (jobSkill, profile, want) => {
    expect(coveringSkill(jobSkill, profile)).toBe(want);
  });

  it('does not let a general skill cover a specific one', () => {
    expect(coveringSkill('AWS Lambda', ['AWS'])).toBeNull();
  });
});
