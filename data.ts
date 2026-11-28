export type LeagueId = "nhl" | "mlb" | "nba" | "nfl" | "wnba" | "pwhl";
export const LEAGUES: { id: LeagueId; name: string; sport: string; slug: string; enabled: boolean }[] = [
  { id: "nhl", name: "NHL", sport: "hockey", slug: "nhl", enabled: true },
  { id: "mlb", name: "MLB", sport: "baseball", slug: "mlb", enabled: true },
  { id: "nba", name: "NBA", sport: "basketball", slug: "nba", enabled: true },
  { id: "nfl", name: "NFL", sport: "football", slug: "nfl", enabled: true },
  { id: "wnba", name: "WNBA", sport: "basketball", slug: "wnba", enabled: true },
  { id: "pwhl", name: "PWHL", sport: "hockey", slug: "pwhl", enabled: false }
];
export const ESPN_PATH: Partial<Record<LeagueId, string>> = {
  nhl: "hockey/nhl", mlb: "baseball/mlb", nba: "basketball/nba",
  nfl: "football/nfl", wnba: "basketball/wnba"
};
export const NEWS_FEEDS = [
  { league: "all", source: "Sportsnet", url: "https://www.sportsnet.ca/feed/" },
  { league: "all", source: "ESPN", url: "https://www.espn.com/espn/rss/news" },
  { league: "nhl", source: "ESPN NHL", url: "https://www.espn.com/espn/rss/nhl/news" },
  { league: "mlb", source: "ESPN MLB", url: "https://www.espn.com/espn/rss/mlb/news" },
  { league: "nba", source: "ESPN NBA", url: "https://www.espn.com/espn/rss/nba/news" },
  { league: "nfl", source: "ESPN NFL", url: "https://www.espn.com/espn/rss/nfl/news" },
  { league: "all", source: "CBC Sports", url: "https://www.cbc.ca/webfeed/rss/rss-sports" }
];