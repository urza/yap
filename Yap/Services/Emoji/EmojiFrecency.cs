using System.Text.Json;
using System.Text.Json.Serialization;

namespace Yap.Services.Emoji;

/// <summary>
/// Per-account blended emoji picker state (PK-07): keeps decayed frequency scores and recent picks in memory,
/// builds the 40-slot grid (32 top-weighted staples + 8 newest picks not already in those 32), and serializes
/// into a compact JSON shape ({k, s, r}) that stores each emoji string once to fit within Users.FrequentEmojis.
/// </summary>
public sealed class EmojiFrecency
{
    public const int MaxDisplay = 40;        // 5 full rows of 8 on desktop
    public const int MaxFrequent = 32;       // rows 1 to 4: top decayed-frequency staples
    public const int MaxRecentTail = 8;      // row 5: newest picks not already in top 32
    private const int MaxRecentHistory = 40; // worst-case depth so all 8 tail slots fill even if top 32 are newest
    private const int MaxTrackedScores = 64;
    private const int MaxBatch = 100;
    private const int MaxJsonLength = 2048;  // matches ChatDbContext.OnModelCreating HasMaxLength(2048)

    // 0.99 gives a steady-state weight budget of 100 (~69-use half-life), keeping 32 active staples
    // above 1.0 so a single-use discovery lands in the 8-slot recent tail first before graduating.
    private const double Decay = 0.99;
    private const double ScoreEpsilon = 0.05;

    // Each emoji string is stored once in Keys (ranked order); Recent holds indices into Keys.
    // Deduplicating strings keeps 64 Unicode emojis + 40 recent indices well below 2048 chars
    // even with System.Text.Json's default \uXXXX escaping of astral code points.
    private sealed record StoredState(
        [property: JsonPropertyName("k")] List<string> Keys,
        [property: JsonPropertyName("s")] List<double> Scores,
        [property: JsonPropertyName("r")] List<int> Recent);

    private readonly Lock _sync = new();
    private readonly Dictionary<string, double> _scores = new(StringComparer.Ordinal);
    private readonly List<string> _recentUses = [];
    private IReadOnlyList<string> _grid = [];

    /// <summary>Latest 40-slot blended picker grid (lock-free read).</summary>
    public IReadOnlyList<string> Grid => Volatile.Read(ref _grid);

    /// <summary>
    /// Hydrates from Users.FrequentEmojis, auto-upgrading legacy List&lt;string&gt; arrays in memory
    /// by replaying them oldest-to-newest so existing users keep their exact day-one order.
    /// </summary>
    public static EmojiFrecency Parse(string? json)
    {
        var state = new EmojiFrecency();
        if (string.IsNullOrWhiteSpace(json)) return state;

        var span = json.AsSpan().TrimStart();
        if (span.StartsWith("["))
        {
            try
            {
                var legacy = JsonSerializer.Deserialize<List<string>>(json);
                if (legacy is null || legacy.Count == 0) return state;
                var valid = new List<string>();
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (var item in legacy)
                {
                    if (!string.IsNullOrEmpty(item) && item.Length <= 64 && seen.Add(item))
                    {
                        valid.Add(item);
                        if (valid.Count == MaxRecentHistory) break;
                    }
                }
                for (var i = valid.Count - 1; i >= 0; i--)
                    state.ApplySingleUse(valid[i]);
                state.RoundScores();
                state._grid = state.BuildGrid();
            }
            catch
            {
                // Corrupt legacy value falls back to an empty grid.
            }
            return state;
        }

        try
        {
            var stored = JsonSerializer.Deserialize<StoredState>(json);
            if (stored?.Keys is null || stored.Scores is null) return state;

            var count = Math.Min(stored.Keys.Count, stored.Scores.Count);
            for (var i = 0; i < count && state._scores.Count < MaxTrackedScores; i++)
            {
                var key = stored.Keys[i];
                var value = stored.Scores[i];
                if (!string.IsNullOrEmpty(key) && key.Length <= 64 && double.IsFinite(value) && value >= ScoreEpsilon)
                    state._scores[key] = Math.Round(value, 4);
            }

            if (stored.Recent is not null)
            {
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (var idx in stored.Recent)
                {
                    if ((uint)idx >= (uint)stored.Keys.Count) continue;
                    var item = stored.Keys[idx];
                    if (state._scores.ContainsKey(item) && seen.Add(item))
                    {
                        state._recentUses.Add(item);
                        if (state._recentUses.Count == MaxRecentHistory) break;
                    }
                }
            }

            state._grid = state.BuildGrid();
        }
        catch
        {
            return new EmojiFrecency();
        }

        return state;
    }

    /// <summary>
    /// Applies emoji uses in chronological order, invokes <paramref name="onSerialized"/> inside the lock so the
    /// persisted string cannot be overwritten out of order, and reports whether the visible grid changed.
    /// </summary>
    public (bool Applied, bool GridChanged) RecordUses(IReadOnlyList<string> emojis, Action<string> onSerialized)
    {
        lock (_sync)
        {
            var anyValid = false;
            foreach (var emoji in emojis.TakeLast(MaxBatch))   // chronological order: end holds the newest uses
            {
                if (string.IsNullOrEmpty(emoji) || emoji.Length > 64) continue;
                ApplySingleUse(emoji);
                anyValid = true;
            }
            if (!anyValid) return (false, false);

            RoundScores();
            var serialized = SerializeLocked();
            var nextGrid = BuildGrid();
            var changed = !nextGrid.SequenceEqual(_grid, StringComparer.Ordinal);
            if (changed) Volatile.Write(ref _grid, nextGrid);
            onSerialized(serialized);
            return (true, changed);
        }
    }

    private void ApplySingleUse(string emoji)
    {
        foreach (var (key, value) in _scores)
        {
            var decayed = value * Decay;
            if (decayed < ScoreEpsilon) _scores.Remove(key);
            else _scores[key] = decayed;
        }
        _scores[emoji] = _scores.GetValueOrDefault(emoji) + 1.0;

        _recentUses.Remove(emoji);
        _recentUses.Insert(0, emoji);
        if (_recentUses.Count > MaxRecentHistory)
            _recentUses.RemoveRange(MaxRecentHistory, _recentUses.Count - MaxRecentHistory);

        _recentUses.RemoveAll(e => !_scores.ContainsKey(e));

        if (_scores.Count > MaxTrackedScores)
        {
            // Protect all recent uses (<= 40 < 64) so every recent entry stays tracked in _scores
            // and can be indexed cleanly in the compact {k, s, r} JSON representation.
            var protectedRecent = _recentUses.ToHashSet(StringComparer.Ordinal);
            var victims = _scores
                .Where(kv => !protectedRecent.Contains(kv.Key))
                .OrderBy(kv => kv.Value)
                .ThenBy(kv => kv.Key, StringComparer.Ordinal)
                .Take(_scores.Count - MaxTrackedScores)
                .Select(kv => kv.Key)
                .ToList();
            foreach (var victim in victims) _scores.Remove(victim);
        }
    }

    private void RoundScores()
    {
        foreach (var (key, value) in _scores)
        {
            var rounded = Math.Round(value, 4);
            if (rounded < ScoreEpsilon) _scores.Remove(key);
            else _scores[key] = rounded;
        }
        _recentUses.RemoveAll(e => !_scores.ContainsKey(e));
    }

    private string SerializeLocked()
    {
        var serialized = EncodeState();
        if (serialized.Length <= MaxJsonLength) return serialized;

        // Only reached with dozens of long custom shortcodes. Trim lowest-scoring non-tail entries first,
        // then trim oldest recent history so the JSON is guaranteed to fit within 2048 chars.
        var protectedTail = _recentUses.Take(MaxRecentTail).ToHashSet(StringComparer.Ordinal);
        while (serialized.Length > MaxJsonLength)
        {
            var victim = _scores
                .Where(kv => !protectedTail.Contains(kv.Key))
                .OrderBy(kv => kv.Value)
                .ThenBy(kv => kv.Key, StringComparer.Ordinal)
                .Select(kv => kv.Key)
                .FirstOrDefault();
            if (victim is not null)
            {
                _scores.Remove(victim);
                _recentUses.Remove(victim);
            }
            else if (_recentUses.Count > MaxRecentTail)
            {
                _recentUses.RemoveAt(_recentUses.Count - 1);
            }
            else if (_scores.Count > 1 && _recentUses.Count > 0)
            {
                var tailVictim = _recentUses[^1];
                _recentUses.RemoveAt(_recentUses.Count - 1);
                _scores.Remove(tailVictim);
            }
            else break;

            serialized = EncodeState();
        }
        return serialized;
    }

    private string EncodeState()
    {
        var ranked = RankedKeys();
        var keys = new List<string>(ranked.Count);
        var scores = new List<double>(ranked.Count);
        var indexByKey = new Dictionary<string, int>(ranked.Count, StringComparer.Ordinal);
        foreach (var key in ranked)
        {
            indexByKey[key] = keys.Count;
            keys.Add(key);
            scores.Add(_scores[key]);
        }

        var recent = new List<int>(_recentUses.Count);
        foreach (var item in _recentUses)
        {
            if (indexByKey.TryGetValue(item, out var idx))
                recent.Add(idx);
        }

        return JsonSerializer.Serialize(new StoredState(keys, scores, recent));
    }

    private List<string> RankedKeys()
    {
        var recentIndex = new Dictionary<string, int>(_recentUses.Count, StringComparer.Ordinal);
        for (var i = 0; i < _recentUses.Count; i++) recentIndex[_recentUses[i]] = i;

        return _scores
            .OrderByDescending(kv => kv.Value)
            .ThenBy(kv => recentIndex.TryGetValue(kv.Key, out var idx) ? idx : int.MaxValue)
            .ThenBy(kv => kv.Key, StringComparer.Ordinal)
            .Select(kv => kv.Key)
            .ToList();
    }

    private List<string> BuildGrid()
    {
        if (_scores.Count == 0 && _recentUses.Count == 0) return [];

        var ranked = RankedKeys();
        var frequent = ranked.Take(MaxFrequent).ToList();
        var frequentSet = frequent.ToHashSet(StringComparer.Ordinal);

        // Reserve the bottom tail for the newest picks not already shown in the top 32 frequent slots.
        var tail = _recentUses.Where(e => !frequentSet.Contains(e)).Take(MaxRecentTail).ToList();

        // Fill any unused tail slots from ranked #33+ so users with 40+ emojis always see a full 40-cell grid.
        var neededExtra = MaxDisplay - frequent.Count - tail.Count;
        if (neededExtra > 0 && ranked.Count > frequent.Count)
        {
            var tailSet = tail.ToHashSet(StringComparer.Ordinal);
            frequent.AddRange(ranked.Skip(frequent.Count).Where(e => !tailSet.Contains(e)).Take(neededExtra));
        }

        frequent.AddRange(tail);
        return frequent;
    }
}
