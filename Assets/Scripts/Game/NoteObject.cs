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

        public virtual void Init(NoteData data)
        {
            Data = data;
            
            // If this is an Aurora note (lane 0), we want it to visually appear on both left and right sides
            if (Data.lane == 0 && transform.childCount > 0)
            {
                // We assume the first child is the main visual representation (like the Cube mesh)
                Transform visualChild = transform.GetChild(0);
                
                // Duplicate it for the right side
                _rightAuroraVisual = Instantiate(visualChild.gameObject, transform);
                
                // Position the left one
                visualChild.localPosition = new Vector3(GetXForLane(0, Data.width), 0, 0);
                // Position the right one (mirror the width direction towards the left)
                // If width is 2, it should cover 7 and 6. So left edge is 6, right edge is 7.
                // Center is (6 + 7)/2 = 6.5. Wait, GetXForLane(7 - Data.width + 1, Data.width)
                _rightAuroraVisual.transform.localPosition = new Vector3(GetXForLane(7 - Data.width + 1, Data.width), 0, 0);
            }
            else if (transform.childCount > 0)
            {
                // For normal lanes, make sure the visual child is centered relative to the note object
                Transform visualChild = transform.GetChild(0);
                visualChild.localPosition = Vector3.zero;
            }
            
            // Apply custom color if specified
            if (!string.IsNullOrEmpty(Data.color))
            {
                if (ColorUtility.TryParseHtmlString(Data.color, out Color targetColor))
                {
                    MeshRenderer[] renderers = GetComponentsInChildren<MeshRenderer>();
                    foreach (var mr in renderers)
                    {
                        // Ensure it has a material we can change
                        if (mr.material != null)
                        {
                            mr.material.color = targetColor;
                        }
                    }
                }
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
                Destroy(gameObject);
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
            Destroy(gameObject);
        }

        public virtual void OnRelease(double releaseTimeMs)
        {
            // Tap notes ignore release
        }
    }
}
