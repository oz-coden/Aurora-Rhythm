using UnityEngine;
using TMPro;
using System.Collections.Generic;
using AuroraRhythm.Core;
using AuroraRhythm.Models;
using UnityEngine.UI;

namespace AuroraRhythm.UI
{
    public class MainUIController : MonoBehaviour
    {
        [Header("Left Menu")]
        public Button BtnCreateChart;
        public Button BtnRegisterChart;
        public Button BtnSettings;
        public Button BtnExit;

        [Header("Right Song List")]
        public RectTransform SongListContent;
        // The prefab should have a TMP_Text and a background image that changes on selection
        public GameObject SongListItemPrefab;

        [Header("Song Detail Panel")]
        public GameObject SongDetailPanel;
        public TMP_Text TxtSongTitle;
        public TMP_Text TxtAuthor;
        public TMP_Text TxtDifficultySys;
        public TMP_Text TxtHighScore;
        public TMP_InputField InputOffset;
        public Slider SliderVolume;
        public Button BtnPlay;

        private List<RegisteredChart> _chartList;
        private int _selectedIndex = -1;

        private void Start()
        {
            RefreshSongList();
            
            // Assign button listeners
            if (BtnCreateChart) BtnCreateChart.onClick.AddListener(OnClickCreateChart);
            if (BtnRegisterChart) BtnRegisterChart.onClick.AddListener(OnClickRegisterChart);
            if (BtnSettings) BtnSettings.onClick.AddListener(OnClickSettings);
            if (BtnExit) BtnExit.onClick.AddListener(Application.Quit);
            
            if (BtnPlay) BtnPlay.onClick.AddListener(OnClickPlay);
        }

        private void Update()
        {
            // Keyboard navigation for song list
            if (_chartList != null && _chartList.Count > 0)
            {
                if (Input.GetKeyDown(KeyCode.UpArrow))
                {
                    SelectSong(Mathf.Max(0, _selectedIndex - 1));
                }
                else if (Input.GetKeyDown(KeyCode.DownArrow))
                {
                    SelectSong(Mathf.Min(_chartList.Count - 1, _selectedIndex + 1));
                }
                else if (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter))
                {
                    if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count)
                    {
                        OnClickPlay();
                    }
                }
                
                // Mouse Scroll
                float scroll = Input.mouseScrollDelta.y;
                if (scroll > 0)
                {
                    SelectSong(Mathf.Max(0, _selectedIndex - 1));
                }
                else if (scroll < 0)
                {
                    SelectSong(Mathf.Min(_chartList.Count - 1, _selectedIndex + 1));
                }
            }
        }

        public void RefreshSongList()
        {
            _chartList = UserSettingsManager.Instance.Settings.registeredCharts;
            
            if (SongListContent == null) return;

            // Clear current list UI
            foreach (Transform child in SongListContent)
            {
                Destroy(child.gameObject);
            }

            for (int i = 0; i < _chartList.Count; i++)
            {
                int index = i; // capture for closure
                if (SongListItemPrefab != null)
                {
                    GameObject go = Instantiate(SongListItemPrefab, SongListContent);
                    
                    // Setup button click
                    Button btn = go.GetComponent<Button>();
                    if (btn != null)
                    {
                        btn.onClick.AddListener(() => SelectSong(index));
                    }
                }
            }

            if (_chartList.Count > 0)
            {
                SelectSong(0);
            }
            else
            {
                if (SongDetailPanel) SongDetailPanel.SetActive(false);
            }
        }

        private void SelectSong(int index)
        {
            if (index < 0 || index >= _chartList.Count) return;
            
            _selectedIndex = index;
            RegisteredChart selectedChart = _chartList[_selectedIndex];
            
            if (System.IO.File.Exists(selectedChart.chartPath))
            {
                string json = System.IO.File.ReadAllText(selectedChart.chartPath);
                ChartData chartData = JsonUtility.FromJson<ChartData>(json);
                
                if (chartData != null)
                {
                    if (SongDetailPanel) SongDetailPanel.SetActive(true);
                    
                    if (TxtSongTitle != null) TxtSongTitle.text = chartData.metadata.title;
                    if (TxtAuthor != null) TxtAuthor.text = "Author: " + (string.IsNullOrEmpty(chartData.metadata.author) ? "Unknown" : chartData.metadata.author);
                    if (TxtDifficultySys != null) TxtDifficultySys.text = "Difficulty: " + chartData.difficulty.ToString("F1");
                    if (TxtHighScore != null) TxtHighScore.text = "High Score: " + selectedChart.highScore.ToString();
                    
                    if (InputOffset != null) InputOffset.text = selectedChart.offsetMs.ToString();
                    if (SliderVolume != null) SliderVolume.value = selectedChart.volume;
                }
            }
        }

        private void OnClickCreateChart()
        {
            Debug.Log("Open Chart Editor (Not fully integrated UI yet)");
        }

        private void OnClickRegisterChart()
        {
            string chartPath = Utils.WindowsFileBrowser.OpenFile("Select Chart", "Aurora Chart", "arc");
            if (string.IsNullOrEmpty(chartPath)) return;

            string audioPath = Utils.WindowsFileBrowser.OpenFile("Select Audio", "Audio Files", "mp3\0*.wav\0*.ogg");
            if (string.IsNullOrEmpty(audioPath)) return;

            RegisteredChart newChart = new RegisteredChart
            {
                chartPath = chartPath,
                audioPath = audioPath,
                offsetMs = 0,
                volume = 1.0f,
                highScore = 0
            };

            UserSettingsManager.Instance.AddOrUpdateChart(newChart);
            RefreshSongList();
        }

        private void OnClickSettings()
        {
            Debug.Log("Open General Settings Popup (Not fully integrated UI yet)");
        }

        private void OnClickPlay()
        {
            if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count)
            {
                RegisteredChart selected = _chartList[_selectedIndex];
                
                if (InputOffset != null && int.TryParse(InputOffset.text, out int offset))
                {
                    selected.offsetMs = offset;
                }
                if (SliderVolume != null)
                {
                    selected.volume = SliderVolume.value;
                }
                
                UserSettingsManager.Instance.AddOrUpdateChart(selected);
                Debug.Log("Starting Play with: " + selected.chartPath);
                // Transition to PlayScene
            }
        }
    }
}
