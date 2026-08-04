using UnityEngine;
using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    public class NoteObject : MonoBehaviour
    {
        public NoteData Data { get; protected set; }
        public double TargetHitY = 0f; // Y position of the judgement line
        public bool IsJudged = false;

        public virtual void Init(NoteData data)
        {
            Data = data;
        }

        protected virtual void Update()
        {
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying) return;
            if (IsJudged) return;

            double timeRemaining = Data.time - PlayManager.Instance.CurrentTimeMs;
            
            // If the note has passed the miss window without being hit, destroy it
            if (timeRemaining < -JudgementManager.Instance.GoodWindow)
            {
                JudgementManager.Instance.JudgeMiss();
                IsJudged = true;
                Destroy(gameObject);
                return;
            }

            // Visual update
            double visualPos = PlayManager.Instance.GetVisualPositionFromTime(Data.time);
            transform.position = new Vector3(GetXForLane(Data.lane), (float)(TargetHitY + visualPos), 0);
        }

        protected float GetXForLane(int lane)
        {
            if (lane == 0) return 0f; 
            return (lane - 3.5f) * 1.5f; 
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
