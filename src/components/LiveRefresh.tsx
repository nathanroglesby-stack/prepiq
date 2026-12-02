'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/* Re-fetches the page every few seconds while a game is live, so fans see scores without reloading. */
export default function LiveRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
