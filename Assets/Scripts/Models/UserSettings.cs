using System;
using System.Collections.Generic;

namespace AuroraRhythm.Models
{
    [Serializable]
    public class UserSettings
    {
        public float bgmVolume = 1.0f;
        public float seVolume = 1.0f;
        
        // Chart Path to Audio Path mappings
        public List<SongMapping> songMappings = new List<SongMapping>();
        
        // Chart Path to Offset mappings (in ms)
        public List<OffsetMapping> offsets = new List<OffsetMapping>();

        // Rating
        public float userRating = 0f;
    }

    [Serializable]
    public class SongMapping
    {
        public string chartPath;
        public string audioPath;
    }

    [Serializable]
    public class OffsetMapping
    {
        public string chartPath;
        public int offsetMs;
    }
}
