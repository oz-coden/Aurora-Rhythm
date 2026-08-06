using System;
using System.Collections.Generic;

namespace AuroraRhythm.Models
{
    public enum NoteType
    {
        Tap,
        Long,
        Slide
    }

    [Serializable]
    public class NoteData
    {
        public int time; // in milliseconds
        public int lane; // 0 for Aurora, 1-6 for main lanes
        public string type; // "Tap", "Long", "Slide" - kept as string for easy JSON parsing
        public int width = 1; 
        public string color; // Optional HEX color, e.g. "#FF0000" 
        public string nextBgColor; // Optional HEX color for next Aurora background
        
        // Only used for Long
        public int duration; 
        public bool requireRelease = false;

        // Only used for Slide
        public List<Waypoint> waypoints = new List<Waypoint>();
        
        public NoteType GetNoteType()
        {
            if (Enum.TryParse<NoteType>(type, out NoteType parsedType))
            {
                return parsedType;
            }
            return NoteType.Tap;
        }
    }

    [Serializable]
    public class Waypoint
    {
        public int time; // in milliseconds
        public int lane;
    }
}
