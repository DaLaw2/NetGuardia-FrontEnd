const CSRF_STORAGE_KEY = 'netguardia_csrf'

export const CSRF_HEADER = 'X-CSRF-Token'

export function getOrCreateCsrfToken(): string {
  let token = sessionStorage.getItem(CSRF_STORAGE_KEY)
  if (!token) {
    token =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
    sessionStorage.setItem(CSRF_STORAGE_KEY, token)
  }
  return token
}
