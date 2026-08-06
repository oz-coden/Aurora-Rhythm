using UnityEngine;
using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    public class LongNoteObject : NoteObject
    {
        private bool _isHolding = false;
        private bool _isMissed = false;
        private double _endTimeMs;

        private Transform _bodyTransform; 
        private Transform _rightBodyTransform; 

        private System.Collections.Generic.List<double> _ticks = new System.Collections.Generic.List<double>();
        private int _currentTickIndex = 0;

        public override void Init(NoteData data)
        {
            base.Init(data);
            _endTimeMs = data.time + data.duration;
            _isHolding = false;
            _isMissed = false;
            _currentTickIndex = 0;
            _ticks.Clear();
            
            // Initialize ticks every 100ms
            double tickTime = data.time + 100;
            while (tickTime < _endTimeMs)
            {
                _ticks.Add(tickTime);
                tickTime += 100;
            }
            
            if (transform.childCount > 0)
            {
                _bodyTransform = transform.GetChild(0);
            }
            if (data.lane == 0 && transform.childCount > 1)
            {
                // The right visual was created by NoteObject.Init
                _rightBodyTransform = transform.GetChild(1);
            }
        }

        protected override void Update()
        {
            if (Data == null) return;
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying) return;

            double currentTime = PlayManager.Instance.CurrentTimeMs;

            if (IsJudged)
            {
                if (_isMissed)
                {
                    UpdateVisuals();
                    // Destroy when tail is well past the judgement line (e.g. 1 second after)
                    if (_endTimeMs - currentTime < -1000)
                    {
                        gameObject.SetActive(false);
                    }
                }
                return;
            }
            
            if (_isHolding)
            {
                // Check if player released early (Miss)
                bool isHeld = false;
                if (Data.lane == 0)
                {
                    for (int l = 0; l < Data.width; l++)
                    {
                        if (InputController.Instance.IsLaneHeld(l)) isHeld = true;
                    }
                    for (int l = 7 - Data.width + 1; l <= 7; l++)
                    {
                        if (InputController.Instance.IsLaneHeld(l)) isHeld = true;
                    }
                }
                else
                {
                    for (int l = Data.lane; l < Data.lane + Data.width; l++)
                    {
                        if (InputController.Instance.IsLaneHeld(l)) isHeld = true;
                    }
                }

                if (!isHeld)
                {
                    JudgementManager.Instance.JudgeMiss();
                    _isMissed = true;
                    // Change color to gray to indicate miss, but do not set IsJudged yet so we can recover it
                    SetColor(new Color(0.3f, 0.3f, 0.3f, 0.5f));
                    _isHolding = false; // Stop holding
                }
                else
                {
                    // Check and judge ticks
                    while (_currentTickIndex < _ticks.Count && currentTime >= _ticks[_currentTickIndex])
                    {
                        JudgementManager.Instance.JudgeTick(true);
                        _currentTickIndex++;
                    }
                }

                // If we've held past the end time
                double targetEndTimeMs = _endTimeMs + JudgementManager.Instance.JudgementOffsetMs;
                if (currentTime >= targetEndTimeMs)
                {
                    if (!Data.requireRelease)
                    {
                        // Auto-judge as Aurora if we just needed to hold it through
                        JudgementManager.Instance.JudgeTap(targetEndTimeMs, _endTimeMs); // Exact hit
                        IsJudged = true;
                        gameObject.SetActive(false);
                        return;
                    }
                    else
                    {
                        // If it requires release, and they missed the release window
                        if (currentTime - targetEndTimeMs > JudgementManager.Instance.MissWindow)
                        {
                            JudgementManager.Instance.JudgeMiss();
                            IsJudged = true;
                            gameObject.SetActive(false);
                            return;
                        }
                    }
                }
            }
            else
            {
                // Not holding yet
                double targetTimeMs = Data.time + JudgementManager.Instance.JudgementOffsetMs;
                double timeRemaining = targetTimeMs - currentTime;
                
                // Missed the head
                if (timeRemaining < -JudgementManager.Instance.MissWindow)
                {
                    JudgementManager.Instance.JudgeMiss();
                    _isMissed = true;
                    // Change color to gray to indicate miss, do not set IsJudged
                    SetColor(new Color(0.3f, 0.3f, 0.3f, 0.5f));
                    _isHolding = false;
                }
            }

            if (_isMissed && !_isHolding && currentTime >= Data.time)
            {
                // Can we recover?
                bool isHeldNow = false;
                if (Data.lane == 0)
                {
                    for (int l = 0; l < Data.width; l++) if (InputController.Instance.IsLaneHeld(l)) isHeldNow = true;
                    for (int l = 7 - Data.width + 1; l <= 7; l++) if (InputController.Instance.IsLaneHeld(l)) isHeldNow = true;
                }
                else
                {
                    for (int l = Data.lane; l < Data.lane + Data.width; l++) if (InputController.Instance.IsLaneHeld(l)) isHeldNow = true;
                }

                if (isHeldNow)
                {
                    // Recovered!
                    _isHolding = true;
                    _isMissed = false;
                    
                    // Restore original color
                    Color restoredCol = Color.white;
                    if (!string.IsNullOrEmpty(Data.color) && ColorUtility.TryParseHtmlString(Data.color, out Color c))
                    {
                        restoredCol = c;
                    }
                    SetColor(restoredCol);
                }
                else
                {
                    // If not recovered, still process missed ticks
                    while (_currentTickIndex < _ticks.Count && currentTime >= _ticks[_currentTickIndex])
                    {
                        JudgementManager.Instance.JudgeTick(false);
                        _currentTickIndex++;
                    }
                    
                    // If it's missed and we passed the end time, destroy it
                    if (currentTime >= _endTimeMs + JudgementManager.Instance.JudgementOffsetMs)
                    {
                        // Check if missed the tail release requirement? No need, we are missing
                        IsJudged = true;
                        // It will be destroyed by the IsJudged check at the top
                    }
                }
            }

            // Visual update
            UpdateVisuals();
        }

        private void UpdateVisuals()
        {
            double headVisualPos = PlayManager.Instance.GetVisualPositionFromTime(Data.time);
            
            if (_isHolding)
            {
                // If holding, head stays at the judgement line
                headVisualPos = 0; 
            }

            float xPos = Data.lane == 0 ? 0 : GetXForLane(Data.lane, Data.width);
            transform.localPosition = new Vector3(xPos, (float)(TargetHitY + headVisualPos), 0);

            // Stretch body to tail
            if (_bodyTransform != null)
            {
                double tailVisualPos = PlayManager.Instance.GetVisualPositionFromTime(_endTimeMs);
                float length = (float)(tailVisualPos - headVisualPos);
                
                Vector3 newScale = new Vector3(Data.width * 1.5f, length, 0.5f);
                Vector3 newLocalPos = new Vector3(0, length / 2f, 0);
                
                if (Data.lane == 0)
                {
                    // Since it's lane 0, we need to keep its local X offset that NoteObject set
                    newLocalPos.x = GetXForLane(0, Data.width);
                }

                _bodyTransform.localScale = newScale;
                _bodyTransform.localPosition = newLocalPos;
                
                if (_rightBodyTransform != null)
                {
                    _rightBodyTransform.localScale = newScale;
                    Vector3 rightLocalPos = new Vector3(GetXForLane(7 - Data.width + 1, Data.width), length / 2f, 0);
                    _rightBodyTransform.localPosition = rightLocalPos;
                }
            }
        }

        public override void OnTap(double hitTimeMs)
        {
            if (_isHolding) return;
            
            // Judge the head
            JudgementType headJudgement = JudgementManager.Instance.JudgeTap(hitTimeMs, Data.time);
            
            // Only transition to holding if it wasn't a miss
            if (headJudgement != JudgementType.Miss)
            {
                _isHolding = true;
                // DO NOT set IsJudged = true yet, because the tail still needs judging

                // Trigger background color change if this is an Aurora note with nextBgColor
                if (Data.lane == 0 && !string.IsNullOrEmpty(Data.nextBgColor) && LaneVisualizer.Instance != null)
                {
                    LaneVisualizer.Instance.TriggerBackgroundColor(Data.nextBgColor);
                }
            }
            else
            {
                IsJudged = true;
                _isMissed = true;
                SetColor(new Color(0.3f, 0.3f, 0.3f, 0.5f));
            }
        }

        public override void OnRelease(double releaseTimeMs)
        {
            if (!_isHolding) return;

            if (Data.requireRelease)
            {
                // Judge the tail
                JudgementManager.Instance.JudgeTap(releaseTimeMs, _endTimeMs);
            }
            else
            {
                // If they released early while requireRelease is false
                if (releaseTimeMs < _endTimeMs - JudgementManager.Instance.GoodWindow)
                {
                    JudgementManager.Instance.JudgeMiss();
                }
                else
                {
                    // Basically perfect if they release super close to the end anyway
                    JudgementManager.Instance.JudgeTap(releaseTimeMs, _endTimeMs);
                }
            }
            
            IsJudged = true;
            gameObject.SetActive(false); // Fully judged correctly, safe to disable
        }

        private void SetColor(Color col)
        {
            MeshRenderer[] renderers = GetComponentsInChildren<MeshRenderer>();
            foreach (var mr in renderers)
            {
                if (mr.material != null)
                {
                    mr.material.color = col;
                }
            }
        }
    }
}
