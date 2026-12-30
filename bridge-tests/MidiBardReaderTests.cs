using SongbookSync;

internal static class MidiBardReaderTests {
 internal static void Run() {
  var first = new MidiBard.TestPlayback { Seconds = 12, Running = true };
  var plugin = new MidiBard.Plugin { CurrentBardPlayback = first };
  var commands = new MidiBard.LegacyAlphaCommandManager(plugin);
  Action<string,string> handler = commands.OnMainCommand;
  var snapshot = MidiBardReader.Read(handler)!;
  Require(ReferenceEquals(snapshot.Playback, first) && snapshot.Playing && snapshot.Seconds == 12,
   "Alpha must read the command owner's instance playback and position.");
  Require(PlaybackDetails.FileName(snapshot.Playback!) == "Alpha song.mid", "Alpha filename must reach song matching.");
  var tracker = new PlaybackTracker();
  var started = tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 0)!;
  Require(started.Action == "start" && started.File == "Alpha song.mid", "Alpha start must create a song event.");
  first.Running = false;
  snapshot = MidiBardReader.Read(handler)!;
  Require(!snapshot.Playing && tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 2000)?.Playing == false,
   "Alpha pause must clear the live song.");
  first.Running = true;
  snapshot = MidiBardReader.Read(handler)!;
  Require(tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 4000)?.EventId == started.EventId,
   "Alpha resume must keep its event and avoid another announcement.");
  var next = new MidiBard.TestPlayback { Running = true };
  plugin.CurrentBardPlayback = next;
  snapshot = MidiBardReader.Read(handler)!;
  Require(ReferenceEquals(snapshot.Playback, next), "Alpha must reread CurrentBardPlayback for every song.");
  Require(tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 6000)?.Action == "start",
   "The next Alpha song must start a new event.");
  plugin.CurrentBardPlayback = null;
  Require(MidiBardReader.Read(handler) is { Playback: null, Playing: false }, "Alpha with no file must be idle.");

  // Both layouts exist in this assembly: the active command owner must win,
  // even while a disabled standard MidiBard class is still loaded.
  MidiBard.MidiBard.CurrentPlayback = first;
  MidiBard.MidiBard.IsPlaying = true;
  Require(MidiBardReader.Read(handler)?.Playback == null, "A stale standard assembly must not mask Alpha.");
  Action<string,string> standard = MidiBard.LegacyCommands.OnCommand;
  snapshot = MidiBardReader.Read(standard)!;
  Require(ReferenceEquals(snapshot.Playback, first) && snapshot.Playing && snapshot.Seconds == 9,
   "Standard MidiBard static playback must stay compatible.");
  Require(MidiBardReader.Read(null) == null, "Disabled/unloaded MidiBard must not reuse old loaded assemblies.");
  var replacement = new MidiBard.LegacyAlphaCommandManager(new MidiBard.Plugin { CurrentBardPlayback = next });
  Require(ReferenceEquals(MidiBardReader.Read((Action<string,string>)replacement.OnMainCommand)?.Playback, next),
   "Reloading Alpha must use the new registered instance.");
  try { MidiBardReader.Read((Action<string,string>)Unrelated); throw new Exception("Unsupported command owner was accepted."); }
  catch (MissingMemberException) { }
  SessionLayout();
  PathlessPlayback();
  Console.WriteLine("Passed: Alpha instance discovery, filename/position, start/pause/resume/next song, idle state, standard compatibility, disabled copies and plugin reload.");
 }
 static void SessionLayout() {
  var first = new MidiBard.TestPlayback { Running = true, Seconds = 12 };
  var session = new MidiBard.Control.MidiControl.PlaybackSession { Current = first };
  var root = new MidiBard.PluginCommandManager(session);
  Action<string,string> handler = root.OnMainCommand;
  var snapshot = MidiBardReader.Read(handler)!;
  Require(ReferenceEquals(snapshot.Playback, first) && snapshot.Playing && snapshot.Seconds == 12,
   "Alpha 1.15.0.176 must follow the registered command group to PlaybackSession.Current.");
  var tracker = new PlaybackTracker();
  var start = tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 0)!;
  first.Running = false;
  snapshot = MidiBardReader.Read(handler)!;
  Require(tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 2000)?.Playing == false, "Session pause must clear Playing now.");
  first.Running = true;
  snapshot = MidiBardReader.Read(handler)!;
  Require(tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 4000)?.EventId == start.EventId, "Session resume must not repeat /say.");
  session.Current = new MidiBard.TestPlayback { Running = true };
  snapshot = MidiBardReader.Read(handler)!;
  Require(!ReferenceEquals(snapshot.Playback, first) && tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 6000)?.Action == "start", "Session song changes must create a fresh announcement.");
  session.Current = new MidiBard.TestPlayback { IsLoaded = false };
  Require(MidiBardReader.Read(handler) is { Playback: null, Playing: false }, "An empty session must stay idle even with a stale standard class loaded.");
  var reloaded = new MidiBard.PluginCommandManager(new MidiBard.Control.MidiControl.PlaybackSession { Current = first });
  Require(ReferenceEquals(MidiBardReader.Read((Action<string,string>)reloaded.OnMainCommand)?.Playback, first), "Alpha reload must follow the replacement command registry.");
  root.Subcommands.Commands.Clear();
  try { MidiBardReader.Read(handler); throw new Exception("Missing session silently used stale legacy playback."); }
  catch (MissingMemberException) { }
  Require(MidiBard.PlaybackCommands.Invocations == 0, "Discovery must never execute a playback command.");
  Console.WriteLine("Passed: Alpha 1.15.0.176 session discovery, start/pause/resume/next, unloaded playback, reload, fail-closed discovery and no command execution.");
 }
 static void PathlessPlayback() {
  var file = new MidiBard.TestPlayback { FilePath = null, FileName = "Online song.mid", Running = true, Seconds = 1 };
  var session = new MidiBard.Control.MidiControl.PlaybackSession { Current = file };
  var root = new MidiBard.PluginCommandManager(session);
  var snapshot = MidiBardReader.Read((Action<string,string>)root.OnMainCommand)!;
  var tracker = new PlaybackTracker();
  var start = tracker.Observe(snapshot.Playback, snapshot.Playing, snapshot.Seconds, 0)!;
  Require(start.Action == "start" && start.File == "Online song.mid", "Pathless Alpha playback must report its FileName.");
  Require(MidiBard.PlaybackCommands.Invocations == 0, "Pathless discovery must remain read-only.");
  file.FilePath = "C:\\Music\\Local song.mid";
  Require(PlaybackDetails.FileName(file) == "Local song.mid", "Local path must retain priority.");
  file.FilePath = null; file.FileName = " "; file.DisplayName = "Legacy title";
  Require(PlaybackDetails.FileName(file) == "Legacy title", "Legacy display-name fallback must remain available.");
  file.DisplayName = null;
  Require(PlaybackDetails.FileName(file) == "", "Unknown filenames must remain empty.");
 }
 static void Unrelated(string command, string args) { }
 static void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
}

namespace MidiBard {
 internal sealed class Plugin { internal TestPlayback? CurrentBardPlayback { get; set; } }
 internal sealed class LegacyAlphaCommandManager(Plugin plugin) {
  private Plugin Plugin { get; } = plugin;
  internal void OnMainCommand(string command, string args) { }
 }
 internal sealed class TestPlayback {
  public bool IsLoaded { get; set; } = true;
  internal string? FilePath { get; set; } = "C:\\Music\\Alpha song.mid";
  internal string? FileName { get; set; }
  internal string? DisplayName { get; set; }
  public bool IsRunning => Running;
  internal bool Running { get; set; }
  internal double Seconds { get; set; }
  public TimeSpan GetCurrentTimeSpan() => TimeSpan.FromSeconds(Seconds);
 }
 internal static class MidiBard {
  internal static object? CurrentPlayback { get; set; }
  internal static bool IsPlaying { get; set; }
  internal static TimeSpan? CurrentPlaybackTime => TimeSpan.FromSeconds(9);
 }
 internal static class LegacyCommands { internal static void OnCommand(string command, string args) { } }
 internal sealed class PluginCommandManager {
  public TestRegistry Subcommands { get; } = new();
  internal PluginCommandManager(Control.MidiControl.PlaybackSession session) {
   Subcommands.Commands.Add(new TestSubcommand(new PlaybackCommands(session).Observe));
  }
  internal void OnMainCommand(string command, string args) { throw new Exception("Root must not run."); }
 }
 internal sealed class TestRegistry { public List<TestSubcommand> Commands { get; } = new(); }
 internal sealed record TestSubcommand(Action<object> Handler);
 internal sealed class PlaybackCommands(Control.MidiControl.PlaybackSession session) {
  private readonly Control.MidiControl.PlaybackSession _session = session;
  internal static int Invocations;
  internal void Observe(object context) { Invocations++; _ = _session.Current; }
 }
}
namespace MidiBard.Control.MidiControl {
 internal sealed class PlaybackSession { public global::MidiBard.TestPlayback? Current { get; set; } }
}
