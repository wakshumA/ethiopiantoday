export const SITE_URL = 'https://ethioexchangerate.com'

export function getSiteUrl(): string {
	return (process.env.NEXT_PUBLIC_SITE_URL || SITE_URL).replace(/\/+$/, '')
}