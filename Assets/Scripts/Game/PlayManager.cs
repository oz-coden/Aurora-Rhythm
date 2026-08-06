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
        public bool IsWaitingToStart { get; private set; }
        
        public event System.Action OnGameClear;
        
        // Time in milliseconds
        public double CurrentTimeMs { get; private set; }
        
        private double _dspStartTime;
        private double _dspCountdownStartTime;
        private int _userOffsetMs = 0; 
        private double _startDelayMs = 3000.0; // 3 seconds countdown
        private string _audioPathToPlay;
        private float _audioTargetVolume;

        public ChartData CurrentChart;

        private void Awake()
        {
            Instance = this;
        }

        public void StartPlay(ChartData chart, RegisteredChart chartInfo)
        {
            CurrentChart = chart;
            _userOffsetMs = chartInfo.offsetMs;
            _audioPathToPlay = chartInfo.audioPath;
            
            var settings = UserSettingsManager.Instance.Settings;
            _audioTargetVolume = settings.masterVolume * settings.bgmVolume * chartInfo.volume;
            
            IsWaitingToStart = true;
            IsPlaying = false;
            _dspCountdownStartTime = AudioSettings.dspTime;
            CurrentTimeMs = -_startDelayMs; // Start at -3000ms
        }

        public void AbortPlay()
        {
            IsPlaying = false;
            IsWaitingToStart = false;
            if (AudioManager.Instance != null)
            {
                AudioManager.Instance.StopBGM();
            }
            UnityEngine.SceneManagement.SceneManager.LoadScene(System.IO.Path.GetFileNameWithoutExtension(SceneName.Scenes.MainMenu));
        }

        private void Update()
        {
            if (IsWaitingToStart)
            {
                double elapsedCountdown = AudioSettings.dspTime - _dspCountdownStartTime;
                CurrentTimeMs = -_startDelayMs + (elapsedCountdown * 1000.0);
                
                if (CurrentTimeMs >= 0)
                {
                    IsWaitingToStart = false;
                    IsPlaying = true;
                    // Compensate for any frame overshoot
                    _dspStartTime = AudioSettings.dspTime - (CurrentTimeMs / 1000.0);
                    
                    // Start audio exactly now (or technically slightly in the past if we overshot, but Unity Play doesn't support seeking by DSP time directly for initial play, so we just play it)
                    AudioManager.Instance.PlayBGM(_audioTargetVolume);
                }
            }
            else if (IsPlaying)
            {
                double timeSinceStart = AudioSettings.dspTime - _dspStartTime;
                CurrentTimeMs = (timeSinceStart * 1000.0) + _userOffsetMs;
                
                if (CurrentChart != null && CurrentChart.chartEndTime > 0 && CurrentTimeMs >= CurrentChart.chartEndTime + 2000.0) // 2 seconds after last note
                {
                    IsPlaying = false;
                    Debug.Log("Game Clear! Chart ended.");
                    OnGameClear?.Invoke();
                }
            }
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
