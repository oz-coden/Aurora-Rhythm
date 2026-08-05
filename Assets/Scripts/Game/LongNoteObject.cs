using UnityEngine;
using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    public class LongNoteObject : NoteObject
    {
        private bool _isHolding = false;
        private bool _isMissed = false;
        private double _endTimeMs;

        // Visual representation of the hold body
        private Transform _bodyTransform; 

        private Transform _rightBodyTransform; 

        public override void Init(NoteData data)
        {
            base.Init(data);
            _endTimeMs = data.time + data.duration;
            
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
                        Destroy(gameObject);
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
                    IsJudged = true;
                    _isMissed = true;
                    // Change color to gray to indicate miss
                    SetColor(new Color(0.3f, 0.3f, 0.3f, 0.5f));
                    return;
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
                        Destroy(gameObject);
                        return;
                    }
                    else
                    {
                        // If it requires release, and they missed the release window
                        if (currentTime - targetEndTimeMs > JudgementManager.Instance.MissWindow)
                        {
                            JudgementManager.Instance.JudgeMiss();
                            IsJudged = true;
                            Destroy(gameObject);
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
                    IsJudged = true;
                    _isMissed = true;
                    // Change color to gray to indicate miss
                    SetColor(new Color(0.3f, 0.3f, 0.3f, 0.5f));
                    return;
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
            Destroy(gameObject); // Fully judged correctly, safe to destroy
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
