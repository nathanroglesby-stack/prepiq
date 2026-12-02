import Link from 'next/link';
import { playerName } from '@/lib/names';

type Line = { id: string; goals: number; assists: number; saves: number; player: { id: string; firstName: string; lastName: string; jersey: string | null; claimed: boolean; showFullName: boolean; displayFirstName?: string | null } };

/** Soccer box score entered by the team's coach: goals, assists, saves. */
export function SoccerBox({ lines }: { lines: Line[] }) {
  const shown = lines.filter((l) => l.goals || l.assists || l.saves).sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.saves - a.saves);
  if (!shown.length) return <p className="sub">No player stats were entered for this match.</p>;
  return (
    <table><thead><tr><th>Player</th><th className="r">G</th><th className="r">A</th><th className="r">Saves</th></tr></thead><tbody>
      {shown.map((l) => <tr key={l.id}><td><Link href={`/players/${l.player.id}`}>{l.player.jersey ? `#${l.player.jersey} ` : ''}{playerName(l.player)}</Link></td><td className="r">{l.goals || ''}</td><td className="r">{l.assists || ''}</td><td className="r">{l.saves || ''}</td></tr>)}
    </tbody></table>
  );
}
