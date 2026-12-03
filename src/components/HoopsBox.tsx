import Link from 'next/link';
import { playerName } from '@/lib/names';

type Line = { id: string; points: number; rebounds: number; assists: number; steals: number; blocks: number; threes: number; player: { id: string; firstName: string; lastName: string; jersey: string | null; claimed: boolean; showFullName: boolean; displayFirstName?: string | null } };

/** Basketball box score entered by the team's coach. */
export function HoopsBox({ lines }: { lines: Line[] }) {
  const shown = lines.filter((l) => l.points || l.rebounds || l.assists || l.steals || l.blocks).sort((a, b) => b.points - a.points || b.rebounds - a.rebounds);
  if (!shown.length) return <p className="sub">No player stats were entered for this game.</p>;
  const t = (k: keyof Omit<Line, 'id' | 'player'>) => shown.reduce((s, l) => s + l[k], 0);
  return (
    <table><thead><tr><th>Player</th><th className="r">Pts</th><th className="r">3PM</th><th className="r">Reb</th><th className="r">Ast</th><th className="r">Stl</th><th className="r">Blk</th></tr></thead><tbody>
      {shown.map((l) => <tr key={l.id}><td><Link href={`/players/${l.player.id}`}>{l.player.jersey ? `#${l.player.jersey} ` : ''}{playerName(l.player)}</Link></td><td className="r"><b>{l.points || ''}</b></td><td className="r">{l.threes || ''}</td><td className="r">{l.rebounds || ''}</td><td className="r">{l.assists || ''}</td><td className="r">{l.steals || ''}</td><td className="r">{l.blocks || ''}</td></tr>)}
      <tr><td className="sub">Team</td><td className="r"><b>{t('points')}</b></td><td className="r">{t('threes')}</td><td className="r">{t('rebounds')}</td><td className="r">{t('assists')}</td><td className="r">{t('steals')}</td><td className="r">{t('blocks')}</td></tr>
    </tbody></table>
  );
}
