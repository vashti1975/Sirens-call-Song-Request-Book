using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Dalamud.Plugin;
using Dalamud.Plugin.Services;
using Dalamud.Game.Command;
using FFXIVClientStructs.FFXIV.Client.UI;
using FFXIVClientStructs.FFXIV.Client.System.String;

namespace SongbookSync;
public sealed class Plugin : IDalamudPlugin {
#if TRAMATIC_COMPANION
 const string CommandName="/tramaticsync";
 const string DisplayName="Siren's call Song Request Book";
 string Endpoint="https://tramatic-songbook.affectionategecko4.chatgpt.site/api/midibard";
#else
 const string CommandName="/songbooksync";
 const string DisplayName="Siren's call Song Request Book";
 string Endpoint="";
#endif
 readonly IDalamudPluginInterface pi;
 readonly IFramework framework;
 readonly ICommandManager commands;
 readonly IChatGui chat;
 readonly IClientState client;
 readonly IObjectTable objects;
 readonly IDataManager dataManager;
 volatile bool shareLocation;
 DateTime nextLocationPoll=DateTime.MinValue;
 volatile bool locationBusy;
 readonly HttpClient http=new(){Timeout=TimeSpan.FromSeconds(10)};
 readonly CancellationTokenSource stop=new();
 readonly PlaybackTracker tracker=new();
 readonly ConnectionHeartbeat heartbeat=new();
 readonly HashSet<string> announced=new();
 readonly string configPath;
#if !TRAMATIC_COMPANION
 string leadCharacter="";
 bool wasLead;
#endif
 string remoteEventId="";
 string token="",status="Not paired. Use the connection command from your songbook.",eventShowId="";
 bool announcements=true;
 string playbackSource="Not detected";
 DateTime nextPoll=DateTime.MinValue;
 volatile bool busy;
 public Plugin(IDalamudPluginInterface pi,IFramework framework,ICommandManager commands,IChatGui chat,IClientState client,IObjectTable objects,IDataManager dataManager) {
  this.pi=pi;this.framework=framework;this.commands=commands;this.chat=chat;this.client=client;this.objects=objects;this.dataManager=dataManager;
  configPath=Path.Combine(pi.GetPluginConfigDirectory(),"connection.json");
  try{var config=JsonSerializer.Deserialize<Dictionary<string,string>>(File.ReadAllText(configPath));token=config?.GetValueOrDefault("token")??"";Endpoint=config?.GetValueOrDefault("endpoint")??Endpoint;announcements=config?.GetValueOrDefault("announcements")!="false";
#if !TRAMATIC_COMPANION
  leadCharacter=config?.GetValueOrDefault("leadCharacter")??"";
#endif
  }catch{}
#if TRAMATIC_COMPANION
  Baseline();
#else
  // Dalamud may construct the plugin before game-backed services are ready.
  // Defer lead identification and playback baseline until the framework update.
  wasLead=false;
#endif
  commands.AddHandler(CommandName,new CommandInfo(Command){HelpMessage="Pair with "+CommandName+" HTTPS_URL TOKEN; status; disconnect; announcements on|off"});
  framework.Update+=Update;
 }
 void Save(){
  Directory.CreateDirectory(Path.GetDirectoryName(configPath)!);
  var config=new Dictionary<string,string>{{"token",token},{"endpoint",Endpoint},{"announcements",announcements?"true":"false"}};
#if !TRAMATIC_COMPANION
  config["leadCharacter"]=leadCharacter;
  var temp=configPath+"."+Guid.NewGuid().ToString("N")+".tmp";
  try{File.WriteAllText(temp,JsonSerializer.Serialize(config));File.Move(temp,configPath,true);}finally{File.Delete(temp);}
#else
  File.WriteAllText(configPath,JsonSerializer.Serialize(config));
#endif
 }
#if !TRAMATIC_COMPANION
 string CurrentCharacter()=>LeadBard.TryIdentity(()=>{
  if(!client.IsLoggedIn)return "";
  var player=objects.LocalPlayer;
  return player!=null?LeadBard.Identity(player.Name.TextValue,player.HomeWorld.RowId):"";
 });
 // Dalamud configuration can be shared across clients. Explicit pairing is the only
 // action that selects a lead. A missing/unreadable binding never elects the first alt.
 bool IsLead(){
  if(string.IsNullOrEmpty(leadCharacter)||string.IsNullOrEmpty(token)||string.IsNullOrEmpty(Endpoint))return false;
  if(!LeadBard.Allows(leadCharacter,CurrentCharacter()))return false;
  try{
   var config=JsonSerializer.Deserialize<Dictionary<string,string>>(File.ReadAllText(configPath));
   return config!=null&&config.GetValueOrDefault("leadCharacter")==leadCharacter&&config.GetValueOrDefault("token")==token;
  }catch{return false;}
 }
 string LeadStatus()=>leadCharacter.Length==0?"Lead bard not selected. Paste your owner pairing command on the intended lead bard.":"Standby on this character. Only the paired lead bard reports or announces songs.";
#endif
 MidiBardSnapshot? Playback(){
  commands.Commands.TryGetValue("/midibard",out var command);
  if(command==null)commands.Commands.TryGetValue("/mbard",out command);
  var snapshot=MidiBardReader.Read(command?.Handler);
  playbackSource=snapshot?.Source??"Not detected. Enable MidiBard 2 or MidiBard 2 Alpha.";
  return snapshot;
 }
 void Baseline(){try{var snapshot=Playback();tracker.Baseline(snapshot?.Playing==true?snapshot.Playback:null,snapshot?.Seconds);}catch{playbackSource="Playback interface could not be read.";tracker.Baseline(null);}}
 void Command(string command,string args){
  args=args.Trim();
  if(args=="status"||args==""){
#if !TRAMATIC_COMPANION
   if(!IsLead()){chat.Print("["+DisplayName+" v"+typeof(Plugin).Assembly.GetName().Version?.ToString(3)+"] "+LeadStatus());return;}
#endif
   try{Playback();}catch{playbackSource="Playback interface could not be read.";}chat.Print("["+DisplayName+" v"+typeof(Plugin).Assembly.GetName().Version?.ToString(3)+"] "+status+" Say announcements: "+(announcements?"on":"off")+" Playback source: "+playbackSource);return;}
#if !TRAMATIC_COMPANION
  if((args=="announcements on"||args=="announcements off"||args=="disconnect")&&!IsLead()){chat.Print("["+DisplayName+"] "+LeadStatus());return;}
#endif
  if(args=="announcements on"||args=="announcements off"){announcements=args.EndsWith(" on");Save();chat.Print("["+DisplayName+"] Say announcements "+(announcements?"on.":"off."));return;}
  if(args=="disconnect"){shareLocation=false;token="";File.Delete(configPath);
#if !TRAMATIC_COMPANION
  leadCharacter="";wasLead=false;
#endif
  Baseline();status="Disconnected.";chat.Print("["+DisplayName+"] "+status);return;}
#if TRAMATIC_COMPANION
  if(args.Length==64&&args.All(Uri.IsHexDigit))args=new Uri(Endpoint).GetLeftPart(UriPartial.Authority)+" "+args;
#endif
  var pair=args.Split(' ',StringSplitOptions.RemoveEmptyEntries);
  if(pair.Length!=2||!Uri.TryCreate(pair[0],UriKind.Absolute,out var target)||target.Scheme!="https"||!string.IsNullOrEmpty(target.UserInfo)||pair[1].Length!=64||!pair[1].All(Uri.IsHexDigit)){chat.Print("["+DisplayName+"] Copy the full connection command from your owner songbook.");return;}
#if !TRAMATIC_COMPANION
  var character=CurrentCharacter();
  if(character.Length==0){chat.Print("["+DisplayName+"] Log in on your intended lead bard before pairing.");return;}
  if(busy||locationBusy){chat.Print("["+DisplayName+"] A connection check is in progress. Try the pairing command again in a moment.");return;}
  leadCharacter=character;
#endif
  Endpoint=new Uri(target.GetLeftPart(UriPartial.Authority)+"/api/midibard").AbsoluteUri;shareLocation=false;token=pair[1];Save();Baseline();
#if !TRAMATIC_COMPANION
  wasLead=true;
#endif
  status="Paired locally. Checking songbook connection…";chat.Print("["+DisplayName+"] "+status);_=Send(null);
 }
 record GameLocation(string Character,string Text);
 GameLocation? ReadLocation(){
  var character=objects.LocalPlayer?.Name.TextValue;
  if(!client.IsLoggedIn||string.IsNullOrWhiteSpace(character))return null;
  var text=PerformanceLocation.Read(objects,dataManager,client);
  return string.IsNullOrWhiteSpace(text)?null:new(character,text);
 }
 void PollLocation(){
  if(locationBusy||token.Length==0||Endpoint.Length==0||DateTime.UtcNow<nextLocationPoll)return;
  nextLocationPoll=DateTime.UtcNow.AddSeconds(10);
  GameLocation? location;try{location=ReadLocation();}catch{location=null;}
  _=SendLocation(location);
 }
 async Task SendLocation(GameLocation? location){
  locationBusy=true;
  try{
   using var req=new HttpRequestMessage(HttpMethod.Post,Endpoint.TrimEnd('/')+"/location"){Content=JsonContent.Create(new{location})};
   req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
   using var response=await http.SendAsync(req,stop.Token);
  }catch{}finally{locationBusy=false;}
 }
 void Update(IFramework f){
#if TRAMATIC_COMPANION
  PollLocation();
#endif
  if(DateTime.UtcNow<nextPoll||busy||token.Length==0||Endpoint.Length==0)return;
  nextPoll=DateTime.UtcNow.AddSeconds(2);
#if !TRAMATIC_COMPANION
  if(!IsLead()){wasLead=false;status=LeadStatus();return;}
  if(!wasLead){Baseline();wasLead=true;}
  PollLocation();
#endif
  try{
   var snapshot=Playback();
   var update=tracker.Observe(snapshot?.Playback,snapshot?.Playing==true,snapshot?.Seconds,DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
   if(snapshot==null&&update==null)status="Waiting for MidiBard 2. Enable MidiBard 2 or MidiBard 2 Alpha.";
   if(update!=null){if(update.Playing&&remoteEventId!=update.EventId)update=update with{Action="start"};_=Send(update,position:snapshot?.Seconds,duration:update.Playing?PerformanceTelemetry.DurationSeconds(update.Playback):null,location:update.Playing&&shareLocation?PerformanceLocation.Read(objects,dataManager,client):null);}
   else if(heartbeat.Due(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()))_=Send(null,true);
  }catch{status="Unable to read MidiBard 2 playback. Use "+CommandName+" status after reloading both plugins.";}
 }
 async Task Send(PlaybackUpdate? update,bool keepalive=false,double? position=null,double? duration=null,string? location=null){
  busy=true;var activeToken=token;
  try{
   if(update==null||update.Action=="start"){
    using var get=new HttpRequestMessage(HttpMethod.Get,Endpoint);get.Headers.Authorization=new AuthenticationHeaderValue("Bearer",activeToken);
    using var response=await http.SendAsync(get,stop.Token);
    if(!response.IsSuccessStatusCode){status=response.StatusCode==System.Net.HttpStatusCode.Unauthorized?"The saved key was not accepted. Check the connection in your songbook.":"Songbook unavailable. Your key is kept; use Refresh connection and try the next song.";return;}
    using var data=JsonDocument.Parse(await response.Content.ReadAsStringAsync(stop.Token));
    heartbeat.Contact(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    shareLocation=data.RootElement.TryGetProperty("shareLocation",out var sharing)&&sharing.ValueKind==JsonValueKind.True;
    if(update==null){if(!keepalive)status="Connected. Waiting for the next song to start.";return;}
    eventShowId=data.RootElement.GetProperty("showId").GetString()??"";
   }
#if !TRAMATIC_COMPANION
   if(!await framework.RunOnFrameworkThread(()=>!stop.IsCancellationRequested&&token==activeToken&&IsLead()))return;
#endif
   using var request=new HttpRequestMessage(HttpMethod.Post,Endpoint){Content=JsonContent.Create(new{action=update.Action,file=update.File,eventId=update.EventId,showId=eventShowId,playing=update.Playing,positionSeconds=position,durationSeconds=duration,location=shareLocation?location:null,startedAt=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()})};
   request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",activeToken);
   using var posted=await http.SendAsync(request,stop.Token);
   if(!posted.IsSuccessStatusCode){status="Song update failed or show changed. Start the next song, or check your connection.";return;}
   heartbeat.Contact(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
   using var result=JsonDocument.Parse(await posted.Content.ReadAsStringAsync(stop.Token));
   if(token==activeToken){remoteEventId=update.EventId;shareLocation=result.RootElement.TryGetProperty("shareLocation",out var sharing)&&sharing.ValueKind==JsonValueKind.True;}
   var matched=result.RootElement.GetProperty("matched").GetBoolean();
   status=update.Playing?(matched?"Playing now: "+update.File:"Song needs matching. Open MidiBard Sync in your songbook."):"Playback paused or stopped.";
   if(update.Playing&&result.RootElement.TryGetProperty("announcement",out var message)&&message.ValueKind==JsonValueKind.String){
    var text=message.GetString();if(!string.IsNullOrWhiteSpace(text))await framework.RunOnFrameworkThread(()=>{
#if !TRAMATIC_COMPANION
     if(!IsLead())return;
#endif
     var current=Playback();
     if(stop.IsCancellationRequested||token!=activeToken||!announcements||!client.IsLoggedIn||announced.Contains(update.EventId)||current?.Playing!=true||!ReferenceEquals(current.Playback,update.Playback))return;
     if(Say(text))announced.Add(update.EventId);
    });
   }
  }catch(OperationCanceledException){if(!stop.IsCancellationRequested)status="Connection timed out. Check your internet connection.";}
   catch{status="Could not update the songbook or say announcement. Use "+CommandName+" status.";}
   finally{busy=false;}
 }
 static unsafe bool Say(string text){
  var ui=UIModule.Instance();if(ui==null)return false;
  using var message=new Utf8String(SayText.Command(text));ui->ProcessChatBoxEntry(&message);return true;
 }
 public void Dispose(){framework.Update-=Update;commands.RemoveHandler(CommandName);stop.Cancel();http.Dispose();}
}
