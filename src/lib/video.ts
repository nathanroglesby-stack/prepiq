/** Turns a YouTube or Hudl link into an embeddable player address (or null to show a plain link). */
export function embedUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const hudl = u.match(/hudl\.com\/(?:embed\/)?video\/([\w/-]+)/);
  if (hudl) return `https://www.hudl.com/embed/video/${hudl[1].replace(/\/$/, '')}`;
  return null;
}
export const okVideoLink = (u: string) => /^https:\/\/([\w-]+\.)*(youtube\.com|youtu\.be|hudl\.com|vimeo\.com)\//.test(u);
