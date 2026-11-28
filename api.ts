const API = import.meta.env.VITE_API_URL ?? "";
export async function api<T>(path: string): Promise<T> {
  const response = await fetch(`${API}/api${path}`);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}
export type Game = { id:string; league:string; date:string; status:string; state:string; clock?:string; period?:number; venue?:string; away:any; home:any };
export type Team = { id:string; league:string; name:string; short_name:string; abbreviation:string; location:string; logo?:string; color?:string };
export type NewsItem = { id:string; title:string; link:string; publishedAt:string|null; summary:string; source:string; league:string };
export const LEAGUES = [
  { id:"nhl", name:"NHL", active:true }, { id:"nba", name:"NBA", active:true },
  { id:"mlb", name:"MLB", active:true }, { id:"nfl", name:"NFL", active:true },
  { id:"wnba", name:"WNBA", active:true }, { id:"pwhl", name:"PWHL", active:false }
];