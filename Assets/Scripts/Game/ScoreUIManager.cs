using UnityEngine;
using UnityEngine.UI;

namespace AuroraRhythm.Game
{
    public class ScoreUIManager : MonoBehaviour
    {
        public static ScoreUIManager Instance { get; private set; }

        public Font CustomFont; // Assign in Inspector

        private Canvas _canvas;
        private Text _scoreText;
        private Text _comboText;
        private Text _judgementText;
        
        private float _judgementDisplayTimer = 0f;

        private void Awake()
        {
            Instance = this;
        }

        private void Start()
        {
            CreateUI();
            
            if (JudgementManager.Instance != null)
            {
                JudgementManager.Instance.OnJudged += HandleJudged;
            }
        }

        private void OnDestroy()
        {
            if (JudgementManager.Instance != null)
            {
                JudgementManager.Instance.OnJudged -= HandleJudged;
            }
        }

        private void CreateUI()
        {
            // 1. Create Canvas
            GameObject canvasGO = new GameObject("ScoreCanvas");
            canvasGO.transform.SetParent(transform);
            _canvas = canvasGO.AddComponent<Canvas>();
            _canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            _canvas.sortingOrder = 100;
            
            canvasGO.AddComponent<CanvasScaler>().uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            canvasGO.AddComponent<GraphicRaycaster>();

            // 2. Score Text (Top Right)
            GameObject scoreGO = new GameObject("ScoreText");
            scoreGO.transform.SetParent(canvasGO.transform, false);
            _scoreText = scoreGO.AddComponent<Text>();
            SetupText(_scoreText, TextAnchor.UpperRight, new Vector2(1, 1), new Vector2(-20, -20));
            _scoreText.text = "0000000";
            _scoreText.fontSize = 48;
            _scoreText.color = Color.white;

            // 3. Combo Text (Center, slightly above)
            GameObject comboGO = new GameObject("ComboText");
            comboGO.transform.SetParent(canvasGO.transform, false);
            _comboText = comboGO.AddComponent<Text>();
            SetupText(_comboText, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0, 100));
            _comboText.text = "";
            _comboText.fontSize = 72;
            _comboText.color = Color.white;

            // 4. Judgement Text (Center)
            GameObject judgeGO = new GameObject("JudgementText");
            judgeGO.transform.SetParent(canvasGO.transform, false);
            _judgementText = judgeGO.AddComponent<Text>();
            SetupText(_judgementText, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0, 0));
            _judgementText.text = "";
            _judgementText.fontSize = 64;
        }

        private void SetupText(Text text, TextAnchor alignment, Vector2 anchor, Vector2 anchoredPosition)
        {
            text.font = CustomFont != null ? CustomFont : Resources.GetBuiltinResource<Font>("Arial.ttf");
            text.alignment = alignment;
            
            RectTransform rt = text.rectTransform;
            rt.anchorMin = anchor;
            rt.anchorMax = anchor;
            rt.pivot = anchor;
            rt.anchoredPosition = anchoredPosition;
            rt.sizeDelta = new Vector2(600, 100);
            
            // Add slight shadow for visibility
            var shadow = text.gameObject.AddComponent<Shadow>();
            shadow.effectColor = new Color(0, 0, 0, 0.8f);
            shadow.effectDistance = new Vector2(2, -2);
        }

        private void HandleJudged(JudgementType type, int combo, int score)
        {
            // Update Score
            _scoreText.text = score.ToString("D7"); // e.g. 0985200

            // Update Combo
            if (combo > 4)
            {
                _comboText.text = combo.ToString() + "\nCOMBO";
            }
            else
            {
                _comboText.text = "";
            }

            // Update Judgement
            switch (type)
            {
                case JudgementType.Aurora:
                    _judgementText.text = "AURORA";
                    _judgementText.color = new Color(0.8f, 0.4f, 1f); // Purple-ish
                    break;
                case JudgementType.Great:
                    _judgementText.text = "GREAT";
                    _judgementText.color = new Color(1f, 0.8f, 0f); // Gold
                    break;
                case JudgementType.Good:
                    _judgementText.text = "GOOD";
                    _judgementText.color = new Color(0.4f, 0.8f, 1f); // Light blue
                    break;
                case JudgementType.Miss:
                    _judgementText.text = "MISS";
                    _judgementText.color = new Color(0.8f, 0.2f, 0.2f); // Red
                    break;
            }

            _judgementDisplayTimer = 1.0f; // Show for 1 second
            _judgementText.gameObject.SetActive(true);
        }

        private void Update()
        {
            if (_judgementDisplayTimer > 0)
            {
                _judgementDisplayTimer -= Time.deltaTime;
                if (_judgementDisplayTimer <= 0)
                {
                    _judgementText.gameObject.SetActive(false);
                }
            }
        }
    }
}
