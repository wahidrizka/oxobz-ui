import { describe, expect, it } from 'vitest';
import { matchOptions } from './match-options';

const search = (text: string, ...labels: string[]) =>
    matchOptions(
        labels.map((label, index) => ({ id: label, value: `#${index}`, label })),
        text,
    ).map(({ label }) => label);

describe('matchOptions', () => {
    it('goes from the same text down to letters that are far apart', () => {
        const names = ['a long ab', 'abc', 'AB', 'xaxxb', 'crab', 'apple-berry', 'axb', 'ab', 'nothing'];
        expect(search('ab', ...names)).toEqual([
            'ab', // the same
            'AB', // the same but for the case
            'abc', // starts with it
            'a long ab', // a word starts with it
            'crab', // has it
            'apple-berry', // its initials
            'axb', // has the letters, one apart
            'xaxxb', // and two apart
        ]);
    });

    it('needs the letter itself when there is only one', () => {
        expect(search('b', 'crab', 'apple')).toEqual(['crab']);
    });

    it('looks past accents, in the options and in what is typed', () => {
        expect(search('lodz', 'Łódź', 'London')).toEqual(['Łódź']);
        expect(search('são', 'Sao Paulo')).toEqual(['Sao Paulo']);
        expect(search('diyarbakir', 'Diyarbakır')).toEqual(['Diyarbakır']);
    });

    it('puts the value before the label when both match as well, and then goes by the alphabet', () => {
        const options = [
            { id: '1', value: 'x', label: 'sfo b' },
            { id: '2', value: 'x', label: 'sfo a' },
            { id: '3', value: 'sfo1', label: 'San Francisco' },
        ];
        expect(matchOptions(options, 'sfo').map(({ id }) => id)).toEqual(['3', '2', '1']);
    });

    it('takes every option when nothing is typed', () => {
        expect(search('', 'b', 'a')).toHaveLength(2);
    });
});
