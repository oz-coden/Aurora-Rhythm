using UnityEngine;
using System.Collections.Generic;
using AuroraRhythm.Models;
using AuroraRhythm.Core;

namespace AuroraRhythm.Editor
{
    public class ChartEditorManager : MonoBehaviour
    {
        public ChartData CurrentChart { get; private set; }

        private double _currentBpm = 120.0;
        
        // Example: 4/4 time signature
        private int _timeSignatureNumerator = 4;
        private int _timeSignatureDenominator = 4;

        public void CreateNewChart()
        {
            CurrentChart = new ChartData();
            CurrentChart.metadata = new ChartMetadata 
            {
                title = "New Song",
                baseBpm = _currentBpm
            };
            CurrentChart.timingPoints.Add(new TimingPoint { time = 0, bpm = _currentBpm, speedMultiplier = 1.0 });
        }

        public void AddOrUpdateNote(int time, int lane, NoteType type, int width = 1, int duration = 0)
        {
            if (CurrentChart == null) return;
            
            var existing = CurrentChart.notes.Find(n => n.time == time && n.lane == lane);
            if (existing != null)
            {
                existing.type = type.ToString();
                existing.width = width;
                existing.duration = duration;
            }
            else
            {
                CurrentChart.notes.Add(new NoteData
                {
                    time = time,
                    lane = lane,
                    type = type.ToString(),
                    width = width,
                    duration = duration
                });
            }
        }

        public void ConvertTapToLong(NoteData tapNote, int duration)
        {
            if (tapNote.GetNoteType() == NoteType.Tap)
            {
                tapNote.type = NoteType.Long.ToString();
                tapNote.duration = duration;
            }
        }

        public void SaveChart(string path)
        {
            if (CurrentChart != null)
            {
                ChartManager.Instance.SaveChartToFile(CurrentChart, path);
                Debug.Log($"Chart saved to {path} with Editor!");
            }
        }
    }
}
