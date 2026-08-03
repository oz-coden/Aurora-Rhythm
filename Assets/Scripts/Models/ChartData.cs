using System;
using System.Collections.Generic;

namespace AuroraRhythm.Models
{
    [Serializable]
    public class ChartData
    {
        public ChartMetadata metadata;
        public double difficulty;
        public string hash;
        public List<TimingPoint> timingPoints = new List<TimingPoint>();
        public List<NoteData> notes = new List<NoteData>();
    }

    [Serializable]
    public class ChartMetadata
    {
        public string title;
        public string artist;
        public string description;
        public string targetAudio;
        public double baseBpm;
    }
}
