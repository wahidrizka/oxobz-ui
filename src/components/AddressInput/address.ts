import { FORMATS, REGIONS, type AddressFormat } from './countries';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** One part of an address. Which of them are asked for, and in what order, depends on the country. */
export type AddressField =
    | 'country'
    | 'line1'
    | 'line2'
    | 'city'
    | 'region'
    | 'postalCode'
    | 'dependentLocality'
    | 'sortingCode';

/**
 * A whole address, with an empty string for what is not filled in. `country` is a two-letter code
 * (`US`), `region` the code of a region (`CA`) where the country has a list of them.
 */
export type AddressValue = Record<AddressField, string>;

/** A region of a country: a state, a province, an emirate. */
export interface AddressRegion {
    /** What ends up in `region`. */
    value: string;
    /** What the list shows. */
    label: string;
}

/** What differs from the built-in rules of one country. */
export interface AddressCountryRules {
    /** Makes the region a list to pick from. */
    regions?: readonly AddressRegion[];
    /** The fields that must be filled in. */
    required?: readonly AddressField[];
}

/** One message per field. */
export type AddressErrors = Partial<Record<AddressField, string>>;

export interface FieldInfo {
    name: AddressField;
    label: string;
    required: boolean;
}

/* ------------------------------------------------------------------ */
/*  Rules of a country                                                 */
/* ------------------------------------------------------------------ */

export const COUNTRIES = Object.keys(FORMATS).filter((code) => code !== 'ZZ');

const EMPTY: AddressValue = {
    country: '',
    line1: '',
    line2: '',
    city: '',
    region: '',
    postalCode: '',
    dependentLocality: '',
    sortingCode: '',
};

const FIELD_NAMES = Object.keys(EMPTY) as AddressField[];

/** The letters of `fmt` and `require`; the recipient and the organization are not among them. */
const FIELD_OF: Record<string, AddressField | undefined> = {
    A: 'line1',
    C: 'city',
    S: 'region',
    Z: 'postalCode',
    D: 'dependentLocality',
    X: 'sortingCode',
};

const REGION_LABELS: Record<string, string | undefined> = {
    state: 'State',
    province: 'Province',
    emirate: 'Emirate',
    prefecture: 'Prefecture',
};

const formatOf = (country: string): AddressFormat & { fmt: string } => {
    const format = FORMATS[country.toUpperCase()] ?? FORMATS.ZZ;
    return { ...format, fmt: format.fmt ?? FORMATS.ZZ.fmt ?? '' };
};

const fieldsIn = (letters: Iterable<string>): AddressField[] =>
    Array.from(letters).flatMap((letter) => FIELD_OF[letter] ?? []);

const fieldsOfLine = (line: string) =>
    fieldsIn(Array.from(line.matchAll(/%([ACSZDX])/g), ([, letter]) => letter));

export const regionsOf = (country: string, rules?: AddressCountryRules): readonly AddressRegion[] =>
    rules?.regions ?? REGIONS[country.toUpperCase()] ?? [];

/** Fills in what is missing, and turns the name of a region (`California`, `US-CA`) into its value. */
export function normalizeAddress(address: Partial<AddressValue>, rules?: AddressCountryRules): AddressValue {
    const value = { ...EMPTY };
    // What a provider hands on from a server may hold a number, such as a postal code.
    for (const name of FIELD_NAMES) value[name] = String(address[name] ?? '');
    value.country = value.country.toUpperCase();
    const written = value.region.trim().toLowerCase();
    const region = regionsOf(value.country, rules).find((it) =>
        [it.value, it.label].some((text) =>
            [text, `${value.country}-${text}`].some((name) => name.toLowerCase() === written),
        ),
    );
    if (region) value.region = region.value;
    return value;
}

/** The fields of a country, in the order in which its addresses are written. */
export function fieldsOf(
    country: string,
    rules?: AddressCountryRules,
    only?: readonly AddressField[],
): FieldInfo[] {
    const format = formatOf(country);
    const required = rules?.required ?? fieldsIn(format.require ?? FORMATS.ZZ.require ?? '');
    const labels: Record<AddressField, string> = {
        country: 'Country',
        line1: 'Street Address',
        line2: 'Address Line 2',
        city: format.locality_name_type === 'post_town' ? 'Town / City' : 'City',
        region:
            REGION_LABELS[country.toUpperCase() === 'CA' ? 'province' : (format.state_name_type ?? '')] ??
            'Region',
        postalCode: format.zip_name_type === 'zip' ? 'ZIP Code' : 'Postal Code',
        dependentLocality: 'District / Neighborhood',
        sortingCode: 'Sorting Code',
    };
    const written = fieldsOfLine(format.fmt).flatMap((name): AddressField[] =>
        name === 'line1' ? ['line1', 'line2'] : [name],
    );
    return Array.from(new Set([...written, ...required]))
        .filter((name) => name !== 'country' && (!only || only.includes(name)))
        .map((name) => ({ name, label: labels[name], required: required.includes(name) }));
}

/** The same fields, two or three of them beside each other where the country writes them on one line. */
export function rowsOf(
    country: string,
    rules?: AddressCountryRules,
    only?: readonly AddressField[],
): FieldInfo[][] {
    const fields = fieldsOf(country, rules, only);
    const rows: FieldInfo[][] = [];
    const placed = new Set<AddressField>();
    const place = (row: FieldInfo[]) => {
        if (row.length) rows.push(row);
        for (const { name } of row) placed.add(name);
    };
    for (const line of formatOf(country).fmt.split('%n')) {
        const names = fieldsOfLine(line);
        const row = fields.filter(({ name }) => names.includes(name) && !placed.has(name));
        // The street always has a row of its own, and so has the city when the line is a long one.
        if (row.length > 2 || row.some(({ name }) => name === 'line1')) {
            for (const field of row) {
                if (field.name === 'city' || field.name === 'line1') place([field]);
                if (field.name === 'line1') place(fields.filter(({ name }) => name === 'line2'));
            }
            place(row.filter(({ name }) => name !== 'city' && name !== 'line1'));
        } else {
            place(row);
        }
    }
    for (const field of fields) if (!placed.has(field.name)) place([field]);
    return rows;
}

/**
 * What still has to be filled in, as one message per field, ready for the `errors` of an
 * `AddressInput`. An empty object means that the address is complete.
 *
 * @param rules The same as in `countryRules`, of the country of this address.
 * @param fields The same as the `fields` of the `AddressInput`.
 */
export function getAddressErrors(
    address: Partial<AddressValue>,
    rules?: AddressCountryRules,
    fields?: readonly AddressField[],
): AddressErrors {
    const value = normalizeAddress(address, rules);
    const picksRegion = regionsOf(value.country, rules).length > 0;
    const errors: AddressErrors = {};
    if (!COUNTRIES.includes(value.country)) errors.country = 'Select a country.';
    for (const { name, label, required } of fieldsOf(value.country, rules, fields)) {
        if (!required || value[name].trim()) continue;
        errors[name] =
            name === 'region' && picksRegion ? `Select a ${label.toLowerCase()}.` : `Enter ${label.toLowerCase()}.`;
    }
    return errors;
}

export const isComplete = (
    address: AddressValue,
    rules?: AddressCountryRules,
    fields?: readonly AddressField[],
): boolean => Object.keys(getAddressErrors(address, rules, fields)).length === 0;
