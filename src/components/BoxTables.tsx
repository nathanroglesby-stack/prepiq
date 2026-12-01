import Link from 'next/link';
import { playerName } from '@/lib/names';

/* Passing / rushing / receiving / defense tables for a list of per-game stat lines. */
type Line = {
  id: string; passComp: number; passAtt: number; passYds: number; passTd: number; passInt: number;
  rushAtt: number; rushYds: number; rushTd: number; rec: number; recYds: number; recTd: number;
  tackles: number; sacks: number; ints: number; tfl: number;
  player: { id: string; firstName: string; lastName: string; jersey: string | null; position: string | null; claimed: boolean; showFullName: boolean };
};
type Col = [string, (l: Line) => string | number];
const TABLES: { title: string; has: (l: Line) => boolean; sort: (l: Line) => number; cols: Col[] }[] = [
  { title: 'Passing', has: (l) => l.passAtt > 0, sort: (l) => l.passYds, cols: [['C/Att', (l) => `${l.passComp}/${l.passAtt}`], ['Yds', (l) => l.passYds], ['TD', (l) => l.passTd], ['Int', (l) => l.passInt]] },
  { title: 'Rushing', has: (l) => l.rushAtt > 0, sort: (l) => l.rushYds, cols: [['Car', (l) => l.rushAtt], ['Yds', (l) => l.rushYds], ['Avg', (l) => (l.rushYds / l.rushAtt).toFixed(1)], ['TD', (l) => l.rushTd]] },
  { title: 'Receiving', has: (l) => l.rec > 0, sort: (l) => l.recYds, cols: [['Rec', (l) => l.rec], ['Yds', (l) => l.recYds], ['TD', (l) => l.recTd]] },
  { title: 'Defense', has: (l) => l.tackles > 0 || l.sacks > 0 || l.ints > 0, sort: (l) => l.tackles, cols: [['Tkl', (l) => l.tackles], ['TFL', (l) => l.tfl], ['Sacks', (l) => l.sacks], ['Int', (l) => l.ints]] },
];

export function BoxTables({ lines }: { lines: Line[] }) {
  if (!lines.length) return <p className="sub">No player stats were reported for this game.</p>;
  return (<div style={{ display: 'grid', gap: 16 }}>{TABLES.map((t) => {
    const rows = lines.filter(t.has).sort((a, b) => t.sort(b) - t.sort(a));
    if (!rows.length) return null;
    return (<div key={t.title} className="scroll"><h3 style={{ margin: '4px 0' }}>{t.title}</h3><table>
      <thead><tr><th>Player</th>{t.cols.map(([h]) => <th key={h} className="r">{h}</th>)}</tr></thead>
      <tbody>{rows.map((l) => <tr key={l.id}><td><Link href={`/players/${l.player.id}`}><b>{playerName(l.player)}</b></Link><div className="sub">{l.player.jersey ? `#${l.player.jersey} · ` : ''}{l.player.position ?? ''}</div></td>{t.cols.map(([h, f]) => <td key={h} className="r">{f(l)}</td>)}</tr>)}</tbody>
    </table></div>);
  })}</div>);
}
