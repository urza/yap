using Yap.Models.Notifications;

namespace Yap.Models.Accounts;

/// <summary>
/// Represents a persistent user with GUID-based identification.
/// Users are authenticated via a secret token stored in localStorage.
/// </summary>
public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>
    /// Unique, URL-safe username (used in DM routes like /dm/{username}).
    /// Lowercase a-z, 0-9, underscore, period only.
    /// </summary>
    public string Username { get; set; } = "";

    /// <summary>
    /// Optional display name with relaxed rules.
    /// If null, Username is used for display.
    /// </summary>
    public string? DisplayName { get; set; }

    /// <summary>
    /// Secret token for localStorage authentication.
    /// Never exposed to other users.
    /// </summary>
    public string Token { get; set; } = "";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Last time the user was active (updated on disconnect).
    /// </summary>
    public DateTime? LastSeenAt { get; set; }

    /// <summary>
    /// Whether this user is the admin (first user or explicitly set).
    /// </summary>
    public bool IsAdmin { get; set; }

    /// <summary>
    /// The status the person chose in the status menu. It belongs to the account and survives a restart
    /// (PR-01, PR-02). PresenceService computes what others see from this and the live sessions.
    /// </summary>
    public UserStatus Status { get; set; } = UserStatus.Online;

    /// <summary>
    /// URL to the user's profile picture (stored in /uploads/profiles/).
    /// Null if no profile picture set.
    /// </summary>
    public string? ProfilePictureUrl { get; set; }

    /// <summary>
    /// User's bio/about text (max 150 characters).
    /// </summary>
    public string? Bio { get; set; }

    /// <summary>
    /// User's location (free text, e.g. "Prague, CZ" or "United States").
    /// </summary>
    public string? Country { get; set; }

    /// <summary>
    /// Client's IANA timezone (e.g. "Europe/Prague"). Updated on each connect.
    /// </summary>
    public string? TimeZone { get; set; }

    /// <summary>
    /// Client's browser locale (e.g. "cs-CZ"). Updated on each connect.
    /// </summary>
    public string? Locale { get; set; }

    /// <summary>
    /// Date/time format preset ID (e.g. "czech", "us", "european", "iso").
    /// </summary>
    public string? DateFormat { get; set; }

    /// <summary>
    /// Selected color theme ID (e.g. "ocean", "sunset"). Null = default Discord Dark.
    /// Themes are defined in wwwroot/themes.css and registered in ThemeRegistry.
    /// </summary>
    public string? Theme { get; set; }

    /// <summary>
    /// Root font size in px. Null = browser default (16px). Applied on the html element,
    /// so it scales every rem-based size in the app (nearly all text; px layout stays put).
    /// </summary>
    public int? FontSize { get; set; }

    /// <summary>
    /// Sanity bounds for FontSize. Values outside this range are ignored at render time —
    /// a rogue value like 3px would make the app (and the Settings page) unusable.
    /// </summary>
    public const int MinFontSize = 12;
    public const int MaxFontSize = 24;

    /// <summary>
    /// Optional passphrase for multi-device login.
    /// Stored as plaintext so the user can view/copy it in Settings.
    /// When set, the username can be claimed from any device by entering this passphrase.
    /// </summary>
    public string? Password { get; set; }

    /// <summary>
    /// Whether the user muted every notification on this server. Overrides both mode fields below.
    /// </summary>
    public bool NotifServerMuted { get; set; }

    /// <summary>
    /// When a timed server mute runs out (UTC). Null while <see cref="NotifServerMuted"/> is set
    /// means "until I turn it back on". An elapsed value reads as unmuted; the flag itself is
    /// cleared lazily, the next time the user opens the notification settings.
    /// </summary>
    public DateTime? NotifServerMuteUntil { get; set; }

    /// <summary>
    /// How DMs notify. Defaults to <see cref="NotificationMode.AllowAll"/>.
    /// </summary>
    public NotificationMode NotifDmMode { get; set; } = NotificationMode.AllowAll;

    /// <summary>
    /// How rooms notify. Defaults to <see cref="NotificationMode.MuteAll"/>, which reproduces the
    /// behaviour rooms had before per-channel mute existed: an unread dot and nothing louder.
    /// </summary>
    public NotificationMode NotifRoomMode { get; set; } = NotificationMode.MuteAll;

    /// <summary>
    /// In <see cref="NotificationMode.Individual"/> DM mode, the default for a DM partner the user
    /// has no override row for. Rooms have no equivalent: an unlisted room is always muted.
    /// </summary>
    public bool NotifNewDmsMuted { get; set; }

    /// <summary>
    /// Last time the user was seen running Yap as an installed PWA (display-mode: standalone).
    /// Null if we've never detected a standalone session. Updated on connect when the client
    /// reports it is running as an installed app.
    /// </summary>
    public DateTime? PwaInstalledAt { get; set; }

    /// <summary>
    /// Whether this user has opted out of smart login (IP-based auto-login).
    /// Default false = smart login allowed. When true, passphrase is always required.
    /// </summary>
    public bool SmartLoginOptOut { get; set; }

    /// <summary>
    /// JSON-serialized list of {Ip, LastSeenUtc} this user was recently seen from
    /// (newest first, max 5). Smart login accepts an exact match within a 14-day TTL,
    /// so "log in from a network you've used recently" survives server restarts and
    /// closed browsers instead of depending on a live connection.
    /// </summary>
    public string? KnownIps { get; set; }

    /// <summary>
    /// JSON-serialized list of the devices that connected for this account: the browser's device id and when the
    /// server first saw it. "Sign out all other devices" is refused to a device seen less than an hour ago (AU-20):
    /// a person who got in through smart login on a shared network must not be able to sign the owner out at once.
    /// Persisted, so a restart does not make every device new.
    /// </summary>
    public string? KnownDevices { get; set; }

    /// <summary>
    /// JSON-serialized emoji picker usage state ({q, s, r}: sequence number, decayed frequency scores,
    /// and recent uses) or a legacy List&lt;string&gt; auto-upgraded on read.
    /// </summary>
    public string? RecentEmojis { get; set; }

    /// <summary>
    /// JSON-serialized List&lt;Guid&gt; of recently used GIF entry IDs (most recent first, max 30).
    /// </summary>
    public string? RecentGifs { get; set; }

    /// <summary>
    /// Gets the name to display in the UI.
    /// Returns DisplayName if set, otherwise Username.
    /// </summary>
    public string EffectiveDisplayName => DisplayName ?? Username;

    private User() { } // EF Core constructor

    public User(string username, string token)
    {
        Username = username;
        Token = token;
    }
}
