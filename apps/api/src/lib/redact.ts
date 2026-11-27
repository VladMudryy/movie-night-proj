export function redactInviteTokens(url: string): string {
  return url
    .replace(/(\/invit(?:e|ations)\/)[^/?#&]+/gi, '$1[token]')
    .replace(/(%2Finvit(?:e|ations)%2F)[^&#%/]+/gi, '$1[token]');
}
