/* Kickoff weather from Open-Meteo (free, no key). Looks up the home team's city in Florida,
   then the hourly forecast for the kickoff hour. Only for games in the next 7 days. */
export type Kickoff = { tempF: number; rainPct: number | null; windMph: number; sky: string; icon: string };

const SKY: [number[], string, string][] = [
  [[0], 'Clear', '☀️'], [[1, 2], 'Partly cloudy', '⛅'], [[3], 'Cloudy', '☁️'], [[45, 48], 'Fog', '🌫️'],
  [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], 'Rain', '🌧️'], [[95, 96, 99], 'Thunderstorms', '⛈️'],
];

async function cityLatLon(city: string): Promise<[number, number] | null> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=10&language=en&format=json&countryCode=US`, { next: { revalidate: 86400 * 30 } });
  if (!r.ok) return null;
  const j = await r.json();
  const hit = (j.results ?? []).find((x: any) => x.admin1 === 'Florida');
  return hit ? [hit.latitude, hit.longitude] : null;
}

export async function kickoffWeather(city: string | null | undefined, when: Date): Promise<Kickoff | null> {
  try {
    if (!city || when.getTime() < Date.now() - 3 * 3600_000 || when.getTime() > Date.now() + 7 * 86400_000) return null;
    const ll = await cityLatLon(city);
    if (!ll) return null;
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${ll[0]}&longitude=${ll[1]}&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=GMT&forecast_days=8`, { next: { revalidate: 3600 } });
    if (!r.ok) return null;
    const h = (await r.json()).hourly;
    const key = new Date(Math.round(when.getTime() / 3600_000) * 3600_000).toISOString().slice(0, 13) + ':00';
    const i = (h?.time ?? []).indexOf(key);
    if (i < 0) return null;
    const code = h.weather_code[i];
    const sky = SKY.find(([c]) => c.includes(code)) ?? [[], 'Clear', '🌙'];
    return { tempF: Math.round(h.temperature_2m[i]), rainPct: h.precipitation_probability?.[i] ?? null, windMph: Math.round(h.wind_speed_10m[i]), sky: sky[1], icon: sky[2] };
  } catch { return null; }
}
