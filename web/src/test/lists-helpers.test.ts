import { describe, it, expect } from 'vitest';
import { asLink, bothLove, labelStyle, matchesSearch, sameTitle, splitList } from '@/lib/lists';

describe('bothLove', () => {
  it('needs both ratings at 4 or above', () => {
    expect(bothLove({ revealed: true, votes: { publisher: 4, consumer: 5 } })).toBe(true);
    expect(bothLove({ revealed: true, votes: { publisher: 4, consumer: 3 } })).toBe(false);
    expect(bothLove({ revealed: true, votes: { publisher: 5 } })).toBe(false);
    expect(bothLove({ revealed: false, votes: {} })).toBe(false);
  });
});

describe('matchesSearch', () => {
  const place = { title: 'Noodle bar', note: 'overheard at the corner bakery', label: 'want to go', fields: { Area: 'by the lake' } };

  it('matches the title, note, label and extra fields, ignoring case', () => {
    expect(matchesSearch(place, 'nood')).toBe(true);
    expect(matchesSearch(place, 'BAKERY')).toBe(true);
    expect(matchesSearch(place, 'want')).toBe(true);
    expect(matchesSearch(place, 'lake')).toBe(true);
    expect(matchesSearch(place, 'harbour')).toBe(false);
  });

  it('needs every word to match, ignores accents, and treats blank as match-all', () => {
    expect(matchesSearch(place, 'lake bakery')).toBe(true);
    expect(matchesSearch(place, 'lake harbour')).toBe(false);
    expect(matchesSearch({ title: 'Café Zoë', note: null, label: null, fields: {} }, 'cafe zoe')).toBe(true);
    expect(matchesSearch(place, '   ')).toBe(true);
  });
});

describe('sameTitle', () => {
  it('ignores case, accents, and spaces', () => {
    expect(sameTitle('Noodle bar', 'noodle bar ')).toBe(true);
    expect(sameTitle('Café', 'Cafe')).toBe(true);
    expect(sameTitle('Noodle bar', 'Noodle car')).toBe(false);
  });
});

describe('splitList', () => {
  it('splits on commas, trims, drops blanks and repeats, and keeps to the limits', () => {
    expect(splitList(' want to go, been ,, Been ', 8, 24)).toEqual(['want to go', 'been']);
    expect(splitList('a,b,c', 2, 24)).toEqual(['a', 'b']);
    expect(splitList('abcdef', 8, 3)).toEqual(['abc']);
    expect(splitList('', 8, 24)).toEqual([]);
  });
});

describe('asLink', () => {
  it('recognises only whole web addresses', () => {
    expect(asLink('https://example.test/menu')).toBe('https://example.test/menu');
    expect(asLink('javascript:alert(1)')).toBeNull();
    expect(asLink('see https://example.test')).toBeNull();
    expect(asLink('by the lake')).toBeNull();
  });
});

describe('labelStyle', () => {
  it('gives each label of a list its own colour, and something plain otherwise', () => {
    const labels = ['film', 'series'];
    expect(labelStyle(labels, 'film').chip).not.toBe(labelStyle(labels, 'series').chip);
    expect(labelStyle(labels, 'gone').chip).toBe(labelStyle(labels, null).chip);
  });
});
