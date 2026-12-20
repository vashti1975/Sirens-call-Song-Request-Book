using Dalamud.Plugin.Services;
using Dalamud.Utility;
using FFXIVClientStructs.FFXIV.Client.Game;
using Lumina.Excel.Sheets;
namespace SongbookSync;
internal static class PerformanceLocation {
 // Called on the framework thread only while playing. No game state is changed.
 internal static unsafe string? Read(IObjectTable objects,IDataManager data,IClientState client){
  try{
   var player=objects.LocalPlayer;
   if(player==null||!client.IsLoggedIn)return null;
   var world=player.CurrentWorld.ValueNullable;
   if(world==null)return null;
   var displayId=(uint)world.Value.Unknown0;
   var dc=data.GetExcelSheet<WorldDCGroupType>().GetRowOrDefault(displayId!=0?displayId:world.Value.DataCenter.RowId)?.Name.ToString();
   var parts=new List<string>{dc??"",world.Value.Name.ToString()};
   var housing=HousingManager.Instance();
   var inside=housing!=null&&housing->IsInside();
   var territory=inside?HousingManager.GetOriginalHouseTerritoryTypeId():client.TerritoryType;
   if(!data.GetExcelSheet<TerritoryType>().TryGetRow(territory,out var row))return null;
   var zone=row.PlaceName.ValueNullable?.Name.ToString();
   if(string.IsNullOrWhiteSpace(zone))return null;
   parts.Add(zone);
   if(housing!=null&&housing->GetCurrentWard()>=0){
    parts.Add("Ward "+(housing->GetCurrentWard()+1));
    var plot=housing->GetCurrentPlot();var room=housing->GetCurrentRoom();
    if(plot>=0){parts.Add("Plot "+(plot+1));if(room>0)parts.Add("Room "+room);}
    else if(plot is -128 or -127){if(plot==-127)parts.Add("Subdivision");parts.Add(room>0?"Apartment "+room:"Apartments");}
   }else if(!inside){
    var coords=MapUtil.GetMapCoordinates(player);
    if(float.IsFinite(coords.X)&&float.IsFinite(coords.Y))parts.Add(FormattableString.Invariant($"X {coords.X:0.0}, Y {coords.Y:0.0}"));
   }
   var result=string.Join(", ",parts.Where(p=>!string.IsNullOrWhiteSpace(p)));
   return result.Length<=120?result:null;
  }catch{return null;}
 }
}
