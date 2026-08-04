using UnityEngine;
using TMPro;
using System.Collections.Generic;
using AuroraRhythm.Core;
using AuroraRhythm.Models;
using AuroraRhythm.Game;
using UnityEngine.UI;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;
using System.IO;

namespace AuroraRhythm.UI
{
    public class MainUIController : MonoBehaviour
    {
        [Header("TitlePanel")]
        public GameObject TitlePanel;
        public TMP_Text TitleText;
        public Button CreateChartButton;
        public Button RegisterChartButton;
        public Button SettingChartButton;
        public Button ExitButton;

        [Header("MusicListPanel")]
        public GameObject MusicListPanel;
        public InfiniteMusicList InfiniteListLogic;

        [Header("MusicDetailPanel")]
        public GameObject MusicDetailPanel;
        public TMP_Text MusicTitle;
        public TMP_Text ArtistName;
        public TMP_Text MusicDifficultyByUser;
        public TMP_Text MusicDifficultyBySystem;
        public TMP_Text ChartHighScore;
        public TMP_Text ChartAuthor;
        public TMP_Text VolumeDescription;
        public Slider VolumeSlider;
        public TMP_InputField VolumePercentInput;
        public Button VolumeTestButton;
        public TMP_Text OffsetInputFieldDescription;
        public TMP_InputField OffsetInputField;
        public Button PlayButton;
        public Button DeleteChartButton;
        public Button DetailCloseButton;

        [Header("SettingPanel")]
        public GameObject SettingPanel;
        public TMP_Text SettingTitle;
        public TMP_Text JudgementAdjustmentOffsetDescription;
        public TMP_InputField JudgementAdjustmentOffsetInput;
        public TMP_Text GlobalMasterVolumeDescription;
        public Slider GlobalMasterVolumeSlider;
        public TMP_InputField GlobalMasterVolumePercentInput;
        public TMP_Text GlobalVolumeDescription;
        public Slider GlobalVolumeSlider;
        public TMP_InputField GlobalVolumePercentInput;
        public TMP_Text GlobalSeVolumeDescription;
        public Slider GlobalSeVolumeSlider;
        public TMP_InputField GlobalSeVolumePercentInput;
        public Button SettingCloseButton;

        private List<RegisteredChart> _chartList;
        private int _selectedIndex = -1;

        private void Start()
        {
            if (MusicDetailPanel) MusicDetailPanel.SetActive(false);
            if (SettingPanel) SettingPanel.SetActive(false);

            if (CreateChartButton) CreateChartButton.onClick.AddListener(OnClickCreateChart);
            if (RegisterChartButton) RegisterChartButton.onClick.AddListener(OnClickRegisterChart);
            if (SettingChartButton) SettingChartButton.onClick.AddListener(OnClickSettings);
            if (ExitButton) ExitButton.onClick.AddListener(Application.Quit);

            if (PlayButton) PlayButton.onClick.AddListener(OnClickPlay);
            if (DeleteChartButton) DeleteChartButton.onClick.AddListener(OnClickDeleteChart);
            if (DetailCloseButton) DetailCloseButton.onClick.AddListener(() => 
            {
                SaveSelectedChartSettings();
                MusicDetailPanel.SetActive(false);
            });
            if (VolumeTestButton) VolumeTestButton.onClick.AddListener(OnClickVolumeTest);

            if (SettingCloseButton) SettingCloseButton.onClick.AddListener(() => SettingPanel.SetActive(false));

            if (VolumeSlider) { VolumeSlider.minValue = 0; VolumeSlider.maxValue = 100; VolumeSlider.wholeNumbers = true; }
            if (GlobalMasterVolumeSlider) { GlobalMasterVolumeSlider.minValue = 0; GlobalMasterVolumeSlider.maxValue = 100; GlobalMasterVolumeSlider.wholeNumbers = true; }
            if (GlobalVolumeSlider) { GlobalVolumeSlider.minValue = 0; GlobalVolumeSlider.maxValue = 100; GlobalVolumeSlider.wholeNumbers = true; }
            if (GlobalSeVolumeSlider) { GlobalSeVolumeSlider.minValue = 0; GlobalSeVolumeSlider.maxValue = 100; GlobalSeVolumeSlider.wholeNumbers = true; }

            // Set default values immediately so text fields populate and sliders don't overwrite each other during initialization
            var settings = UserSettingsManager.Instance.Settings;
            
            int masterVal = Mathf.RoundToInt(settings.masterVolume * 100f);
            if (GlobalMasterVolumeSlider) GlobalMasterVolumeSlider.value = masterVal;
            if (GlobalMasterVolumePercentInput) GlobalMasterVolumePercentInput.text = masterVal.ToString();
            
            int bgmVal = Mathf.RoundToInt(settings.bgmVolume * 100f);
            if (GlobalVolumeSlider) GlobalVolumeSlider.value = bgmVal;
            if (GlobalVolumePercentInput) GlobalVolumePercentInput.text = bgmVal.ToString();
            
            int seVal = Mathf.RoundToInt(settings.seVolume * 100f);
            if (GlobalSeVolumeSlider) GlobalSeVolumeSlider.value = seVal;
            if (GlobalSeVolumePercentInput) GlobalSeVolumePercentInput.text = seVal.ToString();
            
            if (JudgementAdjustmentOffsetInput) JudgementAdjustmentOffsetInput.text = settings.judgementOffsetMs.ToString();

            // Add Listeners AFTER initialization to prevent race conditions saving 0
            if (VolumeSlider) VolumeSlider.onValueChanged.AddListener(val => { if (VolumePercentInput) VolumePercentInput.text = Mathf.RoundToInt(val).ToString(); });
            if (VolumePercentInput) VolumePercentInput.onValueChanged.AddListener(val => {
                if (int.TryParse(val, out int v) && VolumeSlider) VolumeSlider.value = v;
            });

            if (GlobalMasterVolumeSlider) GlobalMasterVolumeSlider.onValueChanged.AddListener(val => { if (GlobalMasterVolumePercentInput) GlobalMasterVolumePercentInput.text = Mathf.RoundToInt(val).ToString(); SaveGlobalSettings(); });
            if (GlobalMasterVolumePercentInput) GlobalMasterVolumePercentInput.onValueChanged.AddListener(val => {
                if (int.TryParse(val, out int v) && GlobalMasterVolumeSlider) GlobalMasterVolumeSlider.value = v;
            });
            
            if (GlobalVolumeSlider) GlobalVolumeSlider.onValueChanged.AddListener(val => { if (GlobalVolumePercentInput) GlobalVolumePercentInput.text = Mathf.RoundToInt(val).ToString(); SaveGlobalSettings(); });
            if (GlobalVolumePercentInput) GlobalVolumePercentInput.onValueChanged.AddListener(val => {
                if (int.TryParse(val, out int v) && GlobalVolumeSlider) GlobalVolumeSlider.value = v;
            });
            
            if (GlobalSeVolumeSlider) GlobalSeVolumeSlider.onValueChanged.AddListener(val => { if (GlobalSeVolumePercentInput) GlobalSeVolumePercentInput.text = Mathf.RoundToInt(val).ToString(); SaveGlobalSettings(); });
            if (GlobalSeVolumePercentInput) GlobalSeVolumePercentInput.onValueChanged.AddListener(val => {
                if (int.TryParse(val, out int v) && GlobalSeVolumeSlider) GlobalSeVolumeSlider.value = v;
            });
            
            if (JudgementAdjustmentOffsetInput) JudgementAdjustmentOffsetInput.onValueChanged.AddListener(val => SaveGlobalSettings());

            RefreshSongList();
        }

        private void Update()
        {
            if ((SettingPanel && SettingPanel.activeSelf) || (MusicDetailPanel && MusicDetailPanel.activeSelf)) return;

            if (_chartList != null && _chartList.Count > 0)
            {
                if (Keyboard.current != null)
                {
                    if (Keyboard.current.upArrowKey.wasPressedThisFrame) ChangeSelection(-1);
                    else if (Keyboard.current.downArrowKey.wasPressedThisFrame) ChangeSelection(1);
                    else if (Keyboard.current.enterKey.wasPressedThisFrame || Keyboard.current.numpadEnterKey.wasPressedThisFrame)
                    {
                        if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count) SelectSong(_selectedIndex);
                    }
                }
                
                if (Mouse.current != null)
                {
                    float scroll = Mouse.current.scroll.ReadValue().y;
                    if (scroll > 0) ChangeSelection(-1);
                    else if (scroll < 0) ChangeSelection(1);
                }
            }
        }

        private void ChangeSelection(int dir)
        {
            if (_chartList.Count == 0) return;
            int newIdx = _selectedIndex + dir;
            if (newIdx < 0) newIdx = _chartList.Count - 1;
            if (newIdx >= _chartList.Count) newIdx = 0;
            
            _selectedIndex = newIdx;
            if (InfiniteListLogic) InfiniteListLogic.SetSelectedIndex(_selectedIndex);
        }

        public void RefreshSongList()
        {
            _chartList = UserSettingsManager.Instance.Settings.registeredCharts;
            if (InfiniteListLogic) InfiniteListLogic.Initialize(_chartList);

            if (_chartList.Count > 0)
            {
                _selectedIndex = 0;
                if (InfiniteListLogic) InfiniteListLogic.SetSelectedIndex(0);
            }
        }

        public void SelectSong(int index)
        {
            if (index < 0 || index >= _chartList.Count) return;
            _selectedIndex = index;
            if (InfiniteListLogic) InfiniteListLogic.SetSelectedIndex(_selectedIndex);
            
            RegisteredChart selectedChart = _chartList[_selectedIndex];
            
            if (File.Exists(selectedChart.chartPath))
            {
                string json = File.ReadAllText(selectedChart.chartPath);
                ChartData chartData = JsonUtility.FromJson<ChartData>(json);
                
                if (chartData != null)
                {
                    if (MusicDetailPanel) MusicDetailPanel.SetActive(true);
                    
                    if (MusicTitle) 
                    {
                        MusicTitle.text = chartData.metadata.title;
                        var marquee = MusicTitle.GetComponent<MarqueeText>();
                        if (marquee != null) marquee.ResetScroll();
                    }
                    if (ArtistName) 
                    {
                        ArtistName.text = chartData.metadata.artist;
                        var marquee = ArtistName.GetComponent<MarqueeText>();
                        if (marquee != null) marquee.ResetScroll();
                    }
                    if (ChartAuthor) 
                    {
                        ChartAuthor.text = "made by " + (string.IsNullOrEmpty(chartData.metadata.author) ? "Unknown" : chartData.metadata.author);
                        var marquee = ChartAuthor.GetComponent<MarqueeText>();
                        if (marquee != null) marquee.ResetScroll();
                    }
                    if (MusicDifficultyByUser) MusicDifficultyByUser.text = "User: " + chartData.difficulty.ToString("F1");
                    
                    double sysDiff = chartData.systemDifficulty > 0 ? chartData.systemDifficulty : DifficultyCalculator.CalculateDifficulty(chartData);
                    if (MusicDifficultyBySystem) MusicDifficultyBySystem.text = "System: " + sysDiff.ToString("F1");
                    
                    int theoreticalMax = 10000000;
                    if (ChartHighScore) ChartHighScore.text = $"{selectedChart.highScore} / {theoreticalMax}";
                    
                    if (OffsetInputField) OffsetInputField.text = selectedChart.offsetMs.ToString();
                    
                    if (VolumeSlider) VolumeSlider.value = Mathf.RoundToInt(selectedChart.volume * 100f);
                    if (VolumePercentInput) VolumePercentInput.text = Mathf.RoundToInt(selectedChart.volume * 100f).ToString();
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

        private void OnClickDeleteChart()
        {
            if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count)
            {
                RegisteredChart selected = _chartList[_selectedIndex];
                UserSettingsManager.Instance.RemoveChart(selected.chartPath);
                if (MusicDetailPanel) MusicDetailPanel.SetActive(false);
                RefreshSongList();
            }
        }

        private void OnClickSettings()
        {
            if (SettingPanel) SettingPanel.SetActive(true);
            var settings = UserSettingsManager.Instance.Settings;

            int masterVal = Mathf.RoundToInt(settings.masterVolume * 100f);
            if (GlobalMasterVolumeSlider) GlobalMasterVolumeSlider.value = masterVal;
            if (GlobalMasterVolumePercentInput) GlobalMasterVolumePercentInput.text = masterVal.ToString();

            int bgmVal = Mathf.RoundToInt(settings.bgmVolume * 100f);
            if (GlobalVolumeSlider) GlobalVolumeSlider.value = bgmVal;
            if (GlobalVolumePercentInput) GlobalVolumePercentInput.text = bgmVal.ToString();

            int seVal = Mathf.RoundToInt(settings.seVolume * 100f);
            if (GlobalSeVolumeSlider) GlobalSeVolumeSlider.value = seVal;
            if (GlobalSeVolumePercentInput) GlobalSeVolumePercentInput.text = seVal.ToString();

            if (JudgementAdjustmentOffsetInput) JudgementAdjustmentOffsetInput.text = settings.judgementOffsetMs.ToString();
        }

        private void SaveGlobalSettings()
        {
            var settings = UserSettingsManager.Instance.Settings;
            if (GlobalMasterVolumeSlider) settings.masterVolume = GlobalMasterVolumeSlider.value / 100f;
            if (GlobalVolumeSlider) settings.bgmVolume = GlobalVolumeSlider.value / 100f;
            if (GlobalSeVolumeSlider) settings.seVolume = GlobalSeVolumeSlider.value / 100f;
            
            if (JudgementAdjustmentOffsetInput && int.TryParse(JudgementAdjustmentOffsetInput.text, out int offset))
            {
                settings.judgementOffsetMs = offset;
            }
            UserSettingsManager.Instance.SaveSettings();
        }

        private void OnClickVolumeTest()
        {
            if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count)
            {
                var chart = _chartList[_selectedIndex];
                var settings = UserSettingsManager.Instance.Settings;
                
                // Get the live volume from the slider in case it was just changed and not saved yet
                float specificVol = chart.volume;
                if (VolumeSlider) specificVol = VolumeSlider.value / 100f;
                
                float targetVol = settings.masterVolume * settings.bgmVolume * specificVol;
                AudioManager.Instance.TestPlayAudio(chart.audioPath, targetVol);
            }
        }

        private void SaveSelectedChartSettings()
        {
            if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count)
            {
                RegisteredChart selected = _chartList[_selectedIndex];
                
                if (OffsetInputField && int.TryParse(OffsetInputField.text, out int offset))
                {
                    selected.offsetMs = offset;
                }
                if (VolumeSlider)
                {
                    selected.volume = VolumeSlider.value / 100f;
                }
                
                UserSettingsManager.Instance.AddOrUpdateChart(selected);
            }
        }

        private void OnClickPlay()
        {
            if (_selectedIndex >= 0 && _selectedIndex < _chartList.Count)
            {
                SaveSelectedChartSettings();
                RegisteredChart selected = _chartList[_selectedIndex];
                Debug.Log("Starting Play with: " + selected.chartPath);
                
                GameContext.SelectedChart = selected;
                
                // Use SceneManager to load the play scene
                // Extract scene name from the constant path if necessary
                string sceneName = System.IO.Path.GetFileNameWithoutExtension(SceneName.Scenes.PlayChart);
                SceneManager.LoadScene(sceneName);
            }
        }
    }
}
