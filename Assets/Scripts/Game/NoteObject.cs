using UnityEngine;
using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    public class NoteObject : MonoBehaviour
    {
        public NoteData Data { get; private set; }
        
        public double TargetHitY = 0f; // Y position of the judgement line

        public void Init(NoteData data)
        {
            Data = data;
        }

        private void Update()
        {
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying) return;

            double timeRemaining = Data.time - PlayManager.Instance.CurrentTimeMs;
            
            // If the note has passed the miss window without being hit, destroy it
            if (timeRemaining < -JudgementManager.Instance.GoodWindow)
            {
                JudgementManager.Instance.JudgeMiss();
                Destroy(gameObject);
                return;
            }

            // Visual update
            double visualPos = PlayManager.Instance.GetVisualPositionFromTime(Data.time);
            
            // visualPos represents distance remaining. 
            // Position = JudgementLine(Y=0) + Distance
            transform.position = new Vector3(GetXForLane(Data.lane), (float)(TargetHitY + visualPos), 0);
        }

        private float GetXForLane(int lane)
        {
            // Simple layout mapping
            if (lane == 0) return 0f; 
            return (lane - 3.5f) * 1.5f; 
        }
    }
}
