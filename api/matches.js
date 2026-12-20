const BASE = "https://api.football-data.org/v4";

module.exports = async (req, res) => {
  const key = process.env.FOOTBALL_DATA_KEY;
  if (!key) return res.status(500).json({ error: "Falta la variable FOOTBALL_DATA_KEY" });
  const H = { "X-Auth-Token": key };
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  try {
    const r = await fetch(`${BASE}/matches?dateFrom=${day(0)}&dateTo=${day(3)}`, { headers: H });
    if (!r.ok) throw new Error("Partidos: error " + r.status);
    const { matches } = await r.json();
    const up = matches.filter(m => ["TIMED", "SCHEDULED"].includes(m.status));
    const codes = [...new Set(up.map(m => m.competition.code))].slice(0, 9);
    const st = {};
    for (const c of codes) {
      const s = await fetch(`${BASE}/competitions/${c}/standings`, { headers: H });
      if (!s.ok) continue;
      const j = await s.json();
      const rows = (j.standings || []).filter(x => x.type === "TOTAL").flatMap(x => x.table);
      const pj = rows.reduce((a, t) => a + t.playedGames, 0);
      const gf = rows.reduce((a, t) => a + t.goalsFor, 0);
      if (!pj) continue;
      st[c] = { avg: gf / pj, t: Object.fromEntries(rows.map(t => [t.team.id, [t.playedGames, t.goalsFor, t.goalsAgainst]])) };
    }
    const out = up.filter(m => st[m.competition.code]).map(m => {
      const s = st[m.competition.code];
      return { id: m.id, comp: m.competition.name, date: m.utcDate, home: m.homeTeam.shortName || m.homeTeam.name,
        away: m.awayTeam.shortName || m.awayTeam.name, hs: s.t[m.homeTeam.id] || null, as: s.t[m.awayTeam.id] || null, avg: s.avg };
    });
    res.setHeader("Cache-Control", "s-maxage=21600, stale-while-revalidate=86400");
    res.status(200).json({ updated: new Date().toISOString(), matches: out });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};
