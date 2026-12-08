namespace SongbookSync;
// Read-only keepalive; independent of playback/session identity.
internal sealed class ConnectionHeartbeat {
 long next;
 internal bool Due(long now){if(now<next)return false;next=now+10000;return true;}
 internal void Contact(long now){next=now+10000;}
}
