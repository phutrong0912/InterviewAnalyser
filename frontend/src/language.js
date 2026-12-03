export function preferredLanguage() {
  try {
    return JSON.parse(localStorage.getItem('iq-defaults') || '{}')?.language === 'vi-VN' ? 'vi-VN' : 'en-US'
  } catch {
    return 'en-US'
  }
}
