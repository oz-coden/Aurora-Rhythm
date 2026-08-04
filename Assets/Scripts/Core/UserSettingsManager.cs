using UnityEngine;
using AuroraRhythm.Models;
using System.IO;

namespace AuroraRhythm.Core
{
    public class UserSettingsManager : MonoBehaviour
    {
        public static UserSettingsManager Instance { get; private set; }

        public UserSettings Settings { get; private set; }

        private string _settingsPath;

        private void Awake()
        {
            if (Instance == null)
            {
                Instance = this;
                DontDestroyOnLoad(gameObject);
                _settingsPath = Path.Combine(Application.persistentDataPath, "UserSettings.json");
                LoadSettings();
            }
            else
            {
                Destroy(gameObject);
            }
        }

        public void LoadSettings()
        {
            if (File.Exists(_settingsPath))
            {
                string json = File.ReadAllText(_settingsPath);
                Settings = JsonUtility.FromJson<UserSettings>(json);
                
                // Migration for old saves that didn't have these volume fields (defaulted to 0 in JSON)
                if (Settings.masterVolume == 0f && Settings.bgmVolume == 0f && Settings.seVolume == 0f)
                {
                    Settings.masterVolume = 1.0f;
                    Settings.bgmVolume = 1.0f;
                    Settings.seVolume = 1.0f;
                    SaveSettings();
                }
            }
            
            if (Settings == null)
            {
                Settings = new UserSettings();
                SaveSettings();
            }
        }

        public void SaveSettings()
        {
            string json = JsonUtility.ToJson(Settings, true);
            File.WriteAllText(_settingsPath, json);
        }

        public void AddOrUpdateChart(RegisteredChart chart)
        {
            int index = Settings.registeredCharts.FindIndex(c => c.chartPath == chart.chartPath);
            if (index >= 0)
            {
                Settings.registeredCharts[index] = chart;
            }
            else
            {
                Settings.registeredCharts.Add(chart);
            }
            SaveSettings();
        }
    }
}
