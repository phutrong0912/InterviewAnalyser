export function apiOrigin(value = '') {
  return value.trim().replace(/\/+$/, '').replace(/\/api$/, '')
}

export function checkApiResponse(response) {
  const { data, config, headers } = response
  if (headers?.['content-type']?.toLowerCase().includes('text/html')) {
    throw new Error('Unexpected HTML response from InterviewIQ API')
  }
  if (['/auth/me', '/auth/register', '/auth/login'].includes(config.url)
    && (!Number.isSafeInteger(data?.id) || data.id <= 0 || typeof data.email !== 'string')) {
    throw new Error('Invalid account response')
  }
  return response
}
