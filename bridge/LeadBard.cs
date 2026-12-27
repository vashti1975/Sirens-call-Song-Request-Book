namespace SongbookSync;
// Character name plus home-world ID (not the visited world) is a stable local
// selector across world visits. No character information is sent to the server.
internal static class LeadBard {
 internal static string Identity(string? name,uint homeWorld)=>string.IsNullOrWhiteSpace(name)||homeWorld==0?"":name.Trim()+"@"+homeWorld;
 // Login transitions or unavailable game-backed services must fail closed.
 internal static string TryIdentity(Func<string> read){try{return read()??"";}catch{return "";}}
 internal static bool Allows(string? bound,string? current)=>!string.IsNullOrEmpty(bound)&&!string.IsNullOrEmpty(current)&&string.Equals(bound,current,StringComparison.Ordinal);
}
