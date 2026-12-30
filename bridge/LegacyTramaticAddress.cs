namespace SongbookSync;
internal static class LegacyTramaticAddress {
 internal const string Current="https://tramatic.vercel.app/api/midibard";
 internal static string ForConnection(string endpoint){
  if(!Uri.TryCreate(endpoint,UriKind.Absolute,out var uri))return endpoint;
  if(uri.Scheme!=Uri.UriSchemeHttps||!uri.IsDefaultPort||uri.UserInfo.Length!=0||uri.Query.Length!=0||uri.Fragment.Length!=0)return endpoint;
  return uri.Host.Equals("tramatic-songbook.affectionategecko4.chatgpt.site",StringComparison.OrdinalIgnoreCase)
    && uri.AbsolutePath.TrimEnd('/')=="/api/midibard" ? Current:endpoint;
 }
}
