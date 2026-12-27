using System;

namespace AuroraRhythm.Models
{
    [Serializable]
    public class TimingPoint
    {
        public int time; // in milliseconds
        public double bpm;
        public double speedMultiplier;
    }
}
