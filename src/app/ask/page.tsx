import AskBox from './AskBox';
export const metadata = { title: 'Ask PrepIQ' };
export default function Ask() {
  return (<section className="band"><div className="wrap" style={{ maxWidth: 900 }}>
    <div><h1>Ask PrepIQ</h1><p className="sub">Answers come from Claude using only PrepIQ&apos;s data.</p></div><AskBox />
  </div></section>);
}
