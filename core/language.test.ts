import { describe, expect, it } from 'vitest';
import { detectLanguage } from './language';

const german = `Wir suchen für unser Team in Nürnberg eine engagierte Person, die mit uns die Zukunft gestaltet.
Du arbeitest eng mit dem Produktteam zusammen und bist für die Entwicklung unserer Plattform verantwortlich.
Wir bieten dir ein modernes Arbeitsumfeld, flexible Arbeitszeiten und die Möglichkeit, im Homeoffice zu arbeiten.
Das bringst du mit: Erfahrung mit TypeScript und React, Freude an sauberem Code und ein gutes Verständnis für Nutzer.`;

const english = `We are looking for a senior engineer to join our team in Munich and help us build the future of mobility.
You will work closely with the product team and be responsible for the development of our platform.
We offer a modern office, flexible hours and the option to work from home. You bring experience with TypeScript and React,
a love for clean code and a good understanding of our users. German is a plus but not required for this role.`;

describe('detectLanguage', () => {
  it('detects German', () => expect(detectLanguage(german)).toBe('de'));
  it('detects English', () => expect(detectLanguage(english)).toBe('en'));
  it('returns other for short text', () => expect(detectLanguage('Senior Developer (m/w/d) Nürnberg')).toBe('other'));
  it('returns other for a 50/50 mix', () => expect(detectLanguage(`${german}\n${english}`)).toBe('other'));
});
