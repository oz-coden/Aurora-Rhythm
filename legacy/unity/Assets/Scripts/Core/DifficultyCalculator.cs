using AuroraRhythm.Models;
using System.Collections.Generic;

namespace AuroraRhythm.Core
{
    public static class DifficultyCalculator
    {
        public static double CalculateDifficulty(ChartData chart)
        {
            // Simple placeholder logic for systematic difficulty
            if (chart.notes == null || chart.notes.Count == 0) return 1.0;
            
            int totalNotes = chart.notes.Count;
            // Avoid division by zero by assuming minimum 1 second duration
            double durationSeconds = (chart.notes[chart.notes.Count - 1].time + 1000) / 1000.0;
            double notesPerSecond = totalNotes / durationSeconds;
            
            double calculated = 1.0 + (notesPerSecond * 0.5); // Arbitrary formula for now
            return System.Math.Round(calculated, 1);
        }
    }
}
