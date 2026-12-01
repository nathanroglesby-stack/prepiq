import Link from 'next/link';
export default function NotFound() {
  return (<section className="band"><div className="wrap"><h1>Page not found</h1><p><Link href="/">Back to scores</Link></p></div></section>);
}
