using UnityEngine;
using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    public class NoteObject : MonoBehaviour
    {
        public NoteData Data { get; protected set; }
        public double TargetHitY = 0f; // Y position of the judgement line
        public bool IsJudged = false;

        private GameObject _rightAuroraVisual;
        public float LaneWidth = 1.5f; // Hardcoded for now, can be extracted to a config later

        private Color _originalColor = Color.white;

        public virtual void Init(NoteData data)
        {
            Data = data;
            IsJudged = false;
            
            // Ensure main visual is at zero
            Transform visualChild = transform.GetChild(0);
            visualChild.localPosition = Vector3.zero;

            // If this is an Aurora note (lane 0), we want it to visually appear on both left and right sides
            if (Data.lane == 0)
            {
                if (_rightAuroraVisual == null)
                {
                    _rightAuroraVisual = Instantiate(visualChild.gameObject, transform);
                }
                _rightAuroraVisual.SetActive(true);
                
                visualChild.localPosition = new Vector3(GetXForLane(0, Data.width), 0, 0);
                _rightAuroraVisual.transform.localPosition = new Vector3(GetXForLane(7 - Data.width + 1, Data.width), 0, 0);
            }
            else
            {
                if (_rightAuroraVisual != null)
                {
                    _rightAuroraVisual.SetActive(false);
                }
            }
            
            // Apply custom color if specified, else restore default
            if (!string.IsNullOrEmpty(Data.color) && ColorUtility.TryParseHtmlString(Data.color, out Color targetColor))
            {
                _originalColor = targetColor;
            }
            else
            {
                _originalColor = Color.white; // Default fallback
            }

            MeshRenderer[] renderers = GetComponentsInChildren<MeshRenderer>(true);
            foreach (var mr in renderers)
            {
                if (mr.material != null) mr.material.color = _originalColor;
            }
        }

        protected virtual void Update()
        {
            if (Data == null) return;
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying) return;
            if (IsJudged) return;

            double targetTimeMs = Data.time + JudgementManager.Instance.JudgementOffsetMs;
            double timeRemaining = targetTimeMs - PlayManager.Instance.CurrentTimeMs;
            
            // If the note has passed the miss window without being hit, destroy it
            if (timeRemaining < -JudgementManager.Instance.MissWindow)
            {
                JudgementManager.Instance.JudgeMiss();
                IsJudged = true;
                gameObject.SetActive(false);
                return;
            }

            // Visual update
            double visualPos = PlayManager.Instance.GetVisualPositionFromTime(Data.time);
            
            // For Aurora notes (lane 0), the actual object rests at X=0, but the children are offset to left/right.
            // For regular notes, the object itself moves to the correct lane X.
            float xPos = Data.lane == 0 ? 0 : GetXForLane(Data.lane, Data.width);
            transform.localPosition = new Vector3(xPos, (float)(TargetHitY + visualPos), 0);
        }

        protected float GetXForLane(int lane, int width)
        {
            // Lanes: 0 (Far Left), 1, 2, 3, 4, 5, 6, 7 (Far Right)
            // Center of a single lane i is (i - 3.5) * LaneWidth
            // If width > 1, the center of the block spanning [lane, lane + width - 1] is:
            float centerLaneIndex = lane + (width - 1) / 2f;
            return (centerLaneIndex - 3.5f) * LaneWidth;
        }

        public virtual void OnTap(double hitTimeMs)
        {
            JudgementManager.Instance.JudgeTap(hitTimeMs, Data.time);

            // Trigger background color change if this is an Aurora note with nextBgColor
            if (Data.lane == 0 && !string.IsNullOrEmpty(Data.nextBgColor) && LaneVisualizer.Instance != null)
            {
                LaneVisualizer.Instance.TriggerBackgroundColor(Data.nextBgColor);
            }

            IsJudged = true;
            gameObject.SetActive(false);
        }

        public virtual void OnRelease(double releaseTimeMs)
        {
            // Tap notes ignore release
        }
    }
}
