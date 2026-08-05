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
                visualChild.localPosition = new Vector3(GetXForLane(0), 0, 0);
                // Position the right one
                _rightAuroraVisual.transform.localPosition = new Vector3(GetXForLane(7), 0, 0);
            }
            else if (transform.childCount > 0)
            {
                // For normal lanes, make sure the visual child is centered relative to the note object
                Transform visualChild = transform.GetChild(0);
                visualChild.localPosition = Vector3.zero;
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
            float xPos = Data.lane == 0 ? 0 : GetXForLane(Data.lane);
            transform.localPosition = new Vector3(xPos, (float)(TargetHitY + visualPos), 0);
        }

        protected float GetXForLane(int lane)
        {
            // Lanes: 0 (Far Left), 1, 2, 3, 4, 5, 6, 7 (Far Right)
            // Center is between 3 and 4 (index 3.5)
            return (lane - 3.5f) * LaneWidth;
        }

        public virtual void OnTap(double hitTimeMs)
        {
            JudgementManager.Instance.JudgeTap(hitTimeMs, Data.time);
            IsJudged = true;
            Destroy(gameObject);
        }

        public virtual void OnRelease(double releaseTimeMs)
        {
            // Tap notes ignore release
        }
    }
}
