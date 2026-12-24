import { COUNTRIES, normalizeAddress, regionsOf, type AddressCountryRules, type AddressValue } from './address';

/* ------------------------------------------------------------------ */
/*  Reading an address that was typed or pasted as one text            */
/* ------------------------------------------------------------------ */

/** Other names of a country, in lower case, next to its English one. */
const ALIASES: Record<string, string[] | undefined> = {
    US: ['usa', 'u.s.a.', 'united states of america'],
    GB: ['uk', 'great britain'],
    AE: ['uae'],
    HK: ['hong kong'],
};

/** "Walnut CA 91789": a city that may be missing, the region, the postal code. */
const REGION_AND_CODE: Record<string, RegExp | undefined> = {
    US: /^(.*?)\s*\b([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i,
    CA: /^(.*?)\s*\b([A-Z]{2})\s+([A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i,
    AU: /^(.*?)\s*\b(NSW|VIC|QLD|ACT|SA|WA|TAS|NT)\s+(\d{4})$/i,
};

const CODE_AND_CITY = /^(?<code>\d{5})\s+(?<city>.+)$/;

/** "10115 Berlin", or "London SW1A 2AA". */
const CITY_AND_CODE: Record<string, RegExp | undefined> = {
    DE: CODE_AND_CITY,
    FR: CODE_AND_CITY,
    GB: /^(?<city>.+?)\s+(?<code>[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})$/i,
};

const EMIRATES = ['abu dhabi', 'dubai', 'sharjah', 'ajman', 'umm al quwain', 'ras al khaimah', 'fujairah'];

const STREET = String.raw`avenue|ave\.?|boulevard|blvd\.?|street|st\.?|road|rd\.?|lane|ln\.?|drive|dr\.?|court|ct\.?|circle|cir\.?|place|pl\.?|terrace|ter\.?|way|parkway|pkwy\.?|highway|hwy\.?|trail|trl\.?|crescent|cres\.?|grove|parade|close`;
const UNIT_WORD = String.raw`apt\.?|apartment|suite|ste\.?|unit|floor|building`;
const UNIT = String.raw`(?:(?:${UNIT_WORD})\s+|#\s*)(?:[\p{L}\d/-]*\d[\p{L}\d/-]*|\p{L})`;
const PLACE = String.raw`[\p{L}][\p{L}\p{M} .’'-]*`;

/** "340 S Lemon Ave Apt 4 Walnut": nothing but the word for the street tells where the city starts. */
const STREET_AND_CITY = new RegExp(
    String.raw`^(\d[\d\p{L}/-]*\s+.+?\s(?:${STREET})(?:\s+(?:NE|NW|SE|SW|N|S|E|W))?)(?:\s+(${UNIT}))?\s+(${PLACE})$`,
    'iu',
);
const NOT_A_CITY = new RegExp(String.raw`\b(?:${STREET})\b|^(?:${UNIT_WORD})(?:\s|$)`, 'i');
const UNIT_AT_END = new RegExp(String.raw`\s+(${UNIT})$`, 'iu');
/** "Invalidenstraße 116 10115 Berlin" */
const STREET_CODE_CITY = new RegExp(String.raw`^(.*\S)\s+(\d{5})\s+(${PLACE})$`, 'u');

/**
 * Reads "340 S Lemon Ave, Walnut, CA 91789" and what else people paste. Answers `null` rather than
 * guess: for another country than `country`, and whenever a part of the text has no clear place.
 */
export function parseAddress(text: string, country: string, rules?: AddressCountryRules): AddressValue | null {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    const namesOf = (code: string) => [names.of(code)?.toLowerCase() ?? code, ...(ALIASES[code] ?? [])];

    let rest = text.trim();
    for (const code of COUNTRIES) {
        const name = namesOf(code).find((it) => rest.toLowerCase().endsWith(` ${it}`));
        if (!name) continue;
        if (code !== country) return null;
        rest = rest.slice(0, -name.length).trim();
        break;
    }

    const parts = rest
        .split(/[,\r\n]+/)
        .map((part) => part.trim())
        .filter(Boolean);
    const last = parts[parts.length - 1]?.toLowerCase() ?? '';
    const named = COUNTRIES.find((code) => [code.toLowerCase(), ...namesOf(code)].includes(last));
    if (named && named !== country) return null;
    if (named) parts.pop();

    const end = parts.pop();
    if (!end) return null;
    const value = normalizeAddress({ country });
    /** Takes a text without a comma between the street and the city apart. */
    const split = (streetAndCity: string): boolean => {
        const [, line1, line2, city] = STREET_AND_CITY.exec(streetAndCity) ?? [];
        if (!city || NOT_A_CITY.test(city)) return false;
        value.city = city;
        parts.unshift(line1, ...(line2 ? [line2] : []));
        return true;
    };

    const regionAndCode = REGION_AND_CODE[country]?.exec(end);
    const cityAndCode = CITY_AND_CODE[country]?.exec(end)?.groups;
    if (regionAndCode) {
        const before = regionAndCode[1].trim();
        if (parts.length && (before || parts.length > 1)) value.city = before || (parts.pop() ?? '');
        else if (!split(before || (parts.pop() ?? ''))) return null;
        value.region = regionAndCode[2].toUpperCase();
        value.postalCode = regionAndCode[3].toUpperCase();
    } else if (cityAndCode) {
        value.city = cityAndCode.city;
        value.postalCode = cityAndCode.code;
        if (country === 'GB' && !parts.length && !split(value.city)) return null;
    } else if ((country === 'DE' || country === 'FR') && !parts.length) {
        const found = STREET_CODE_CITY.exec(end);
        if (!found) return null;
        parts.push(found[1]);
        value.postalCode = found[2];
        value.city = found[3];
    } else if (country === 'US' && /^\d{5}(?:-\d{4})?$/.test(end) && parts.length >= 3) {
        value.postalCode = end;
        value.region = parts.pop() ?? '';
        value.city = parts.pop() ?? '';
    } else if (country === 'HK' ? !/\d/.test(end) : country === 'AE' && EMIRATES.includes(end.toLowerCase())) {
        value.region = end;
    } else {
        return null;
    }

    const street = parts.shift();
    if (!street || (!value.city && country !== 'HK' && country !== 'AE')) return null;
    const unit = UNIT_AT_END.exec(street);
    const hasUnit = unit !== null && /\p{L}/u.test(street.slice(0, unit.index));
    value.line1 = hasUnit ? street.slice(0, unit.index).trim() : street;
    value.line2 = [...(hasUnit ? [unit[1]] : []), ...parts].join(', ');

    const regions = regionsOf(country, rules);
    if (regions.length) {
        const written = value.region.toLowerCase();
        const region = regions.find((it) => [it.value, it.label].some((name) => name.toLowerCase() === written));
        if (!region) return null;
        value.region = region.value;
    }
    return value;
}

/* ------------------------------------------------------------------ */
/*  Is this suggestion the address that was typed?                     */
/* ------------------------------------------------------------------ */

const ABBREVIATIONS: Record<string, string | undefined> = {
    ave: 'avenue',
    st: 'street',
    rd: 'road',
    blvd: 'boulevard',
    ln: 'lane',
    dr: 'drive',
    ct: 'court',
    cir: 'circle',
    pl: 'place',
    ter: 'terrace',
    pkwy: 'parkway',
    hwy: 'highway',
    trl: 'trail',
    n: 'north',
    s: 'south',
    e: 'east',
    w: 'west',
    ne: 'northeast',
    nw: 'northwest',
    se: 'southeast',
    sw: 'southwest',
};

/** Letters and digits only, in lower case. */
const plain = (text: string) =>
    text
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

const plainStreet = (text: string) =>
    plain(text)
        .split(' ')
        .map((word) => ABBREVIATIONS[word] ?? word)
        .join(' ');

/** The region of an address the way it can be written: `ca` and `california`. */
function regionNames(address: AddressValue, rules?: AddressCountryRules): string[] {
    const region = regionsOf(address.country, rules).find((it) => plain(it.value) === plain(address.region));
    return [address.region, ...(region ? [region.label] : [])].map(plain);
}

/** What `found` leaves out does not count against it, except the street and, when typed, the city and region. */
function isSameAddress(found: Partial<AddressValue>, typed: AddressValue, rules?: AddressCountryRules): boolean {
    const compact = (text: string) => plain(text).replace(/ /g, '');
    return (
        !!found.line1 &&
        plainStreet(found.line1) === plainStreet(typed.line1) &&
        (!found.country || found.country.toUpperCase() === typed.country) &&
        (!typed.city || (!!found.city && plain(found.city) === plain(typed.city))) &&
        (!typed.region || (!!found.region && regionNames(typed, rules).includes(plain(found.region)))) &&
        (!found.postalCode || compact(found.postalCode) === compact(typed.postalCode)) &&
        (['line2', 'dependentLocality', 'sortingCode'] as const).every((name) => {
            const text = found[name];
            return !text || plain(text) === plain(typed[name]);
        })
    );
}

/**
 * Whether a suggestion stands for the address that was typed in full. It then need not be offered a
 * second time.
 */
export function suggestsAddress(
    suggestion: { label: string; description?: string; address?: Partial<AddressValue> },
    typed: AddressValue,
    locale: string,
    rules?: AddressCountryRules,
): boolean {
    const { label, description = '', address } = suggestion;
    const found = address ?? parseAddress(`${label}, ${description}`, typed.country, rules);
    if (found) return isSameAddress(found, typed, rules);

    // Too little to read as an address, such as "Walnut, California, United States".
    if (plainStreet(label) !== plainStreet(typed.line1) || !description) return false;
    const [city, region = '', country, ...more] = description.split(',').map(plain);
    if (!typed.city || city !== plain(typed.city)) return false;
    if (typed.region && !regionNames(typed, rules).includes(region)) return false;
    if (country === undefined) return description.includes(',');
    const countryNames = [
        typed.country,
        ...[locale, 'en'].map((language) => new Intl.DisplayNames([language], { type: 'region' }).of(typed.country)),
        ...(typed.country === 'US' ? ['USA', 'United States of America'] : []),
        ...(typed.country === 'GB' ? ['UK', 'Great Britain'] : []),
    ];
    return !more.length && countryNames.some((name) => name && plain(name) === country);
}
