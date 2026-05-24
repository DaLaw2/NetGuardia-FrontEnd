const CSRF_STORAGE_KEY = 'netguardia_csrf'

export const CSRF_HEADER = 'X-CSRF-Token'

export function setCsrfToken(token: string): void {
  localStorage.setItem(CSRF_STORAGE_KEY, token)
}

export function clearCsrfToken(): void {
  localStorage.removeItem(CSRF_STORAGE_KEY)
}

export function getOrCreateCsrfToken(): string {
  return localStorage.getItem(CSRF_STORAGE_KEY) || ''
}
