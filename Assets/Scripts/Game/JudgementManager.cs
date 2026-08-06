using UnityEngine;

namespace AuroraRhythm.Game
{
    public enum JudgementType
    {
        Aurora, // Perfect
        Great,
        Good,
        Miss
    }

    public class JudgementManager : MonoBehaviour
    {
        public static JudgementManager Instance { get; private set; }

        public event System.Action<JudgementType, int, int> OnJudged;

        // Windows in milliseconds
        public float AuroraWindow = 40f;
        public float GreatWindow = 80f;
        public float GoodWindow = 120f;
        public float MissWindow = 200f; // Window to catch early/late taps as misses
        
        private int _judgementOffsetMs = 0;
        
        public int JudgementOffsetMs => _judgementOffsetMs;
        
        public int Combo { get; private set; }
        public int MaxCombo { get; private set; }
        public int Score { get; private set; }
        public int MaxTheoreticalScore { get; private set; } = 1000000;
        
        public int AuroraCount { get; private set; }
        public int GreatCount { get; private set; }
        public int GoodCount { get; private set; }
        public int MissCount { get; private set; }
        
        private int _totalJudgements = 0;
        private int _judgedNotes = 0;
        
        private double _scorePerNote;
        private double _currentExactScore;

        private void Awake()
        {
            Instance = this;
        }

        public void Init(int totalJudgements)
        {
            _totalJudgements = totalJudgements;
            _judgedNotes = 0;
            Combo = 0;
            MaxCombo = 0;
            Score = 0;
            AuroraCount = 0;
            GreatCount = 0;
            GoodCount = 0;
            MissCount = 0;
            _currentExactScore = 0;
            
            if (Core.UserSettingsManager.Instance != null && Core.UserSettingsManager.Instance.Settings != null)
            {
                _judgementOffsetMs = Core.UserSettingsManager.Instance.Settings.judgementOffsetMs;
            }
            
            if (_totalJudgements > 0)
            {
                _scorePerNote = (double)MaxTheoreticalScore / _totalJudgements;
            }
        }

        public JudgementType JudgeTap(double hitTimeMs, double targetTimeMs)
        {
            double diff = hitTimeMs - (targetTimeMs + _judgementOffsetMs);
            double absDiff = System.Math.Abs(diff);
            bool isFast = diff < 0;

            JudgementType result;

            if (absDiff <= AuroraWindow)
            {
                result = JudgementType.Aurora;
                Combo++;
                _currentExactScore += _scorePerNote;
            }
            else if (absDiff <= GreatWindow)
            {
                result = JudgementType.Great;
                Combo++;
                _currentExactScore += _scorePerNote * 0.75;
            }
            else if (absDiff <= GoodWindow)
            {
                result = JudgementType.Good;
                Combo = 0;
                _currentExactScore += _scorePerNote * 0.50;
            }
            else
            {
                result = JudgementType.Miss;
                Combo = 0;
            }

            Score = (int)System.Math.Round(_currentExactScore);
            ProcessJudgement(result, isFast, absDiff);
            
            return result;
        }

        public void JudgeMiss()
        {
            Combo = 0;
            ProcessJudgement(JudgementType.Miss, false, 0);
        }

        public void JudgeTick(bool isHit)
        {
            if (isHit)
            {
                Combo++;
                _currentExactScore += _scorePerNote; // Ticks give full score
                Score = (int)System.Math.Round(_currentExactScore);
                _judgedNotes++;
                OnJudged?.Invoke(JudgementType.Aurora, Combo, Score);
            }
            else
            {
                Combo = 0;
                ProcessJudgement(JudgementType.Miss, false, 0);
            }
        }

        private void ProcessJudgement(JudgementType type, bool isFast, double diffMs)
        {
            _judgedNotes++;
            
            switch (type)
            {
                case JudgementType.Aurora: AuroraCount++; break;
                case JudgementType.Great: GreatCount++; break;
                case JudgementType.Good: GoodCount++; break;
                case JudgementType.Miss: MissCount++; break;
            }
            
            if (Combo > MaxCombo) MaxCombo = Combo;
            
            OnJudged?.Invoke(type, Combo, Score);
            
            if (type != JudgementType.Miss)
            {
                string timing = isFast ? "FAST" : "LATE";
                // Debug.Log($"Judgement: {type} ({timing} {diffMs:F1}ms) - Combo: {Combo} - Score: {Score}");
            }
            else
            {
                // Debug.Log("Judgement: MISS - Combo Broken!");
            }
        }
    }
}
