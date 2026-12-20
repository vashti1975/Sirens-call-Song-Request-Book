using System.Reflection;
namespace SongbookSync;
internal static class PerformanceTelemetry {
 const BindingFlags Instance=BindingFlags.Public|BindingFlags.NonPublic|BindingFlags.Instance;
 // Both DryWetMidi playback and the Alpha wrapper expose a generic duration.
 // Reflection keeps DryWetMidi out of this companion's dependencies.
 internal static double? DurationSeconds(object playback){
  try{
   var method=playback.GetType().GetMethods(Instance).FirstOrDefault(m=>m.Name=="GetDuration"&&m.IsGenericMethodDefinition&&m.GetGenericArguments().Length==1&&m.GetParameters().Length==0);
   var metric=method?.GetGenericArguments()[0].GetGenericParameterConstraints().Select(t=>t.Assembly.GetType("Melanchall.DryWetMidi.Interaction.MetricTimeSpan")).FirstOrDefault(t=>t!=null);
   if(method==null||metric==null)return null;
   var value=method.MakeGenericMethod(metric).Invoke(playback,null);
   if(value==null)return null;
   var micro=metric.GetProperty("TotalMicroseconds",Instance)?.GetValue(value);
   if(micro==null)return null;
   var seconds=Convert.ToDouble(micro)/1000000d;
   return double.IsFinite(seconds)&&seconds>0&&seconds<=86400?seconds:null;
  }catch{return null;}
 }
}
