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

        public void Initialize(List<RegisteredChart> charts)
        {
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
                    // Attempt to display just the filename as placeholder
                    txt.text = System.IO.Path.GetFileNameWithoutExtension(charts[i].chartPath);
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
                    rt.localScale = new Vector3(1f, scaleCenter, 1f);
                }
                else
                {
                    rt.localScale = new Vector3(1f, scaleNormal, 1f);
                }
            }
        }
    }
}
