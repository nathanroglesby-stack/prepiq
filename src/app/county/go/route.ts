import { NextResponse } from 'next/server';

/** The home page's county picker posts here; send the visitor to that county's page. */
export function GET(req: Request) {
  const url = new URL(req.url);
  const c = url.searchParams.get('c');
  return NextResponse.redirect(new URL(c ? `/county/${encodeURIComponent(c)}` : '/county', url));
}
