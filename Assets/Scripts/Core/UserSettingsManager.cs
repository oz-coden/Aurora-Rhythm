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
            }
            
            if (Settings == null)
            {
                Settings = new UserSettings();
                SaveSettings();
            }
        }

        public void RemoveChart(string chartPath)
        {
            int removedCount = Settings.registeredCharts.RemoveAll(c => c.chartPath == chartPath);
            if (removedCount > 0)
            {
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
