using UnityEngine;
using UnityEngine.UI;
using System.Collections.Generic;
using TMPro;
using AuroraRhythm.Models;

namespace AuroraRhythm.UI
{
    public class InfiniteMusicList : MonoBehaviour
    {
        public MainUIController mainUI;
        public RectTransform contentPanel;
        public GameObject itemPrefab;
        
        public float itemSpacing = 100f;
        public float scaleNormal = 0.8f;
        public float scaleCenter = 1.2f;

        private List<GameObject> _items = new List<GameObject>();
        private int _dataCount = 0;
        private int _selectedIndex = 0;
        private float _baseHeight = 100f;

        public void Initialize(List<RegisteredChart> charts)
        {
            if (itemPrefab != null)
            {
                RectTransform prefabRt = itemPrefab.GetComponent<RectTransform>();
                if (prefabRt != null) _baseHeight = prefabRt.sizeDelta.y;
            }

            _dataCount = charts.Count;
            
            foreach (var item in _items) Destroy(item);
            _items.Clear();

            if (_dataCount == 0) return;

            for (int i = 0; i < _dataCount; i++)
            {
                int index = i;
                GameObject go = Instantiate(itemPrefab, contentPanel);
                
                Button btn = go.GetComponent<Button>();
                if (btn != null)
                {
                    btn.onClick.AddListener(() => mainUI.SelectSong(index));
                }

                TMP_Text txt = go.GetComponentInChildren<TMP_Text>();
                if (txt != null)
                {
                    string displayText = System.IO.Path.GetFileNameWithoutExtension(charts[i].chartPath);
                    if (System.IO.File.Exists(charts[i].chartPath))
                    {
                        try 
                        {
                            string json = System.IO.File.ReadAllText(charts[i].chartPath);
                            ChartData chartData = JsonUtility.FromJson<ChartData>(json);
                            if (chartData != null)
                            {
                                string author = string.IsNullOrEmpty(chartData.metadata.author) ? "Unknown" : chartData.metadata.author;
                                double sysDiff = chartData.systemDifficulty > 0 ? chartData.systemDifficulty : AuroraRhythm.Core.DifficultyCalculator.CalculateDifficulty(chartData);
                                displayText = $"{chartData.metadata.title} - {author} [User Lv.{chartData.difficulty:F1} / Sys Lv.{sysDiff:F1}]";
                            }
                        } 
                        catch { /* Fallback to filename on error */ }
                    }
                    txt.text = displayText;
                    
                    MarqueeText marquee = go.GetComponentInChildren<MarqueeText>();
                    if (marquee != null) marquee.ResetScroll();
                }
                
                _items.Add(go);
            }
            
            UpdatePositions();
        }

        public void SetSelectedIndex(int index)
        {
            _selectedIndex = index;
            UpdatePositions();
        }

        private void UpdatePositions()
        {
            if (_dataCount == 0) return;

            for (int i = 0; i < _dataCount; i++)
            {
                int dist = i - _selectedIndex;
                
                // Wrap logic for infinite loop effect
                if (dist > _dataCount / 2f) dist -= _dataCount;
                if (dist < -_dataCount / 2f) dist += _dataCount;
                
                float targetY = -dist * itemSpacing; 
                
                RectTransform rt = _items[i].GetComponent<RectTransform>();
                rt.anchoredPosition = new Vector2(0, targetY);
                
                if (dist == 0)
                {
                    rt.sizeDelta = new Vector2(rt.sizeDelta.x, _baseHeight * scaleCenter);
                }
                else
                {
                    rt.sizeDelta = new Vector2(rt.sizeDelta.x, _baseHeight * scaleNormal);
                }
                rt.localScale = Vector3.one; // Ensure scale is not distorted
            }
        }
    }
}
