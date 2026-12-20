using SongbookSync;
namespace Melanchall.DryWetMidi.Interaction {
 internal interface ITimeSpan {}
 internal sealed class MetricTimeSpan : ITimeSpan { public long TotalMicroseconds {get;init;} }
}
internal static class PerformanceTelemetryTests {
 sealed class FakePlayback {
  public T GetDuration<T>() where T:Melanchall.DryWetMidi.Interaction.ITimeSpan => (T)(object)new Melanchall.DryWetMidi.Interaction.MetricTimeSpan{TotalMicroseconds=181250000};
 }
 internal static void Run(){
  if(PerformanceTelemetry.DurationSeconds(new FakePlayback())!=181.25)throw new Exception("Metric MIDI duration not interpreted correctly");
  if(PerformanceTelemetry.DurationSeconds(new object())!=null)throw new Exception("Unsupported playback must not break a heartbeat");
  Console.WriteLine("Passed: metric MIDI duration reflection, optional fallback.");
 }
}
