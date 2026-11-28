import express from "express";
import cors from "cors";
import cron from "node-cron";
import Parser from "rss-parser";
import { LEAGUES, ESPN_PATH, NEWS_FEEDS, type LeagueId } from "./data.js";

const app = express();
const parser = new Parser({ timeout: 12000 });
app.use(cors());
app.use(express.json());

type Cache = { updatedAt: string | null; scores: Record<string, any[]>; teams: Record<string, any[]>; standings: Record<string, any[]>; news: any[]; videos: any[] };
const cache: Cache = { updatedAt: null, scores: {}, teams: {}, standings: {}, news: [], videos: [] };
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
const headers = { "User-Agent": "ApexSportsHub/1.0 (sports information dashboard)" };

async function getJson(url: string) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Upstream returned ${res.status}`);
  return res.json();
}
function cleanEvent(e: any, league: string) {
  const c = e.competitions?.[0];
  const competitors = c?.competitors ?? [];
  const away = competitors.find((x: any) => x.homeAway === "away") ?? competitors[0];
  const home = competitors.find((x: any) => x.homeAway === "home") ?? competitors[1];
  return {
    id: e.id, league, name: e.name, date: e.date, status: e.status?.type?.description ?? "Scheduled",
    state: e.status?.type?.state ?? "pre", clock: e.status?.displayClock, period: e.status?.period,
    venue: c?.venue?.fullName, broadcast: c?.broadcasts?.[0]?.names?.join(", "),
    away: away ? { id: away.team?.id, name: away.team?.displayName, abbreviation: away.team?.abbreviation, logo: away.team?.logo, score: away.score, winner: away.winner } : null,
    home: home ? { id: home.team?.id, name: home.team?.displayName, abbreviation: home.team?.abbreviation, logo: home.team?.logo, score: home.score, winner: home.winner } : null
  };
}
async function refreshScoresAndTeams() {
  for (const league of LEAGUES.filter(l => ESPN_PATH[l.id])) {
    const path = ESPN_PATH[league.id]!;
    try {
      const [scoreboard, teamsData] = await Promise.all([
        getJson(`${ESPN}/${path}/scoreboard`),
        getJson(`${ESPN}/${path}/teams`)
      ]);
      cache.scores[league.id] = (scoreboard.events ?? []).map((e: any) => cleanEvent(e, league.id));
      cache.teams[league.id] = (teamsData.sports?.[0]?.leagues?.[0]?.teams ?? []).map((item: any) => {
        const t = item.team ?? item;
        return { id: t.id, league: league.id, name: t.displayName, short_name: t.shortDisplayName, abbreviation: t.abbreviation, location: t.location, logo: t.logos?.[0]?.href ?? t.logo, color: t.color ? `#${t.color}` : null };
      });
      try {
        const standings = await getJson(`${ESPN}/${path}/scoreboard?limit=1`);
        cache.standings[league.id] = standings.standings?.entries ?? [];
      } catch { /* standings endpoint is fetched lazily below */ }
    } catch (err) {
      console.error(`Refresh failed for ${league.id}:`, err);
    }
  }
}
async function refreshNews() {
  const all: any[] = [];
  for (const feed of NEWS_FEEDS) {
    try {
      const parsed = await parser.parseURL(feed.url);
      for (const item of parsed.items ?? []) all.push({
        id: `${feed.source}-${item.guid ?? item.link ?? item.title}`,
        title: item.title, link: item.link, publishedAt: item.isoDate ?? item.pubDate ?? null,
        summary: (item.contentSnippet ?? item.content ?? "").replace(/<[^>]*>/g, "").slice(0, 320),
        source: feed.source, league: feed.league
      });
    } catch (err) { console.warn(`News feed unavailable: ${feed.source}`, err); }
  }
  cache.news = all.sort((a,b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? "")).slice(0, 150);
}
async function refreshVideos() {
  const ids = (process.env.YOUTUBE_CHANNEL_IDS ?? "").split(",").map(s => s.trim()).filter(Boolean);
  const items: any[] = [];
  for (const id of ids) {
    try {
      const feed = await parser.parseURL(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(id)}`);
      for (const v of feed.items ?? []) items.push({ title: v.title, link: v.link, publishedAt: v.isoDate ?? v.pubDate, source: feed.title, videoId: (v as any).id?.split(":").pop() });
    } catch (err) { console.warn("YouTube feed unavailable", err); }
  }
  cache.videos = items.sort((a,b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? "")).slice(0, 60);
}
async function refreshAll() {
  await Promise.all([refreshScoresAndTeams(), refreshNews(), refreshVideos()]);
  cache.updatedAt = new Date().toISOString();
  console.log("Apex data refreshed:", cache.updatedAt);
}
app.get("/api/health", (_req,res) => res.json({ ok: true, updatedAt: cache.updatedAt }));
app.get("/api/leagues", (_req,res) => res.json(LEAGUES));
app.get("/api/scores", (req,res) => {
  const league = String(req.query.league ?? "all");
  res.json(league === "all" ? Object.values(cache.scores).flat().sort((a,b) => Date.parse(a.date)-Date.parse(b.date)) : cache.scores[league] ?? []);
});
app.get("/api/teams", (req,res) => res.json(cache.teams[String(req.query.league ?? "nhl")] ?? []));
app.get("/api/team/:league/:id", async (req,res) => {
  const { league, id } = req.params;
  const path = ESPN_PATH[league as LeagueId];
  if (!path) return res.status(404).json({ error: "Team data provider is not configured for this league." });
  try {
    const [team, roster] = await Promise.all([
      getJson(`${ESPN}/${path}/teams/${id}`),
      getJson(`${ESPN}/${path}/teams/${id}/roster`)
    ]);
    res.json({ team: team.team ?? team, athletes: roster.athletes ?? [], note: "Roster availability depends on ESPN's public feed." });
  } catch { res.status(502).json({ error: "Team details are temporarily unavailable." }); }
});
app.get("/api/news", (req,res) => {
  const league = String(req.query.league ?? "all");
  res.json(league === "all" ? cache.news : cache.news.filter(n => n.league === "all" || n.league === league));
});
app.get("/api/videos", (_req,res) => res.json(cache.videos));
app.get("/api/standings/:league", async (req,res) => {
  const path = ESPN_PATH[req.params.league as LeagueId];
  if (!path) return res.status(404).json({ error: "Standings provider not configured." });
  try {
    const data = await getJson(`${ESPN}/${path}/scoreboard`);
    res.json(data.standings?.entries ?? []);
  } catch { res.status(502).json({ error: "Standings temporarily unavailable." }); }
});
app.get("/api/meta", (_req,res) => res.json({ updatedAt: cache.updatedAt, refreshInterval: "Hourly", providers: ["ESPN public feeds (unofficial)", "Sportsnet RSS", "ESPN RSS", "CBC RSS", "YouTube channel RSS (configure channel IDs)"] }));

const port = Number(process.env.PORT ?? 4000);
app.listen(port, async () => {
  console.log(`Apex API listening on ${port}`);
  await refreshAll();
  cron.schedule(process.env.REFRESH_CRON ?? "5 * * * *", refreshAll);
});