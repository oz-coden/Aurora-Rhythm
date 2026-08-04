using UnityEngine;
using TMPro;

namespace AuroraRhythm.Game
{
    public class PlayUIController : MonoBehaviour
    {
        public TMP_Text ScoreText;
        public TMP_Text ComboText;
        public TMP_Text JudgementText; // Shows Aurora, Great, Good, Miss

        private float _judgementDisplayTimer = 0f;
        public float JudgementDisplayDuration = 0.5f;

        private void Start()
        {
            if (JudgementManager.Instance != null)
            {
                JudgementManager.Instance.OnJudged += HandleJudgement;
            }

            if (ScoreText) ScoreText.text = "0";
            if (ComboText) ComboText.text = "";
            if (JudgementText) JudgementText.text = "";
        }

        private void OnDestroy()
        {
            if (JudgementManager.Instance != null)
            {
                JudgementManager.Instance.OnJudged -= HandleJudgement;
            }
        }

        private void HandleJudgement(JudgementType type, int combo, int score)
        {
            if (ScoreText) ScoreText.text = score.ToString("D7");
            
            if (ComboText)
            {
                if (combo >= 3)
                {
                    ComboText.text = combo.ToString() + "\nCOMBO";
                }
                else
                {
                    ComboText.text = "";
                }
            }

            if (JudgementText)
            {
                JudgementText.text = type.ToString().ToUpper();
                _judgementDisplayTimer = JudgementDisplayDuration;
                
                // Simple pop effect
                JudgementText.transform.localScale = Vector3.one * 1.2f;
            }
        }

        private void Update()
        {
            if (_judgementDisplayTimer > 0)
            {
                _judgementDisplayTimer -= Time.deltaTime;
                if (_judgementDisplayTimer <= 0)
                {
                    if (JudgementText) JudgementText.text = "";
                }
                else
                {
                    // Animate scale back to normal
                    if (JudgementText)
                    {
                        float scale = Mathf.Lerp(1.0f, 1.2f, _judgementDisplayTimer / JudgementDisplayDuration);
                        JudgementText.transform.localScale = Vector3.one * scale;
                    }
                }
            }
        }
    }
}
