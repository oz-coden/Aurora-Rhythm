using System;
using System.Collections.Generic;

namespace AuroraRhythm.Models
{
    [Serializable]
    public class ChartData
    {
        public ChartMetadata metadata;
        public double difficulty;
        public double systemDifficulty;
        public string hash;
        public double chartEndTime; // In milliseconds
        public List<TimingPoint> timingPoints = new List<TimingPoint>();
        public List<NoteData> notes = new List<NoteData>();
    }

    [Serializable]
    public class ChartMetadata
    {
        public string title;
        public string artist;
        public string author; // 譜面制作者
        public string description;
        public string targetAudio;
        public double baseBpm;
    }
}
