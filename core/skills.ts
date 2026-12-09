// Skill names from postings and CVs, compared without an LLM. Both come from
// the model already normalised to their usual English names ("TypeScript",
// "LLM orchestration"), so a small rule set is enough. Used by the fit score
// and by the eval grader.

// Short forms and spellings that are the same skill. Keys and values are
// already in `skillKey` form.
const SYNONYMS: Record<string, string> = {
  ts: 'typescript',
  js: 'javascript',
  ecmascript: 'javascript',
  postgres: 'postgresql',
  psql: 'postgresql',
  k8s: 'kubernetes',
  golang: 'go',
  gcp: 'googlecloud',
  googlecloudplatform: 'googlecloud',
  amazonwebservices: 'aws',
  msazure: 'azure',
  microsoftazure: 'azure',
  csharp: 'c#',
  dotnet: 'net',
  'ci/cd': 'cicd',
  ml: 'machinelearning',
  genai: 'generativeai',
  llms: 'llm',
  largelanguagemodels: 'llm',
  largelanguagemodel: 'llm',
};

/**
 * "Node.js", "node js", "NodeJS" and "Node" are the same skill: lower case,
 * no spaces, dots, dashes or underscores, no "js" suffix, then synonyms.
 */
export function skillKey(name: string): string {
  let key = name.toLowerCase().replace(/[\s.\-_]/g, '');
  key = SYNONYMS[key] ?? key;
  // "nodejs" → "node", "nextjs" → "next"; short keys like "js" stay.
  if (key.length > 4 && key.endsWith('js')) key = key.slice(0, -2);
  return SYNONYMS[key] ?? key;
}

/**
 * The name and the parts of a combined name: "Java / Spring" is "java/spring",
 * "java" and "spring"; "Cloud (AWS, Azure)" also gives "aws" and "azure".
 * No split on "+": "C++" would turn into "C".
 */
export function skillParts(name: string): string[] {
  const pieces = [name, ...name.split(/[/,()&]| and | or | oder | und /i)];
  const parts = [...pieces, ...pieces.map(withoutGenericWords)].map(skillKey).filter(Boolean);
  return [...new Set(parts)];
}

// Words that turn a skill into a phrase without changing the skill: "LLM
// applications", "RAG pipelines", "Full-stack development".
const GENERIC = /\s+(applications?|apps?|development|engineering|pipelines?|fundamentals|basics|experience|knowledge|frameworks?|programming|services|integrations?|architectures?|systems?)$/i;

function withoutGenericWords(piece: string): string {
  let rest = piece.trim();
  for (let next = rest.replace(GENERIC, ''); next !== rest; next = rest.replace(GENERIC, '')) rest = next;
  return rest;
}

/**
 * True if the model's skill name means one of the aliases ("A|B"). Exact match
 * after normalization, or one part of a combined name. No substring match:
 * "Java" must not match "JavaScript", nor "C" anything.
 */
export function skillMatches(name: string, aliases: string): boolean {
  const wanted = aliases.split('|').map(skillKey);
  return skillParts(name).some((part) => wanted.includes(part));
}

// Postings often ask for a kind of skill, CVs name the tool. Keys and members
// in `skillKey` form.
const CATEGORIES: Record<string, string[]> = {
  relationaldatabases: ['postgresql', 'mysql', 'mariadb', 'oracle', 'sqlserver', 'mssql', 'sqlite', 'sql'],
  sqldatabases: ['postgresql', 'mysql', 'mariadb', 'oracle', 'sqlserver', 'mssql', 'sqlite', 'sql'],
  sql: ['postgresql', 'mysql', 'mariadb', 'oracle', 'sqlserver', 'mssql', 'sqlite'],
  rdbms: ['postgresql', 'mysql', 'mariadb', 'oracle', 'sqlserver', 'mssql', 'sqlite'],
  databases: ['postgresql', 'mysql', 'mariadb', 'oracle', 'sqlserver', 'mongodb', 'dynamodb', 'redis', 'sql'],
  nosql: ['mongodb', 'dynamodb', 'redis', 'cassandra', 'couchdb', 'firestore', 'elasticsearch'],
  nosqldatabases: ['mongodb', 'dynamodb', 'redis', 'cassandra', 'couchdb', 'firestore', 'elasticsearch'],
  cloud: ['aws', 'azure', 'googlecloud'],
  cloudplatforms: ['aws', 'azure', 'googlecloud'],
  hyperscaler: ['aws', 'azure', 'googlecloud'],
  containers: ['docker', 'kubernetes', 'podman'],
  containerization: ['docker', 'kubernetes', 'podman'],
  versioncontrol: ['git'],
  frontendframeworks: ['react', 'angular', 'vue', 'svelte', 'next', 'nuxt'],
  ai: ['llm', 'machinelearning', 'generativeai', 'deeplearning'],
  testautomation: ['cypress', 'playwright', 'selenium', 'jest', 'vitest'],
  e2etesting: ['cypress', 'playwright', 'selenium'],
};

/**
 * The profile skill that covers a skill the posting asks for, or null.
 * Besides the same name, a more specific skill covers the general one: "AWS
 * Lambda" covers "AWS", "Spring Boot" covers "Spring", "PostgreSQL" covers
 * "Relational databases". Not the other way: a posting asking for "AWS
 * Lambda" is not covered by "AWS" alone.
 */
export function coveringSkill(jobSkill: string, profileSkills: readonly string[]): string | null {
  const wanted = skillParts(jobSkill);
  for (const skill of profileSkills) {
    if (skillParts(skill).some((part) => wanted.includes(part))) return skill;
  }
  for (const skill of profileSkills) {
    const words = skill.trim().split(/\s+/);
    if (words.length > 1 && wanted.includes(skillKey(words[0]!))) return skill;
  }
  // A kind of skill ("Relational databases") is covered by one of its tools.
  const members = new Set(wanted.flatMap((part) => CATEGORIES[part] ?? []));
  if (members.size > 0) {
    for (const skill of profileSkills) {
      if (skillParts(skill).some((part) => members.has(part))) return skill;
    }
  }
  return null;
}
