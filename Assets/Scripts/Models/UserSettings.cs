using System;
using System.Collections.Generic;

namespace AuroraRhythm.Models
{
    [Serializable]
    public class UserSettings
    {
        public float bgmVolume = 1.0f;
        public float seVolume = 1.0f;
        
        // List of all charts added by the user
        public List<RegisteredChart> registeredCharts = new List<RegisteredChart>();

        // Overall User Rating
        public float userRating = 0f;
    }

    [Serializable]
    public class RegisteredChart
    {
        public string chartPath;
        public string audioPath;
        
        // Offset to sync audio and chart (in ms). 
        public int offsetMs = 0;
        
        // Per-song volume multiplier (0.0 to 1.0)
        public float volume = 1.0f;
        
        // High score (percentage or raw points)
        public int highScore = 0;
    }
}
