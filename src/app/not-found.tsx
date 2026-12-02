import Link from 'next/link';
export default function NotFound() {
  return (<section className="band"><div className="wrap"><h1>Page not found</h1><p><Link href="/">Back to the home page</Link></p></div></section>);
}
