using UnityEngine;
using AuroraRhythm.Core;
using AuroraRhythm.Models;
using System.Collections.Generic;

namespace AuroraRhythm.Game
{
    public class PlayManager : MonoBehaviour
    {
        public static PlayManager Instance { get; private set; }

        public bool IsPlaying { get; private set; }
        
        // Time in milliseconds
        public double CurrentTimeMs { get; private set; }
        
        private double _dspStartTime;
        private int _userOffsetMs = 0; 

        public ChartData CurrentChart;

        private void Awake()
        {
            Instance = this;
        }

        public void StartPlay(ChartData chart, int offsetMs)
        {
            CurrentChart = chart;
            _userOffsetMs = offsetMs;
            
            _dspStartTime = AudioSettings.dspTime;
            IsPlaying = true;
        }

        private void Update()
        {
            if (!IsPlaying) return;

            double timeSinceStart = AudioSettings.dspTime - _dspStartTime;
            CurrentTimeMs = (timeSinceStart * 1000.0) + _userOffsetMs;
        }

        public double GetVisualPositionFromTime(double targetTimeMs)
        {
            if (CurrentChart == null || CurrentChart.timingPoints.Count == 0)
            {
                return (targetTimeMs - CurrentTimeMs) * 0.005; // Base speed
            }

            // Note: O(N) calculation per frame per note can be heavy.
            // In a production environment, this should be pre-integrated into an absolute VisualY.
            double position = 0;
            double tempTime = CurrentTimeMs;
            
            int startIndex = GetTimingPointIndex(CurrentTimeMs);
            
            for (int i = startIndex; i < CurrentChart.timingPoints.Count; i++)
            {
                var tp = CurrentChart.timingPoints[i];
                var nextTp = (i + 1 < CurrentChart.timingPoints.Count) ? CurrentChart.timingPoints[i + 1] : null;

                double segmentEndTime = (nextTp != null && nextTp.time < targetTimeMs) ? nextTp.time : targetTimeMs;
                
                if (tempTime < segmentEndTime)
                {
                    position += (segmentEndTime - tempTime) * tp.speedMultiplier * 0.005;
                    tempTime = segmentEndTime;
                }

                if (tempTime >= targetTimeMs) break;
            }
            
            if (targetTimeMs < CurrentTimeMs)
            {
                 var tp = CurrentChart.timingPoints[GetTimingPointIndex(targetTimeMs)];
                 position = (targetTimeMs - CurrentTimeMs) * tp.speedMultiplier * 0.005;
            }

            return position;
        }

        private int GetTimingPointIndex(double timeMs)
        {
            if (CurrentChart == null || CurrentChart.timingPoints == null) return 0;
            
            int activeIndex = 0;
            for (int i = 0; i < CurrentChart.timingPoints.Count; i++)
            {
                if (CurrentChart.timingPoints[i].time <= timeMs)
                    activeIndex = i;
                else
                    break;
            }
            return activeIndex;
        }
    }
}
