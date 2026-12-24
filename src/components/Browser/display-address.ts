/**
 * What an address bar shows: `https://www.vercel.com/` reads `vercel.com`.
 * The Phone uses it too, as in production.
 */
export function displayAddress(address?: string): string {
    return address
        ? address
              .replace(/^https?:\/\//, '')
              .replace(/^www\./, '')
              .replace(/\/$/, '')
        : '';
}
