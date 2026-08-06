using UnityEngine;
using UnityEngine.UI;

namespace AuroraRhythm.Game
{
    public class ResultUIManager : MonoBehaviour
    {
        public Font CustomFont; // Assign in Inspector
        
        private Canvas _canvas;
        private GameObject _resultPanel;

        private void Start()
        {
            if (PlayManager.Instance != null)
            {
                PlayManager.Instance.OnGameClear += ShowResult;
            }
        }

        private void OnDestroy()
        {
            if (PlayManager.Instance != null)
            {
                PlayManager.Instance.OnGameClear -= ShowResult;
            }
        }

        private void ShowResult()
        {
            // Create Result UI
            GameObject canvasGO = new GameObject("ResultCanvas");
            _canvas = canvasGO.AddComponent<Canvas>();
            _canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            _canvas.sortingOrder = 200; // Above ScoreUI
            
            canvasGO.AddComponent<CanvasScaler>().uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            canvasGO.AddComponent<GraphicRaycaster>();

            // Dark background panel
            _resultPanel = new GameObject("ResultPanel");
            _resultPanel.transform.SetParent(canvasGO.transform, false);
            var img = _resultPanel.AddComponent<Image>();
            img.color = new Color(0, 0, 0, 0.9f);
            var rt = _resultPanel.GetComponent<RectTransform>();
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.sizeDelta = Vector2.zero;

            var jm = JudgementManager.Instance;
            if (jm == null) return;

            // Title
            CreateText(_resultPanel.transform, "RESULT", 80, new Vector2(0.5f, 0.8f), Color.white, TextAnchor.MiddleCenter);

            // Score
            CreateText(_resultPanel.transform, $"SCORE: {jm.Score.ToString("D7")}", 100, new Vector2(0.5f, 0.65f), Color.yellow, TextAnchor.MiddleCenter);

            // Max Combo
            CreateText(_resultPanel.transform, $"MAX COMBO: {jm.MaxCombo}", 60, new Vector2(0.5f, 0.55f), Color.white, TextAnchor.MiddleCenter);

            // Details
            float startY = 0.4f;
            float spacing = 0.08f;
            CreateText(_resultPanel.transform, $"AURORA: {jm.AuroraCount}", 50, new Vector2(0.5f, startY), new Color(0.8f, 0.4f, 1f), TextAnchor.MiddleCenter);
            CreateText(_resultPanel.transform, $"GREAT: {jm.GreatCount}", 50, new Vector2(0.5f, startY - spacing), new Color(1f, 0.8f, 0f), TextAnchor.MiddleCenter);
            CreateText(_resultPanel.transform, $"GOOD: {jm.GoodCount}", 50, new Vector2(0.5f, startY - spacing * 2), new Color(0.4f, 0.8f, 1f), TextAnchor.MiddleCenter);
            CreateText(_resultPanel.transform, $"MISS: {jm.MissCount}", 50, new Vector2(0.5f, startY - spacing * 3), new Color(0.8f, 0.2f, 0.2f), TextAnchor.MiddleCenter);

            // Button to return to menu
            GameObject btnGO = new GameObject("ReturnButton");
            btnGO.transform.SetParent(_resultPanel.transform, false);
            var btnImage = btnGO.AddComponent<Image>();
            btnImage.color = new Color(0.2f, 0.2f, 0.2f, 1f);
            var btn = btnGO.AddComponent<Button>();
            btn.onClick.AddListener(() => 
            {
                UnityEngine.SceneManagement.SceneManager.LoadScene(System.IO.Path.GetFileNameWithoutExtension(SceneName.Scenes.MainMenu));
            });
            
            var btnRt = btnGO.GetComponent<RectTransform>();
            btnRt.anchorMin = new Vector2(0.5f, 0.1f);
            btnRt.anchorMax = new Vector2(0.5f, 0.1f);
            btnRt.sizeDelta = new Vector2(400, 100);
            btnRt.anchoredPosition = Vector2.zero;

            CreateText(btnGO.transform, "Return to Menu", 40, new Vector2(0.5f, 0.5f), Color.white, TextAnchor.MiddleCenter);
        }

        private void CreateText(Transform parent, string content, int size, Vector2 anchor, Color color, TextAnchor align)
        {
            GameObject go = new GameObject("Text");
            go.transform.SetParent(parent, false);
            var txt = go.AddComponent<Text>();
            txt.font = CustomFont != null ? CustomFont : Resources.GetBuiltinResource<Font>("Arial.ttf");
            txt.text = content;
            txt.fontSize = size;
            txt.color = color;
            txt.alignment = align;

            var rt = txt.rectTransform;
            rt.anchorMin = anchor;
            rt.anchorMax = anchor;
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = new Vector2(800, 200);
            rt.anchoredPosition = Vector2.zero;
        }
    }
}
